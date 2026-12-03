/**
 * js/studio/content/templates.js — ข้อมูลประจำ template ของ APCC Studio (v6.0)
 *
 * หลักการ PAAC+D: D (ออกแบบรายวิชาเพื่อสร้างผลงาน), A₂ (ใช้กับของจริง)
 * ใช้แปลงชุดโจทย์ JSON เป็น assignments ให้หน่วย/แผน คะแนนดิบ และความยาก
 * ตรงกับโจทย์ ว23207 ที่ครูนำเข้าไว้ในระบบแล้ว (ตรวจเทียบเมื่อ 13 พ.ย. 2569)
 */

const _W207_U = {
    1: 'หน่วยที่ 1 นวัตกรรมรอบตัวกับไพทอนก้าวแรก',
    2: 'หน่วยที่ 2 ตัดสินใจและทำซ้ำ — เข้าใจผู้ใช้',
    3: 'หน่วยที่ 3 จัดการข้อมูล — นิยามปัญหาและไอเดีย',
    4: 'หน่วยที่ 4 สร้างต้นแบบนวัตกรรม',
    5: 'หน่วยที่ 5 ทดสอบและปรับปรุง',
    6: 'หน่วยที่ 6 แบ่งปันนวัตกรรม',
};

const STUDIO_TEMPLATE_CONTENT = {
    w23207: {
        sourceTemplate: 'w23207@1',
        language: 'python',
        // แผน → [หน่วย, หัวข้อ] ตาม directoryTree ของรายวิชาจริง
        plans: {
            1:  [_W207_U[1], 'แผนที่ 1 นวัตกรรมดิจิทัลคืออะไร และก้าวแรกกับ APCC'],
            2:  [_W207_U[1], 'แผนที่ 2 รับข้อมูลด้วย input ตัวแปร และการตั้งทีมนวัตกรรม'],
            3:  [_W207_U[1], 'แผนที่ 3 การคำนวณด้วยไพทอน และวิเคราะห์นวัตกรรมตัวอย่าง'],
            4:  [_W207_U[2], 'แผนที่ 4 ตัดสินใจด้วย if-else และสำรวจปัญหาในโรงเรียน'],
            5:  [_W207_U[2], 'แผนที่ 5 เงื่อนไขหลายทาง if-elif-else และสัมภาษณ์ผู้ใช้'],
            6:  [_W207_U[2], 'แผนที่ 6 ทำซ้ำด้วย for และ while และแผนที่ความเห็นอกเห็นใจ'],
            7:  [_W207_U[3], 'แผนที่ 7 ลิสต์ และการนิยามปัญหา'],
            8:  [_W207_U[3], 'แผนที่ 8 ฟังก์ชัน และการระดมไอเดีย'],
            9:  [_W207_U[3], 'แผนที่ 9 ประมวลผลข้อมูลในลิสต์ และต้นแบบกระดาษ'],
            10: [_W207_U[4], 'แผนที่ 10 รู้จัก Project Kit และรันต้นแบบตั้งต้น'],
            11: [_W207_U[4], 'แผนที่ 11 ต้นแบบรุ่น v0.1: หน้าจอหลักและฟังก์ชันแรก'],
            12: [_W207_U[4], 'แผนที่ 12 ต้นแบบรุ่น v0.5: ฟังก์ชันหลักครบ'],
            13: [_W207_U[4], 'แผนที่ 13 ต้นแบบรุ่น v1.0: ใช้งานง่ายและทดสอบในทีม'],
            14: [_W207_U[4], 'แผนที่ 14 อธิบายโค้ดของฉัน (Explain-Back) และใช้ AI อย่างรับผิดชอบ'],
            15: [_W207_U[5], 'แผนที่ 15 วางแผนการทดสอบและทดสอบกับผู้ใช้รอบที่ 1'],
            16: [_W207_U[5], 'แผนที่ 16 วิเคราะห์ผลการทดสอบและปรับปรุงรุ่น v2.0'],
            17: [_W207_U[5], 'แผนที่ 17 ทดสอบรอบที่ 2 และสรุปหลักฐานการพัฒนา'],
            18: [_W207_U[6], 'แผนที่ 18 เตรียมการนำเสนอและแฟ้มสะสมผลงาน'],
            19: [_W207_U[6], 'แผนที่ 19 Innovation Fair แบ่งปันนวัตกรรม'],
            20: [_W207_U[6], 'แผนที่ 20 สะท้อนผลการเรียนรู้และแนวทางต่อยอด'],
        },
        // ข้อสอบ (plan 0) แยกตามรหัส
        examGroups: {
            MID: [_W207_U[3], 'สอบกลางภาค (ปฏิบัติ)'],
            FIN: [_W207_U[6], 'สอบปลายภาค (ปฏิบัติ)'],
        },
        rawScoreOverrides: { 'W207-MID-4': 2, 'W207-FIN-4': 2 },
        // ให้นักเรียนเห็นตัวอย่างอย่างน้อย 2 กรณี (ถ้ามี 3 กรณีขึ้นไป) — ตรงกับรายวิชาจริงทุกข้อ
        minVisibleTests: 2,
        // ด่านทักษะ (ใช้ใน Phase 3): แผน → skillTag
        skillByPlan: { 1: 'io', 2: 'io', 3: 'io', 4: 'condition', 5: 'condition', 6: 'loop', 7: 'list', 8: 'function', 9: 'list' },
    },
    w23103_ch2: {
        sourceTemplate: 'w23103_ch2@1',
        language: 'python',
        plans: {
            3: ['บทที่ 2 สร้างสรรค์ผลงานด้วยภาษาไพทอน', 'ชั่วโมงที่ 3 ตัวแปร การรับ-แสดงผล และเงื่อนไข'],
            4: ['บทที่ 2 สร้างสรรค์ผลงานด้วยภาษาไพทอน', 'ชั่วโมงที่ 4 ฟังก์ชัน และส่วนประมวลผลของแอป GUI'],
        },
        examGroups: {},
        rawScoreOverrides: {},
        skillByPlan: { 3: 'condition', 4: 'function' },
    },
    // ติวแข่งขัน C++ — ชุดโจทย์สร้างจาก tools/studio/build_cpp_pack.py (เฉลยตรวจด้วย g++ ครบทุก test case)
    cpp_contest: {
        sourceTemplate: 'cpp_contest@1',
        language: 'cpp',
        plans: {
            1: ['หน่วยที่ 1 พื้นฐาน C++ การรับ-แสดงผล และชนิดข้อมูล', 'ชุดฝึก 1 cin/cout, long long, setprecision'],
            2: ['หน่วยที่ 2 การตัดสินใจ', 'ชุดฝึก 2 if-else และตัวดำเนินการตรรกะ'],
            3: ['หน่วยที่ 3 การทำซ้ำ', 'ชุดฝึก 3 while, for และลูปซ้อน'],
            4: ['หน่วยที่ 4 อาร์เรย์และผลรวมสะสม', 'ชุดฝึก 4 vector, อาร์เรย์นับ, prefix sum'],
            5: ['หน่วยที่ 5 สตริง', 'ชุดฝึก 5 string, getline, stringstream'],
            6: ['หน่วยที่ 6 ฟังก์ชันและการเรียกซ้ำ', 'ชุดฝึก 6 ฟังก์ชัน, recursion, memoization'],
            7: ['หน่วยที่ 7 การเรียงลำดับและ STL', 'ชุดฝึก 7 sort, comparator, map'],
            8: ['หน่วยที่ 8 อัลกอริทึมสำหรับการแข่งขัน', 'ชุดฝึก 8 binary search, greedy, DP'],
        },
        examGroups: {},
        rawScoreOverrides: {},
        minVisibleTests: 2,
        skillByPlan: { 1: 'io', 2: 'condition', 3: 'loop', 4: 'array', 5: 'string', 6: 'function', 7: 'stl', 8: 'algorithm' },
    },
};

