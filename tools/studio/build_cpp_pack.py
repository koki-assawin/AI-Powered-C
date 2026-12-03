# -*- coding: utf-8 -*-
"""
tools/studio/build_cpp_pack.py — สร้างชุดโจทย์ APCC Studio ภาษา C++ (template: cpp_contest)

  python tools/studio/build_cpp_pack.py            # เขียน docs/import-samples/apcc_problems_cpp_contest.json
  python tools/studio/build_cpp_pack.py --verify   # + คอมไพล์เฉลย C++ ด้วย g++ แล้วเทียบกับทุก test case

expected_output ทุกกรณีคำนวณจาก "เฉลยอ้างอิงภาษา Python" ที่เขียนแยกจากเฉลย C++
แล้ว --verify ตรวจว่าเฉลย C++ ให้ผลตรงกัน (สองเฉลยเขียนอิสระต่อกัน จึงจับข้อผิดพลาดได้ทั้งสองฝั่ง)
โจทย์ Parsons: บรรทัดในฟิลด์ parsons.lines ต่อกันต้องเท่ากับ solution ทุกตัวอักษร (ตรวจใน --verify)
"""
import json, math, os, subprocess, sys, tempfile
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'docs', 'import-samples', 'apcc_problems_cpp_contest.json')
COURSE = 'ติวแข่งขัน C++'
HDR = '#include <bits/stdc++.h>\nusing namespace std;\n\n'
STARTER = HDR + 'int main() {\n    // เขียนโค้ดที่นี่\n\n    return 0;\n}\n'

P = []  # ชุดโจทย์


def add(pid, plan, title, level, concept, desc, inf, outf, sol, ref, tests, hints, nvis=2, parsons=None, starter=STARTER):
    P.append(dict(id=pid, plan=plan, title=title, level=level, concept=concept, description=desc,
                  input_format=inf, output_format=outf, solution=sol, ref=ref, tests=tests,
                  hints=hints, nvis=nvis, parsons=parsons, starter=starter))


def lines(s):
    return s.split('\n')


def toks(s):
    return s.split()


# ───────────────────────── หน่วยที่ 1 พื้นฐาน I/O และชนิดข้อมูล ─────────────────────────
add('CPP-01-1', 1, 'ผลบวกและผลคูณจำนวนใหญ่', 'ง่าย', 'cin cout long long overflow',
    'รับจำนวนเต็ม a และ b แล้วแสดงผลบวกในบรรทัดแรก และผลคูณในบรรทัดที่สอง\nระวัง: ผลคูณอาจมีค่าถึง 10^18 ซึ่งเกินขอบเขตของ int',
    'จำนวนเต็ม a b (|a|, |b| ≤ 10^9) คั่นด้วยช่องว่าง', 'บรรทัดที่ 1 ผลบวก บรรทัดที่ 2 ผลคูณ',
    HDR + 'int main() {\n    long long a, b;\n    cin >> a >> b;\n    cout << a + b << "\\n";\n    cout << a * b << "\\n";\n    return 0;\n}\n',
    lambda s: (lambda a, b: f'{a + b}\n{a * b}\n')(*map(int, toks(s))),
    ['3 4', '-5 12', '1000000000 1000000000', '-1000000000 999999999', '0 7'],
    ['int เก็บได้ประมาณ ±2.1 × 10^9 เท่านั้น ผลคูณ 10^9 × 10^9 จะเกินหรือไม่',
     'ใช้ชนิดข้อมูล long long ซึ่งเก็บได้ประมาณ ±9.2 × 10^18',
     'ถ้าประกาศ a, b เป็น int แล้วคูณกัน ผลจะล้นก่อนถูกเก็บลง long long — ให้ประกาศตัวแปรเป็น long long ตั้งแต่แรก',
     'long long a, b; cin >> a >> b; แล้ว cout << a + b << "\\n" << a * b << "\\n";'])

_p12 = HDR.rstrip('\n').split('\n')[:2] + [
    'int main() {', '    long long a, b;', '    cin >> a >> b;', '    cout << a + b << "\\n";', '    return 0;', '}']
add('CPP-01-2', 1, 'เรียงโค้ดหาผลบวก (Parsons)', 'ง่าย', 'program structure cin cout',
    'เรียงบรรทัดโค้ดให้เป็นโปรแกรม C++ ที่สมบูรณ์ ซึ่งรับจำนวนเต็ม 2 จำนวน (อาจมีค่าถึง 10^12) แล้วแสดงผลบวก',
    'จำนวนเต็ม a b', 'ผลบวก a + b',
    '\n'.join(_p12) + '\n',
    lambda s: f'{sum(map(int, toks(s)))}\n',
    ['2 3', '-10 4', '1000000000000 999999999999'],
    ['โปรแกรม C++ เริ่มจาก #include และ using namespace std; ก่อน main เสมอ',
     'ภายใน main ต้องประกาศตัวแปร → รับค่า → แสดงผล → return 0;',
     'ค่า 10^12 เกินขอบเขต int จึงต้องใช้ long long และ cin ใช้ >> ไม่ใช่ <<',
     'บรรทัดหลอกคือ int a, b; และ cin << a << b;'],
    parsons=dict(lines=_p12, distractors=['    int a, b;', '    cin << a << b;'], indentRequired=False),
    starter='')

add('CPP-01-3', 1, 'พื้นที่วงกลม', 'ง่าย', 'double fixed setprecision',
    'รับรัศมี r ของวงกลม แล้วแสดงพื้นที่ทศนิยม 2 ตำแหน่ง (ใช้ π = acos(-1))',
    'จำนวนจริง r (0 < r ≤ 10^4)', 'พื้นที่ทศนิยม 2 ตำแหน่ง',
    HDR + 'int main() {\n    double r;\n    cin >> r;\n    const double PI = acos(-1);\n    cout << fixed << setprecision(2) << PI * r * r << "\\n";\n    return 0;\n}\n',
    lambda s: f'{math.pi * float(s) * float(s):.2f}\n',
    ['1', '2.5', '10', '0.3', '1234.56'],
    ['พื้นที่วงกลม = π × r × r และ r อาจเป็นทศนิยม จึงใช้ double',
     'ค่า π ที่แม่นยำหาได้จาก acos(-1)',
     'การแสดงทศนิยมจำนวนตำแหน่งคงที่ใช้ fixed คู่กับ setprecision(จำนวนตำแหน่ง)',
     'cout << fixed << setprecision(2) << PI * r * r << "\\n";'])

