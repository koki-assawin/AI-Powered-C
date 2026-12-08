// ============================================================
// js/gemini.js - Google Gemini API wrapper
// ============================================================

// Current GA models only — preview/deprecated models removed (gemini-1.5-flash sunset, 2.5-flash-preview-04-17 removed)
const _GEMINI_ENDPOINTS = [
    { endpoint: 'v1beta', model: 'gemini-2.0-flash' },
    { endpoint: 'v1',     model: 'gemini-2.0-flash' },
    { endpoint: 'v1beta', model: 'gemini-2.5-flash' },
    { endpoint: 'v1',     model: 'gemini-2.5-flash' },
    { endpoint: 'v1beta', model: 'gemini-2.5-flash-lite' },
    { endpoint: 'v1',     model: 'gemini-2.5-flash-lite' },
    // Rolling aliases Google points at the current Flash models — survive future model retirements
    { endpoint: 'v1beta', model: 'gemini-flash-latest' },
    { endpoint: 'v1beta', model: 'gemini-flash-lite-latest' },
];

const _extractJSON = (text) =>
    text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();

// Cache key: store last working endpoint:model so next call skips failed models
const _GEMINI_EP_CACHE = 'apcc_gemini_ep';

// opts (optional, for latency-sensitive calls such as AI Scaffolding hints):
//   maxOutputTokens — cap answer length
//   fast            — turn off "thinking" on gemini-2.5 models (they otherwise think for seconds first)
//   timeoutMs       — abort one attempt after this long and try the next model
//   totalMs         — give up on all models after this long (caller falls back to a local answer)
const callGeminiApi = async (prompt, schema = null, opts = {}) => {
    if (!GEMINI_KEY || GEMINI_KEY.trim() === '') {
        throw new Error('ไม่พบ Gemini API Key กรุณาติดต่อผู้ดูแลระบบ');
    }

    const payload = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {},
    };
    if (opts.maxOutputTokens) payload.generationConfig.maxOutputTokens = opts.maxOutputTokens;
    const _startedAt = Date.now();

    if (schema) {
        payload.generationConfig.responseMimeType = 'application/json';
        payload.generationConfig.responseSchema = schema;
    }

    let lastError = null;
    const errTypes = new Set(); // 'quota' | 'not_found' | 'permission' | 'other'

    const _isAQKey = GEMINI_KEY.startsWith('AQ.');

    const _authMethods = _isAQKey
        ? [
            (key) => ({ headers: { 'Content-Type': 'application/json' }, param: `?key=${key}`, isApiKeyAuth: true }),
            (key) => ({ headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, param: '', isApiKeyAuth: true }),
            (key) => ({ headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` }, param: '', isApiKeyAuth: false }),
          ]
        : [
            (key) => ({ headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, param: `?key=${key}`, isApiKeyAuth: true }),
          ];

    // Build full attempt list
    const _fullAttempts = [];
    for (const authFn of _authMethods) {
        for (const ep of _GEMINI_ENDPOINTS) {
            _fullAttempts.push({ ...ep, authFn });
        }
    }

    // Try cached working endpoint first to minimize wasted API calls (rate limit)
    const _cachedEp = localStorage.getItem(_GEMINI_EP_CACHE);
    const _attempts = _cachedEp
        ? [
            ..._fullAttempts.filter(a => `${a.endpoint}:${a.model}` === _cachedEp),
            ..._fullAttempts.filter(a => `${a.endpoint}:${a.model}` !== _cachedEp),
          ]
        : _fullAttempts;

    for (const { endpoint, model, authFn } of _attempts) {
        if (opts.totalMs && Date.now() - _startedAt > opts.totalMs) {
            throw new Error(`AI ตอบช้าเกิน ${Math.round(opts.totalMs / 1000)} วินาที`);
        }
        const { headers, param, isApiKeyAuth } = authFn(GEMINI_KEY);
        const url = `https://generativelanguage.googleapis.com/${endpoint}/models/${model}:generateContent${param}`;
        let body = payload;
        if (opts.fast && model.startsWith('gemini-2.5')) {
            body = { ...payload, generationConfig: { ...payload.generationConfig, thinkingConfig: { thinkingBudget: 0 } } };
        }
        const ctrl = opts.timeoutMs && typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), opts.timeoutMs) : null;
        try {
            let response, data;
            try {
                response = await fetch(url, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify(body),
                    signal: ctrl ? ctrl.signal : undefined,
                });
                data = await response.json();
            } finally {
                if (timer) clearTimeout(timer);
            }

            if (response.ok) {
                const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
                if (!text) throw new Error('ได้รับการตอบกลับที่ไม่ถูกต้องจาก API');
                // Cache this working endpoint for future calls
                try { localStorage.setItem(_GEMINI_EP_CACHE, `${endpoint}:${model}`); } catch (_) {}
                if (schema) {
                    try { return JSON.parse(_extractJSON(text)); }
                    catch { throw new Error('ได้รับการตอบกลับที่ไม่ถูกต้องจาก API'); }
                }
                return text;
            }

            const code   = data.error?.code || response.status;
            const msg    = data.error?.message || '';
            const status = data.error?.status  || '';

            if (isApiKeyAuth && (code === 401 || status === 'UNAUTHENTICATED' ||
                msg.includes('API key not valid') ||
                msg.includes('API_KEY_INVALID') ||
                msg.includes('invalid authentication') ||
                msg.includes('INVALID_API_KEY'))) {
                throw new Error('KEY_INVALID');
            }
            if (!isApiKeyAuth && (code === 401 || status === 'UNAUTHENTICATED')) continue;

            if (code === 400 && (msg.toLowerCase().includes('api key') || msg.includes('invalid key'))) {
                throw new Error('KEY_INVALID');
            }

            if (code === 403) { errTypes.add('permission'); lastError = new Error(msg || 'PERMISSION_DENIED'); continue; }
            if (code === 429) {
                // Clear cached endpoint if it's rate-limited, so next call tries another
                if (_cachedEp === `${endpoint}:${model}`) {
                    try { localStorage.removeItem(_GEMINI_EP_CACHE); } catch (_) {}
                }
                errTypes.add('quota'); lastError = new Error(msg || 'RESOURCE_EXHAUSTED'); continue;
            }
            if (code === 404) { errTypes.add('not_found');  lastError = new Error(msg || 'NOT_FOUND'); continue; }

            errTypes.add('other');
            lastError = new Error(msg || `HTTP ${code}`);
            continue;

        } catch (err) {
            if (err.message === 'KEY_INVALID') throw new Error(
                'API Key ไม่ถูกต้องหรือถูกเพิกถอนแล้ว\n' +
                'สร้าง Key ใหม่ได้ที่ aistudio.google.com/apikey'
            );
            if (err.message.startsWith('ไม่พบ Gemini') ||
                err.message.startsWith('ได้รับการตอบกลับ')) throw err;
            errTypes.add('other');
            lastError = err;
        }
    }

    // All combos exhausted — give specific actionable message
    if (errTypes.has('quota')) {
        throw new Error(
            'ถึงขีดจำกัด Rate Limit ของ API Key\n' +
            '• รอ 1 นาทีแล้วลองใหม่ (จำกัด 15 req/นาที)\n' +
            '• ถ้ายังไม่ได้: รอถึงพรุ่งนี้ (จำกัด 1,500 req/วัน)\n' +
            '• หรือสร้าง API Key ใหม่ที่ aistudio.google.com/apikey'
        );
    }
    if (errTypes.has('permission')) {
        throw new Error(
            'API ไม่ได้รับอนุญาต — Generative Language API อาจยังไม่ได้เปิดใช้งาน\n' +
            'วิธีแก้: สร้าง API Key ใหม่จาก aistudio.google.com/apikey\n' +
            '(AI Studio จะ enable API ให้อัตโนมัติ)'
        );
    }
    if (errTypes.has('not_found') && !errTypes.has('quota') && !errTypes.has('permission')) {
        if (_isAQKey) {
            throw new Error(
                'Key รูปแบบ AQ.Ab... ไม่รองรับการเรียก API โดยตรง\n' +
                'วิธีแก้: สร้าง API Key แบบ AIzaSy... จาก Google Cloud Console\n' +
                '→ console.cloud.google.com/apis/credentials\n' +
                '→ Create Credentials → API Key → คัดลอกมาใส่'
            );
        }
        throw new Error(
            'ไม่พบโมเดล Gemini — API Key อาจไม่ได้สร้างจาก Google AI Studio\n' +
            'วิธีแก้: ไปที่ aistudio.google.com/apikey → Create API Key → เลือก project'
        );
    }
    throw new Error(
        'เชื่อมต่อ Gemini API ไม่สำเร็จ\n' +
        (lastError?.message && !lastError.message.includes('applicable') ? lastError.message + '\n' : '') +
        'ลองสร้าง API Key ใหม่ที่ aistudio.google.com/apikey'
    );
};

