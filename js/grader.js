// ============================================================
// js/grader.js - Code execution engine + Auto-Grader
// Chain (runCodeRemote): Cloudflare Worker → Wandbox → Judge0 CE (base64)
//  - Judge0 MUST use base64_encoded=true: in plain-text mode it rejects any
//    non-ASCII (Thai) source/output with HTTP 400.
//  - Wandbox skipped for Java (compiles as prog.java → "public class Main" fails)
//  - Piston public API is whitelist-only since 2026-02-15 → removed
// ============================================================

const WANDBOX_URL = 'https://wandbox.org/api/compile.json';
const JUDGE0_URL  = 'https://ce.judge0.com/submissions?base64_encoded=true&wait=true';

const WANDBOX_COMPILER = {
    c:      'gcc-head',
    cpp:    'gcc-head',
    python: 'cpython-3.12.16', // fallback only — resolved live by _resolveWandboxCompiler
};
const WANDBOX_OPTIONS = { c: '-x c' };

// Wandbox retires pinned CPython versions without notice (cpython-3.12.7 → HTTP 500,
// 2026-12) and cpython-head is broken, so resolve the newest pinned 3.12/3.13/3.x
// from the live list once per page load.
const _cmpVer = (a, b) => {
    const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d;
    }
    return 0;
};
let _wandboxPyPromise = null;
const _resolveWandboxCompiler = async (language) => {
    if (language !== 'python') return WANDBOX_COMPILER[language];
    if (!_wandboxPyPromise) {
        _wandboxPyPromise = (async () => {
            try {
                const res = await fetchWithTimeout('https://wandbox.org/api/list.json', {}, 6000);
                if (!res.ok) throw new Error();
                const vers = (await res.json())
                    .map(c => /^cpython-(3\.\d+\.\d+)$/.exec(c.name))
                    .filter(Boolean).map(m => m[1]);
                for (const pref of ['3.12.', '3.13.', '3.']) {
                    const pick = vers.filter(v => v.startsWith(pref)).sort(_cmpVer).pop();
                    if (pick) return 'cpython-' + pick;
                }
            } catch (_) {}
            _wandboxPyPromise = null; // retry resolution next time
            return WANDBOX_COMPILER.python;
        })();
    }
    return _wandboxPyPromise;
};

// Judge0 CE language IDs
const JUDGE0_LANG = { c: 50, cpp: 54, python: 71, java: 62 };

// UTF-8 safe base64 helpers (btoa/atob alone break on Thai text)
const _b64enc = (str) => {
    const bytes = new TextEncoder().encode(str || '');
    let bin = ''; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
};
const _b64dec = (b64) => {
    if (!b64) return '';
    try {
        const bin = atob(b64); const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new TextDecoder('utf-8').decode(bytes);
    } catch (_) { return b64; }
};

const _isOciStr = (s) => (s || '').includes('OCI runtime error') || (s || '').includes('temporarily unavailable');
const _isOciResult = (d) => _isOciStr(d.program_output) || _isOciStr(d.program_error) || _isOciStr(d.compiler_error);

// Fetch with automatic timeout
const fetchWithTimeout = (url, options, ms = 8000) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    return fetch(url, { ...options, signal: ctrl.signal })
        .finally(() => clearTimeout(timer));
};

// Ensure window.RUNNER_URL is loaded from Firestore if not already set
const _ensureRunnerUrl = async () => {
    if (window.RUNNER_URL) return;
    try {
        const snap = await db.collection('config').doc('runner').get();
        if (snap.exists && snap.data().workerUrl) {
            window.RUNNER_URL = (snap.data().workerUrl || '').replace(/\/$/, '');
        }
    } catch (e) {}
};

// 1. Cloudflare Worker proxy
const runWithWorker = async (code, language, stdin) => {
    await _ensureRunnerUrl();
    if (!window.RUNNER_URL) throw new Error('No worker URL configured');
    const res = await fetchWithTimeout(`${window.RUNNER_URL}/compile`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, language, stdin: stdin || '' }),
    }, 20000);
    if (!res.ok) throw new Error(`Worker HTTP ${res.status}`);
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    if (_isOciResult(data)) throw new Error('OCI runtime error — server busy');
    return {
        program_output: data.program_output || '',
        program_error:  data.program_error  || '',
        compiler_error: data.compiler_error || '',
        source: 'worker/' + (data.source || '?'),
    };
};