// ค่าเริ่มต้นเมื่อไม่รู้จัก template
const STUDIO_TEMPLATE_FALLBACK = {
    sourceTemplate: 'generic@1', language: 'python', plans: {}, examGroups: {}, rawScoreOverrides: {}, skillByPlan: {}, minVisibleTests: 0,
};

// ระดับในไฟล์ → difficulty ที่ระบบเดิมใช้ (คงภาษาไทยไว้ เพื่อให้หน้าเดิมแสดงผลถูก)
const STUDIO_LEVEL_MAP = {
    'ง่าย':    { difficulty: 'ง่าย',    rawScore: 1 },
    'ปานกลาง': { difficulty: 'ปานกลาง', rawScore: 2 },
    'ท้าทาย':  { difficulty: 'ยาก',     rawScore: 3 },
    'ยาก':     { difficulty: 'ยาก',     rawScore: 3 },
    'สอบ':     { difficulty: 'ปานกลาง', rawScore: 1 },
};

// ไฟล์ชุดโจทย์ที่มีในโปรเจกต์ (เลือกได้จากหน้า Template Manager)
const STUDIO_SAMPLE_PACKS = [
    { file: 'docs/import-samples/apcc_problems_w23207.json',     templateId: 'w23207',     label: 'ว23207 นวัตกรรมดิจิทัล — 57 ข้อ' },
    { file: 'docs/import-samples/apcc_problems_w23103_ch2.json', templateId: 'w23103_ch2', label: 'ว23103 บทที่ 2 — 10 ข้อ' },
    { file: 'docs/import-samples/apcc_problems_cpp_contest.json', templateId: 'cpp_contest', label: 'ติวแข่งขัน C++ — 28 ข้อ (8 หน่วย)' },
];

window.STUDIO_TEMPLATE_CONTENT = STUDIO_TEMPLATE_CONTENT;
window.STUDIO_TEMPLATE_FALLBACK = STUDIO_TEMPLATE_FALLBACK;
window.STUDIO_LEVEL_MAP = STUDIO_LEVEL_MAP;
window.STUDIO_SAMPLE_PACKS = STUDIO_SAMPLE_PACKS;