add('CPP-01-4', 1, 'แปลงวินาทีเป็นเวลา', 'ปานกลาง', 'div mod setw setfill',
    'รับจำนวนวินาที s แล้วแสดงในรูป HH:MM:SS (แต่ละส่วนเป็นเลข 2 หลัก เติม 0 ข้างหน้า)',
    'จำนวนเต็ม s (0 ≤ s < 360000)', 'เวลา HH:MM:SS',
    HDR + 'int main() {\n    int s;\n    cin >> s;\n    int h = s / 3600, m = s % 3600 / 60, sec = s % 60;\n    cout << setfill(\'0\') << setw(2) << h << ":" << setw(2) << m << ":" << setw(2) << sec << "\\n";\n    return 0;\n}\n',
    lambda s: (lambda x: f'{x // 3600:02d}:{x % 3600 // 60:02d}:{x % 60:02d}\n')(int(s)),
    ['3661', '59', '0', '86399', '359999'],
    ['1 ชั่วโมง = 3600 วินาที และ 1 นาที = 60 วินาที',
     'ชั่วโมง = s / 3600 (หารปัดเศษทิ้ง) ส่วนที่เหลือหาด้วย % ',
     'นาที = (s % 3600) / 60 และวินาที = s % 60',
     'เติม 0 ข้างหน้าด้วย setfill(\'0\') และ setw(2) — setw มีผลกับค่าถัดไปค่าเดียว จึงต้องใส่ก่อนทุกส่วน'])

# ───────────────────────── หน่วยที่ 2 การตัดสินใจ ─────────────────────────
def _grade(x):
    for lo, g in [(80, '4'), (75, '3.5'), (70, '3'), (65, '2.5'), (60, '2'), (55, '1.5'), (50, '1')]:
        if x >= lo:
            return g
    return '0'


add('CPP-02-1', 2, 'ตัดเกรด 8 ระดับ', 'ง่าย', 'if else-if ladder',
    'รับคะแนน 0–100 แล้วแสดงเกรด: 80 ขึ้นไป 4, 75–79 3.5, 70–74 3, 65–69 2.5, 60–64 2, 55–59 1.5, 50–54 1, ต่ำกว่า 50 ได้ 0',
    'จำนวนเต็ม 0–100', 'เกรด',
    HDR + 'int main() {\n    int x;\n    cin >> x;\n    if (x >= 80) cout << "4";\n    else if (x >= 75) cout << "3.5";\n    else if (x >= 70) cout << "3";\n    else if (x >= 65) cout << "2.5";\n    else if (x >= 60) cout << "2";\n    else if (x >= 55) cout << "1.5";\n    else if (x >= 50) cout << "1";\n    else cout << "0";\n    cout << "\\n";\n    return 0;\n}\n',
    lambda s: _grade(int(s)) + '\n',
    ['85', '77', '50', '49', '100', '64', '0'], nvis=3,
    hints=['ตรวจจากช่วงคะแนนสูงสุดลงมา จะได้ไม่ต้องเขียนเงื่อนไขสองฝั่ง',
           'ใช้ if ... else if ... else เพื่อให้เข้าเงื่อนไขเดียวเท่านั้น',
           'ระวังขอบ เช่น 80 ต้องได้ 4 และ 79 ต้องได้ 3.5 จึงใช้ >=',
           'เกรด 3.5 ให้แสดงเป็นข้อความ "3.5" จะไม่มีปัญหาเรื่องทศนิยม'])

add('CPP-02-2', 2, 'ปีอธิกสุรทิน (พ.ศ.)', 'ปานกลาง', 'logical operators && || %',
    'รับปี พ.ศ. แล้วแปลงเป็น ค.ศ. (ลบ 543) จากนั้นตรวจว่าเป็นปีอธิกสุรทิน (กุมภาพันธ์มี 29 วัน) หรือไม่\nปีอธิกสุรทิน: หารด้วย 4 ลงตัว แต่ไม่ลงตัวด้วย 100 หรือหารด้วย 400 ลงตัว',
    'จำนวนเต็มปี พ.ศ. (544–9999)', 'YES หรือ NO',
    HDR + 'int main() {\n    int be;\n    cin >> be;\n    int y = be - 543;\n    bool leap = (y % 4 == 0 && y % 100 != 0) || y % 400 == 0;\n    cout << (leap ? "YES" : "NO") << "\\n";\n    return 0;\n}\n',
    lambda s: (lambda y: 'YES\n' if (y % 4 == 0 and y % 100 != 0) or y % 400 == 0 else 'NO\n')(int(s) - 543),
    ['2567', '2569', '2543', '2643', '2443'],
    ['แปลง พ.ศ. เป็น ค.ศ. ก่อน: ค.ศ. = พ.ศ. − 543',
     'เงื่อนไขมีสองกรณีเชื่อมด้วย "หรือ" (||)',
     'กรณีแรก: y % 4 == 0 && y % 100 != 0 กรณีที่สอง: y % 400 == 0',
     'ทดสอบด้วย ค.ศ. 2000 (YES) และ 2100 (NO) — คือ พ.ศ. 2543 และ 2643'])

_p23 = HDR.rstrip('\n').split('\n')[:2] + [
    'int main() {', '    int a, b, c;', '    cin >> a >> b >> c;', '    int mx = a;',
    '    if (b > mx) mx = b;', '    if (c > mx) mx = c;', '    cout << mx << "\\n";', '    return 0;', '}']
add('CPP-02-3', 2, 'เรียงโค้ดหาค่ามากที่สุด (Parsons)', 'ง่าย', 'if comparison',
    'เรียงบรรทัดโค้ดให้โปรแกรมรับจำนวนเต็ม 3 จำนวน แล้วแสดงค่ามากที่สุด',
    'จำนวนเต็ม 3 จำนวน', 'ค่ามากที่สุด',
    '\n'.join(_p23) + '\n',
    lambda s: f'{max(map(int, toks(s)))}\n',
    ['3 9 4', '-1 -7 -3', '5 5 2', '1 2 3'],
    ['เริ่มจากสมมติว่าตัวแรกมากที่สุดก่อน (mx = a)',
     'จากนั้นเทียบตัวที่เหลือทีละตัวกับ mx ไม่ใช่เทียบกันเอง',
     'บรรทัดหลอกเทียบ c กับ b ซึ่งให้ผลผิดเมื่อ a มากที่สุด',
     'ลำดับ: ประกาศ → รับค่า → mx = a → เทียบ b → เทียบ c → แสดงผล'],
    parsons=dict(lines=_p23, distractors=['    if (c > b) mx = c;'], indentRequired=False), starter='')


def _tri(s):
    a, b, c = sorted(map(int, toks(s)))
    if a + b <= c:
        return 'Not a triangle\n'
    if a == c:
        return 'Equilateral\n'
    if a == b or b == c:
        return 'Isosceles\n'
    return 'Scalene\n'