// 2. Wandbox direct (CORS-enabled, no key)
const runWithWandbox = async (code, language, stdin) => {
    const compiler = await _resolveWandboxCompiler(language);
    if (!compiler) throw new Error(`unsupported language ${language}`);
    const body = { compiler, code, stdin: stdin || '' };
    if (WANDBOX_OPTIONS[language]) body.options = WANDBOX_OPTIONS[language];
    const res = await fetchWithTimeout(WANDBOX_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    }, 15000);
    if (!res.ok) throw new Error(`Wandbox HTTP ${res.status}`);
    const d = await res.json();
    if (_isOciResult(d)) throw new Error('Wandbox OCI');
    return {
        program_output: d.program_output || '',
        program_error:  d.program_error  || '',
        compiler_error: d.compiler_error || '',
        source: 'wandbox',
    };
};

// 3. Judge0 CE (base64 — required for Thai text)
const runWithJudge0 = async (code, language, stdin) => {
    const langId = JUDGE0_LANG[language] || JUDGE0_LANG.c;
    const res = await fetchWithTimeout(JUDGE0_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source_code: _b64enc(code), language_id: langId, stdin: _b64enc(stdin || '') }),
    }, 20000);
    if (!res.ok) throw new Error(`Judge0 HTTP ${res.status}`);
    const data = await res.json();
    return {
        program_output: _b64dec(data.stdout),
        program_error:  _b64dec(data.stderr),
        compiler_error: _b64dec(data.compile_output),
        source: 'judge0',
    };
};

// 0. Python in the browser (Pyodide / WebAssembly) — no shared server, no rate limit.
//    A whole classroom behind one school IP gets HTTP 429 from Wandbox (2026-12),
//    so Python runs locally first and only falls back to servers if Pyodide fails to load.
//    Runs inside a Web Worker so an infinite loop can be killed (TIME LIMIT) without
//    freezing the page. Runs are queued one at a time per tab.
const PYODIDE_URL = 'https://cdn.jsdelivr.net/pyodide/v0.29.5/full/';
const PY_RUN_TIMEOUT_MS  = 10000;
const PY_LOAD_TIMEOUT_MS = 90000;
const _PY_WORKER_SRC = `
importScripts('${PYODIDE_URL}pyodide.js');
const RUNNER = \`
import sys, io, traceback, linecache
def __apcc_run(src, stdin):
    linecache.cache['main.py'] = (len(src), None, src.splitlines(True), 'main.py')
    out, err = io.StringIO(), io.StringIO()
    saved = (sys.stdin, sys.stdout, sys.stderr)
    sys.stdin, sys.stdout, sys.stderr = io.StringIO(stdin), out, err
    try:
        exec(compile(src, 'main.py', 'exec'), {'__name__': '__main__'})
    except SystemExit:
        pass
    except BaseException as e:
        tb = e.__traceback__.tb_next if e.__traceback__ else None
        err.write(''.join(traceback.format_exception(type(e), e, tb)))
    finally:
        sys.stdin, sys.stdout, sys.stderr = saved
    return [out.getvalue(), err.getvalue()]
\`;
let ready = null;
const init = () => ready || (ready = loadPyodide({ indexURL: '${PYODIDE_URL}' }).then(py => { py.runPython(RUNNER); return py; }));
self.onmessage = async (e) => {
    const { id, type, code, stdin } = e.data;
    try {
        const py = await init();
        if (type === 'init') { self.postMessage({ id, ok: true }); return; }
        const fn = py.globals.get('__apcc_run');
        const res = fn(code, stdin || '');
        const [out, err] = res.toJs(); res.destroy(); fn.destroy();
        self.postMessage({ id, ok: true, out, err });
    } catch (err) {
        self.postMessage({ id, ok: false, error: String(err && err.message || err) });
    }
};`;
let _pyWorker = null, _pyReady = null, _pyMsgId = 0, _pyQueue = Promise.resolve();
const _pyCall = (msg, timeoutMs) => new Promise((resolve, reject) => {
    const id = ++_pyMsgId;
    const w = _pyWorker;
    const timer = setTimeout(() => { w.removeEventListener('message', onMsg); reject(new Error('timeout')); }, timeoutMs);
    const onMsg = (e) => {
        if (e.data.id !== id) return;
        clearTimeout(timer); w.removeEventListener('message', onMsg);
        e.data.ok ? resolve(e.data) : reject(new Error(e.data.error));
    };
    w.addEventListener('message', onMsg);
    w.postMessage({ id, ...msg });
});
const _pyKill = () => { try { _pyWorker && _pyWorker.terminate(); } catch (_) {} _pyWorker = null; _pyReady = null; };
const _pyEnsure = () => {
    if (_pyReady) return _pyReady;
    const blobUrl = URL.createObjectURL(new Blob([_PY_WORKER_SRC], { type: 'text/javascript' }));
    _pyWorker = new Worker(blobUrl);
    _pyReady = _pyCall({ type: 'init' }, PY_LOAD_TIMEOUT_MS).catch(e => { _pyKill(); throw e; });
    return _pyReady;
};
// Start downloading Pyodide in the background (call when a Python course/editor opens).
window.preloadPython = () => { _pyEnsure().catch(() => {}); };

