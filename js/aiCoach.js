// js/aiCoach.js — 5Es AI Coaching System (Phase 2)
// 5 roles: Mindset (Engage), Socratic (Explore), Analytics (Explain),
//          Challenge (Elaborate), Diagnostic (Evaluate)
// Every coach call writes a coachInteractions doc for research audit.

// ── Internal: write coachInteractions doc ────────────────────────────────────
async function _logCoachInteraction(uid, coachRole, triggerEvent, relatedId, prompt, response) {
    try {
        await db.collection('coachInteractions').add({
            uid,
            coachRole,
            triggerEvent,
            relatedId: relatedId || null,
            prompt: (prompt || '').slice(0, 500),
            response: (response || '').slice(0, 1000),
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        });
    } catch (err) {
        console.warn('[aiCoach] log error:', err);
    }
}

// ── 1. MINDSET COACH (Engage) ─────────────────────────────────────────────────
// Triggered: failCount ≥ 3 consecutive for same assignment
async function getMindsetCoach(uid, assignmentTitle, failCount) {
    const prompt = `คุณคือ AI Mindset Coach ผู้เชี่ยวชาญด้านแรงจูงใจการเขียนโปรแกรม
สำหรับนักเรียน ม.4 ที่พยายามทำโจทย์ "${assignmentTitle}" แต่ยังไม่ผ่านมา ${failCount} ครั้งแล้ว

เขียนข้อความให้กำลังใจเป็นภาษาไทยที่:
1. เป็นมิตร อบอุ่น ไม่ตัดสิน (1-2 ประโยค)
2. บอกว่า "ผิดพลาดคือส่วนหนึ่งของการเรียนรู้" (1 ประโยค)
3. แนะนำให้ลองวิธีใหม่ เช่น อ่านโจทย์ใหม่ หรือลองใช้ "AI Scaffolding (คำใบ้)" (1 ประโยค) — เรียกชื่อนี้ตรงตัว

ความยาวรวม: ไม่เกิน 4 ประโยค ใช้ emoji 1-2 ตัว`;

    try {
        const response = await callGeminiApi(prompt);
        await _logCoachInteraction(uid, 'mindset', `fail_${failCount}`, null,
            `assignment: ${assignmentTitle}, failCount: ${failCount}`, response);
        return response;
    } catch (err) {
        return `💪 อย่าท้อนะ! การพยายามทำซ้ำคือสิ่งที่ทำให้โปรแกรมเมอร์เก่งขึ้น ลองอ่านโจทย์ช้าๆ อีกครั้งหรือลองใช้ AI Scaffolding (คำใบ้) ดูนะ`;
    }
}