// Analyze code and return structured metrics + feedback
const analyzeCode = async (code, language) => {
    const langInfo = LANGUAGES[language];
    const codeLines = code.split('\n');

    const prompt = `You are an expert programming AI assistant. Analyze the following ${langInfo.name} code and provide detailed feedback in Thai language.

When you find errors or issues, specify the LINE NUMBER where the problem occurs.

Code to analyze (with line numbers):
${codeLines.map((line, idx) => `${idx + 1}: ${line}`).join('\n')}

Please analyze:
1. Syntax correctness (specify line numbers for errors)
2. Logic and algorithm quality
3. Code efficiency
4. Readability and structure
5. Best practices for ${langInfo.name}
6. Potential bugs or issues (specify line numbers)`;

    const schema = {
        type: 'OBJECT',
        properties: {
            status: { type: 'STRING' },
            feedback: { type: 'STRING' },
            suggestion: { type: 'STRING' },
            issues: {
                type: 'ARRAY',
                items: {
                    type: 'OBJECT',
                    properties: {
                        line: { type: 'NUMBER' },
                        message: { type: 'STRING' },
                    },
                },
            },
            metrics: {
                type: 'OBJECT',
                properties: {
                    quality: { type: 'NUMBER' },
                    correctness: { type: 'NUMBER' },
                    efficiency: { type: 'NUMBER' },
                    readability: { type: 'NUMBER' },
                    bestPractices: { type: 'NUMBER' },
                },
            },
        },
        required: ['status', 'feedback', 'suggestion', 'metrics'],
    };

    return callGeminiApi(prompt, schema);
};