const runWithPyodide = (code, language, stdin) => {
    const job = _pyQueue.then(async () => {
        await _pyEnsure();
        try {
            const r = await _pyCall({ type: 'run', code, stdin: stdin || '' }, PY_RUN_TIMEOUT_MS);
            return { program_output: r.out || '', program_error: r.err || '', compiler_error: '', source: 'pyodide' };
        } catch (e) {
            if (e.message !== 'timeout') throw e;
            _pyKill(); // infinite loop / too slow — restart the interpreter for the next run
            return {
                program_output: '',
                program_error: `Time Limit Exceeded: โปรแกรมทำงานเกิน ${PY_RUN_TIMEOUT_MS / 1000} วินาที (อาจมีลูปไม่รู้จบ หรือรอ input ที่ไม่ได้ป้อน)`,
                compiler_error: '', source: 'pyodide',
            };
        }
    });
    _pyQueue = job.catch(() => {});
    return job;
};

const _sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Shared entry point for every page (teacher + student editors, grader).
// Returns { program_output, program_error, compiler_error, source } or throws.
const runCodeRemote = async (code, language, stdin) => {
    const errors = [];
    const steps = [
        ['pyodide',  runWithPyodide],
        ['worker',   runWithWorker],
        ['wandbox',  runWithWandbox],
        ['wandbox2', runWithWandbox],
        ['judge0',   runWithJudge0],
    ];
    for (const [name, fn] of steps) {
        if (fn === runWithPyodide && (language !== 'python' || typeof Worker === 'undefined')) continue;
        if (fn === runWithWandbox && !WANDBOX_COMPILER[language]) continue;
        // Rate-limited (429) or busy: wait a random 1–3 s before retrying Wandbox
        if (name === 'wandbox2' && /429|OCI/.test(errors[errors.length - 1] || '')) await _sleep(1000 + Math.random() * 2000);
        try {
            const d = await fn(code, language, stdin);
            console.log('[APCC] run OK via', d.source);
            return d;
        } catch (e) { errors.push(`${name}:${e.message}`); }
    }
    console.warn('[APCC] all runners failed:', errors.join(' | '));
    throw new Error(errors.join(' | '));
};
window.runCodeRemote = runCodeRemote;

// Normalize output for comparison (trim whitespace, unify newlines)
const normalizeOutput = (str) =>
    (str || '')
        .replace(/\r\n/g, '\n')
        .trim();

// Run code against a single test case input
const runSingleTest = async (code, language, testCase) => {
    const startTime = Date.now();
    let data;
    try {
        data = await runCodeRemote(code, language, testCase.input || '');
    } catch (err) {
        return {
            testCaseId: testCase.id, passed: false,
            actualOutput: '', expectedOutput: normalizeOutput(testCase.expectedOutput || testCase.expected || ''),
            executionTime: Date.now() - startTime,
            errorLog: `Compile service unavailable: ${err.message}`,
            isCompileError: false,
            input: testCase.input || '', isHidden: !!testCase.isHidden,
        };
    }

    const execTime = Date.now() - startTime;
    const actualOutput   = normalizeOutput(data.program_output || '');
    const expectedOutput = normalizeOutput(testCase.expectedOutput || testCase.expected || '');
    const passed         = actualOutput === expectedOutput;
    const compilerError  = data.compiler_error ? data.compiler_error.trim() : null;
    const runtimeError   = data.program_error  ? data.program_error.trim()  : null;
    const errorLog       = compilerError || runtimeError || null;
    const isCompileError = !!compilerError && !data.program_output;

    return {
        testCaseId: testCase.id, passed, actualOutput, expectedOutput, executionTime: execTime, errorLog, isCompileError,
        input: testCase.input || '', isHidden: !!testCase.isHidden,
    };
};