add('CPP-02-4', 2, 'ชนิดของรูปสามเหลี่ยม', 'ปานกลาง', 'nested if triangle inequality',
    'รับความยาวด้าน 3 ด้าน แล้วบอกชนิดของรูปสามเหลี่ยม\n- ถ้าประกอบเป็นสามเหลี่ยมไม่ได้ (ผลบวกสองด้านใดๆ ต้องมากกว่าด้านที่เหลือ) แสดง Not a triangle\n- ด้านเท่า Equilateral, หน้าจั่ว Isosceles, ด้านไม่เท่า Scalene',
    'จำนวนเต็มบวก 3 จำนวน (≤ 10^9)', 'Not a triangle / Equilateral / Isosceles / Scalene',
    HDR + 'int main() {\n    long long a, b, c;\n    cin >> a >> b >> c;\n    if (a + b <= c || a + c <= b || b + c <= a) cout << "Not a triangle";\n    else if (a == b && b == c) cout << "Equilateral";\n    else if (a == b || b == c || a == c) cout << "Isosceles";\n    else cout << "Scalene";\n    cout << "\\n";\n    return 0;\n}\n',
    _tri,
    ['3 4 5', '2 2 2', '5 5 8', '1 2 3', '1000000000 1000000000 1000000000', '7 3 3'], nvis=3,
    hints=['ต้องตรวจว่าเป็นสามเหลี่ยมได้หรือไม่ "ก่อน" ตรวจชนิด',
           'สามเหลี่ยมได้เมื่อ a + b > c และ a + c > b และ b + c > a (ถ้าเท่ากันพอดีจะเป็นเส้นตรง)',
           'ด้าน 10^9 สามด้านบวกกันเกิน int — ใช้ long long',
           'ตรวจด้านเท่า (a == b && b == c) ก่อนหน้าจั่ว เพราะด้านเท่าก็มีสองด้านเท่ากันเช่นกัน'])

# ───────────────────────── หน่วยที่ 3 การทำซ้ำ ─────────────────────────
add('CPP-03-1', 3, 'ผลรวมเลขโดด', 'ง่าย', 'while % /',
    'รับจำนวนเต็มไม่ติดลบ n แล้วแสดงผลรวมของเลขโดดทุกหลัก เช่น 1234 → 10',
    'จำนวนเต็ม 0 ≤ n ≤ 10^18', 'ผลรวมเลขโดด',
    HDR + 'int main() {\n    long long n;\n    cin >> n;\n    int sum = 0;\n    while (n > 0) {\n        sum += n % 10;\n        n /= 10;\n    }\n    cout << sum << "\\n";\n    return 0;\n}\n',
    lambda s: f'{sum(int(ch) for ch in s.strip())}\n',
    ['1234', '0', '9', '1000000000000000000', '987654321987654321'],
    ['n % 10 คือหลักหน่วย และ n / 10 คือการตัดหลักหน่วยทิ้ง',
     'ทำซ้ำจนกว่า n จะเป็น 0 — ใช้ while',
     'n อาจมีถึง 19 หลัก ต้องใช้ long long',
     'while (n > 0) { sum += n % 10; n /= 10; }'])


def _isp(n):
    if n < 2:
        return False
    i = 2
    while i * i <= n:
        if n % i == 0:
            return False
        i += 1
    return True


add('CPP-03-2', 3, 'จำนวนเฉพาะ', 'ปานกลาง', 'loop to sqrt(n) break',
    'รับจำนวนเต็ม n แล้วตรวจว่าเป็นจำนวนเฉพาะหรือไม่\nเวลาจำกัด: n อาจมีค่าถึง 10^12 จึงวนถึง n ไม่ทัน ต้องวนถึง √n เท่านั้น',
    'จำนวนเต็ม 1 ≤ n ≤ 10^12', 'YES หรือ NO',
    HDR + 'int main() {\n    long long n;\n    cin >> n;\n    bool prime = n >= 2;\n    for (long long i = 2; i * i <= n; i++) {\n        if (n % i == 0) { prime = false; break; }\n    }\n    cout << (prime ? "YES" : "NO") << "\\n";\n    return 0;\n}\n',
    lambda s: 'YES\n' if _isp(int(s)) else 'NO\n',
    ['7', '1', '2', '91', '999999999989', '1000000000000'],
    ['1 ไม่ใช่จำนวนเฉพาะ และ 2 เป็นจำนวนเฉพาะ',
     'ถ้า n มีตัวหาร d ที่มากกว่า √n จะมีตัวหารคู่ n/d ที่น้อยกว่า √n เสมอ',
     'ใช้เงื่อนไข i * i <= n แทน i <= sqrt(n) เพื่อเลี่ยงปัญหาทศนิยม และให้ i เป็น long long',
     'เจอตัวหารเมื่อไรให้ break ได้ทันที'], nvis=3)

_p33 = HDR.rstrip('\n').split('\n')[:2] + [
    'int main() {', '    int n;', '    cin >> n;', '    for (int i = 1; i <= n; i++) {',
    '        for (int j = 1; j <= i; j++) {', '            cout << "*";', '        }',
    '        cout << "\\n";', '    }', '    return 0;', '}']
add('CPP-03-3', 3, 'เรียงโค้ดสามเหลี่ยมดาว (Parsons)', 'ปานกลาง', 'nested for',
    'เรียงบรรทัดโค้ดให้โปรแกรมรับ n แล้วพิมพ์สามเหลี่ยมดาว n แถว แถวที่ i มีดาว i ดวง\n(ดูการย่อหน้าของแต่ละบรรทัดเป็นตัวช่วยว่าอยู่ในลูปชั้นใด)',
    'จำนวนเต็ม 1 ≤ n ≤ 20', 'สามเหลี่ยมดาว n แถว',
    '\n'.join(_p33) + '\n',
    lambda s: ''.join('*' * i + '\n' for i in range(1, int(s) + 1)),
    ['3', '1', '5'],
    ['ลูปนอกนับแถว i = 1..n ลูปในนับดาวในแถวนั้น',
     'แถวที่ i มีดาว i ดวง ลูปในจึงวนถึง i ไม่ใช่ n',
     'ขึ้นบรรทัดใหม่หลังจบลูปใน (ยังอยู่ในลูปนอก)',
     'ดูการย่อหน้า: บรรทัดที่เยื้อง 12 ช่องอยู่ในลูปใน บรรทัดที่เยื้อง 8 ช่องอยู่ในลูปนอก'],
    parsons=dict(lines=_p33, distractors=['        for (int j = 1; j <= n; j++) {'], indentRequired=False), starter='')

add('CPP-03-4', 3, 'ห.ร.ม. และ ค.ร.น.', 'ปานกลาง', 'Euclid while long long',
    'รับจำนวนเต็มบวก a และ b แล้วแสดง ห.ร.ม. และ ค.ร.น. คั่นด้วยช่องว่าง (ใช้ขั้นตอนวิธีของยูคลิด)',
    'จำนวนเต็มบวก a b (≤ 10^9)', 'ห.ร.ม. ค.ร.น.',
    HDR + 'int main() {\n    long long a, b;\n    cin >> a >> b;\n    long long x = a, y = b;\n    while (y != 0) {\n        long long r = x % y;\n        x = y;\n        y = r;\n    }\n    cout << x << " " << a / x * b << "\\n";\n    return 0;\n}\n',
    lambda s: (lambda a, b: f'{math.gcd(a, b)} {a * b // math.gcd(a, b)}\n')(*map(int, toks(s))),
    ['12 18', '7 5', '100 10', '1000000000 999999999', '1 1'],
    ['ยูคลิด: gcd(a, b) = gcd(b, a % b) และ gcd(a, 0) = a',
     'วนด้วย while จนตัวหารเป็น 0 อย่าลืมเก็บ a, b เดิมไว้ใช้คำนวณ ค.ร.น.',
     'ค.ร.น. = a × b / ห.ร.ม. แต่ a × b อาจถึง 10^18',
     'คำนวณ a / g * b (หารก่อนคูณ) และใช้ long long'])