// Generate coding problems for a given language, topic, difficulty
const generateProblems = async (language, topic, difficulty, count, customTitle = '', customDesc = '') => {
    const langInfo = LANGUAGES[language];
    const hasCustom = customTitle.trim() !== '' || customDesc.trim() !== '';

    const prompt = `You are a programming problem generator. Create ${count} diverse and interesting ${langInfo.name} programming problem(s) in Thai language.

Requirements:
- Language: ${langInfo.name}
- Topic: "${topic}"
- Difficulty: "${difficulty}"
${hasCustom ? `- Title hint: "${customTitle}"\n- Description hint: "${customDesc}"` : ''}

For each problem include a unique story, clear technical description, and concrete input/output examples.`;

    const schema = {
        type: 'ARRAY',
        items: {
            type: 'OBJECT',
            properties: {
                title: { type: 'STRING' },
                story: { type: 'STRING' },
                description: { type: 'STRING' },
                difficulty: { type: 'STRING' },
                topic: { type: 'STRING' },
                inputExample: { type: 'STRING' },
                outputExample: { type: 'STRING' },
            },
            required: ['title', 'story', 'description', 'difficulty', 'topic', 'inputExample', 'outputExample'],
        },
    };

    return callGeminiApi(prompt, schema);
};

// AI chatbot reply for a programming question
const chatWithAI = async (question, language) => {
    const langInfo = LANGUAGES[language];
    const prompt = `You are a friendly AI Tutoring Chatbot specializing in ${langInfo.name} programming.
Answer clearly and concisely in Thai. If the question is not about programming, politely decline.

Question: "${question}"`;
    return callGeminiApi(prompt);
};