// Run test cases with at most 2 in flight — firing every case at once from a whole
// classroom (one shared school IP) is what trips Wandbox's HTTP 429 rate limit.
const _runTestsLimited = async (code, language, testCases, limit = 2) => {
    const results = new Array(testCases.length);
    let next = 0;
    const lane = async () => {
        while (next < testCases.length) {
            const i = next++;
            results[i] = await runSingleTest(code, language, testCases[i]);
        }
    };
    await Promise.all(Array.from({ length: Math.min(limit, testCases.length) }, lane));
    return results;
};

// Run code against visible test cases only (for student preview)
const runSampleTests = async (code, language, assignmentId) => {
    const snap = await db.collection('testCases')
        .where('assignmentId', '==', assignmentId)
        .where('isHidden', '==', false)
        .orderBy('order')
        .get();

    const testCases = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return _runTestsLimited(code, language, testCases);
};

// Submission cooldown check (30 seconds between submissions)
const canSubmit = (assignmentId) => {
    const key = `lastSubmit_${assignmentId}`;
    const last = parseInt(localStorage.getItem(key) || '0');
    const now = Date.now();
    if (now - last < 30000) {
        const wait = Math.ceil((30000 - (now - last)) / 1000);
        return { allowed: false, waitSeconds: wait };
    }
    return { allowed: true };
};

const recordSubmitTime = (assignmentId) => {
    localStorage.setItem(`lastSubmit_${assignmentId}`, Date.now().toString());
};

// Grade a full submission: run all test cases, save to Firestore
const gradeSubmission = async (studentId, assignmentId, courseId, code, language) => {
    // Load ALL test cases (including hidden)
    const snap = await db.collection('testCases')
        .where('assignmentId', '==', assignmentId)
        .orderBy('order')
        .get();

    const testCases = snap.docs.map(d => ({ id: d.id, ...d.data() }));

    if (testCases.length === 0) {
        throw new Error('ไม่พบ Test Cases สำหรับโจทย์นี้ กรุณาติดต่อครูผู้สอน');
    }

    const testResults = await _runTestsLimited(code, language, testCases);
    const maxTime = testResults.reduce((m, r) => Math.max(m, r.executionTime), 0);

    // Tally results
    const passedTests = testResults.filter(r => r.passed).length;
    const totalTests = testCases.length;

    // Calculate score based on point values
    const pointsEarned = testCases.reduce((sum, tc, i) =>
        sum + (testResults[i].passed ? (tc.points || 1) : 0), 0);
    const totalPoints = testCases.reduce((sum, tc) => sum + (tc.points || 1), 0);
    const score = totalPoints > 0 ? Math.round((pointsEarned / totalPoints) * 100) : 0;

    // Determine overall status
    let status = 'accepted';
    if (testResults.some(r => r.isCompileError)) {
        status = 'compile_error';
    } else if (testResults.some(r => r.errorLog && !r.passed)) {
        status = 'runtime_error';
    } else if (passedTests < totalTests) {
        status = 'wrong_answer';
    }

    // Write submission document to Firestore
    const submissionData = {
        studentId,
        assignmentId,
        courseId,
        code,
        language,
        status,
        executionTime: maxTime,
        passedTests,
        totalTests,
        score,
        totalPoints,
        testResults: testResults.map(r => ({
            testCaseId: r.testCaseId,
            passed: r.passed,
            actualOutput: r.actualOutput,
            executionTime: r.executionTime,
            errorLog: r.errorLog || null,
        })),
        aiScore: null,
        aiMetrics: null,
        submittedAt: serverTimestamp(),
    };

    // ติดธงไว้ว่าการส่งครั้งนี้นับคะแนนหรือไม่ เพื่อให้หน้าวิเคราะห์กรองออกได้
    const { locked: courseLocked } = await getCourseGradeConfig(courseId);
    if (courseLocked) submissionData.countedInGrade = false;

    const submissionRef = await db.collection('submissions').add(submissionData);

    // Update best grade in grades collection
    await updateBestGrade(studentId, courseId, assignmentId, score, totalPoints, submissionRef.id);

    recordSubmitTime(assignmentId);

    return {
        submissionId: submissionRef.id,
        passedTests,
        totalTests,
        status,
        score,
        testResults,
    };
};

