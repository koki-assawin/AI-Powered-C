// js/pages/student/CodingWorkspace.js
// Combined: Auto-Grader + AI Practice Lab

const CodingWorkspace = () => {
    const { userDoc } = useAuth();

    // Parse URL params: #/student/workspace?course=XXX&assignment=YYY
    const params = new URLSearchParams(window.location.hash.split('?')[1] || '');
    const courseId = params.get('course');
    const assignmentId = params.get('assignment');

    const [course, setCourse] = React.useState(null);
    const [assignments, setAssignments] = React.useState([]);
    const [currentAssignment, setCurrentAssignment] = React.useState(null);
    const [visibleTestCases, setVisibleTestCases] = React.useState([]);
    const [lessons, setLessons] = React.useState([]);

    const [selectedLanguage, setSelectedLanguage] = React.useState('c');
    const [code, setCode] = React.useState(LANGUAGES.c.defaultCode);
    const [activeTab, setActiveTab] = React.useState('workspace'); // 'workspace' | 'description'

    // Python runs in-browser (Pyodide) — start the one-time download before the first run
    React.useEffect(() => {
        if (selectedLanguage === 'python' && window.preloadPython) window.preloadPython();
    }, [selectedLanguage]);

    // Grader state
    const [submitting, setSubmitting] = React.useState(false);
    const [sampleRunning, setSampleRunning] = React.useState(false);
    const [gradeResult, setGradeResult] = React.useState(null);
    const [sampleResults, setSampleResults] = React.useState(null);
    const [cooldown, setCooldown] = React.useState(0);

    // AI state
    const [aiAnalyzing, setAiAnalyzing] = React.useState(false);
    const [aiResult, setAiResult] = React.useState(null);
    const [chatHistory, setChatHistory] = React.useState([]);
    const [chatInput, setChatInput] = React.useState('');
    const [chatLoading, setChatLoading] = React.useState(false);

    // AI Scaffolding state
    const [scaffoldHint, setScaffoldHint] = React.useState('');
    const [hintFromTeacher, setHintFromTeacher] = React.useState(false);
    const [formatNotes, setFormatNotes] = React.useState([]);   // สิ่งที่ปุ่ม Format แก้ให้ไม่ได้ (ปัญหาเชิงตรรกะ/ไวยากรณ์)
    const [formatDone, setFormatDone] = React.useState(false);
    const [hintLoading, setHintLoading] = React.useState(false);
    const [hintLevel, setHintLevel] = React.useState(0); // 0=no hint yet, 1-4=level shown
    const [restoredNote, setRestoredNote] = React.useState('');   // แจ้งเมื่อกู้โค้ดจากการส่งครั้งล่าสุด
    const [gradingPolicy, setGradingPolicy] = React.useState('best');   // เกณฑ์คิดคะแนนของรายวิชา
    const [gradesLocked, setGradesLocked] = React.useState(false);      // รายวิชาปิดรับคะแนนแล้วหรือยัง
    const selectedAssignIdRef = React.useRef(null);   // โจทย์ที่เปิดอยู่ ใช้กันการกู้โค้ดมาทับหลังเปลี่ยนข้อ
    const codeRef = React.useRef('');                 // โค้ดล่าสุดในจอ ใช้เช็คว่าผู้เรียนพิมพ์ไปแล้วหรือยัง
    const hintSourceRef = React.useRef(null);        // gradeResult the current hint was built from
    const submittedCodeRef = React.useRef('');       // code as submitted, so hint line numbers match

    // Exam Mode state
    const [examTimeLeft, setExamTimeLeft] = React.useState(null); // seconds
    const [examStarted, setExamStarted] = React.useState(false);
    const [tabSwitchCount, setTabSwitchCount] = React.useState(0);
    const [examFinished, setExamFinished] = React.useState(false);

    // Gamification state
    const [xpReward, setXpReward] = React.useState(null);   // { xp, coin, crystal, didRankUp, newTier }
    const [showXpToast, setShowXpToast] = React.useState(false);
    const [newAchievements, setNewAchievements] = React.useState([]);
    const [mindsetMessage, setMindsetMessage] = React.useState('');
    const [challengeMessage, setChallengeMessage] = React.useState('');
    const consecutiveFailRef = React.useRef(0);

    const [loading, setLoading] = React.useState(true);
    const [view, setView] = React.useState('problems'); // 'problems' | 'grade' | 'ai'

    // Editor appearance
    const [fontSize,     setFontSize]     = React.useState(14);
    const [fontFamily,   setFontFamily]   = React.useState('Consolas');
    const [editorTheme,  setEditorTheme]  = React.useState('dracula');

    // Free-run terminal state
    const [freeRunOutput,    setFreeRunOutput]    = React.useState('');
    const [freeRunning,      setFreeRunning]      = React.useState(false);
    const [frCollecting,     setFrCollecting]     = React.useState(false);
    const [frCollectedLines, setFrCollectedLines] = React.useState([]);
    const [frCurrentLine,    setFrCurrentLine]    = React.useState('');
    const [frInputCount,     setFrInputCount]     = React.useState(0);
    const [frEchoedLines,    setFrEchoedLines]    = React.useState([]);

    // Collapsible tree state
    const [collapsedUnits, setCollapsedUnits] = React.useState({});
    const [collapsedGroups, setCollapsedGroups] = React.useState({});
    const fileInputRef   = React.useRef(null);
    const frInputLineRef = React.useRef(null);

    // Process analytics (research data)
    const runCountRef = React.useRef(0);
    const [runCount, setRunCount] = React.useState(0);
    const sessionStartRef = React.useRef(Date.now());

    // Loop Tracer state (หน่วยที่ 3 ว31281 — Explain phase)
    const [traceData,       setTraceData]       = React.useState(null); // { variables, steps } | { error } | null
    const [traceIdx,        setTraceIdx]        = React.useState(0);
    const [traceLoading,    setTraceLoading]    = React.useState(false);
    const [highlightedLine, setHighlightedLine] = React.useState(null);

    const isExamMode = currentAssignment?.assignmentType === 'exam';

    React.useEffect(() => { if (courseId) loadCourse(); }, [courseId]);
    React.useEffect(() => { if (currentAssignment) loadTestCases(); }, [currentAssignment]);

    // Cooldown timer
    React.useEffect(() => {
        if (cooldown <= 0) return;
        const t = setTimeout(() => setCooldown(c => c - 1), 1000);
        return () => clearTimeout(t);
    }, [cooldown]);

    // Exam countdown timer
    React.useEffect(() => {
        if (!examStarted || examTimeLeft === null || examTimeLeft <= 0) return;
        const t = setInterval(() => {
            setExamTimeLeft(s => {
                if (s <= 1) {
                    clearInterval(t);
                    setExamFinished(true);
                    handleSubmit();
                    return 0;
                }
                return s - 1;
            });
        }, 1000);
        return () => clearInterval(t);
    }, [examStarted, examTimeLeft]);

    // Tab-switch detection (exam mode only)
    React.useEffect(() => {
        if (!isExamMode || !examStarted || examFinished) return;
        const handler = () => {
            if (!document.hidden) return;
            setTabSwitchCount(prev => {
                const n = prev + 1;
                if (n === 1) alert('⚠️ คำเตือนครั้งที่ 1: ตรวจพบการออกจากหน้าจอสอบ กรุณาอยู่ในหน้านี้');
                else if (n === 2) alert('⚠️ คำเตือนครั้งที่ 2: หากออกอีกครั้งระบบจะส่งงานโดยอัตโนมัติ');
                else if (n >= 3) { handleSubmit(); }
                return n;
            });
        };
        document.addEventListener('visibilitychange', handler);
        return () => document.removeEventListener('visibilitychange', handler);
    }, [isExamMode, examStarted, examFinished]);

    const startExam = () => {
        const minutes = currentAssignment?.examDurationMinutes || 30;
        setExamTimeLeft(minutes * 60);
        setExamStarted(true);
        setTabSwitchCount(0);
        setExamFinished(false);
    };

    const formatExamTime = (seconds) => {
        const m = Math.floor(seconds / 60).toString().padStart(2, '0');
        const s = (seconds % 60).toString().padStart(2, '0');
        return `${m}:${s}`;
    };

    const loadCourse = async () => {
        setLoading(true);
        try {
            const courseSnap = await db.collection('courses').doc(courseId).get();
            if (!courseSnap.exists) return;
            const c = { id: courseSnap.id, ...courseSnap.data() };
            setCourse(c);
            setGradingPolicy(c.gradingPolicy === 'latest' ? 'latest' : 'best');
            setGradesLocked(c.gradesLocked === true);
            setSelectedLanguage(c.language || 'c');
            setCode(localStorage.getItem(`draft_${courseId}`) || LANGUAGES[c.language || 'c'].defaultCode);

            // Load assignments: only published ones (isPublished=true)
            const assignSnap = await db.collection('assignments')
                .where('courseId', '==', courseId)
                .where('isPublished', '==', true)
                .get();
            const assigns = assignSnap.docs.map(d => ({ id: d.id, ...d.data() }));
            setAssignments(assigns);

            // Load lessons separately (needs composite index - may fail silently)
            db.collection('lessons').where('courseId', '==', courseId).orderBy('order').get()
                .then(snap => setLessons(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
                .catch(() => {
                    // Fallback: load without ordering if index not ready
                    db.collection('lessons').where('courseId', '==', courseId).get()
                        .then(snap => setLessons(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
                });

            // Auto-select assignment from URL or first one
            const target = assigns.find(a => a.id === assignmentId) || assigns[0];
            if (target) selectAssignment(target);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    // reanalyze=true: same level again, for the latest submission (after the student fixed something)
    const handleHint = async (reanalyze) => {
        if (!currentAssignment) return;
        const nextLevel = reanalyze === true ? Math.max(hintLevel, 1) : Math.min(hintLevel + 1, 4);
        setHintLevel(nextLevel);
        // APCC Studio v6: คำใบ้ที่ครูเขียน (hintLadder) ใช้เป็น "แนวทาง" ให้ AI โยงเข้ากับโค้ดของนักเรียน
        // (ยังบันทึกเป็น studio_ladder และไม่นับเป็น ai_hint เหมือนเดิม ถ้า AI ใช้ไม่ได้จะแสดงข้อความครู + คำใบ้จากระบบตรวจ)
        const teacherHint = typeof studioLadderHint === 'function'
            ? studioLadderHint(course, currentAssignment, nextLevel, reanalyze === true ? null : userDoc?.id, { raw: true }) : null;
        setHintFromTeacher(!!teacherHint);
        if (!teacherHint && typeof logUsageEvent === 'function') logUsageEvent(userDoc?.id, 'ai_hint', { courseId, assignmentId: currentAssignment.id, hintLevel: nextLevel, userType: userDoc?.role || 'student' });
        setHintLoading(true);
        // แสดงคำใบ้จากระบบตรวจ (ไม่ต้องรอ AI) ทันที แล้วค่อยแทนด้วยคำใบ้จาก AI เมื่อได้คำตอบ
        let preview = '';
        try {
            const hintCode = submittedCodeRef.current || code;
            const diag = typeof diagnoseFailure === 'function' ? diagnoseFailure(hintCode, selectedLanguage, gradeResult?.testResults || []) : null;
            if (diag && typeof buildLocalHint === 'function') preview = buildLocalHint(nextLevel, diag, { code: hintCode, language: selectedLanguage, title: currentAssignment.title });
        } catch (e) { preview = ''; }
        setScaffoldHint(preview);
        hintSourceRef.current = gradeResult;
        try {
            // Use Socratic Coach (Phase 2) if available, else fall back to legacy
            let hint;
            if (typeof getSocraticHint === 'function') {
                hint = await getSocraticHint(
                    userDoc?.id, currentAssignment.title, currentAssignment.description,
                    submittedCodeRef.current || code, selectedLanguage, nextLevel,
                    gradeResult?.testResults || [], { teacherHint }
                );
            } else {
                const failedTests = (gradeResult?.testResults || []).filter(r => !r.passed);
                hint = await getScaffoldingHint(
                    code, selectedLanguage,
                    currentAssignment.title, currentAssignment.description,
                    failedTests, nextLevel
                );
            }
            setScaffoldHint(hint);
        } catch (err) {
            if (!preview) setScaffoldHint('ขออภัย ไม่สามารถขอ AI Scaffolding (คำใบ้) ได้: ' + err.message);
        } finally {
            setHintLoading(false);
        }
    };

    // คีย์ draft ต้องมี uid กำกับ ไม่เช่นนั้นเครื่องที่ใช้ร่วมกันในห้องคอมจะเห็นโค้ดของคนก่อนหน้า
    const draftKey = (assignmentId) => `draft_${userDoc?.id || 'anon'}_${assignmentId}`;

    // localStorage ผูกกับเบราว์เซอร์และโปรไฟล์ Chrome นั้น ๆ เปลี่ยนเครื่องหรือเปลี่ยนโปรไฟล์จะไม่เห็น draft
    // แต่โค้ดที่ "กดส่ง" แล้วถูกเก็บไว้บน Firestore เสมอ จึงดึงกลับมาให้ได้
    const restoreLastSubmission = async (assign) => {
        if (!userDoc?.id || userDoc.isGuest) return;
        try {
            const snap = await db.collection('submissions')
                .where('studentId', '==', userDoc.id)
                .where('assignmentId', '==', assign.id)
                .get();
            if (snap.empty) return;
            const latest = snap.docs
                .map(d => d.data())
                .sort((a, b) => (b.submittedAt?.seconds || 0) - (a.submittedAt?.seconds || 0))[0];
            if (!latest?.code) return;
            // ใส่กลับเฉพาะเมื่อผู้เรียนยังอยู่ที่โจทย์ข้อเดิมและยังไม่ได้พิมพ์อะไรทับ
            if (selectedAssignIdRef.current !== assign.id) return;   // ผู้เรียนเปลี่ยนข้อไปแล้ว
            const starter = assign.starterCode || LANGUAGES[assign.language || selectedLanguage]?.defaultCode || '';
            if (codeRef.current !== starter) return;                // ผู้เรียนพิมพ์ไปแล้ว ไม่ทับของเขา
            if (latest.language) setSelectedLanguage(latest.language);
            setCode(latest.code);
            setRestoredNote('กู้โค้ดจากการส่งครั้งล่าสุดของคุณแล้ว');
        } catch (err) {
            console.warn('[workspace] กู้โค้ดครั้งล่าสุดไม่สำเร็จ:', err.message);
        }
    };

    const selectAssignment = (assign) => {
        setCurrentAssignment(assign);
        setGradeResult(null);
        setFormatDone(false); setFormatNotes([]);
        setSampleResults(null);
        setAiResult(null);
        setScaffoldHint('');
        setHintLevel(0);
        hintSourceRef.current = null;
        submittedCodeRef.current = '';
        setExamStarted(false);
        setExamTimeLeft(null);
        setExamFinished(false);
        setTabSwitchCount(0);
        setView('problems');
        // Reset process analytics for new assignment
        runCountRef.current = 0;
        setRunCount(0);
        sessionStartRef.current = Date.now();
        // Restore draft
        setRestoredNote('');
        selectedAssignIdRef.current = assign.id;
        const draft = localStorage.getItem(draftKey(assign.id))
            || localStorage.getItem(`draft_${assign.id}`);   // คีย์รูปแบบเก่า ใช้ต่อได้
        if (draft) {
            setCode(draft);
        } else {
            setCode(assign.starterCode || LANGUAGES[assign.language || selectedLanguage]?.defaultCode || '');
            restoreLastSubmission(assign);   // ไม่มี draft ในเครื่องนี้ → ดึงโค้ดที่เคยส่งไว้จากเซิร์ฟเวอร์
        }
    };

    const loadTestCases = async () => {
        const snap = await db.collection('testCases')
            .where('assignmentId', '==', currentAssignment.id)
            .where('isHidden', '==', false)
            .orderBy('order')
            .get();
        setVisibleTestCases(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    };

    // Save draft on code change
    React.useEffect(() => {
        codeRef.current = code;
        if (currentAssignment) {
            localStorage.setItem(draftKey(currentAssignment.id), code);
        }
    }, [code]);

    const handleRunSample = async () => {
        if (!currentAssignment) return;
        setSampleRunning(true);
        if (typeof logUsageEvent === 'function') logUsageEvent(userDoc?.id, 'sample_test', { courseId, assignmentId: currentAssignment.id, language: selectedLanguage, userType: userDoc?.role || 'student' });
        setSampleResults(null);
        setView('grade');
        // Track run count for process analytics
        runCountRef.current += 1;
        setRunCount(runCountRef.current);
        try {
            const results = await runSampleTests(code, selectedLanguage, currentAssignment.id);
            setSampleResults(results);
        } catch (err) {
            alert('เกิดข้อผิดพลาดในการรันโค้ด: ' + err.message);
        } finally {
            setSampleRunning(false);
        }
    };

    const handleSubmit = async () => {
        if (!currentAssignment || !userDoc) return;

        // รายวิชาที่ใช้เกณฑ์คะแนนครั้งล่าสุด ต้องเตือนก่อน เพราะคะแนนอาจลดลงได้
        // (ถ้าปิดรับคะแนนแล้วไม่ต้องเตือน เพราะส่งกี่ครั้งคะแนนก็ไม่เปลี่ยน)
        if (gradingPolicy === 'latest' && !gradesLocked) {
            const ok = window.confirm(
                'วิชานี้ใช้เกณฑ์ "คะแนนครั้งล่าสุด"\n\n' +
                'คะแนนของข้อนี้จะถูกแทนที่ด้วยผลการตรวจครั้งนี้ แม้จะต่ำกว่าคะแนนเดิม\n' +
                'ถ้ายังไม่มั่นใจ ให้กด "ทดสอบตัวอย่าง" ตรวจดูก่อนได้ไม่จำกัดครั้ง\n\nยืนยันส่งคำตอบ?'
            );
            if (!ok) return;
        }

        const check = canSubmit(currentAssignment.id);
        if (!check.allowed) {
            setCooldown(check.waitSeconds);
            return;
        }

        setSubmitting(true);
        setGradeResult(null);
        setView('grade');
        submittedCodeRef.current = code;
        try {
            const result = userDoc.isGuest
                ? await gradeForGuest(currentAssignment.id, code, selectedLanguage)
                : await gradeSubmission(userDoc.id, currentAssignment.id, courseId, code, selectedLanguage);
            setGradeResult(result);
            if (typeof logUsageEvent === 'function') logUsageEvent(userDoc?.id, 'submission', { courseId, assignmentId: currentAssignment.id, language: selectedLanguage, score: result?.score, userType: userDoc?.role || 'student' });

            // ── Save process analytics (non-blocking, skip for guests) ───────
            if (result.submissionId && !userDoc.isGuest) {
                db.collection('submissions').doc(result.submissionId).update({
                    runCount: runCountRef.current,
                    timeSpentSeconds: Math.round((Date.now() - sessionStartRef.current) / 1000),
                    hintLevelUsed: hintLevel,
                }).catch(() => {});
                runCountRef.current = 0;
                setRunCount(0);
                sessionStartRef.current = Date.now();
            }

            // ── Non-blocking gamification hook (skip for guests) ─────────────
            if (userDoc.isGuest) return;
            (async () => {
                try {
                    if (typeof awardXP !== 'function') return;
                    const score = result?.score ?? 0;
                    const passed = score >= 60;

                    // Track consecutive fails for Mindset Coach
                    if (!passed) {
                        consecutiveFailRef.current += 1;
                    } else {
                        consecutiveFailRef.current = 0;
                        setMindsetMessage('');
                    }

                    // ── Mindset Coach (Engage): trigger on 3+ consecutive fails ──
                    if (!passed && consecutiveFailRef.current >= 3 && typeof getMindsetCoach === 'function') {
                        getMindsetCoach(userDoc.id, currentAssignment.title, consecutiveFailRef.current)
                            .then(msg => setMindsetMessage(msg))
                            .catch(() => {});
                    }

                    let { xp, coin, crystal } = calculateSubmissionXP(score);
                    let bonusXP = 0, bonusCoin = 0, bonusCrystal = 0;
                    let isFirstSolve = false;

                    // First-solve bonus (score ≥ 60%)
                    if (passed && typeof checkIsFirstSolve === 'function') {
                        isFirstSolve = await checkIsFirstSolve(userDoc.id, currentAssignment.id);
                        if (isFirstSolve) { bonusXP = 20; bonusCoin = 5; bonusCrystal = 1; }
                    }

                    // ส่งซ้ำข้อที่เคยผ่านแล้ว ได้ XP เล็กน้อยพอเป็นกำลังใจ ไม่ใช่เต็มจำนวนทุกครั้ง
                    // (เดิมได้เต็มทุกครั้งที่กดส่ง จึงกดรัวสะสม XP ได้ไม่จำกัด)
                    if (passed && !isFirstSolve) {
                        xp = Math.min(xp, 5);
                        coin = 0;
                        crystal = 0;
                    }

                    const rankResult = await awardXP(
                        userDoc.id,
                        xp + bonusXP, coin + bonusCoin, crystal + bonusCrystal,
                        'submission_accepted',
                        currentAssignment.id,
                        { score, assignmentTitle: currentAssignment.title, firstSolve: isFirstSolve }
                    );

                    setXpReward({
                        xp: xp + bonusXP, coin: coin + bonusCoin,
                        crystal: crystal + bonusCrystal,
                        firstSolve: isFirstSolve,
                        didRankUp: rankResult?.didRankUp,
                        newTier: rankResult?.newTier,
                    });
                    setShowXpToast(true);
                    setTimeout(() => setShowXpToast(false), 6000);

                    // ── Challenge Coach (Elaborate): score ≥ 90% ──
                    if (score >= 90 && typeof getChallengeCoach === 'function') {
                        getChallengeCoach(userDoc.id, currentAssignment.title, selectedLanguage, score)
                            .then(msg => setChallengeMessage(msg))
                            .catch(() => {});
                    }

                    // ── Achievement check ──
                    if (typeof checkAndAwardAchievements === 'function') {
                        const ctx = {
                            event: 'submission',
                            score,
                            isFirstSolve,
                            hintLevel,
                            failCountBefore: consecutiveFailRef.current,
                            difficulty: currentAssignment.difficulty || 'medium',
                            timeSpentSeconds: 9999, // placeholder (Phase 4 will track)
                            unitPassRate: 0,
                            unitTotal: 0,
                        };
                        const awarded = await checkAndAwardAchievements(userDoc.id, ctx);
                        if (awarded.length > 0) setNewAchievements(awarded);
                    }

                    // ── Rank-up achievement ──
                    if (rankResult?.didRankUp && typeof checkAndAwardAchievements === 'function') {
                        checkAndAwardAchievements(userDoc.id, {
                            event: 'rankup',
                            newRank: rankResult.newTier?.level || 0,
                        }).catch(() => {});
                    }

                    // Update leaderboard asynchronously
                    if (typeof updateLeaderboard === 'function') {
                        updateLeaderboard().catch(() => {});
                    }
                } catch (gErr) {
                    console.warn('[gamification] award error (non-blocking):', gErr);
                }
            })();
            // ─────────────────────────────────────────────────────────────────
        } catch (err) {
            alert('เกิดข้อผิดพลาด: ' + err.message);
            setView('problems');
        } finally {
            setSubmitting(false);
        }
    };

    const handleAIAnalysis = async () => {
        setAiAnalyzing(true);
        setAiResult(null);
        setView('ai');
        if (typeof logUsageEvent === 'function') logUsageEvent(userDoc?.id, 'ai_analyze', { courseId, assignmentId: currentAssignment?.id, language: selectedLanguage, userType: userDoc?.role || 'student' });
        try {
            const result = await analyzeCode(code, selectedLanguage);
            setAiResult(result);
            // บันทึกคะแนนจาก AI ไว้กับการส่งครั้งล่าสุด — แยก try ของตัวเอง
            // ถ้าบันทึกไม่ได้ (เช่น สิทธิ์ไม่พอ) ต้องไม่ทำให้ผลวิเคราะห์ที่ได้มาแล้วหายไป
            if (gradeResult?.submissionId) {
                try {
                    await db.collection('submissions').doc(gradeResult.submissionId).update({
                        aiScore: Math.round(Object.values(result.metrics).reduce((a, b) => a + b, 0) / 5),
                        aiMetrics: result.metrics,
                    });
                } catch (saveErr) {
                    console.warn('[workspace] บันทึกคะแนน AI ไม่สำเร็จ:', saveErr.message);
                }
            }
        } catch (err) {
            setAiResult({ status: 'error', feedback: 'เกิดข้อผิดพลาด: ' + err.message });
        } finally {
            setAiAnalyzing(false);
        }
    };

    // Loop Tracer — detect loops in code (strip comments first)
    const hasLoops = React.useMemo(() => {
        const src = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
        return /\b(for|while|do)\s*[\s({]/.test(src);
    }, [code]);

    const goTraceStep = (n) => {
        if (!traceData?.steps?.length) return;
        const clamped = Math.max(0, Math.min(n, traceData.steps.length - 1));
        setTraceIdx(clamped);
        setHighlightedLine(traceData.steps[clamped]?.line || null);
    };

    const handleLoopTrace = async () => {
        if (!hasLoops || traceLoading) return;
        setTraceLoading(true);
        setTraceData(null);
        setTraceIdx(0);
        setHighlightedLine(null);
        setView('trace');
        if (typeof logUsageEvent === 'function') logUsageEvent(userDoc?.id, 'loop_trace', { courseId, assignmentId: currentAssignment?.id, language: selectedLanguage, userType: userDoc?.role || 'student' });
        try {
            const result = await generateLoopTrace(code, selectedLanguage, frEchoedLines.join('\n'), freeRunOutput);
            setTraceData(result);
            if (result.steps && result.steps.length > 0) {
                setHighlightedLine(result.steps[0].line || null);
            }
        } catch (e) {
            setTraceData({ error: e.message });
        }
        setTraceLoading(false);
    };

    const handleChat = async (e) => {
        e.preventDefault();
        if (!chatInput.trim()) return;
        const q = chatInput;
        setChatHistory(h => [...h, { role: 'user', text: q }]);
        setChatInput('');
        setChatLoading(true);
        if (typeof logUsageEvent === 'function') logUsageEvent(userDoc?.id, 'ai_chat', { courseId, assignmentId: currentAssignment?.id, language: selectedLanguage, userType: userDoc?.role || 'student' });
        try {
            const reply = await chatWithAI(q, selectedLanguage);
            setChatHistory(h => [...h, { role: 'bot', text: reply }]);
        } catch (err) {
            setChatHistory(h => [...h, { role: 'bot', text: 'ขออภัย: ' + err.message }]);
        } finally {
            setChatLoading(false);
        }
    };

    // Build assignment tree: sorted array of { unitName, groups: sorted array of { groupName, assignments } }
    const assignmentTree = React.useMemo(() => {
        const unitMap = {};
        assignments.forEach(a => {
            const unit  = a.unitName  || '📂 ไม่มีหน่วย';
            const group = a.groupName || '📁 ไม่มีกลุ่ม';
            if (!unitMap[unit]) unitMap[unit] = {};
            if (!unitMap[unit][group]) unitMap[unit][group] = [];
            unitMap[unit][group].push(a);
        });
        const unitNum = (name) => parseInt((name || '').match(/\d+/)?.[0] || '999');
        return Object.keys(unitMap)
            .sort((a, b) => unitNum(a) - unitNum(b))
            .map(unitName => ({
                unitName,
                groups: Object.keys(unitMap[unitName])
                    .sort((a, b) => a.localeCompare(b, 'th'))
                    .map(groupName => ({
                        groupName,
                        assignments: [...unitMap[unitName][groupName]].sort((a, b) =>
                            (a.title || '').localeCompare(b.title || '', 'th')
                        ),
                    })),
            }));
    }, [assignments]);

    const toggleUnit  = (u) => setCollapsedUnits(s => ({ ...s, [u]: !s[u] }));
    const toggleGroup = (k) => setCollapsedGroups(s => ({ ...s, [k]: !s[k] }));

    const handleFileAttach = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => setCode(ev.target.result);
        reader.readAsText(file, 'UTF-8');
        e.target.value = '';
    };


    // Detect if code reads from stdin
    const FR_INPUT_PATTERNS = {
        c:      [/\bscanf\s*\(/, /\bfgets\s*\(/, /\bgets\s*\(/, /\bgetchar\s*\(/],
        cpp:    [/\bcin\s*>>/, /\bgetline\s*\(/, /\bgetchar\s*\(/],
        python: [/\binput\s*\(/],
    };
    const frStripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    const frCodeNeedsInput = React.useMemo(() => {
        const s = frStripComments(code);
        return (FR_INPUT_PATTERNS[selectedLanguage] || []).some(p => p.test(s));
    }, [code, selectedLanguage]);
    const frCountInputCalls = () => {
        const stripped = frStripComments(code);
        const pat = {
            c:      [/\bscanf\s*\(/g, /\bfgets\s*\(/g, /\bgets\s*\(/g, /\bgetchar\s*\(/g],
            cpp:    [/\bcin\s*>>/g, /\bgetline\s*\(/g],
            python: [/\binput\s*\(/g],
        };
        return (pat[selectedLanguage] || []).reduce((n, p) => n + (stripped.match(p) || []).length, 0);
    };

    const frResetTerminal = () => {
        setFreeRunOutput(''); setFrEchoedLines([]); setFrCollectedLines([]);
        setFrCurrentLine(''); setFrCollecting(false);
    };

    const frRunWithStdin = async (stdinStr, echo) => {
        setFreeRunning(true);
        setFreeRunOutput('⏳ กำลังรันโค้ด...');
        setFrEchoedLines(echo || []);
        const t0 = Date.now();
        let data;
        const _frIsOci = (s) => (s||'').includes('OCI runtime error') || (s||'').includes('temporarily unavailable');

        // Shared runner chain (grader.js): Worker → Wandbox → Judge0 (base64)
        try { data = await runCodeRemote(code, selectedLanguage, stdinStr); } catch (_) {}

        const elapsed = Date.now() - t0;
        if (!data) {
            setFreeRunOutput('⚠️ เซิร์ฟเวอร์รันโค้ดชั่วคราวไม่ว่าง กรุณากด ↺ รันใหม่');
            setFreeRunning(false); return;
        }

        const compErr = (data.compiler_error || '').trim();
        const progOut = (data.program_output || '').trimEnd();
        const progErr = (data.program_error  || '').trim();

        if (_frIsOci(compErr) || _frIsOci(progOut) || _frIsOci(progErr)) {
            setFreeRunOutput('⚠️ เซิร์ฟเวอร์รันโค้ดชั่วคราวไม่ว่าง กรุณากด ↺ รันใหม่');
        } else if (compErr) {
            setFreeRunOutput(`❌ Compile Error:\n${compErr}`);
        } else {
            setFreeRunOutput((progOut || '(ไม่มี output)') + (progErr ? `\n⚠️ stderr:\n${progErr}` : '') + `\n\n── เวลา ${elapsed} ms ──`);
        }
        setFreeRunning(false);
    };

    const frSubmitLine = () => {
        const line = frCurrentLine;
        const newLines = [...frCollectedLines, line];
        setFrCollectedLines(newLines);
        setFrCurrentLine('');
        if (frInputCount > 0 && newLines.length >= frInputCount) {
            setFrCollecting(false);
            frRunWithStdin(newLines.join('\n'), newLines);
        } else {
            setTimeout(() => frInputLineRef.current && frInputLineRef.current.focus(), 10);
        }
    };

    const handleFreeRun = () => {
        if (freeRunning || frCollecting) return;
        if (typeof logUsageEvent === 'function') logUsageEvent(userDoc?.id, 'code_run', { courseId, assignmentId: currentAssignment?.id, language: selectedLanguage, userType: userDoc?.role || 'student' });
        frResetTerminal();
        setView('run');
        if (frCodeNeedsInput) {
            const n = frCountInputCalls();
            setFrInputCount(n);
            setFrCollecting(true);
            setTimeout(() => frInputLineRef.current && frInputLineRef.current.focus(), 60);
        } else {
            frRunWithStdin('', []);
        }
    };

    if (loading) return (
        <div className="min-h-screen bg-gray-50">
            <Navbar />
            <div className="max-w-7xl mx-auto px-4 py-8"><Spinner text="กำลังโหลดรายวิชา..." /></div>
        </div>
    );

    // Exam start gate: if exam mode and not started yet
    if (isExamMode && !examStarted && currentAssignment) {
        return (
            <div className="min-h-screen" style={{ background: '#fdf2f8', fontFamily: "'Prompt',sans-serif" }}>
                <Navbar title="AI-Powered Coding Coach (APCC)" subtitle="โหมดสอบ" />
                <div style={{ maxWidth: '480px', margin: '80px auto', padding: '0 16px' }}>
                    <div className="k-card p-10 text-center">
                        <div style={{ fontSize: '64px', marginBottom: '16px' }}>🏆</div>
                        <h2 style={{ fontSize: '22px', fontWeight: 700, color: '#be185d', marginBottom: '8px' }}>
                            โหมดสอบ — {currentAssignment.title}
                        </h2>
                        <p style={{ color: '#9d174d', marginBottom: '24px' }}>
                            ⏱ เวลาสอบ {currentAssignment.examDurationMinutes || 30} นาที
                        </p>
                        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '16px', marginBottom: '24px', textAlign: 'left' }}>
                            <p style={{ fontWeight: 600, color: '#dc2626', marginBottom: '8px' }}>📋 กฎการสอบ:</p>
                            <ul style={{ fontSize: '13px', color: '#6b7280', lineHeight: '2', paddingLeft: '16px' }}>
                                <li>ห้ามสลับหน้าต่างหรือแท็บ (ตรวจจับอัตโนมัติ)</li>
                                <li>สลับหน้าจอ 2 ครั้งแรก = คำเตือน / ครั้งที่ 3 = ส่งงานอัตโนมัติ</li>
                                <li>ปิดระบบ AI ช่วยเหลือชั่วคราว</li>
                                <li>เมื่อหมดเวลาระบบจะส่งงานโดยอัตโนมัติ</li>
                            </ul>
                        </div>
                        <button onClick={startExam} className="k-btn-pink" style={{ width: '100%', padding: '14px', fontSize: '16px' }}>
                            🚀 เริ่มสอบ
                        </button>
                        <a href={`#/student/courses`} style={{ display: 'block', marginTop: '12px', fontSize: '13px', color: '#f472b6', textDecoration: 'none' }}>
                            ← กลับ ไม่สอบตอนนี้
                        </a>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="h-screen bg-gray-50 flex flex-col overflow-hidden">
            <Navbar title="AI-Powered Coding Coach (APCC)"
                subtitle={course?.title
                    ? `${course.title}${course.grade ? ` ${course.grade}` : ''}${course.room ? `/ห้อง ${course.room}` : ''} · ${LANGUAGES[selectedLanguage]?.name}`
                    : LANGUAGES[selectedLanguage]?.name}
            />

            {/* XP Reward Toast */}
            {showXpToast && xpReward && (
                <div style={{
                    position: 'fixed', top: 80, right: 20, zIndex: 9999,
                    background: xpReward.didRankUp
                        ? `linear-gradient(135deg, ${xpReward.newTier?.color || '#818cf8'}, #1e293b)`
                        : 'linear-gradient(135deg, #1e293b, #0f172a)',
                    border: `1.5px solid ${xpReward.newTier?.color || '#60a5fa'}`,
                    borderRadius: 16, padding: '14px 20px',
                    color: '#f1f5f9', fontFamily: "'Prompt',sans-serif",
                    boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
                    minWidth: 220, maxWidth: 300,
                    animation: 'slideIn 0.3s ease',
                }}>
                    <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>
                        {xpReward.didRankUp
                            ? `🎉 เลื่อนระดับ! ${xpReward.newTier?.icon} ${xpReward.newTier?.name}`
                            : '✨ ได้รับ XP!'}
                    </div>
                    <div style={{ display: 'flex', gap: 12, fontSize: 13 }}>
                        <span style={{ color: '#60a5fa' }}>+{xpReward.xp} XP</span>
                        {xpReward.coin > 0 && <span style={{ color: '#fbbf24' }}>+{xpReward.coin} 🪙</span>}
                        {xpReward.crystal > 0 && <span style={{ color: '#67e8f9' }}>+{xpReward.crystal} 💎</span>}
                    </div>
                    {xpReward.firstSolve && (
                        <div style={{ marginTop: 4, fontSize: 12, color: '#a78bfa' }}>
                            🌟 โบนัสแก้โจทย์ครั้งแรก!
                        </div>
                    )}
                </div>
            )}

            {/* Achievement Toast (stacked below XP toast) */}
            {newAchievements.length > 0 && (
                <div style={{
                    position: 'fixed', top: showXpToast ? 210 : 80, right: 20, zIndex: 9998,
                    display: 'flex', flexDirection: 'column', gap: 8,
                }}>
                    {newAchievements.slice(0, 3).map(ach => (
                        <div key={ach.id} style={{
                            background: `linear-gradient(135deg, ${(typeof RARITY_COLOR !== 'undefined' ? RARITY_COLOR[ach.rarity] : '#60a5fa') || '#60a5fa'}33, #1e293b)`,
                            border: `1.5px solid ${(typeof RARITY_COLOR !== 'undefined' ? RARITY_COLOR[ach.rarity] : '#60a5fa') || '#60a5fa'}`,
                            borderRadius: 14, padding: '12px 16px',
                            color: '#f1f5f9', fontFamily: "'Prompt',sans-serif",
                            boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
                            minWidth: 200, maxWidth: 280,
                        }}>
                            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>
                                {ach.icon} Badge ใหม่!
                            </div>
                            <div style={{ fontWeight: 600 }}>{ach.nameTh}</div>
                            <div style={{ fontSize: 11, color: '#94a3b8' }}>{ach.desc}</div>
                            {ach.xpReward > 0 && (
                                <div style={{ fontSize: 12, color: '#60a5fa', marginTop: 4 }}>+{ach.xpReward} XP</div>
                            )}
                        </div>
                    ))}
                    <button onClick={() => setNewAchievements([])}
                        style={{ fontSize: 11, color: '#64748b', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'right' }}>
                        ปิด ✕
                    </button>
                </div>
            )}

            {/* Mindset Coach Message (Engage — shown below grade result) */}
            {mindsetMessage && (
                <div style={{
                    position: 'fixed', bottom: 24, right: 20, zIndex: 9997,
                    background: 'linear-gradient(135deg, #1e293b, #0f172a)',
                    border: '1.5px solid #f97316',
                    borderRadius: 16, padding: '14px 18px',
                    color: '#f1f5f9', fontFamily: "'Prompt',sans-serif",
                    boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
                    maxWidth: 320,
                }}>
                    <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6, color: '#f97316' }}>
                        🧡 AI Coach พูดว่า...
                    </div>
                    <p style={{ fontSize: 13, lineHeight: 1.6, margin: 0 }}>{mindsetMessage}</p>
                    <button onClick={() => setMindsetMessage('')}
                        style={{ marginTop: 8, fontSize: 11, color: '#64748b', background: 'none', border: 'none', cursor: 'pointer' }}>
                        ขอบคุณ ✕
                    </button>
                </div>
            )}

            {/* Challenge Coach Message (Elaborate — shown for high scores) */}
            {challengeMessage && (
                <div style={{
                    position: 'fixed', bottom: 24, left: 20, zIndex: 9997,
                    background: 'linear-gradient(135deg, #1e293b, #0f172a)',
                    border: '1.5px solid #a78bfa',
                    borderRadius: 16, padding: '14px 18px',
                    color: '#f1f5f9', fontFamily: "'Prompt',sans-serif",
                    boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
                    maxWidth: 320,
                }}>
                    <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6, color: '#a78bfa' }}>
                        🚀 Challenge Coach
                    </div>
                    <p style={{ fontSize: 13, lineHeight: 1.6, margin: 0 }}>{challengeMessage}</p>
                    <button onClick={() => setChallengeMessage('')}
                        style={{ marginTop: 8, fontSize: 11, color: '#64748b', background: 'none', border: 'none', cursor: 'pointer' }}>
                        รับทราบ ✕
                    </button>
                </div>
            )}

            {/* Exam Mode Banner */}
            {isExamMode && examStarted && (
                <div style={{
                    background: examTimeLeft < 300 ? 'linear-gradient(90deg,#dc2626,#ef4444)' : 'linear-gradient(90deg,#9d174d,#ec4899)',
                    color: 'white', padding: '10px 20px', display: 'flex', alignItems: 'center',
                    justifyContent: 'space-between', fontFamily: "'Prompt',sans-serif",
                    animation: examTimeLeft < 60 ? 'lms-spin 1s' : 'none',
                }}>
                    <span style={{ fontWeight: 600 }}>🏆 โหมดสอบ — {currentAssignment?.title}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                        {tabSwitchCount > 0 && (
                            <span style={{ background: 'rgba(255,255,255,.2)', borderRadius: '8px', padding: '4px 10px', fontSize: '12px' }}>
                                ⚠️ สลับหน้าจอ {tabSwitchCount}/3 ครั้ง
                            </span>
                        )}
                        <div style={{
                            background: 'rgba(255,255,255,.15)', borderRadius: '10px', padding: '6px 16px',
                            fontWeight: 700, fontSize: '18px', fontFamily: 'monospace',
                            border: examTimeLeft < 300 ? '2px solid white' : 'none',
                        }}>
                            ⏱ {examTimeLeft !== null ? formatExamTime(examTimeLeft) : '--:--'}
                        </div>
                    </div>
                </div>
            )}

            <div className="flex flex-1 overflow-hidden">
                {/* Left Sidebar - Collapsible assignment tree */}
                <aside className="w-72 bg-white border-r overflow-y-auto hidden lg:flex flex-col" style={{ borderColor: '#E0E0E0' }}>
                    {/* Guest demo banner */}
                    {userDoc?.isGuest && (
                        <div style={{ background: 'linear-gradient(135deg, #d97706, #b45309)', color: '#fff', padding: '10px 12px' }}>
                            <div style={{ fontSize: 12, fontWeight: 700 }}>🎭 โหมดทดลองใช้งาน</div>
                            <div style={{ fontSize: 10, color: '#fef3c7', marginTop: 2 }}>ผลลัพธ์ไม่ถูกบันทึก · XP ไม่นับ</div>
                            <a href="#/login" style={{ display: 'inline-block', marginTop: 6, fontSize: 10, color: '#fef3c7', textDecoration: 'underline' }}>
                                สมัครสมาชิกเพื่อบันทึกผล →
                            </a>
                        </div>
                    )}
                    {/* Course + Assignment info banner */}
                    {course && (
                        <div style={{
                            background: 'linear-gradient(135deg, #be185d, #9d174d)',
                            color: '#fff', padding: '10px 12px',
                        }}>
                            <div style={{ fontSize: 12, fontWeight: 700, lineHeight: 1.4, marginBottom: 2 }}>
                                🏫 {course.title}
                            </div>
                            <div style={{ fontSize: 10, color: '#fce7f3', lineHeight: 1.5, marginBottom: currentAssignment ? 6 : 0 }}>
                                {[
                                    course.grade ? `${course.grade}` : null,
                                    course.room  ? `ห้อง ${course.room}` : null,
                                    course.semester ? `เทอม ${course.semester}${course.academicYear ? `/${course.academicYear}` : ''}` : null,
                                ].filter(Boolean).join(' · ') || 'รายวิชา'}
                            </div>
                            {currentAssignment && (
                                <div style={{
                                    background: 'rgba(255,255,255,0.15)',
                                    borderRadius: 8, padding: '5px 8px',
                                    fontSize: 11, lineHeight: 1.4,
                                }}>
                                    <div style={{ fontSize: 9, color: '#fce7f3', marginBottom: 1 }}>📝 โจทย์ที่กำลังทำ</div>
                                    <div style={{ fontWeight: 700, color: '#fff' }}>{currentAssignment.title}</div>
                                    {currentAssignment.unitName && (
                                        <div style={{ fontSize: 9, color: '#fbcfe8', marginTop: 1 }}>{currentAssignment.unitName}</div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                    <div className="px-3 py-3 border-b flex items-center justify-between" style={{ borderColor: '#F5F5F5' }}>
                        <span className="text-xs font-bold uppercase tracking-wide" style={{ color: '#AD1457' }}>📂 โจทย์</span>
                        <button onClick={() => loadCourse()} title="รีโหลด"
                            className="text-gray-400 hover:text-pink-500 text-xs px-2 py-1 rounded hover:bg-pink-50 transition-colors">
                            🔄
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto py-2">
                        {assignments.length === 0 ? (
                            <div className="text-center py-8 px-4">
                                <p className="text-gray-400 text-sm">ยังไม่มีโจทย์</p>
                            </div>
                        ) : (
                            assignmentTree.map(({ unitName, groups }) => {
                                const unitCollapsed = collapsedUnits[unitName];
                                return (
                                    <div key={unitName} className="mb-1">
                                        {/* Unit row */}
                                        <button
                                            onClick={() => toggleUnit(unitName)}
                                            className="w-full flex items-center px-3 py-2 text-xs font-bold text-left transition-colors hover:bg-pink-50"
                                            style={{ color: '#AD1457' }}
                                        >
                                            <span className="mr-1.5 text-xs" style={{ minWidth: '12px' }}>
                                                {unitCollapsed ? '▶' : '▼'}
                                            </span>
                                            <span className="truncate">{unitName}</span>
                                        </button>

                                        {!unitCollapsed && groups.map(({ groupName, assignments: groupAssigns }) => {
                                            const groupKey = `${unitName}::${groupName}`;
                                            const groupCollapsed = collapsedGroups[groupKey];
                                            return (
                                                <div key={groupKey}>
                                                    {/* Group row */}
                                                    <button
                                                        onClick={() => toggleGroup(groupKey)}
                                                        className="w-full flex items-center pl-6 pr-3 py-1.5 text-xs text-left transition-colors hover:bg-gray-50"
                                                        style={{ color: '#6B7280' }}
                                                    >
                                                        <span className="mr-1.5" style={{ minWidth: '12px' }}>
                                                            {groupCollapsed ? '▶' : '▼'}
                                                        </span>
                                                        <span className="truncate">{groupName}</span>
                                                    </button>

                                                    {!groupCollapsed && groupAssigns.map(a => (
                                                        <button
                                                            key={a.id}
                                                            title={a.topicName ? `${a.title}\n${a.topicName}` : a.title}
                                                            onClick={() => selectAssignment(a)}
                                                            className={`w-full text-left pl-10 pr-3 py-2 text-sm transition-colors
                                                                ${currentAssignment?.id === a.id
                                                                    ? 'font-semibold border-r-2'
                                                                    : 'text-gray-600 hover:bg-gray-50'}`}
                                                            style={currentAssignment?.id === a.id
                                                                ? { color: '#C2185B', borderColor: '#EC407A', background: '#FFF5F7' }
                                                                : {}}
                                                        >
                                                            <div className="flex items-start gap-1.5">
                                                                <span className="mt-0.5 text-xs shrink-0" style={{ color: '#F48FB1' }}>
                                                                    {a.assignmentType === 'exam' ? '🏆' : '📝'}
                                                                </span>
                                                                <div className="min-w-0">
                                                                    {/* ชื่อโจทย์มาก่อน (สูงสุด 2 บรรทัด) เพื่อให้แยกแยะโจทย์ได้ง่าย */}
                                                                    <div className="text-xs leading-snug font-medium break-words"
                                                                        style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                                                                        {a.title}
                                                                    </div>
                                                                    {a.topicName && (
                                                                        <div className="truncate mt-0.5" style={{ color: '#9CA3AF', fontSize: '10px' }}>
                                                                            {a.topicName}
                                                                        </div>
                                                                    )}
                                                                    <div className="text-xs mt-0.5" style={{ color: '#9CA3AF' }}>
                                                                        {a.difficulty}{a.timeLimit ? ` • ${a.timeLimit/1000}s` : ''}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </button>
                                                    ))}
                                                </div>
                                            );
                                        })}
                                    </div>
                                );
                            })
                        )}
                    </div>
                </aside>

                {/* Main area */}
                <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
                    {/* Code Editor Panel */}
                    <div className="flex-1 flex flex-col p-4 min-w-0 min-h-0 overflow-hidden">
                        {/* Toolbar row 1: Language + actions */}
                        <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                                {Object.keys(LANGUAGES).map(lang => (
                                    <button key={lang}
                                        onClick={() => setSelectedLanguage(lang)}
                                        className="px-3 py-1.5 rounded-lg text-sm font-medium transition-all"
                                        style={selectedLanguage === lang
                                            ? { background: '#EC407A', color: '#fff' }
                                            : { background: '#F3F4F6', color: '#374151' }}
                                    >{LANGUAGES[lang].icon} {LANGUAGES[lang].name}</button>
                                ))}
                                <button onClick={() => {
                                        if (typeof formatCodeDetailed !== 'function') { setCode(formatCCode(code, selectedLanguage)); return; }
                                        const r = formatCodeDetailed(code, selectedLanguage);
                                        setCode(r.code);
                                        setFormatNotes(isExamMode ? [] : r.notes);
                                        setFormatDone(true);
                                    }}
                                    title="จัดย่อหน้าและเว้นวรรคให้อ่านง่าย (Shift+Alt+F) — ไม่เปลี่ยนการทำงานของโค้ด"
                                    className="px-3 py-1.5 bg-gray-100 text-gray-600 rounded-lg text-sm hover:bg-gray-200 transition-colors"
                                    style={{ border: '1px solid #E0E0E0' }}>✨ Format</button>
                                <label className="px-3 py-1.5 bg-gray-100 text-gray-600 rounded-lg text-sm hover:bg-gray-200 cursor-pointer transition-colors"
                                    style={{ border: '1px solid #E0E0E0' }}>
                                    📎 แนบไฟล์
                                    <input ref={fileInputRef} type="file" accept=".c,.cpp,.py,.java,.txt" onChange={handleFileAttach} className="hidden" />
                                </label>
                            </div>
                            <div className="flex items-center gap-2">
                                {!isExamMode && (
                                    <button onClick={handleFreeRun} disabled={freeRunning || frCollecting}
                                        className="px-4 py-1.5 text-white rounded-lg text-sm disabled:opacity-50 flex items-center gap-1"
                                        style={{ background: frCollecting ? '#78716c' : '#1E7E34' }}>
                                        {freeRunning ? <SpinIcon className="w-4 h-4" /> : frCollecting ? '⌨️' : '▶'} {frCollecting ? 'รอรับค่า...' : 'รัน'}
                                    </button>
                                )}
                                {!isExamMode && (
                                    <button onClick={handleRunSample} disabled={sampleRunning || !currentAssignment}
                                        className="px-4 py-1.5 text-white rounded-lg text-sm disabled:opacity-50 flex items-center gap-1"
                                        style={{ background: '#455A64' }}>
                                        {sampleRunning ? <SpinIcon className="w-4 h-4" /> : '▶'}{sampleRunning ? 'รัน...' : 'ทดสอบตัวอย่าง'}
                                    </button>
                                )}
                                <button onClick={handleSubmit}
                                    disabled={submitting || cooldown > 0 || !currentAssignment || examFinished}
                                    className="k-btn-pink px-4 py-1.5 text-sm disabled:opacity-50 flex items-center gap-1">
                                    {submitting ? <SpinIcon className="w-4 h-4" /> : '✓'}
                                    {examFinished ? 'ส่งแล้ว' : cooldown > 0 ? `รอ ${cooldown}s` : submitting ? 'กำลังตรวจ...' : 'Submit'}
                                </button>
                                {!isExamMode && (
                                    <button onClick={handleAIAnalysis} disabled={aiAnalyzing}
                                        className="px-4 py-1.5 text-white rounded-lg text-sm disabled:opacity-50 flex items-center gap-1"
                                        style={{ background: '#7B1FA2' }}>
                                        {aiAnalyzing ? <SpinIcon className="w-4 h-4" /> : '🤖'}{aiAnalyzing ? 'วิเคราะห์...' : 'AI วิเคราะห์'}
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Toolbar row 2: Editor settings */}
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                            {/* Font family */}
                            <select value={fontFamily} onChange={e => setFontFamily(e.target.value)}
                                className="text-xs px-2 py-1 rounded border bg-white text-gray-600"
                                style={{ border: '1px solid #E0E0E0', fontFamily: fontFamily }}>
                                {[
                                    { value: 'Consolas',       label: 'Consolas' },
                                    { value: 'JetBrains Mono', label: 'JetBrains Mono' },
                                    { value: 'Fira Code',      label: 'Fira Code' },
                                    { value: 'Source Code Pro',label: 'Source Code Pro' },
                                    { value: 'IBM Plex Mono',  label: 'IBM Plex Mono' },
                                    { value: 'Courier New',    label: 'Courier New' },
                                ].map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
                            </select>
                            {/* Font size */}
                            <button onClick={() => setFontSize(s => Math.max(10, s - 1))}
                                className="px-2 py-1 bg-gray-100 text-gray-600 rounded text-xs hover:bg-gray-200 border"
                                style={{ border: '1px solid #E0E0E0' }}>A-</button>
                            <span className="text-xs text-gray-500 w-7 text-center">{fontSize}</span>
                            <button onClick={() => setFontSize(s => Math.min(28, s + 1))}
                                className="px-2 py-1 bg-gray-100 text-gray-600 rounded text-xs hover:bg-gray-200 border"
                                style={{ border: '1px solid #E0E0E0' }}>A+</button>
                            {/* Theme */}
                            <select value={editorTheme} onChange={e => setEditorTheme(e.target.value)}
                                className="text-xs px-2 py-1 rounded border bg-white text-gray-600"
                                style={{ border: '1px solid #E0E0E0' }}>
                                {[
                                    ['dracula','🟣 Dracula'],['monokai','🟢 Monokai'],['one-dark','🔵 One Dark'],
                                    ['material-darker','⚫ Material'],['nord','🧊 Nord'],['ayu-dark','🌙 Ayu Dark'],
                                    ['eclipse','☀️ Eclipse (สว่าง)'],['default','📄 Default (สว่าง)'],
                                ].map(([v,l]) => <option key={v} value={v}>{l}</option>)}
                            </select>
                            {gradesLocked && (
                                <span className="text-xs px-2 py-1 rounded"
                                    title="ครูปิดรับคะแนนของรายวิชานี้แล้ว ส่งงานได้เพื่อฝึกฝน คะแนนจะไม่เปลี่ยน"
                                    style={{ background: '#FEF3C7', color: '#92400E', border: '1px solid #FCD34D' }}>
                                    🔒 ปิดรับคะแนนแล้ว — ส่งได้เพื่อฝึก คะแนนไม่เปลี่ยน
                                </span>
                            )}
                            {!gradesLocked && (
                            <span className="text-xs px-2 py-1 rounded"
                                title={gradingPolicy === 'latest'
                                    ? 'คะแนนของข้อนี้จะยึดผลการตรวจครั้งล่าสุด'
                                    : 'ระบบจะเก็บคะแนนครั้งที่ดีที่สุดให้'}
                                style={gradingPolicy === 'latest'
                                    ? { background: '#FFF7ED', color: '#C2410C', border: '1px solid #FDBA74' }
                                    : { background: '#F0FDF4', color: '#15803D', border: '1px solid #86EFAC' }}>
                                {gradingPolicy === 'latest' ? '📌 คิดคะแนนครั้งล่าสุด' : '🏆 คิดคะแนนครั้งที่ดีที่สุด'}
                            </span>
                            )}
                            {restoredNote && (
                                <span className="text-xs px-2 py-1 rounded"
                                    style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #6ee7b7' }}>
                                    ☁️ {restoredNote}
                                </span>
                            )}
                            {formatDone && (
                                <div className="text-xs px-2 py-1 rounded w-full"
                                    style={formatNotes.length
                                        ? { background: '#fffbeb', color: '#92400e', border: '1px solid #fcd34d' }
                                        : { background: '#ecfdf5', color: '#047857', border: '1px solid #6ee7b7' }}>
                                    <div className="flex items-center justify-between gap-2">
                                        <span>✨ จัดรูปแบบโค้ดแล้ว{formatNotes.length ? ` · พบ ${formatNotes.length} จุดที่ Format แก้ให้ไม่ได้ ต้องตรวจเอง:` : ' ไม่พบปัญหาที่ตรวจได้จากรูปแบบโค้ด'}</span>
                                        <button onClick={() => { setFormatDone(false); setFormatNotes([]); }}
                                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}>✕</button>
                                    </div>
                                    {formatNotes.slice(0, 5).map((n, i) => <div key={i} style={{ marginTop: 2 }}>⚠️ {n.text}</div>)}
                                </div>
                            )}
                            {/* Reset code to starter */}
                            {!isExamMode && (
                                <button
                                    onClick={() => {
                                        const starter = currentAssignment?.starterCode || LANGUAGES[selectedLanguage]?.defaultCode || '';
                                        if (starter && window.confirm('รีเซ็ตโค้ดกลับเป็นโค้ดตั้งต้น?\n(Draft ที่บันทึกไว้จะถูกลบ)')) {
                                            setCode(starter);
                                            if (currentAssignment) {
                                                localStorage.removeItem(draftKey(currentAssignment.id));
                                                localStorage.removeItem(`draft_${currentAssignment.id}`);
                                                setRestoredNote('');
                                            }
                                        }
                                    }}
                                    className="text-xs px-2 py-1 rounded border hover:bg-red-50"
                                    style={{ border: '1px solid #fca5a5', color: '#ef4444', background: 'white' }}
                                    title="รีเซ็ตโค้ดกลับเป็นโค้ดตั้งต้น">
                                    🔄 รีเซ็ต
                                </button>
                            )}
                            {!isExamMode && frCodeNeedsInput && (
                                <span className="text-xs px-2 py-1 rounded"
                                    style={{ background: '#FFF5F7', color: '#C2185B', border: '1px solid #fce7f3' }}>
                                    ⌨️ โค้ดนี้รับค่า — กด ▶ รัน เพื่อป้อน Input
                                </span>
                            )}
                        </div>

                        <div className="flex-1 min-h-0 overflow-hidden">
                            {typeof studioUsesParsons === 'function' && studioUsesParsons(course, currentAssignment) ? (   /* APCC Studio v6 */
                                <StudioPage name="ParsonsPlayer" key={currentAssignment.id} assignment={currentAssignment}
                                    userId={userDoc?.id} courseId={courseId} onCode={setCode} />
                            ) : (
                            <CodeEditor
                                value={code}
                                onChange={setCode}
                                language={selectedLanguage}
                                placeholder={`// เขียนโค้ด ${LANGUAGES[selectedLanguage].name} ที่นี่...`}
                                minHeight="100%"
                                fontSize={fontSize}
                                theme={editorTheme}
                                fontFamily={fontFamily}
                                highlightLine={view === 'trace' ? highlightedLine : null}
                            />
                            )}
                        </div>

                    </div>

                    {/* Right Panel */}
                    <div className="w-full lg:w-96 border-l border-gray-200 bg-white flex flex-col min-h-0">
                        {/* Tab bar */}
                        <div className="flex border-b border-gray-200">
                            {[
                                { key: 'problems', label: '📋 โจทย์' },
                                { key: 'grade', label: '✅ ผลตรวจ' },
                                ...(!isExamMode ? [
                                    { key: 'run',  label: '▶ รัน' },
                                    { key: 'ai',   label: '🤖 AI Lab' },
                                    { key: 'chat', label: '💬 แชท' },
                                    ...(traceData ? [{ key: 'trace', label: '🔍 Trace' }] : []),
                                ] : []),
                            ].map(t => (
                                <button
                                    key={t.key}
                                    onClick={() => setView(t.key)}
                                    className={`flex-1 py-3 text-xs font-medium transition-colors`}
                                    style={view === t.key
                                        ? { borderBottom: '2px solid #EC407A', color: '#C2185B' }
                                        : { color: '#6B7280' }}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>

                        <div className="p-4 flex-1 overflow-y-auto">
                            {/* Problem Description */}
                            {view === 'problems' && currentAssignment && (
                                <div>
                                    <div className="flex items-center justify-between mb-3">
                                        <h3 className="font-bold text-gray-800 text-lg">{currentAssignment.title}</h3>
                                        <span className={`text-xs px-2 py-1 rounded-full font-medium
                                            ${currentAssignment.difficulty === 'ง่าย' ? 'bg-green-100 text-green-700' :
                                              currentAssignment.difficulty === 'ปานกลาง' ? 'bg-yellow-100 text-yellow-700' :
                                              'bg-red-100 text-red-700'}`}>
                                            {currentAssignment.difficulty}
                                        </span>
                                    </div>
                                    <div className="flex space-x-3 text-xs text-gray-500 mb-4">
                                        {currentAssignment.timeLimit && (
                                            <span>⏱ Time: {currentAssignment.timeLimit / 1000}s</span>
                                        )}
                                        {currentAssignment.memoryLimit && (
                                            <span>💾 Memory: {currentAssignment.memoryLimit}MB</span>
                                        )}
                                    </div>
                                    <p className="text-gray-700 whitespace-pre-line mb-6">{currentAssignment.description}</p>

                                    {visibleTestCases.length > 0 && (
                                        <div>
                                            <h4 className="font-bold text-gray-700 mb-3">ตัวอย่าง Test Cases (Public)</h4>
                                            {visibleTestCases.map((tc, i) => (
                                                <div key={tc.id} className="bg-gray-50 rounded-lg p-3 mb-3 border border-gray-100">
                                                    <p className="text-xs font-medium text-gray-600 mb-2">Test {i + 1}</p>
                                                    <div className="grid grid-cols-2 gap-2">
                                                        <div>
                                                            <p className="text-xs text-gray-500 mb-1">Input:</p>
                                                            <pre className="bg-gray-800 text-green-300 p-2 rounded text-xs font-mono overflow-x-auto">
                                                                {tc.input || '(ไม่มี input)'}
                                                            </pre>
                                                        </div>
                                                        <div>
                                                            <p className="text-xs text-gray-500 mb-1">Expected:</p>
                                                            <pre className="bg-gray-800 text-blue-300 p-2 rounded text-xs font-mono overflow-x-auto">
                                                                {tc.expectedOutput || tc.expected || '(ไม่มี)'}
                                                            </pre>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {selectedLanguage === 'java' && (
                                        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mt-4 text-xs text-yellow-800">
                                            ⚠️ Java: ต้องใช้ชื่อ class ว่า <code className="font-mono">Main</code> เท่านั้น
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Free Run Terminal */}
                            {view === 'run' && (
                                <div>
                                    <div className="flex items-center justify-between mb-2">
                                        <h4 className="text-sm font-semibold text-gray-700">
                                            ▶ Terminal
                                            {frCollecting && <span className="ml-2 text-xs font-normal" style={{ color: '#fbbf24' }}>⌨️ รอรับค่า...</span>}
                                        </h4>
                                        {!frCollecting && (
                                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                                {hasLoops && freeRunOutput && !freeRunning && (
                                                    <button onClick={handleLoopTrace} disabled={traceLoading}
                                                        className="px-3 py-1.5 text-white rounded-lg text-xs disabled:opacity-50 flex items-center gap-1"
                                                        style={{ background: '#B45309' }}>
                                                        {traceLoading ? <SpinIcon className="w-3 h-3" /> : '🔍'} {traceLoading ? 'กำลัง Trace...' : 'Trace Loop'}
                                                    </button>
                                                )}
                                                <button onClick={handleFreeRun} disabled={freeRunning}
                                                    className="px-3 py-1.5 text-white rounded-lg text-xs disabled:opacity-50 flex items-center gap-1"
                                                    style={{ background: '#1E7E34' }}>
                                                    {freeRunning ? <SpinIcon className="w-3 h-3" /> : '▶'} รันอีกครั้ง
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                    <div className="rounded-lg overflow-hidden" style={{
                                        background: '#1e1e2e',
                                        border: frCollecting ? '1px solid #fbbf2466' : freeRunOutput ? (freeRunOutput.startsWith('❌') ? '1px solid #f8717166' : '1px solid #34d39966') : '1px solid #45475a',
                                        minHeight: '220px', display: 'flex', flexDirection: 'column',
                                    }}>
                                        {/* Terminal header */}
                                        <div style={{ padding: '6px 12px', borderBottom: '1px solid #181825', display: 'flex', alignItems: 'center', gap: 6 }}>
                                            <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#ef4444', display: 'inline-block' }} />
                                            <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#f59e0b', display: 'inline-block' }} />
                                            <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#22c55e', display: 'inline-block' }} />
                                            <span style={{ marginLeft: 6, fontSize: 11, color: '#6c7086', fontFamily: 'monospace' }}>terminal</span>
                                        </div>
                                        {/* Terminal body */}
                                        <div style={{ flex: 1, padding: '10px 14px', fontFamily: 'Consolas, monospace', fontSize: 13, overflowY: 'auto' }}>
                                            {/* Collecting: interactive input */}
                                            {frCollecting && (
                                                <>
                                                    <div style={{ color: '#475569', marginBottom: 4 }}><span style={{ color: '#34d399' }}>$ </span>./{selectedLanguage === 'java' ? 'Main.java' : selectedLanguage === 'python' ? 'main.py' : selectedLanguage === 'cpp' ? 'main.cpp' : 'main.c'}</div>
                                                    {frCollectedLines.map((l, i) => <div key={i} style={{ color: '#e2e8f0' }}>{l}</div>)}
                                                    <div style={{ display: 'flex', alignItems: 'center' }}>
                                                        <input ref={frInputLineRef} type="text" value={frCurrentLine}
                                                            onChange={e => setFrCurrentLine(e.target.value)}
                                                            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); frSubmitLine(); } }}
                                                            autoComplete="off" spellCheck="false"
                                                            style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', color: '#e2e8f0', fontFamily: 'Consolas, monospace', fontSize: 13, padding: 0, caretColor: '#34d399' }} />
                                                        <span style={{ width: 8, height: '1.1em', background: '#34d399', display: 'inline-block', animation: 'termBlink 1s step-start infinite' }} />
                                                    </div>
                                                    <div style={{ marginTop: 12, paddingTop: 8, borderTop: '1px solid #313244', display: 'flex', alignItems: 'center', gap: 8 }}>
                                                        <span style={{ fontSize: 11, color: '#6c7086' }}>
                                                            {frInputCount > 0 ? `รอรับค่า ${frCollectedLines.length + 1}/${frInputCount} — กด Enter` : 'พิมพ์แล้วกด Enter'}
                                                        </span>
                                                        <button onClick={() => { setFrCollecting(false); frRunWithStdin([...frCollectedLines, ...(frCurrentLine ? [frCurrentLine] : [])].join('\n'), [...frCollectedLines, ...(frCurrentLine ? [frCurrentLine] : [])]); }}
                                                            style={{ marginLeft: 'auto', padding: '3px 12px', borderRadius: 6, background: '#1E7E34', color: '#fff', border: 'none', cursor: 'pointer', fontSize: 12, fontFamily: "'Prompt',sans-serif" }}>
                                                            ▶ รัน
                                                        </button>
                                                        <button onClick={frResetTerminal}
                                                            style={{ padding: '3px 10px', borderRadius: 6, background: 'transparent', color: '#6c7086', border: '1px solid #313244', cursor: 'pointer', fontSize: 11, fontFamily: "'Prompt',sans-serif" }}>
                                                            ✕ ยกเลิก
                                                        </button>
                                                    </div>
                                                </>
                                            )}
                                            {/* Output */}
                                            {!frCollecting && (
                                                <>
                                                    <div style={{ color: '#475569', marginBottom: 4 }}><span style={{ color: '#34d399' }}>$ </span>./{selectedLanguage === 'java' ? 'Main.java' : selectedLanguage === 'python' ? 'main.py' : selectedLanguage === 'cpp' ? 'main.cpp' : 'main.c'}</div>
                                                    {frEchoedLines.map((l, i) => <div key={i} style={{ color: '#cdd6f4' }}>{l}</div>)}
                                                    <pre style={{ margin: 0, color: freeRunOutput.startsWith('❌') ? '#f38ba8' : '#cdd6f4', whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontFamily: 'Consolas, monospace', fontSize: 13 }}>
                                                        {freeRunOutput || '(กด ▶ รัน เพื่อดูผลลัพธ์)'}
                                                    </pre>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Loop Trace Panel */}
                            {view === 'trace' && (
                                <div>
                                    {traceLoading && (
                                        <div className="text-center py-8">
                                            <Spinner text="AI กำลังสร้าง Trace Table..." />
                                        </div>
                                    )}
                                    {!traceLoading && traceData?.error && (
                                        <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
                                            ❌ {traceData.error}
                                        </div>
                                    )}
                                    {!traceLoading && traceData?.steps && (
                                        <div>
                                            {/* Navigation header */}
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                                                <span style={{ fontSize: 12, fontWeight: 600, color: '#92400e' }}>
                                                    🔍 Loop Trace Table
                                                </span>
                                                <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                                                    <button onClick={() => goTraceStep(0)}
                                                        style={{ padding: '2px 8px', borderRadius: 6, border: '1px solid #d97706', background: 'transparent', color: '#92400e', fontSize: 11, cursor: 'pointer', fontFamily: "'Prompt',sans-serif" }}>
                                                        ⏮
                                                    </button>
                                                    <button onClick={() => goTraceStep(traceIdx - 1)} disabled={traceIdx === 0}
                                                        style={{ padding: '2px 8px', borderRadius: 6, border: '1px solid #d97706', background: 'transparent', color: '#92400e', fontSize: 11, cursor: 'pointer', fontFamily: "'Prompt',sans-serif", opacity: traceIdx === 0 ? 0.4 : 1 }}>
                                                        ← ย้อน
                                                    </button>
                                                    <span style={{ fontSize: 11, color: '#6B7280', minWidth: 70, textAlign: 'center' }}>
                                                        {traceIdx + 1} / {traceData.steps.length}
                                                    </span>
                                                    <button onClick={() => goTraceStep(traceIdx + 1)} disabled={traceIdx >= traceData.steps.length - 1}
                                                        style={{ padding: '2px 8px', borderRadius: 6, border: '1px solid #d97706', background: 'transparent', color: '#92400e', fontSize: 11, cursor: 'pointer', fontFamily: "'Prompt',sans-serif", opacity: traceIdx >= traceData.steps.length - 1 ? 0.4 : 1 }}>
                                                        ถัดไป →
                                                    </button>
                                                    <button onClick={() => goTraceStep(traceData.steps.length - 1)}
                                                        style={{ padding: '2px 8px', borderRadius: 6, border: '1px solid #d97706', background: 'transparent', color: '#92400e', fontSize: 11, cursor: 'pointer', fontFamily: "'Prompt',sans-serif" }}>
                                                        ⏭
                                                    </button>
                                                </div>
                                            </div>

                                            {/* Current step info */}
                                            {(() => {
                                                const step = traceData.steps[traceIdx];
                                                return (
                                                    <div style={{ background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 8, padding: '6px 10px', marginBottom: 8, fontSize: 12 }}>
                                                        <span style={{ fontWeight: 600, color: '#92400e' }}>บรรทัด {step.line}</span>
                                                        <span style={{ color: '#78350f', marginLeft: 8 }}>{step.label}</span>
                                                        {step.note && <div style={{ color: '#92400e', marginTop: 2, fontSize: 11 }}>💡 {step.note}</div>}
                                                    </div>
                                                );
                                            })()}

                                            {/* Trace table */}
                                            <div style={{ overflowX: 'auto' }}>
                                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, fontFamily: 'Consolas, monospace' }}>
                                                    <thead>
                                                        <tr style={{ background: '#1e1e2e', color: '#cdd6f4' }}>
                                                            <th style={{ padding: '4px 8px', textAlign: 'center', borderRight: '1px solid #313244', width: 36, fontWeight: 600, fontSize: 11 }}>#</th>
                                                            <th style={{ padding: '4px 8px', textAlign: 'left', borderRight: '1px solid #313244', color: '#89b4fa', fontSize: 11 }}>บรรทัด</th>
                                                            {traceData.variables.map(v => (
                                                                <th key={v} style={{ padding: '4px 8px', textAlign: 'center', borderRight: '1px solid #313244', color: '#a6e3a1', fontSize: 11 }}>{v}</th>
                                                            ))}
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {traceData.steps.map((step, i) => (
                                                            <tr key={i}
                                                                onClick={() => goTraceStep(i)}
                                                                style={{
                                                                    background: i === traceIdx ? '#fef3c7' : i % 2 === 0 ? '#f9fafb' : '#ffffff',
                                                                    cursor: 'pointer',
                                                                    borderBottom: '1px solid #e5e7eb',
                                                                    fontWeight: i === traceIdx ? 600 : 400,
                                                                    outline: i === traceIdx ? '2px solid #f59e0b' : 'none',
                                                                }}>
                                                                <td style={{ padding: '3px 8px', textAlign: 'center', color: '#6B7280', borderRight: '1px solid #e5e7eb', fontSize: 11 }}>
                                                                    {i === traceIdx ? '▶' : i + 1}
                                                                </td>
                                                                <td style={{ padding: '3px 8px', color: '#3b82f6', borderRight: '1px solid #e5e7eb' }}>{step.line}</td>
                                                                {(step.values || []).map((val, vi) => (
                                                                    <td key={vi} style={{ padding: '3px 8px', textAlign: 'center', borderRight: '1px solid #e5e7eb', color: i === traceIdx ? '#92400e' : '#374151' }}>
                                                                        {val}
                                                                    </td>
                                                                ))}
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>

                                            <div style={{ marginTop: 6, fontSize: 10, color: '#9CA3AF', textAlign: 'right' }}>
                                                คลิกแถวหรือกดปุ่มเพื่อไปยัง step ที่ต้องการ • Editor จะ highlight บรรทัดที่กำลัง execute
                                            </div>
                                        </div>
                                    )}
                                    {!traceLoading && !traceData && (
                                        <div className="text-center py-8 text-gray-400">
                                            <div className="text-4xl mb-2">🔍</div>
                                            <p>กด "Trace Loop" หลังรันโค้ดเพื่อดู Trace Table</p>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Grade Results */}
                            {view === 'grade' && (
                                <div>
                                    {(submitting || sampleRunning) && (
                                        <div className="text-center py-8">
                                            <Spinner text={sampleRunning ? 'กำลังรัน Test Cases...' : 'กำลังตรวจ Test Cases...'} />
                                        </div>
                                    )}
                                    {!submitting && !sampleRunning && !gradeResult && sampleResults && (
                                        <div>
                                            <p className="font-bold text-gray-700 mb-3">ผลการทดสอบตัวอย่าง:</p>
                                            {sampleResults.map((r, i) => (
                                                <div key={i} className={`p-3 rounded-lg mb-2 border ${r.passed ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
                                                    <div className="flex items-center justify-between mb-1">
                                                        <span className={`text-sm font-medium ${r.passed ? 'text-green-700' : 'text-red-700'}`}>
                                                            {r.passed ? '✓ ผ่าน' : '✗ ไม่ผ่าน'} — Test {i + 1}
                                                        </span>
                                                        <span className="text-xs text-gray-400">{r.executionTime}ms</span>
                                                    </div>
                                                    {!r.passed && (
                                                        <div className="text-xs mt-2 space-y-1">
                                                            <div><span className="text-gray-500">คาดหวัง: </span><code className="text-blue-600">{r.expectedOutput}</code></div>
                                                            <div><span className="text-gray-500">ได้รับ: </span><code className="text-red-600">{r.actualOutput || '(ไม่มี output)'}</code></div>
                                                            {r.errorLog && <div className="text-red-500 bg-red-50 p-2 rounded mt-1 font-mono text-xs">{r.errorLog}</div>}
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                    {!submitting && !sampleRunning && !gradeResult && !sampleResults && (
                                        <div className="text-center py-8 text-gray-400">
                                            <div className="text-4xl mb-2">📝</div>
                                            <p>กด ▶ ทดสอบตัวอย่าง หรือ Submit เพื่อดูผล</p>
                                        </div>
                                    )}
                                    {gradeResult && submittedCodeRef.current && code !== submittedCodeRef.current && (
                                        <div className="mb-3 p-3 rounded-xl text-sm"
                                            style={{ background: '#FFF7ED', border: '1px solid #FDBA74', color: '#9A3412' }}>
                                            ⚠️ โค้ดในหน้าจอถูกแก้ไขหลังการตรวจครั้งนี้ ผลด้านล่างยังเป็นของโค้ดเวอร์ชันก่อนหน้า
                                            กด <strong>Submit</strong> อีกครั้งเพื่อตรวจโค้ดล่าสุด
                                        </div>
                                    )}
                                    {gradeResult && (
                                        <div>
                                            <div className={`rounded-xl p-4 mb-4 text-center
                                                ${gradeResult.status === 'accepted' ? 'bg-green-50 border-2 border-green-300' : 'bg-red-50 border-2 border-red-300'}`}>

                                                <div className="text-3xl mb-1">
                                                    {STATUS_LABELS[gradeResult.status]?.icon}
                                                </div>
                                                <div className="font-bold text-lg text-gray-800">
                                                    {STATUS_LABELS[gradeResult.status]?.text}
                                                </div>
                                                <div className="text-3xl font-bold mt-2" style={{
                                                    color: gradeResult.score >= 80 ? '#16a34a' : gradeResult.score >= 50 ? '#d97706' : '#dc2626'
                                                }}>
                                                    {gradeResult.score}%
                                                </div>
                                                <div className="text-sm text-gray-600 mt-1">
                                                    ผ่าน {gradeResult.passedTests}/{gradeResult.totalTests} Test Cases
                                                </div>
                                            </div>

                                            <h4 className="font-bold text-gray-700 mb-3">รายละเอียดแต่ละ Test Case:</h4>
                                            {gradeResult.testResults.map((r, i) => (
                                                <div key={i} className={`p-3 rounded-lg mb-2 border ${r.passed ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
                                                    <div className="flex items-center justify-between mb-1">
                                                        <span className={`text-sm font-medium ${r.passed ? 'text-green-700' : 'text-red-700'}`}>
                                                            {r.passed ? '✓' : '✗'} Test {i + 1}
                                                        </span>
                                                        <span className="text-xs text-gray-400">{r.executionTime}ms</span>
                                                    </div>
                                                    {!r.passed && (
                                                        <div className="text-xs mt-2 space-y-1">
                                                            <div>
                                                                <span className="text-gray-500">คาดหวัง: </span>
                                                                <code className="text-blue-600">{r.expectedOutput}</code>
                                                            </div>
                                                            <div>
                                                                <span className="text-gray-500">ได้รับ: </span>
                                                                <code className="text-red-600">{r.actualOutput || '(ไม่มี output)'}</code>
                                                            </div>
                                                            {r.errorLog && (
                                                                <div className="text-red-500 bg-red-50 p-2 rounded mt-1 font-mono text-xs">
                                                                    {r.errorLog}
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            ))}

                                            {typeof studioWantsExplainBack === 'function' && studioWantsExplainBack(course, currentAssignment, gradeResult) && (   /* APCC Studio v6 */
                                                <StudioPage name="ExplainBack" key={currentAssignment.id} course={course} assignment={currentAssignment}
                                                    userId={userDoc?.id} code={submittedCodeRef.current || code} />
                                            )}

                                            {/* AI Scaffolding Hints — practice mode only, show when failed */}
                                            {!isExamMode && gradeResult.status !== 'accepted' && (
                                                <div className="mt-4" style={{ borderTop: '1px solid #fce7f3', paddingTop: '16px' }}>
                                                    <div className="flex items-center justify-between mb-2">
                                                        <span className="text-sm font-bold" style={{ color: '#be185d' }}>
                                                            💡 AI Scaffolding (คำใบ้)
                                                        </span>
                                                        <span className="text-xs text-gray-400">
                                                            {hintLevel > 0 ? `ใช้แล้ว ${hintLevel}/4 ระดับ` : 'ยังไม่ได้ขอคำใบ้'}
                                                            {runCount > 0 && <span style={{ marginLeft: 8, color: '#60a5fa' }}>▶ Run {runCount}×</span>}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs text-gray-500 mb-2">
                                                        คำใบ้ไล่ระดับแบบโสเครติส 4 ระดับ — เริ่มจากคำถามชวนคิด แล้วค่อยเพิ่มความช่วยเหลือทีละขั้น
                                                    </p>

                                                    {/* Hint level progress */}
                                                    <div className="flex gap-2 mb-3">
                                                        {[
                                                            { l: 1, label: '❓ คำถาม', desc: 'ตั้งคำถามกระตุ้นให้คิด' },
                                                            { l: 2, label: '📖 Concept', desc: 'อธิบาย Concept หลัก' },
                                                            { l: 3, label: '🗺 Scaffold', desc: 'โครงสร้าง Pseudocode' },
                                                            { l: 4, label: '🔍 Error', desc: 'วิเคราะห์ Error Pattern' },
                                                        ].map(h => (
                                                            <button key={h.l}
                                                                onClick={hintLevel < h.l ? handleHint : undefined}
                                                                disabled={hintLoading || hintLevel >= h.l}
                                                                title={h.desc}
                                                                style={{
                                                                    flex: 1, padding: '8px 4px', borderRadius: '10px', fontSize: '11px',
                                                                    fontWeight: 600, border: 'none', cursor: hintLevel >= h.l ? 'default' : 'pointer',
                                                                    background: hintLevel >= h.l ? '#fce7f3' : '#f9fafb',
                                                                    color: hintLevel >= h.l ? '#be185d' : '#9ca3af',
                                                                    opacity: hintLoading && hintLevel + 1 === h.l ? 0.6 : 1,
                                                                }}>
                                                                {hintLevel >= h.l ? '✓ ' : ''}{h.label}
                                                            </button>
                                                        ))}
                                                    </div>

                                                    {hintLevel === 0 && !hintLoading && (
                                                        <button onClick={handleHint} className="k-btn-pink"
                                                            style={{ width: '100%', padding: '10px', fontSize: '13px' }}>
                                                            💡 ขอ AI Scaffolding (คำใบ้) ระดับที่ 1
                                                        </button>
                                                    )}

                                                    {hintLoading && !scaffoldHint && (
                                                        <div className="text-center py-4">
                                                            <Spinner text="AI Scaffolding กำลังสร้างคำใบ้..." />
                                                        </div>
                                                    )}
                                                    {hintLoading && scaffoldHint && (
                                                        <div className="text-xs mt-2" style={{ color: '#9d174d' }}>
                                                            ⏳ อ่านคำใบ้จากระบบตรวจด้านล่างไปก่อนได้ — AI กำลังปรับคำใบ้ให้ตรงกับโค้ดของคุณ...
                                                        </div>
                                                    )}

                                                    {scaffoldHint && (
                                                        <div style={{
                                                            background: '#fdf2f8', border: '1px solid #fbcfe8',
                                                            borderRadius: '12px', padding: '14px', marginTop: '8px',
                                                        }}>
                                                            <div className="flex items-center gap-2 mb-2">
                                                                <span style={{ background: '#ec4899', color: 'white', fontSize: '10px',
                                                                               fontWeight: 700, padding: '2px 8px', borderRadius: '20px' }}>
                                                                    ระดับ {hintLevel}
                                                                </span>
                                                                {hintLevel < 4 && !hintLoading && (
                                                                    <button onClick={handleHint}
                                                                        style={{ fontSize: '11px', color: '#ec4899', background: 'none',
                                                                                 border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>
                                                                        ขอระดับ {hintLevel + 1} →
                                                                    </button>
                                                                )}
                                                                {hintSourceRef.current !== gradeResult && !hintLoading && (
                                                                    <button onClick={() => handleHint(true)}
                                                                        title="วิเคราะห์ผลการส่งครั้งล่าสุดอีกครั้ง ที่ระดับเดิม"
                                                                        style={{ fontSize: '11px', color: '#2563eb', background: 'none',
                                                                                 border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>
                                                                        🔄 วิเคราะห์โค้ดที่ส่งล่าสุด
                                                                    </button>
                                                                )}
                                                            </div>
                                                            {hintFromTeacher && (
                                                                <div className="text-xs mb-2" style={{ color: '#9d174d' }}>👩‍🏫 อิงแนวทางคำใบ้ของครู + วิเคราะห์จากโค้ดของคุณ</div>
                                                            )}
                                                            <div className="text-sm text-gray-700 leading-relaxed">
                                                                {scaffoldHint.split('\n').map((ln, i) => {
                                                                    const isHead = /^(🔎|🤔|✏️|📋|🧩|💥|🔍|👩‍🏫)/u.test(ln.trim());
                                                                    return ln.trim()
                                                                        ? <div key={i} className="whitespace-pre-wrap" style={isHead ? { fontWeight: 700, color: '#9d174d', marginTop: i ? 6 : 0 } : undefined}>{ln}</div>
                                                                        : <div key={i} style={{ height: 6 }} />;
                                                                })}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* AI Analysis */}
                            {view === 'ai' && (
                                <div>
                                    {aiAnalyzing && <Spinner text="AI กำลังวิเคราะห์โค้ด..." />}
                                    {!aiAnalyzing && !aiResult && (
                                        <div className="text-center py-8 text-gray-400">
                                            <div className="text-4xl mb-2">🤖</div>
                                            <p>กด "AI วิเคราะห์" เพื่อรับคำแนะนำเชิงลึก</p>
                                        </div>
                                    )}
                                    {aiResult && <RadarChart analysis={aiResult} language={selectedLanguage} />}
                                </div>
                            )}

                            {/* Chatbot */}
                            {view === 'chat' && (
                                <div className="flex flex-col h-full" style={{ minHeight: '400px' }}>
                                    <div className="flex-1 overflow-y-auto space-y-3 mb-3" style={{ maxHeight: '350px' }}>
                                        {chatHistory.length === 0 && (
                                            <div className="text-center text-gray-400 text-sm py-8">
                                                👋 ถามคำถามเกี่ยวกับ {LANGUAGES[selectedLanguage].name} ได้เลย
                                            </div>
                                        )}
                                        {chatHistory.map((msg, i) => (
                                            <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                                                <div className={`max-w-xs p-3 rounded-2xl text-sm whitespace-pre-line
                                                    ${msg.role === 'user'
                                                        ? 'bg-blue-500 text-white rounded-br-none'
                                                        : 'bg-gray-100 text-gray-800 rounded-bl-none'}`}>
                                                    {msg.text}
                                                </div>
                                            </div>
                                        ))}
                                        {chatLoading && (
                                            <div className="flex justify-start">
                                                <div className="bg-gray-100 p-3 rounded-2xl rounded-bl-none">
                                                    <SpinIcon className="w-4 h-4 text-gray-500" />
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                    <form onSubmit={handleChat} className="flex space-x-2">
                                        <input
                                            value={chatInput}
                                            onChange={e => setChatInput(e.target.value)}
                                            disabled={chatLoading}
                                            placeholder="ถามคำถาม..."
                                            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-400"
                                        />
                                        <button
                                            type="submit"
                                            disabled={chatLoading || !chatInput.trim()}
                                            className="px-4 py-2 bg-blue-500 text-white rounded-lg text-sm hover:bg-blue-600 disabled:opacity-50"
                                        >
                                            ส่ง
                                        </button>
                                    </form>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