// ============================================================
// Generate test cases for a problem (used by teacher AI mode + student self-practice)
// Returns: [{ input, expectedOutput, note }]
// ============================================================
const generateTestCases = async (language, title, description, count) => {
    const langInfo = LANGUAGES[language];

    // Distribute test categories based on count
    const basicCount   = Math.max(1, Math.floor(count * 0.3));
    const edgeCount    = Math.max(1, Math.floor(count * 0.2));
    const stressCount  = Math.max(1, Math.floor(count * 0.2));
    const worstCount   = Math.max(1, Math.floor(count * 0.2));
    // remainder → special pattern

    const prompt = `You are an expert programming judge creating a rigorous, comprehensive test suite for a ${langInfo.name} problem.

Problem: "${title}"
Description: ${description}

Create exactly ${count} test cases. Distribute them across these REQUIRED categories:

[BASIC - ${basicCount} test(s)]
Simple, straightforward inputs that verify the core algorithm works correctly.
Example: small numbers, typical inputs within constraints.

[EDGE CASES - ${edgeCount} test(s)]
Boundary values that commonly reveal bugs:
- Minimum/maximum allowed values
- Zero, negative numbers, empty input, single element
- Duplicate values, all same elements
- Exact boundary values (n=1, n=max, value=0, value=INT_MAX)

[LARGE SCALE / STRESS TEST - ${stressCount} test(s)]
Large input to expose O(n²) vs O(n log n) performance differences:
- For sorting/searching: 50–200 elements with random values
- For arithmetic: very large numbers near data type limits
- For strings: long strings (50–200 characters)
- For recursion: deep call depth inputs
Note: Generate realistic but concise large inputs (do not literally write 100,000 numbers — use a representative large but finite set that fits in the JSON response)

[WORST-CASE SCENARIO - ${worstCount} test(s)]
Inputs that force the algorithm to do maximum work:
- Linear search: target at last position or absent from list
- Sorting with naive pivot: already-sorted or reverse-sorted array
- Recursive Fibonacci/factorial: near the practical recursion limit
- String matching: repeated characters, pattern at end of string

[SPECIAL PATTERN - remaining tests]
Tricky patterns that reveal logic errors:
- Repeated elements or all-identical values
- Already processed/sorted data
- Palindromes, symmetric structures
- Mixed positive/negative numbers
- Input requiring specific output formatting

Rules:
- input: exact stdin string as the program would receive it (empty string "" if no input needed)
- expectedOutput: exact stdout a correct solution would print — mathematically verified, trim trailing whitespace/newline
- note: short English label naming the category + what this test covers (e.g. "edge: single element", "stress: 100 elements sorted desc")
- Do NOT include code in expectedOutput — only the program's actual printed output
- Ensure all expectedOutput values are logically correct for the given input`;

    const schema = {
        type: 'ARRAY',
        items: {
            type: 'OBJECT',
            properties: {
                input:          { type: 'STRING' },
                expectedOutput: { type: 'STRING' },
                note:           { type: 'STRING' },
            },
            required: ['input', 'expectedOutput', 'note'],
        },
    };
    return callGeminiApi(prompt, schema);
};

// ============================================================
// Generate class-level analytics report for teacher
// ============================================================
const generateClassReport = async (courseTitle, classData) => {
    const prompt = `คุณเป็น AI วิเคราะห์ผลการเรียนสำหรับครู ตอบเป็นภาษาไทย

รายวิชา: "${courseTitle}"
ข้อมูลห้องเรียน:
${JSON.stringify(classData, null, 2)}

วิเคราะห์และสรุปผลการเรียนของห้องเรียน โดยครอบคลุม:
1. ภาพรวมผลการเรียน (จุดแข็ง, จุดที่ต้องปรับปรุง)
2. โจทย์ที่นักเรียนทำได้ดีและโจทย์ที่ติดขัด
3. นักเรียนที่ควรได้รับความช่วยเหลือเป็นพิเศษ
4. ข้อเสนอแนะสำหรับครูในการสอนครั้งต่อไป
5. สรุปภาพรวมคะแนนฝึกเองของนักเรียน`;

    const schema = {
        type: 'OBJECT',
        properties: {
            summary:         { type: 'STRING' },
            strengths:       { type: 'ARRAY', items: { type: 'STRING' } },
            challenges:      { type: 'ARRAY', items: { type: 'STRING' } },
            recommendations: { type: 'ARRAY', items: { type: 'STRING' } },
            needsHelp:       { type: 'ARRAY', items: { type: 'STRING' } },
            practiceInsight: { type: 'STRING' },
        },
        required: ['summary', 'strengths', 'challenges', 'recommendations'],
    };
    return callGeminiApi(prompt, schema);
};

// ============================================================
// Generate individual student report for teacher
// ============================================================
const generateStudentReport = async (studentName, studentData) => {
    const prompt = `คุณเป็น AI วิเคราะห์ผลการเรียนรายบุคคล ตอบเป็นภาษาไทย กระชับ ชัดเจน

นักเรียน: "${studentName}"
ข้อมูล: ${JSON.stringify(studentData, null, 2)}

วิเคราะห์:
1. จุดแข็งของนักเรียนคนนี้
2. จุดที่ต้องพัฒนา
3. รูปแบบการเรียนรู้จากประวัติการส่งงาน
4. คำแนะนำเฉพาะสำหรับนักเรียนคนนี้`;

    const schema = {
        type: 'OBJECT',
        properties: {
            overview:        { type: 'STRING' },
            strengths:       { type: 'ARRAY', items: { type: 'STRING' } },
            improvements:    { type: 'ARRAY', items: { type: 'STRING' } },
            pattern:         { type: 'STRING' },
            advice:          { type: 'STRING' },
        },
        required: ['overview', 'strengths', 'improvements', 'advice'],
    };
    return callGeminiApi(prompt, schema);
};