// Grade without writing to Firestore (for guest/demo users)
const gradeForGuest = async (assignmentId, code, language) => {
    const snap = await db.collection('testCases')
        .where('assignmentId', '==', assignmentId)
        .orderBy('order')
        .get();
    const testCases = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (testCases.length === 0) throw new Error('ไม่พบ Test Cases สำหรับโจทย์นี้');

    const testResults = await _runTestsLimited(code, language, testCases);
    const passedTests = testResults.filter(r => r.passed).length;
    const totalTests  = testCases.length;
    const pointsEarned = testCases.reduce((s, tc, i) => s + (testResults[i].passed ? (tc.points || 1) : 0), 0);
    const totalPoints  = testCases.reduce((s, tc) => s + (tc.points || 1), 0);
    const score = totalPoints > 0 ? Math.round((pointsEarned / totalPoints) * 100) : 0;

    let status = 'accepted';
    if (testResults.some(r => r.isCompileError))           status = 'compile_error';
    else if (testResults.some(r => r.errorLog && !r.passed)) status = 'runtime_error';
    else if (passedTests < totalTests)                      status = 'wrong_answer';

    return { submissionId: null, passedTests, totalTests, status, score, testResults };
};

// Update or create the grade document keeping the best score
// เกณฑ์คิดคะแนนของรายวิชา: 'best' = ใช้คะแนนครั้งที่ดีที่สุด (ค่าเริ่มต้นเดิมของระบบ)
//                          'latest' = ใช้คะแนนครั้งล่าสุดเสมอ แม้จะต่ำกว่าเดิม
// เก็บไว้ที่ courses/{courseId}.gradingPolicy — รายวิชาที่ไม่ได้ตั้งค่าจะเป็น 'best'
const _courseGradeCfgCache = {};
const getCourseGradeConfig = async (courseId) => {
    if (!courseId) return { policy: 'best', locked: false };
    if (_courseGradeCfgCache[courseId]) return _courseGradeCfgCache[courseId];
    try {
        const snap = await db.collection('courses').doc(courseId).get();
        const d = snap.exists ? snap.data() : {};
        const cfg = { policy: d.gradingPolicy === 'latest' ? 'latest' : 'best', locked: d.gradesLocked === true };
        _courseGradeCfgCache[courseId] = cfg;
        return cfg;
    } catch (_) { return { policy: 'best', locked: false }; }
};
const getGradingPolicy = async (courseId) => (await getCourseGradeConfig(courseId)).policy;

const updateBestGrade = async (studentId, courseId, assignmentId, score, maxScore, submissionId) => {
    const { policy, locked } = await getCourseGradeConfig(courseId);
    // รายวิชาที่ปิดรับคะแนนแล้ว: ตรวจงานให้ตามปกติ แต่ไม่แตะสมุดเกรด
    if (locked) return;
    const gradeQuery = await db.collection('grades')
        .where('studentId', '==', studentId)
        .where('assignmentId', '==', assignmentId)
        .limit(1)
        .get();

    if (gradeQuery.empty) {
        await db.collection('grades').add({
            studentId,
            courseId,
            assignmentId,
            score,
            maxScore,
            submissionId,
            gradingPolicy: policy,
            gradedAt: serverTimestamp(),
        });
    } else {
        const existing = gradeQuery.docs[0];
        const shouldUpdate = policy === 'latest' || score > (existing.data().score || 0);
        if (shouldUpdate) {
            await existing.ref.update({ score, maxScore, submissionId, gradingPolicy: policy, gradedAt: serverTimestamp() });
        }
    }
};

// Status display helpers
const STATUS_LABELS = {
    accepted: { text: 'ผ่านทุก Test Case', color: 'green', icon: '✅' },
    wrong_answer: { text: 'คำตอบไม่ถูกต้อง', color: 'yellow', icon: '❌' },
    compile_error: { text: 'Compile Error', color: 'red', icon: '🔴' },
    runtime_error: { text: 'Runtime Error', color: 'orange', icon: '⚠️' },
    pending: { text: 'รอตรวจ', color: 'gray', icon: '⏳' },
};