// ── 2. SOCRATIC COACH (Explore) ───────────────────────────────────────────────
// 4-level progressive hints: Question → Concept → Scaffold → Error Pattern.
// Every level is grounded in the student's actual failing test (js/hintEngine.js):
// which output line differs, expected vs actual, compiler/runtime error, and static
// findings in their code. Gemini phrases the Socratic hint around that diagnosis; if
// Gemini is unavailable (e.g. rate-limited with a whole class asking at once), the
// local engine's problem-specific hint is used instead of a generic canned message.
// Drop anything that looks like a ready-to-paste fix: fenced code blocks and runs of 2+ code lines.
function _stripSolutionCode(text, language) {
    let removed = false;
    let t = (text || '').replace(/```[\s\S]*?```/g, () => { removed = true; return ''; });
    const codeLine = language === 'python'
        ? /^\s*(if |elif |else\s*:|for |while |def |print\(|return\b|[A-Za-z_]\w*\s*=\s*[^=])/
        : /^\s*(if\s*\(|else\b|for\s*\(|while\s*\(|printf\s*\(|cout\s*<<|System\.out|return\b|[A-Za-z_]\w*\s*=\s*[^=].*;\s*$|[{}]\s*$)/;
    const lines = t.split('\n');
    const keep = [];
    for (let i = 0; i < lines.length; i++) {
        let j = i;
        while (j < lines.length && codeLine.test(lines[j]) && !/[฀-๿]/.test(lines[j])) j++;
        if (j - i >= 2) { removed = true; i = j - 1; continue; }
        keep.push(lines[i]);
    }
    t = keep.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    return { text: t, removed };
}

async function getSocraticHint(uid, assignmentTitle, assignmentDescription, code, language, hintLevel, testResults, opts) {
    const level = Math.min(Math.max(hintLevel || 1, 1), 4);
    const teacherHint = (opts && opts.teacherHint || '').trim();
    const diagnosis = typeof diagnoseFailure === 'function' ? diagnoseFailure(code, language, testResults) : null;
    const localHint = typeof buildLocalHint === 'function'
        ? buildLocalHint(level, diagnosis, { code, language, title: assignmentTitle })
        : null;

    const levels = {
        1: `ระดับ 1 (คำถาม): ตั้งคำถามแบบโสเครติส 1-2 คำถามที่ชี้ความสนใจไปยังจุดผิดพลาดที่ระบบตรวจพบด้านล่าง "โดยตรง" (ระบุบรรทัดผลลัพธ์/บรรทัดโค้ดได้) ให้นักเรียนค้นพบเอง ห้ามบอกวิธีแก้ ห้ามให้โค้ด`,
        2: `ระดับ 2 (Concept): อธิบายหลักการ/แนวคิดที่อยู่เบื้องหลังข้อผิดพลาดประเภทนี้ พร้อมตัวอย่างสั้นที่ไม่ใช่โจทย์ข้อนี้ แล้วชวนให้นำไปตรวจโค้ดตัวเอง ห้ามเฉลยโจทย์`,
        3: `ระดับ 3 (Scaffold): ให้ขั้นตอนเป็นข้อๆ (หรือ pseudocode / ตารางติดตามค่าด้วย input ของเคสที่ผิด) ที่นักเรียนทำตามแล้วจะหาจุดผิดเจอเอง ยังไม่ใช่โค้ดที่แก้เสร็จ`,
        4: `ระดับ 4 (Error Pattern): ระบุจุดผิดอย่างเจาะจง — บรรทัดโค้ดที่เป็นสาเหตุ ผลลัพธ์ที่ควรได้กับที่ได้ ชื่อรูปแบบข้อผิดพลาด (เช่น off-by-one, integer division, case mismatch, uninitialized variable) และเหตุผลว่าทำไมผิด แต่ไม่เขียนโค้ดที่แก้เสร็จแล้วให้`,
    };

    const numbered = (code || '').split('\n').map((l, i) => `${i + 1}| ${l}`).join('\n').slice(0, 1500);
    const diagText = typeof describeDiagnosisForPrompt === 'function'
        ? describeDiagnosisForPrompt(diagnosis, code, language)
        : 'ไม่มีข้อมูลการตรวจ';

    const teacherBlock = teacherHint
        ? `\nแนวทางคำใบ้ระดับนี้ที่ครูเตรียมไว้ (ใช้เป็น "ทิศทาง" ของคำใบ้ แต่ต้องโยงเข้ากับโค้ดของนักเรียนคนนี้ และห้ามคัดลอกโค้ดหรือคำตอบจากแนวทางนี้ไปให้นักเรียน):\n"""${teacherHint.slice(0, 600)}"""\n`
        : '';

    const prompt = `คุณคือครูผู้ช่วยสอนเขียนโปรแกรมภาษา ${language} ให้นักเรียน ม.3–ม.4 ตามหลัก Zone of Proximal Development (ช่วยพอดีระดับที่ติดขัด ไม่เฉลย)

โจทย์: "${assignmentTitle}"
รายละเอียดโจทย์: ${(assignmentDescription || '').slice(0, 700)}

โค้ดของนักเรียน (ตัวเลขหน้าบรรทัดคือหมายเลขบรรทัด):
\`\`\`${language}
${numbered}
\`\`\`

ผลการตรวจอัตโนมัติจากระบบ (ข้อเท็จจริงที่ตรวจแล้ว ใช้เป็นหลักในการใบ้):
${diagText}
${teacherBlock}
${levels[level]}

${level === 4 ? `ตอบสั้นมาก 3 บรรทัดตามหัวข้อนี้เท่านั้น (ขึ้นต้นด้วยอีโมจิตามนี้ ไม่ต้องใช้ markdown ตัวหนา):
🔎 บรรทัดที่ผิด: หมายเลขบรรทัด + ผิดอะไร (1 ประโยค ถ้ามี 2 จุดให้ใส่ทั้งสองจุดในประโยคเดียว)
🤔 ทำไมผิด: เหตุผลด้วยภาษาง่าย ๆ (1 ประโยค)
✏️ ลองทำ: สิ่งที่ต้องแก้แบบบอกทิศทาง ไม่เขียนโค้ด (1 ประโยค)` : `ตอบเป็น 3 ส่วนตามหัวข้อนี้ (ขึ้นต้นแต่ละส่วนด้วยอีโมจิตามนี้ ไม่ต้องใช้ markdown ตัวหนา):
🔎 สิ่งที่เห็นในโค้ดของคุณ: ชี้หมายเลขบรรทัดจริงในโค้ดของนักเรียนที่เกี่ยวข้อง (1 ประโยค)
🤔 ทำไมถึงยังไม่ผ่าน: อธิบายด้วยภาษาง่าย ๆ ตามระดับคำใบ้ข้างบน อาจยกค่าทดลองให้นักเรียนลองไล่เอง (1-2 ประโยค)
✏️ ลองทำแบบนี้: สิ่งที่นักเรียนควรลองทำ/ลองตรวจ 1-2 ข้อ โดยไม่บอกโค้ดที่ถูก`}

กฎ:
- ต้องอ้างถึงจุดผิดพลาดที่ระบบตรวจพบข้างต้นของโจทย์ข้อนี้โดยเฉพาะ ห้ามให้คำแนะนำกว้างๆ ที่ใช้ได้กับทุกโจทย์ ถ้ามีหลายจุด ให้เริ่มจากจุดที่ทำให้โปรแกรมทำงานไม่ได้ก่อน แล้วค่อยเอ่ยถึงจุดอื่นสั้น ๆ
- ห้ามเฉลยเด็ดขาด: ห้ามเขียนโค้ดบรรทัดที่แก้แล้ว ห้ามเขียนโค้ดทั้งโปรแกรม${level < 4 ? ' และห้ามบอกเครื่องหมาย/ค่าตัวเลข/คำสั่งที่ถูกต้องตรง ๆ ให้ใช้คำถามหรือตัวอย่างนอกโจทย์แทน' : ''}
- ถ้าเป็นเคสซ่อน ห้ามเปิดเผย input หรือผลลัพธ์ที่ถูกต้องทั้งหมดของเคสนั้น
- ถ้าจะเอ่ยชื่อระบบคำใบ้ ให้เรียกว่า "AI Scaffolding (คำใบ้)" เท่านั้น ห้ามเรียกตัวเองว่า Socratic Coach
- ตอบเป็นภาษาไทยที่นักเรียนอ่านเข้าใจง่าย ${level === 4 ? 'รวมไม่เกิน 60 คำ' : 'ไม่เกิน 100 คำ'} ใช้ emoji เฉพาะหัวข้อ ไม่ต้องมีคำทักทายหรือคำปิดท้าย`;

    try {
        // fast: no "thinking" on 2.5 models; give up after ~12 s and use the local hint instead
        let response = (await callGeminiApi(prompt, null, { fast: true, maxOutputTokens: 1024, timeoutMs: 8000, totalMs: 12000 })).trim();
        const cleaned = _stripSolutionCode(response, language);
        response = cleaned.text;
        if (!response) throw new Error('empty hint after removing solution code');
        if (cleaned.removed && localHint && !diagnosis) response = `${response}\n\n${localHint}`;
        if (diagnosis && localHint) {
            // Same "which test failed" header as the local hint, so every hint is visibly tied to this failure
            // (level 4 no longer appends the whole local report — it made the hint too long to read)
            response = `${localHint.split('\n')[0]}\n\n${response}`;
        }
        await _logCoachInteraction(uid, 'socratic', `hint_level_${level}`, assignmentTitle,
            `title: ${assignmentTitle}, level: ${level}, diag: ${diagnosis ? diagnosis.category : 'none'}${teacherHint ? ', teacher: yes' : ''}`, response);
        return response;
    } catch (err) {
        // The teacher's level-4 text can be close to the answer, so it is only shown as-is for levels 1-3
        const teacherTxt = teacherHint && level < 4 ? `👩‍🏫 แนวทางจากครู: ${teacherHint}\n\n` : '';
        const fallback = teacherTxt + (localHint || '💡 ลองส่งงานใหม่อีกครั้ง ระบบจะวิเคราะห์ผลการทดสอบเพื่อให้ AI Scaffolding (คำใบ้) ที่ตรงจุด');
        await _logCoachInteraction(uid, 'socratic', `hint_level_${level}_local`, assignmentTitle,
            `title: ${assignmentTitle}, level: ${level}, diag: ${diagnosis ? diagnosis.category : 'none'}, ai_error: ${err.message}`, fallback);
        return fallback;
    }
}

// ── PREDICTIVE RISK ALERT ─────────────────────────────────────────────────────
// Analyzes submission patterns to proactively warn students at risk
async function getPredictiveRiskAlert(uid) {
    try {
        const snap = await db.collection('submissions')
            .where('studentId', '==', uid)
            .orderBy('submittedAt', 'desc')
            .limit(15)
            .get();
        const subs = snap.docs.map(d => d.data());
        if (subs.length < 3) return null;

        const last3Scores = subs.slice(0, 3).map(s => s.score || 0);
        const last5Scores = subs.slice(0, 5).map(s => s.score || 0);
        const avg5 = last5Scores.reduce((a, b) => a + b, 0) / last5Scores.length;
        const allFailed3 = last3Scores.every(s => s < 60);
        const decliningTrend = last3Scores[0] < last3Scores[last3Scores.length - 1] - 15;

        // Count repeated failures on same assignment
        const assignCounts = {};
        subs.forEach(s => {
            if ((s.score || 0) < 60 && s.assignmentId) {
                assignCounts[s.assignmentId] = (assignCounts[s.assignmentId] || 0) + 1;
            }
        });
        const repeatedFail = Object.values(assignCounts).some(c => c >= 3);

        let riskLevel = 'low';
        if (allFailed3 || repeatedFail) riskLevel = 'high';
        else if (avg5 < 50 || decliningTrend) riskLevel = 'medium';

        if (riskLevel === 'low') return null;

        const prompt = `คุณคือ Predictive AI Coach วิเคราะห์ความเสี่ยงการเรียนของนักเรียน

ข้อมูล:
- คะแนน 3 ครั้งล่าสุด: ${last3Scores.join(', ')}%
- คะแนนเฉลี่ย 5 ครั้ง: ${Math.round(avg5)}%
- ระดับความเสี่ยง: ${riskLevel === 'high' ? 'สูง' : 'ปานกลาง'}
- ล้มเหลวซ้ำข้อเดิม: ${repeatedFail ? 'ใช่' : 'ไม่'}

สร้าง alert สั้นๆ ภาษาไทย (2-3 ประโยค) ที่:
1. บอกสถานการณ์ตรงๆ ไม่ตัดสิน
2. แนะนำ 1-2 action ที่ทำได้ทันที (เช่น ลองใช้ "AI Scaffolding (คำใบ้)" ระดับ 2, เล่น Quiz Blitz, ขอให้ครูอธิบาย) — ถ้าพูดถึงคำใบ้ให้เรียกชื่อ "AI Scaffolding (คำใบ้)" ตรงตัว
ใช้ emoji 1 ตัว`;

        try {
            const response = await callGeminiApi(prompt);
            await _logCoachInteraction(uid, 'predictive', `risk_${riskLevel}`, null,
                `avg5: ${Math.round(avg5)}, allFailed3: ${allFailed3}`, response);
            return { riskLevel, message: response, avg5: Math.round(avg5), last3Scores };
        } catch (_) {
            const msg = riskLevel === 'high'
                ? `⚠️ คะแนน 3 ครั้งล่าสุดต่ำกว่า 60% ลองใช้ AI Scaffolding (คำใบ้) ระดับ 2-3 หรือขอให้ครูอธิบายก่อนส่งงานใหม่`
                : `📉 คะแนนมีแนวโน้มลดลง ลองเล่น Quiz Blitz ทบทวน concept ก่อนทำโจทย์ต่อ`;
            return { riskLevel, message: msg, avg5: Math.round(avg5), last3Scores };
        }
    } catch (_) { return null; }
}

// ── 3. ANALYTICS COACH (Explain) ─────────────────────────────────────────────
// Generates weekly insight report from submission history
async function getAnalyticsCoach(uid, displayName) {
    try {
        // Fetch last 20 submissions
        const snap = await db.collection('submissions')
            .where('studentId', '==', uid)
            .orderBy('submittedAt', 'desc')
            .limit(20)
            .get();

        const subs = snap.docs.map(d => d.data());
        if (subs.length === 0) {
            return 'ยังไม่มีข้อมูลการส่งงาน ลองส่งงานก่อนแล้วค่อยขอรายงานนะ 😊';
        }

        const avgScore = Math.round(subs.reduce((s, d) => s + (d.score || 0), 0) / subs.length);
        const passed = subs.filter(d => d.score >= 60).length;
        const recentScores = subs.slice(0, 5).map(d => d.score || 0);
        const trend = recentScores[0] - recentScores[recentScores.length - 1];

        const prompt = `คุณคือ Analytics Coach วิเคราะห์พัฒนาการของ ${displayName}

ข้อมูลล่าสุด 20 ครั้ง:
- คะแนนเฉลี่ย: ${avgScore}%
- ผ่าน (≥60%): ${passed}/${subs.length}
- คะแนน 5 ครั้งล่าสุด: ${recentScores.join(', ')}%
- แนวโน้ม: ${trend > 10 ? 'พัฒนาขึ้น' : trend < -10 ? 'ลดลง' : 'คงที่'}

เขียนรายงานวิเคราะห์ภาษาไทยสั้นๆ (ไม่เกิน 5 ประโยค) ประกอบด้วย:
1. สิ่งที่ทำได้ดี (บวก)
2. จุดที่ควรพัฒนา
3. เป้าหมายสัปดาห์หน้า (1 ข้อที่ทำได้จริง)
ใช้ emoji เหมาะสม`;

        const response = await callGeminiApi(prompt);
        await _logCoachInteraction(uid, 'analytics', 'weekly_report', null,
            `avgScore: ${avgScore}, passed: ${passed}/${subs.length}`, response);
        return response;
    } catch (err) {
        console.warn('[aiCoach] analytics error:', err);
        return '❌ ไม่สามารถโหลดรายงานได้ในขณะนี้';
    }
}

// ── 4. DIAGNOSTIC COACH (Evaluate) ───────────────────────────────────────────
// Analyzes overall weak areas and generates Personal Learning Path
async function getDiagnosticCoach(uid, displayName) {
    try {
        // Fetch all submissions + grades
        const [subSnap, gradeSnap] = await Promise.all([
            db.collection('submissions').where('studentId', '==', uid).orderBy('submittedAt', 'desc').limit(30).get(),
            db.collection('grades').where('studentId', '==', uid).get(),
        ]);

        const subs = subSnap.docs.map(d => d.data());
        const grades = gradeSnap.docs.map(d => d.data());

        if (subs.length === 0) {
            return { summary: 'ยังไม่มีข้อมูลพอ ส่งงานอย่างน้อย 3 ข้อแล้วค่อยวิเคราะห์นะ 🎯', path: [] };
        }

        const avgScore = Math.round(subs.reduce((s, d) => s + (d.score || 0), 0) / subs.length);
        const failedAssignments = subs.filter(d => d.score < 60).length;
        const playerStats = await getPlayerStats(uid).catch(() => ({}));

        const prompt = `คุณคือ Diagnostic Coach วิเคราะห์ภาพรวมการเรียนของ ${displayName}

ข้อมูลรวม:
- ส่งงานทั้งหมด: ${subs.length} ครั้ง
- ผ่านเกณฑ์ 60%: ${subs.filter(d => d.score >= 60).length} ครั้ง
- คะแนนเฉลี่ยรวม: ${avgScore}%
- ส่งไม่ผ่าน: ${failedAssignments} ครั้ง
- XP สะสม: ${playerStats.xp || 0}
- Streak ปัจจุบัน: ${playerStats.streakDays || 0} วัน

วิเคราะห์และสร้าง Learning Path เป็น JSON:
{
  "summary": "สรุปภาพรวม 2-3 ประโยคภาษาไทย",
  "strengths": ["จุดแข็ง 1", "จุดแข็ง 2"],
  "weaknesses": ["จุดอ่อน 1", "จุดอ่อน 2"],
  "path": [
    {"label": "ฝึก Loop", "type": "practice", "priority": "high"},
    {"label": "ทบทวน Array", "type": "review", "priority": "medium"}
  ]
}`;

        const raw = await callGeminiApi(prompt);
        let parsed;
        try {
            parsed = JSON.parse(raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim());
        } catch (_) {
            parsed = { summary: raw, path: [] };
        }

        await _logCoachInteraction(uid, 'diagnostic', 'full_analysis', null,
            `avgScore: ${avgScore}, subs: ${subs.length}`, parsed.summary || raw);
        return parsed;
    } catch (err) {
        console.warn('[aiCoach] diagnostic error:', err);
        return { summary: '❌ วิเคราะห์ไม่สำเร็จในขณะนี้', path: [] };
    }
}

// ── 5. CHALLENGE COACH (Elaborate) ───────────────────────────────────────────
// Triggered after score ≥ 90% — suggests harder extension problems
async function getChallengeCoach(uid, assignmentTitle, language, score) {
    const prompt = `คุณคือ Challenge Coach ที่ Push Zone of Proximal Development

นักเรียนเพิ่งผ่านโจทย์ "${assignmentTitle}" ด้วยคะแนน ${score}% ภาษา ${language}

สร้าง Challenge Extension สั้นๆ:
1. โจทย์เพิ่มเติม (1-2 ประโยค) ที่ยากกว่าเดิมเล็กน้อย
2. คำแนะนำ concept ที่ควรเรียนต่อ (1 ข้อ)

ภาษาไทย ไม่เกิน 100 คำ ใช้ emoji 1 ตัว`;

    try {
        const response = await callGeminiApi(prompt);
        await _logCoachInteraction(uid, 'challenge', `score_${score}`, assignmentTitle,
            `title: ${assignmentTitle}, score: ${score}`, response);
        return response;
    } catch (err) {
        return `🚀 เยี่ยมมาก! ลองเพิ่มความยากด้วยการรับ input จากผู้ใช้หลายๆ ค่า หรือลองใช้ array แทนตัวแปรเดี่ยว`;
    }
}

// ── Expose globals ────────────────────────────────────────────────────────────
window.getMindsetCoach       = getMindsetCoach;
window.getSocraticHint       = getSocraticHint;
window.getAnalyticsCoach     = getAnalyticsCoach;
window.getDiagnosticCoach    = getDiagnosticCoach;
window.getChallengeCoach     = getChallengeCoach;
window.getPredictiveRiskAlert = getPredictiveRiskAlert;