// ============================================================
// AI Scaffolding — Tiered hints (level 1→2→3)
// Level 1: ชี้จุดที่ผิด (point to error, no fix)
// Level 2: บอกแนวคิด (explain the concept/algorithm needed)
// Level 3: ยกตัวอย่างโค้ดสั้น (short code snippet, NOT full answer)
// ============================================================
const getScaffoldingHint = async (code, language, assignmentTitle, assignmentDesc, failedTests, hintLevel) => {
    const langInfo = LANGUAGES[language];

    const levelInstructions = {
        1: `ระดับ 1: ชี้จุดที่น่าจะผิด 1-2 ประโยคสั้นๆ (ระบุบรรทัดถ้าได้) ห้ามบอกวิธีแก้`,
        2: `ระดับ 2: บอกแนวคิด/algorithm ที่ต้องใช้ 2-3 ประโยคสั้นๆ ไม่ยกโค้ด`,
        3: `ระดับ 3: ยกโค้ดตัวอย่าง ≤6 บรรทัด + คำอธิบาย 1-2 ประโยค`,
    };

    const failedSummary = failedTests.length > 0
        ? `Test Cases ที่ไม่ผ่าน:\n${failedTests.slice(0, 3).map((t, i) =>
            `  Test ${i+1}: ได้รับ "${t.actualOutput || '(ไม่มี output)'}" แต่คาดหวัง "${t.expectedOutput}"`).join('\n')}`
        : 'ยังไม่มีผลตรวจ';

    const prompt = `คุณเป็นครู AI สอนโปรแกรม ${langInfo.name} ตอบไทย สั้น กระชับ ไม่เกิน 60 คำ

โจทย์: "${assignmentTitle}"
คำอธิบาย: ${assignmentDesc || '(ไม่มี)'}

โค้ดของนักเรียน:
\`\`\`${language}
${code}
\`\`\`

${failedSummary}

${levelInstructions[hintLevel] || levelInstructions[1]}

อย่าให้คำตอบสำเร็จรูป ให้นักเรียนได้คิดและแก้ปัญหาเอง`;

    return callGeminiApi(prompt);
};

// Generate Loop Trace Table for Loop Tracer feature (หน่วยที่ 3 ว31281)
const generateLoopTrace = async (code, language, stdin, actualOutput) => {
    const langName = (LANGUAGES[language] || {}).name || language;
    const numberedCode = code.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n');
    const stdinNote  = stdin  ? `stdin ที่ใส่เข้าไป: ${stdin}` : '';
    const outputNote = actualOutput ? `ผลลัพธ์จริงที่ได้: ${actualOutput.slice(0, 300)}` : '';

    const prompt = `คุณคือผู้ช่วยสอนโปรแกรมมิ่ง ช่วยวิเคราะห์โค้ด ${langName} ต่อไปนี้และสร้าง Trace Table สำหรับ Loop

โค้ด (พร้อมหมายเลขบรรทัด):
${numberedCode}
${stdinNote}
${outputNote}

สร้าง Trace Table โดย:
- ระบุ variables ที่ loop ใช้ (counter, accumulator, flag, เงื่อนไข ฯลฯ) ไม่เกิน 6 ตัวแปร
- แสดงค่าทีละ step ไม่เกิน 30 steps (ถ้า loop มากกว่านั้นให้ตัดที่ step ที่ 30)
- line คือหมายเลขบรรทัดของโค้ด (1-indexed) ที่กำลัง execute อยู่ในขั้นนี้
- label คือคำอธิบายสั้นๆ ว่าเกิดอะไรขึ้นในขั้นนี้ (ภาษาไทย ไม่เกิน 40 ตัวอักษร)
- values คือ array ของค่าตัวแปรตามลำดับ variables (แต่ละค่าเป็น string)
- note คือคำอธิบายเพิ่มเติมเกี่ยวกับขั้นนี้ (ภาษาไทย ถ้าไม่มีให้ส่ง "")`;

    const schema = {
        type: 'OBJECT',
        properties: {
            variables: { type: 'ARRAY', items: { type: 'STRING' } },
            steps: {
                type: 'ARRAY',
                items: {
                    type: 'OBJECT',
                    properties: {
                        line:   { type: 'INTEGER' },
                        label:  { type: 'STRING'  },
                        values: { type: 'ARRAY', items: { type: 'STRING' } },
                        note:   { type: 'STRING'  },
                    },
                    required: ['line', 'label', 'values', 'note'],
                },
            },
        },
        required: ['variables', 'steps'],
    };

    return callGeminiApi(prompt, schema);
};