# ───────────────────────── หน่วยที่ 4 อาร์เรย์ ─────────────────────────
add('CPP-04-1', 4, 'ค่ามาก ค่าน้อย และค่าเฉลี่ย', 'ง่าย', 'array/vector loop',
    'รับจำนวนเต็ม n ตัว แล้วแสดงค่ามากที่สุด ค่าน้อยที่สุด (บรรทัดละค่า) และค่าเฉลี่ยทศนิยม 2 ตำแหน่ง',
    'บรรทัดแรก n (1 ≤ n ≤ 10^5) บรรทัดที่สอง จำนวนเต็ม n ตัว (|x| ≤ 10^9)', '3 บรรทัด: ค่ามาก ค่าน้อย ค่าเฉลี่ย',
    HDR + 'int main() {\n    int n;\n    cin >> n;\n    vector<long long> a(n);\n    for (auto &x : a) cin >> x;\n    long long mx = a[0], mn = a[0], sum = 0;\n    for (long long x : a) {\n        mx = max(mx, x);\n        mn = min(mn, x);\n        sum += x;\n    }\n    cout << mx << "\\n" << mn << "\\n";\n    cout << fixed << setprecision(2) << (double)sum / n << "\\n";\n    return 0;\n}\n',
    lambda s: (lambda a: f'{max(a)}\n{min(a)}\n{sum(a) / len(a):.2f}\n')(list(map(int, toks(s)[1:]))),
    ['5\n3 8 1 9 4', '1\n-7', '4\n-1 -2 -3 -4', '3\n1000000000 1000000000 1000000000'],
    ['เก็บข้อมูลใน vector<long long> a(n) แล้ววนรับค่า',
     'ตั้งค่าเริ่มต้นของค่ามาก/ค่าน้อยเป็น a[0] (ไม่ใช่ 0 เพราะข้อมูลอาจติดลบทั้งหมด)',
     'ผลรวม 10^5 ตัว ตัวละ 10^9 เกิน int ต้องใช้ long long',
     'ค่าเฉลี่ยต้องแปลงเป็น double ก่อนหาร: (double)sum / n แล้วใช้ fixed << setprecision(2)'])


def _prefix(s):
    t = list(map(int, toks(s)))
    n, q = t[0], t[1]
    a = t[2:2 + n]
    ps = [0]
    for x in a:
        ps.append(ps[-1] + x)
    out, k = [], 2 + n
    for _ in range(q):
        l, r = t[k], t[k + 1]
        k += 2
        out.append(str(ps[r] - ps[l - 1]))
    return '\n'.join(out) + '\n'


add('CPP-04-2', 4, 'ผลรวมช่วงด้วย Prefix Sum', 'ปานกลาง', 'prefix sum O(1) query',
    'มีอาร์เรย์ n ตัว และคำถาม q ข้อ แต่ละข้อถามผลรวมตั้งแต่ตำแหน่ง l ถึง r (เริ่มนับตำแหน่ง 1)\nn และ q มีได้ถึง 10^5 การวนบวกใหม่ทุกคำถามจะช้าเกินไป ให้ใช้ผลรวมสะสม (prefix sum)',
    'บรรทัดแรก n q / บรรทัดที่สอง จำนวนเต็ม n ตัว (|x| ≤ 10^9) / อีก q บรรทัด l r', 'q บรรทัด ผลรวมแต่ละช่วง',
    HDR + 'int main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    int n, q;\n    cin >> n >> q;\n    vector<long long> ps(n + 1, 0);\n    for (int i = 1; i <= n; i++) {\n        long long x;\n        cin >> x;\n        ps[i] = ps[i - 1] + x;\n    }\n    while (q--) {\n        int l, r;\n        cin >> l >> r;\n        cout << ps[r] - ps[l - 1] << "\\n";\n    }\n    return 0;\n}\n',
    _prefix,
    ['5 3\n1 2 3 4 5\n1 5\n2 4\n3 3', '4 2\n-1 5 -2 8\n1 2\n2 4',
     '3 2\n1000000000 1000000000 1000000000\n1 3\n2 2', '6 3\n0 0 7 0 0 1\n1 6\n4 5\n6 6'],
    ['ให้ ps[i] = ผลรวมของตัวที่ 1 ถึง i และ ps[0] = 0',
     'สร้างได้ใน 1 รอบ: ps[i] = ps[i-1] + a[i]',
     'ผลรวมช่วง l..r = ps[r] − ps[l−1] ตอบได้ทันทีไม่ต้องวน',
     'ข้อมูลเยอะ ใช้ ios::sync_with_stdio(false); cin.tie(nullptr); และ "\\n" แทน endl เพื่อให้เร็วขึ้น'])


def _freq(s):
    c = Counter(map(int, toks(s)[1:]))
    return ''.join(f'{k} {c[k]}\n' for k in sorted(c))


add('CPP-04-3', 4, 'นับความถี่คะแนน', 'ปานกลาง', 'counting array',
    'รับคะแนนของนักเรียน n คน (0–100) แล้วแสดงคะแนนที่ปรากฏ เรียงจากน้อยไปมาก พร้อมจำนวนคนที่ได้คะแนนนั้น (บรรทัดละคู่)',
    'บรรทัดแรก n (1 ≤ n ≤ 10^5) บรรทัดที่สอง คะแนน n ค่า', 'บรรทัดละ "คะแนน จำนวนคน"',
    HDR + 'int main() {\n    int n;\n    cin >> n;\n    int cnt[101] = {0};\n    for (int i = 0; i < n; i++) {\n        int x;\n        cin >> x;\n        cnt[x]++;\n    }\n    for (int s = 0; s <= 100; s++) {\n        if (cnt[s] > 0) cout << s << " " << cnt[s] << "\\n";\n    }\n    return 0;\n}\n',
    _freq,
    ['6\n80 75 80 90 75 80', '1\n0', '5\n100 0 50 100 0', '4\n42 42 42 42'],
    ['คะแนนมีแค่ 0–100 จึงใช้อาร์เรย์นับ cnt[101] โดยใช้คะแนนเป็นตำแหน่ง',
     'อย่าลืมตั้งค่าเริ่มต้นเป็น 0: int cnt[101] = {0};',
     'ทุกครั้งที่รับคะแนน x ให้ cnt[x]++',
     'วน s จาก 0 ถึง 100 แล้วแสดงเฉพาะ cnt[s] > 0 — ได้ผลเรียงจากน้อยไปมากโดยไม่ต้อง sort'])

# ───────────────────────── หน่วยที่ 5 สตริง ─────────────────────────
add('CPP-05-1', 5, 'พาลินโดรม', 'ง่าย', 'string tolower two pointers',
    'รับคำภาษาอังกฤษ 1 คำ แล้วตรวจว่าอ่านจากหน้าไปหลังกับหลังไปหน้าเหมือนกันหรือไม่ โดยไม่สนตัวพิมพ์เล็ก-ใหญ่ เช่น Level → YES',
    'สตริงตัวอักษรภาษาอังกฤษ ยาวไม่เกิน 1000', 'YES หรือ NO',
    HDR + 'int main() {\n    string s;\n    cin >> s;\n    for (char &c : s) c = tolower(c);\n    string r(s.rbegin(), s.rend());\n    cout << (s == r ? "YES" : "NO") << "\\n";\n    return 0;\n}\n',
    lambda s: 'YES\n' if s.strip().lower() == s.strip().lower()[::-1] else 'NO\n',
    ['Level', 'hello', 'a', 'RaceCar', 'ab'],
    ['แปลงทุกตัวเป็นตัวพิมพ์เล็กก่อนด้วย tolower',
     'กลับสตริงได้ด้วย string r(s.rbegin(), s.rend()); หรือ reverse(r.begin(), r.end());',
     'อีกวิธี: เทียบ s[i] กับ s[n-1-i] สำหรับ i < n/2',
     'for (char &c : s) c = tolower(c); — ต้องใช้ & เพื่อแก้ตัวอักษรในสตริงจริง'])


def _caesar(s):
    k_line, text = s.split('\n', 1)
    k = int(k_line) % 26
    out = []
    for ch in text:
        if 'a' <= ch <= 'z':
            out.append(chr((ord(ch) - 97 + k) % 26 + 97))
        elif 'A' <= ch <= 'Z':
            out.append(chr((ord(ch) - 65 + k) % 26 + 65))
        else:
            out.append(ch)
    return ''.join(out) + '\n'


add('CPP-05-2', 5, 'รหัสซีซาร์', 'ปานกลาง', 'getline char arithmetic %',
    'เลื่อนตัวอักษรภาษาอังกฤษในข้อความไปข้างหน้า k ตำแหน่ง (z เลื่อน 1 กลายเป็น a) คงตัวพิมพ์เล็ก-ใหญ่ไว้ อักขระอื่น เช่น ช่องว่างและตัวเลข ไม่เปลี่ยน',
    'บรรทัดแรก k (0 ≤ k ≤ 1000) บรรทัดที่สอง ข้อความ (มีช่องว่างได้)', 'ข้อความที่เข้ารหัสแล้ว',
    HDR + 'int main() {\n    int k;\n    cin >> k;\n    cin.ignore();\n    string s;\n    getline(cin, s);\n    k %= 26;\n    for (char &c : s) {\n        if (c >= \'a\' && c <= \'z\') c = \'a\' + (c - \'a\' + k) % 26;\n        else if (c >= \'A\' && c <= \'Z\') c = \'A\' + (c - \'A\' + k) % 26;\n    }\n    cout << s << "\\n";\n    return 0;\n}\n',
    _caesar,
    ['3\nHello World', '1\nxyz XYZ', '26\nNo Change 123', '1000\nTOI Thailand 2026'],
    ['ข้อความมีช่องว่าง ต้องรับด้วย getline(cin, s) ไม่ใช่ cin >> s',
     'หลัง cin >> k ยังมี "\\n" ค้างอยู่ ต้อง cin.ignore(); ก่อน getline ไม่อย่างนั้นจะได้สตริงว่าง',
     'ตำแหน่งตัวอักษร = c - \'a\' เลื่อนแล้วหาร 26 เอาเศษเพื่อวนกลับ: (c - \'a\' + k) % 26',
     'k อาจมากกว่า 26 ให้ทำ k %= 26 ก่อน และแยกกรณีตัวพิมพ์ใหญ่ \'A\' ด้วย'])

add('CPP-05-3', 5, 'นับคำในประโยค', 'ปานกลาง', 'getline stringstream',
    'รับข้อความ 1 บรรทัด (คำภาษาอังกฤษคั่นด้วยช่องว่างอย่างน้อย 1 ช่อง อาจมีช่องว่างหน้า-หลัง) แล้วแสดงจำนวนคำ และคำที่ยาวที่สุด (ถ้ายาวเท่ากันเลือกคำที่มาก่อน)',
    'ข้อความ 1 บรรทัด มีอย่างน้อย 1 คำ', 'บรรทัดที่ 1 จำนวนคำ บรรทัดที่ 2 คำที่ยาวที่สุด',
    HDR + 'int main() {\n    string line, w, best;\n    getline(cin, line);\n    stringstream ss(line);\n    int cnt = 0;\n    while (ss >> w) {\n        cnt++;\n        if (w.size() > best.size()) best = w;\n    }\n    cout << cnt << "\\n" << best << "\\n";\n    return 0;\n}\n',
    lambda s: (lambda ws: f'{len(ws)}\n{max(ws, key=len)}\n')(s.split()),
    ['I love programming in C++', '   many    spaces   here  ', 'one', 'aa bb cc dd'],
    ['รับทั้งบรรทัดด้วย getline(cin, line)',
     'stringstream ss(line); แล้ว while (ss >> w) จะได้ทีละคำ และข้ามช่องว่างซ้ำให้อัตโนมัติ',
     'นับคำด้วยตัวแปร cnt++ ในลูป',
     'เก็บคำยาวสุดด้วย if (w.size() > best.size()) — ใช้ > (ไม่ใช่ >=) เพื่อเลือกคำที่มาก่อน'])

# ───────────────────────── หน่วยที่ 6 ฟังก์ชันและการเรียกซ้ำ ─────────────────────────
add('CPP-06-1', 6, 'นับจำนวนเฉพาะในช่วง', 'ปานกลาง', 'function bool isPrime',
    'เขียนฟังก์ชัน bool isPrime(int n) แล้วใช้ฟังก์ชันนี้นับจำนวนเฉพาะในช่วง a ถึง b (รวมปลายทั้งสอง)',
    'จำนวนเต็ม a b (1 ≤ a ≤ b ≤ 100000)', 'จำนวนจำนวนเฉพาะในช่วง',
    HDR + 'bool isPrime(int n) {\n    if (n < 2) return false;\n    for (int i = 2; i * i <= n; i++)\n        if (n % i == 0) return false;\n    return true;\n}\n\nint main() {\n    int a, b, cnt = 0;\n    cin >> a >> b;\n    for (int x = a; x <= b; x++)\n        if (isPrime(x)) cnt++;\n    cout << cnt << "\\n";\n    return 0;\n}\n',
    lambda s: (lambda a, b: f'{sum(1 for x in range(a, b + 1) if _isp(x))}\n')(*map(int, toks(s))),
    ['1 10', '10 20', '1 1', '1 100000', '99990 100000'],
    ['ฟังก์ชันต้องประกาศไว้ "ก่อน" main หรือประกาศ prototype ไว้ก่อน',
     'isPrime คืนค่า true/false: ถ้า n < 2 return false ทันที',
     'ในฟังก์ชัน เจอตัวหารเมื่อไร return false ได้เลย (ออกจากฟังก์ชันทันที)',
     'ใน main: for (int x = a; x <= b; x++) if (isPrime(x)) cnt++;'],
    starter=HDR + 'bool isPrime(int n) {\n    // คืนค่า true ถ้า n เป็นจำนวนเฉพาะ\n\n}\n\nint main() {\n\n    return 0;\n}\n')


def _fib(n):
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a


add('CPP-06-2', 6, 'ฟีโบนัชชีแบบจำค่า (Memoization)', 'ปานกลาง', 'recursion memoization long long',
    'F(0) = 0, F(1) = 1, F(n) = F(n−1) + F(n−2)\nรับ n แล้วแสดง F(n) โดยเขียนเป็นฟังก์ชันเรียกซ้ำ\nถ้าเรียกซ้ำตรงๆ n = 90 จะช้ามาก ให้จำค่าที่คำนวณแล้วไว้ในอาร์เรย์ (memoization)',
    'จำนวนเต็ม 0 ≤ n ≤ 90', 'F(n)',
    HDR + 'long long memo[91];\nbool done[91];\n\nlong long fib(int n) {\n    if (n <= 1) return n;\n    if (done[n]) return memo[n];\n    done[n] = true;\n    return memo[n] = fib(n - 1) + fib(n - 2);\n}\n\nint main() {\n    int n;\n    cin >> n;\n    cout << fib(n) << "\\n";\n    return 0;\n}\n',
    lambda s: f'{_fib(int(s))}\n',
    ['10', '0', '1', '50', '90'],
    ['กรณีฐาน: fib(0) = 0 และ fib(1) = 1',
     'เรียกซ้ำตรงๆ จะคำนวณค่าเดิมซ้ำเป็นล้านครั้ง ลองนับว่า fib(5) เรียก fib(2) กี่ครั้ง',
     'สร้างอาร์เรย์ memo[91] เก็บค่าที่คำนวณแล้ว ถ้าเคยคำนวณให้คืนค่าเลย',
     'F(90) ≈ 2.9 × 10^18 ต้องใช้ long long'],
    starter=HDR + 'long long memo[91];\nbool done[91];\n\nlong long fib(int n) {\n\n}\n\nint main() {\n\n    return 0;\n}\n')


def _hanoi(s):
    out = []

    def h(n, a, c, b):
        if n == 0:
            return
        h(n - 1, a, b, c)
        out.append(f'{a} -> {c}')
        h(n - 1, b, c, a)
    n = int(s)
    h(n, 'A', 'C', 'B')
    return f'{2 ** n - 1}\n' + ''.join(m + '\n' for m in out)


add('CPP-06-3', 6, 'หอคอยฮานอย', 'ท้าทาย', 'recursion divide and conquer',
    'ย้ายแผ่นจาน n แผ่นจากเสา A ไปเสา C โดยใช้เสา B ช่วย ย้ายได้ครั้งละ 1 แผ่น และห้ามวางแผ่นใหญ่ทับแผ่นเล็ก\nแสดงจำนวนครั้งที่ย้ายน้อยที่สุดในบรรทัดแรก ตามด้วยการย้ายแต่ละครั้งในรูป X -> Y',
    'จำนวนเต็ม 1 ≤ n ≤ 10', 'บรรทัดแรกจำนวนครั้ง ตามด้วยการย้ายบรรทัดละครั้ง',
    HDR + 'void hanoi(int n, char from, char to, char via) {\n    if (n == 0) return;\n    hanoi(n - 1, from, via, to);\n    cout << from << " -> " << to << "\\n";\n    hanoi(n - 1, via, to, from);\n}\n\nint main() {\n    int n;\n    cin >> n;\n    cout << (1 << n) - 1 << "\\n";\n    hanoi(n, \'A\', \'C\', \'B\');\n    return 0;\n}\n',
    _hanoi,
    ['1', '2', '3', '5'],
    ['ถ้าย้าย n − 1 แผ่นบนออกไปไว้ที่เสาช่วยได้ แผ่นล่างสุดจะย้ายไปเสาปลายทางได้ทันที',
     'ขั้นตอน: ย้าย n−1 แผ่นจาก from ไป via → ย้ายแผ่นใหญ่สุด from → to → ย้าย n−1 แผ่นจาก via ไป to',
     'กรณีฐาน: n == 0 ไม่ต้องทำอะไร',
     'จำนวนครั้งน้อยที่สุด = 2^n − 1 เขียนเป็น (1 << n) - 1 ได้'])

# ───────────────────────── หน่วยที่ 7 การเรียงลำดับและ STL ─────────────────────────
add('CPP-07-1', 7, 'เรียงจากน้อยไปมาก', 'ง่าย', 'vector sort',
    'รับจำนวนเต็ม n ตัว แล้วแสดงเรียงจากน้อยไปมาก คั่นด้วยช่องว่าง',
    'บรรทัดแรก n (1 ≤ n ≤ 10^5) บรรทัดที่สอง จำนวนเต็ม n ตัว', 'จำนวนที่เรียงแล้วในบรรทัดเดียว',
    HDR + 'int main() {\n    int n;\n    cin >> n;\n    vector<int> a(n);\n    for (auto &x : a) cin >> x;\n    sort(a.begin(), a.end());\n    for (int i = 0; i < n; i++) cout << a[i] << (i + 1 < n ? " " : "\\n");\n    return 0;\n}\n',
    lambda s: ' '.join(map(str, sorted(map(int, toks(s)[1:])))) + '\n',
    ['5\n5 2 9 1 3', '1\n42', '6\n-3 0 -3 7 0 2', '4\n4 3 2 1'],
    ['ไม่ต้องเขียน bubble sort เอง — STL มี sort ที่เร็ว O(n log n)',
     'เก็บใน vector<int> a(n) แล้วเรียกใช้ sort(a.begin(), a.end());',
     'ถ้าอยากเรียงจากมากไปน้อย ใช้ sort(a.begin(), a.end(), greater<int>());',
     'แสดงผลคั่นด้วยช่องว่าง: cout << a[i] << (i + 1 < n ? " " : "\\n");'])


def _students(s):
    ls = s.split('\n')
    n = int(ls[0])
    st = [(l.split()[0], int(l.split()[1])) for l in ls[1:1 + n]]
    st.sort(key=lambda t: (-t[1], t[0]))
    return ''.join(f'{a} {b}\n' for a, b in st)


add('CPP-07-2', 7, 'จัดอันดับนักเรียน', 'ปานกลาง', 'struct/pair custom comparator',
    'รับชื่อ (ภาษาอังกฤษ ไม่มีช่องว่าง) และคะแนนของนักเรียน n คน แล้วเรียงคะแนนจากมากไปน้อย ถ้าคะแนนเท่ากันให้เรียงชื่อตามพจนานุกรม (A→Z)',
    'บรรทัดแรก n (1 ≤ n ≤ 1000) อีก n บรรทัด "ชื่อ คะแนน"', 'n บรรทัด "ชื่อ คะแนน" ตามลำดับ',
    HDR + 'int main() {\n    int n;\n    cin >> n;\n    vector<pair<string, int>> v(n);\n    for (auto &p : v) cin >> p.first >> p.second;\n    sort(v.begin(), v.end(), [](const pair<string, int> &a, const pair<string, int> &b) {\n        if (a.second != b.second) return a.second > b.second;\n        return a.first < b.first;\n    });\n    for (auto &p : v) cout << p.first << " " << p.second << "\\n";\n    return 0;\n}\n',
    _students,
    ['4\nMana 80\nPiti 95\nChujai 80\nWeera 70', '1\nSolo 0', '3\nCc 50\nBb 50\nAa 50', '5\nE 1\nD 2\nC 3\nB 4\nA 5'],
    ['เก็บข้อมูลแต่ละคนเป็น pair<string, int> หรือ struct',
     'sort รับฟังก์ชันเปรียบเทียบเป็นอาร์กิวเมนต์ที่ 3 ได้ (lambda) ซึ่งคืน true ถ้า a ควรมาก่อน b',
     'เปรียบเทียบคะแนนก่อน: ถ้าไม่เท่ากัน return a.second > b.second;',
     'ถ้าคะแนนเท่ากัน return a.first < b.first; (เรียงชื่อ A→Z)'])


def _wordfreq(s):
    t = toks(s)
    c = Counter(t[1:1 + int(t[0])])
    return ''.join(f'{w} {c[w]}\n' for w in sorted(c))


add('CPP-07-3', 7, 'นับคำซ้ำด้วย map', 'ปานกลาง', 'map<string,int>',
    'รับคำภาษาอังกฤษตัวพิมพ์เล็ก n คำ แล้วแสดงแต่ละคำที่ไม่ซ้ำกันเรียงตามพจนานุกรม พร้อมจำนวนครั้งที่พบ',
    'บรรทัดแรก n (1 ≤ n ≤ 10^5) ตามด้วยคำ n คำ', 'บรรทัดละ "คำ จำนวนครั้ง"',
    HDR + 'int main() {\n    int n;\n    cin >> n;\n    map<string, int> cnt;\n    for (int i = 0; i < n; i++) {\n        string w;\n        cin >> w;\n        cnt[w]++;\n    }\n    for (auto &[w, c] : cnt) cout << w << " " << c << "\\n";\n    return 0;\n}\n',
    _wordfreq,
    ['6\napple banana apple cherry banana apple', '1\nzoo', '5\nb a b a c', '3\nsame same same'],
    ['map<string, int> จับคู่ "คำ" กับ "จำนวนครั้ง" ได้โดยตรง',
     'cnt[w]++ ใช้ได้เลยแม้ยังไม่เคยมีคำนั้น (ค่าเริ่มต้นเป็น 0)',
     'map เรียง key ตามพจนานุกรมให้อัตโนมัติ วนแสดงผลได้เลย',
     'for (auto &[w, c] : cnt) cout << w << " " << c << "\\n";'])

# ───────────────────────── หน่วยที่ 8 อัลกอริทึมสำหรับการแข่งขัน ─────────────────────────
def _bsearch(s):
    t = list(map(int, toks(s)))
    n, q = t[0], t[1]
    a = t[2:2 + n]
    out = []
    for x in t[2 + n:2 + n + q]:
        out.append(str(a.index(x) + 1) if x in a else '-1')
    return '\n'.join(out) + '\n'


add('CPP-08-1', 8, 'ค้นหาแบบทวิภาค (Binary Search)', 'ปานกลาง', 'binary search lower_bound',
    'มีจำนวนเต็ม n ตัวที่เรียงจากน้อยไปมากแล้ว (อาจซ้ำ) และคำถาม q ข้อ แต่ละข้อถามว่า x อยู่ตำแหน่งแรกที่เท่าไร (เริ่มนับ 1) ถ้าไม่พบแสดง -1\nn, q มีได้ถึง 10^5 จึงต้องค้นหาแบบทวิภาค',
    'บรรทัดแรก n q / บรรทัดที่สอง จำนวนเต็ม n ตัวเรียงแล้ว / บรรทัดที่สาม x จำนวน q ตัว', 'q บรรทัด',
    HDR + 'int main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    int n, q;\n    cin >> n >> q;\n    vector<int> a(n);\n    for (auto &x : a) cin >> x;\n    while (q--) {\n        int x;\n        cin >> x;\n        auto it = lower_bound(a.begin(), a.end(), x);\n        if (it != a.end() && *it == x) cout << (it - a.begin()) + 1 << "\\n";\n        else cout << -1 << "\\n";\n    }\n    return 0;\n}\n',
    _bsearch,
    ['5 3\n1 3 5 7 9\n7 4 1', '6 3\n2 2 2 5 5 8\n2 5 8', '1 2\n10\n10 11', '4 3\n-5 0 0 100\n0 -6 101'],
    ['ค้นแบบเรียงลำดับ q × n = 10^10 ครั้ง ช้าเกินไป แต่แบบทวิภาคใช้แค่ประมาณ 17 ครั้งต่อคำถาม',
     'แบบทวิภาค: ดูตัวกลาง ถ้าน้อยกว่า x ค้นครึ่งขวา ถ้ามากกว่าหรือเท่ากันค้นครึ่งซ้าย',
     'STL มี lower_bound(a.begin(), a.end(), x) คืนตำแหน่งแรกที่ค่า ≥ x',
     'ต้องตรวจว่า it != a.end() && *it == x ก่อน ตำแหน่ง (เริ่ม 1) = it - a.begin() + 1'])


def _coins(s):
    n = int(s)
    c = 0
    for v in (10, 5, 2, 1):
        c += n // v
        n %= v
    return f'{c}\n'


add('CPP-08-2', 8, 'ทอนเงินด้วยเหรียญน้อยที่สุด (Greedy)', 'ปานกลาง', 'greedy',
    'มีเหรียญ 10, 5, 2 และ 1 บาท จำนวนไม่จำกัด ต้องทอนเงิน n บาทโดยใช้เหรียญน้อยที่สุด แสดงจำนวนเหรียญที่ใช้',
    'จำนวนเต็ม 0 ≤ n ≤ 10^9', 'จำนวนเหรียญน้อยที่สุด',
    HDR + 'int main() {\n    long long n;\n    cin >> n;\n    long long coins[] = {10, 5, 2, 1}, cnt = 0;\n    for (long long c : coins) {\n        cnt += n / c;\n        n %= c;\n    }\n    cout << cnt << "\\n";\n    return 0;\n}\n',
    _coins,
    ['18', '0', '7', '1000000000', '99'],
    ['แนวคิดละโมบ (greedy): ใช้เหรียญที่ใหญ่ที่สุดก่อนให้มากที่สุดเท่าที่ทำได้',
     'จำนวนเหรียญ 10 บาท = n / 10 เงินที่เหลือ = n % 10 แล้วทำต่อกับ 5, 2, 1',
     'ห้ามวนลบทีละ 10 เพราะ n = 10^9 จะช้า ใช้การหารแทน',
     'ชุดเหรียญนี้ greedy ได้คำตอบดีที่สุดเสมอ แต่บางชุด เช่น {1, 3, 4} ทอน 6 ไม่ใช่ — ลองคิดดูว่าทำไม'])

add('CPP-08-3', 8, 'นับวิธีขึ้นบันได (DP)', 'ท้าทาย', 'dynamic programming',
    'ขึ้นบันได n ขั้น แต่ละก้าวขึ้นได้ 1 หรือ 2 ขั้น มีวิธีขึ้นถึงขั้นบนสุดได้กี่วิธี',
    'จำนวนเต็ม 1 ≤ n ≤ 80', 'จำนวนวิธี',
    HDR + 'int main() {\n    int n;\n    cin >> n;\n    vector<long long> dp(n + 1);\n    dp[0] = 1;\n    dp[1] = 1;\n    for (int i = 2; i <= n; i++) dp[i] = dp[i - 1] + dp[i - 2];\n    cout << dp[n] << "\\n";\n    return 0;\n}\n',
    lambda s: f'{_fib(int(s) + 1)}\n',
    ['1', '2', '4', '10', '80'], nvis=3,
    hints=['ก้าวสุดท้ายที่มาถึงขั้น n มาจากขั้น n−1 (ก้าว 1) หรือขั้น n−2 (ก้าว 2) เท่านั้น',
           'ดังนั้น dp[n] = dp[n−1] + dp[n−2]',
           'กรณีเริ่มต้น dp[0] = 1 (ยืนอยู่กับที่ 1 วิธี) และ dp[1] = 1',
           'n = 80 ผลลัพธ์ประมาณ 3.8 × 10^16 ต้องใช้ long long และคำนวณจากน้อยไปมากด้วยลูป'])


def _kadane(s):
    a = list(map(int, toks(s)[1:]))
    best = cur = a[0]
    for x in a[1:]:
        cur = max(x, cur + x)
        best = max(best, cur)
    return f'{best}\n'


add('CPP-08-4', 8, 'ผลรวมช่วงติดกันที่มากที่สุด (Kadane)', 'ท้าทาย', 'dp kadane O(n)',
    'รับจำนวนเต็ม n ตัว (มีค่าติดลบได้) หาผลรวมมากที่สุดของช่วงที่ติดกันซึ่งยาวอย่างน้อย 1 ตัว\nn มีได้ถึง 10^5 จึงลองทุกช่วง O(n²) ไม่ทัน',
    'บรรทัดแรก n (1 ≤ n ≤ 10^5) บรรทัดที่สอง จำนวนเต็ม n ตัว (|x| ≤ 10^9)', 'ผลรวมมากที่สุด',
    HDR + 'int main() {\n    int n;\n    cin >> n;\n    vector<long long> a(n);\n    for (auto &x : a) cin >> x;\n    long long best = a[0], cur = a[0];\n    for (int i = 1; i < n; i++) {\n        cur = max(a[i], cur + a[i]);\n        best = max(best, cur);\n    }\n    cout << best << "\\n";\n    return 0;\n}\n',
    _kadane,
    ['8\n-2 1 -3 4 -1 2 1 -5', '1\n-7', '4\n-3 -1 -4 -2', '5\n1000000000 1000000000 -1 1000000000 1000000000', '6\n5 -9 6 -2 3 -10'],
    ['ให้ cur = ผลรวมมากที่สุดของช่วงที่ "จบที่ตัวปัจจุบัน"',
     'ที่ตัว a[i] มีสองทาง: เริ่มช่วงใหม่ที่ a[i] หรือต่อจากช่วงเดิม cur + a[i] — เลือกค่าที่มากกว่า',
     'คำตอบคือค่า cur ที่มากที่สุดที่เคยเจอ (best)',
     'เริ่ม best = cur = a[0] (ไม่ใช่ 0) เพราะข้อมูลอาจติดลบทั้งหมด และใช้ long long'])


# ───────────────────────── สร้างไฟล์ ─────────────────────────
def build():
    pack = []
    for p in P:
        tests = [dict(input=t, expected_output=p['ref'](t), visible=i < p['nvis']) for i, t in enumerate(p['tests'])]
        item = dict(id=p['id'], course=COURSE, language='cpp', plan=p['plan'], title=p['title'], level=p['level'],
                    type='parsons' if p['parsons'] else 'code', concept=p['concept'], description=p['description'],
                    input_format=p['input_format'], output_format=p['output_format'],
                    starter_code=p['starter'], solution=p['solution'], hints=p['hints'], hints_enabled=True,
                    test_cases=tests)
        if p['parsons']:
            item['parsons'] = p['parsons']
        pack.append(item)
    return pack


def verify(pack):
    tmp = tempfile.mkdtemp()
    bad = 0
    for p in pack:
        if p.get('parsons') and '\n'.join(p['parsons']['lines']) + '\n' != p['solution']:
            print(f'✗ {p["id"]} parsons.lines ≠ solution'); bad += 1
        src, exe = os.path.join(tmp, 'a.cpp'), os.path.join(tmp, 'a.exe')
        open(src, 'w', encoding='utf-8').write(p['solution'])
        r = subprocess.run(['g++', '-std=c++17', '-O2', '-Wall', '-o', exe, src], capture_output=True, text=True)
        if r.returncode:
            print(f'✗ {p["id"]} compile error\n{r.stderr}'); bad += 1; continue
        warn = ' (warning)' if r.stderr.strip() else ''
        ok = 0
        for i, t in enumerate(p['test_cases']):
            out = subprocess.run([exe], input=t['input'].encode(), capture_output=True, timeout=10).stdout.decode().replace('\r\n', '\n')
            if out.strip() == t['expected_output'].strip():
                ok += 1
            else:
                print(f'✗ {p["id"]} test {i + 1}: expected {t["expected_output"]!r} got {out!r}'); bad += 1
        print(f'{"✓" if ok == len(p["test_cases"]) else "✗"} {p["id"]} {ok}/{len(p["test_cases"])}{warn}')
        if warn:
            print(r.stderr)
    return bad


if __name__ == '__main__':
    pack = build()
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(pack, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'เขียน {OUT}: {len(pack)} ข้อ, {sum(len(p["test_cases"]) for p in pack)} test cases')
    if '--verify' in sys.argv:
        sys.exit(1 if verify(pack) else 0)
