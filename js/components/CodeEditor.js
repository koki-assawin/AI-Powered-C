// js/components/CodeEditor.js — CodeMirror 5 smart editor
// Features: autocomplete, code folding, active-line, duplicate/move/delete line,
//           format code (exposed as window.formatCCode)

// ── Keyword lists by language ────────────────────────────────────────────────
const _C_KW = [
    'auto','break','case','char','const','continue','default','do','double',
    'else','enum','extern','float','for','goto','if','inline','int','long',
    'register','return','short','signed','sizeof','static','struct','switch',
    'typedef','union','unsigned','void','volatile','while',
    // stdio.h
    'printf','scanf','puts','gets','fgets','getchar','putchar','sprintf','sscanf',
    'fprintf','fscanf','fopen','fclose','fread','fwrite','feof',
    'FILE','stdin','stdout','stderr',
    // string.h
    'strlen','strcpy','strncpy','strcat','strncat','strcmp','strncmp',
    'strchr','strrchr','strstr','memset','memcpy','memcmp','memmove',
    // stdlib.h
    'malloc','calloc','realloc','free','atoi','atof','atol','atoll',
    'rand','srand','exit','abort','abs','labs','qsort','bsearch',
    // math.h
    'sqrt','pow','fabs','ceil','floor','round','fmod',
    'sin','cos','tan','asin','acos','atan','atan2','log','log2','log10','exp',
    'fmax','fmin',
    // common macros/constants
    'NULL','EOF','true','false','bool',
    'INT_MAX','INT_MIN','LONG_MAX','LONG_MIN','DBL_MAX','FLT_MAX',
    'RAND_MAX','SIZE_MAX','M_PI',
    // common names
    'main','n','i','j','k','m','result','sum','count','max','min',
    'temp','arr','num','val','idx',
];

const _CPP_EXTRA = [
    'cout','cin','cerr','clog','endl','string','wstring',
    'vector','list','deque','queue','stack','priority_queue',
    'map','unordered_map','multimap','set','unordered_set','multiset','pair',
    'iostream','fstream','sstream','algorithm','numeric','iterator','utility',
    'namespace','std','using','class','public','private','protected',
    'new','delete','this','virtual','override','final','explicit',
    'template','typename','auto','nullptr','constexpr','decltype',
    'push_back','pop_back','emplace_back','size','empty','resize','reserve',
    'begin','end','front','back','at','find','insert','erase','clear',
    'sort','reverse','unique','lower_bound','upper_bound','max_element','min_element',
    'make_pair','first','second','to_string','stoi','stof','stod',
];

const _PYTHON_KW = [
    'False','None','True','and','as','assert','async','await',
    'break','class','continue','def','del','elif','else','except',
    'finally','for','from','global','if','import','in','is',
    'lambda','nonlocal','not','or','pass','raise','return','try','while','with','yield',
    'print','input','int','float','str','list','dict','set','tuple','bool',
    'len','range','enumerate','zip','map','filter','sorted','reversed',
    'sum','abs','round','min','max','any','all','divmod','pow',
    'open','read','write','readline','readlines',
    'append','extend','insert','pop','remove','index','count','clear',
    'split','join','strip','lstrip','rstrip','replace','find','rfind',
    'format','startswith','endswith','upper','lower','title',
    'type','isinstance','hasattr','getattr','setattr','dir','help','id',
    'super','object','property','staticmethod','classmethod',
];

const _JAVA_KW = [
    'abstract','assert','boolean','break','byte','case','catch','char','class',
    'const','continue','default','do','double','else','enum','extends','final',
    'finally','float','for','goto','if','implements','import','instanceof','int',
    'interface','long','native','new','package','private','protected','public',
    'return','short','static','strictfp','super','switch','synchronized','this',
    'throw','throws','transient','try','void','volatile','while',
    'true','false','null',
    'String','Object','Integer','Double','Float','Long','Boolean','Character',
    'System','Math','Arrays','Collections','Objects',
    'ArrayList','LinkedList','HashMap','HashSet','TreeMap','TreeSet','Stack','Queue',
    'Scanner','PrintStream','BufferedReader','InputStreamReader',
    'out','in','err','println','print','printf','format',
    'nextInt','nextDouble','nextLine','nextFloat','nextLong','hasNext',
    'length','size','add','get','set','remove','contains','isEmpty','clear',
    'equals','toString','hashCode','compareTo','charAt','substring','indexOf',
    'toUpperCase','toLowerCase','trim','replace','split',
    'sqrt','pow','abs','max','min','floor','ceil','round','random',
    'override','Override',
];

function _getKW(lang) {
    if (lang === 'cpp') return [..._C_KW, ..._CPP_EXTRA];
    if (lang === 'python') return _PYTHON_KW;
    if (lang === 'java') return _JAVA_KW;
    return _C_KW;
}

// ── Hint function (keywords + document words) ────────────────────────────────
function _codeHint(editor, options) {
    const cur = editor.getCursor();
    const lineStr = editor.getLine(cur.line);
    let start = cur.ch;
    while (start > 0 && /\w/.test(lineStr[start - 1])) start--;
    const typed = lineStr.slice(start, cur.ch);
    if (!typed || typed.length < 1) return null;

    const lang = (options && options.language) || 'c';
    const kw = _getKW(lang);
    const kwSet = new Set(kw);

    // Collect unique words already in the document (anyword-style)
    const docWords = [];
    const seen = new Set(kw);
    (editor.getValue().match(/\b\w+\b/g) || []).forEach(w => {
        if (w.length > 1 && !seen.has(w)) { seen.add(w); docWords.push(w); }
    });

    const ltyped = typed.toLowerCase();
    const kwMatches  = kw.filter(w => w.toLowerCase().startsWith(ltyped) && w !== typed);
    const docMatches = docWords.filter(w => w.toLowerCase().startsWith(ltyped));
    const all = [...kwMatches, ...docMatches];
    if (!all.length) return null;

    return {
        list: all,
        from: CodeMirror.Pos(cur.line, start),
        to:   CodeMirror.Pos(cur.line, cur.ch),
    };
}

// ── Code formatter (Format button / Shift+Alt+F) ─────────────────────────────
// Only changes whitespace (spacing + indentation). Text inside strings and comments is never touched.
// formatCodeDetailed → { code, notes }: notes = things Format cannot fix because they are logic/syntax
// mistakes (e.g. "elif:" with no condition), shown to the student next to the button.
function formatCodeDetailed(code, language) {
    if (!code || !code.trim()) return { code, notes: [] };
    const res = language === 'python' ? _formatPython(code) : { code: _formatCLike(code, language), notes: [] };
    const fixed = new Set(res.notes.map(n => n.line));
    const extra = typeof staticCodeNotes === 'function'
        ? staticCodeNotes(res.code, language).filter(n => n.kind !== 'py_mixed_indent' && !fixed.has(n.line)) : [];
    const notes = [...res.notes, ...extra].sort((a, b) => a.line - b.line);
    return { code: res.code, notes };
}

function formatCCode(code, language) {
    return formatCodeDetailed(code, language).code;
}

// ── Python ───────────────────────────────────────────────────────────────────
const _PY_KW_BEFORE_PAREN = new Set(['if', 'elif', 'while', 'for', 'in', 'and', 'or', 'not', 'return', 'yield',
    'assert', 'del', 'is', 'lambda', 'with', 'as', 'except', 'raise', 'from', 'import', 'else']);
const _PY_SPACED_OPS = ['**=', '//=', '>>=', '<<=', '==', '!=', '>=', '<=', '+=', '-=', '*=', '/=', '%=', '->', ':='];
const _PY_RAW_OPS = ['**', '//', '>>', '<<'];

// Formats the code part of one logical-line start. st = { depth, tq } carried across lines.
function _pyFormatLine(s, st) {
    let out = '';
    let i = 0;
    let codeEnd = null;            // out length before an inline comment
    const isWord = (c) => /[A-Za-z0-9_]/.test(c || '');
    const skipSpaces = () => { while (s[i] === ' ' || s[i] === '\t') i++; };
    while (i < s.length) {
        const c = s[i];
        // strings (prefix letters were already copied as identifier chars)
        if (c === '"' || c === "'") {
            const triple = s.substr(i, 3) === c.repeat(3);
            const delim = triple ? c.repeat(3) : c;
            let j = i + delim.length;
            let closed = false;
            while (j < s.length) {
                if (s[j] === '\\') { j += 2; continue; }
                if (s.substr(j, delim.length) === delim) { j += delim.length; closed = true; break; }
                j++;
            }
            out += s.slice(i, Math.min(j, s.length));
            if (!closed && triple) st.tq = delim;
            i = j;
            continue;
        }
        if (c === '#') {
            codeEnd = out.trimEnd().length;
            const body = s.slice(i + 1);
            const prefix = out.trim() ? out.trimEnd() + '  ' : out;
            out = prefix + '#' + (body && !/^[ !#:]/.test(body) ? ' ' : '') + body.trimEnd();
            break;
        }
        if (c === ' ' || c === '\t') {
            skipSpaces();
            if (out && !out.endsWith(' ') && i < s.length) out += ' ';
            continue;
        }
        if ('([{'.includes(c)) {
            if (c === '(' && out.endsWith(' ')) {
                const w = (out.trimEnd().match(/([A-Za-z_]\w*)$/) || [])[1];
                if (w && !_PY_KW_BEFORE_PAREN.has(w)) out = out.trimEnd();
            }
            st.depth++; out += c; i++; skipSpaces(); continue;
        }
        if (')]}'.includes(c)) { st.depth = Math.max(0, st.depth - 1); out = out.trimEnd() + c; i++; continue; }
        if (c === ',') {
            out = out.trimEnd() + ',';
            i++; skipSpaces();
            if (i < s.length && !')]}'.includes(s[i]) && s[i] !== '#') out += ' ';
            continue;
        }
        const sp = _PY_SPACED_OPS.find(op => s.startsWith(op, i));
        if (sp) {
            out = out.trimEnd() + ' ' + sp + ' ';
            i += sp.length; skipSpaces(); continue;
        }
        const raw = _PY_RAW_OPS.find(op => s.startsWith(op, i));
        if (raw) { out += raw; i += raw.length; continue; }
        if (c === '=') {
            // keyword argument / default value inside brackets: no spaces (end="", sep="")
            if (st.depth > 0) out = out.trimEnd() + '=';
            else out = out.trimEnd() + ' = ';
            i++; skipSpaces(); continue;
        }
        if (c === '<' || c === '>') {
            out = out.trimEnd() + ' ' + c + ' ';
            i++; skipSpaces(); continue;
        }
        if (c === ':' && st.depth === 0) {
            out = out.trimEnd() + ':';
            i++; skipSpaces();
            if (i < s.length && s[i] !== '#') out += ' ';
            continue;
        }
        out += c;
        i++;
    }
    out = out.trimEnd();
    const codePart = (codeEnd != null ? out.slice(0, codeEnd) : out).trimEnd();
    return { text: out, endsColon: st.depth === 0 && !st.tq && codePart.endsWith(':'), cont: codePart.endsWith('\\') };
}

function _formatPython(code) {
    const lines = code.replace(/\r\n|\r/g, '\n').split('\n');
    const out = [];
    const notes = [];
    const st = { depth: 0, tq: null };
    const stack = [0];              // original indent widths of open blocks
    let expectIndent = false;       // previous logical line ended with ':'
    let continuation = false;       // inside brackets or after a trailing backslash
    let blanks = 0;
    const widthOf = (ws) => ws.replace(/\t/g, '    ').length;

    lines.forEach((line, idx) => {
        const no = idx + 1;
        // inside an unclosed triple-quoted string: copy as-is
        if (st.tq) {
            const k = line.indexOf(st.tq);
            if (k >= 0) st.tq = null;
            out.push(line.replace(/\s+$/, ''));
            return;
        }
        if (!line.trim()) {
            if (continuation) { out.push(''); return; }
            blanks++;
            if (blanks <= 2) out.push('');
            return;
        }
        blanks = 0;
        if (continuation) {
            // keep the student's alignment for wrapped lines, but format the code in them
            const lead = line.match(/^[ \t]*/)[0].replace(/\t/g, '    ');
            const r = _pyFormatLine(line.trim(), st);
            out.push(lead + r.text);
            continuation = st.depth > 0 || r.cont;
            if (!continuation) expectIndent = r.endsColon;
            return;
        }

        const w = widthOf(line.match(/^[ \t]*/)[0]);
        const content = line.trim();
        const isClause = /^(elif|else|except|finally)\b/.test(content);
        let level;
        if (expectIndent && w > stack[stack.length - 1]) {
            stack.push(w);
            level = stack.length - 1;
        } else if (expectIndent && !isClause) {
            // body of an if/for/def that was not indented — indent this one line and tell the student
            level = stack.length;
            notes.push({ line: no, kind: 'fmt_indent', text: `บรรทัด ${no}: ย่อหน้าเข้าไปใต้บรรทัดที่จบด้วย : ให้แล้ว — ตรวจว่าบรรทัดถัดไปควรอยู่ในบล็อกเดียวกันด้วยหรือไม่` });
        } else {
            const top = stack[stack.length - 1];
            if (w > top) {
                notes.push({ line: no, kind: 'fmt_indent', text: `บรรทัด ${no}: ย่อหน้าเกินมาโดยไม่มีบรรทัดที่จบด้วย : ด้านบน — ปรับให้ตรงกับบรรทัดก่อนหน้าแล้ว ตรวจว่าตั้งใจให้อยู่ในบล็อกไหน` });
            } else if (w < top) {
                let popped = top;
                while (stack.length > 1 && stack[stack.length - 1] > w) popped = stack.pop();
                const now = stack[stack.length - 1];
                if (now !== w) {
                    // dedent to a width that never opened a block: snap to the nearer level
                    if (popped - w < w - now) stack.push(popped);
                    notes.push({ line: no, kind: 'fmt_indent', text: `บรรทัด ${no}: ระยะย่อหน้าไม่ตรงกับบล็อกใดเลย — ปรับให้ตรงกับระดับที่ใกล้ที่สุดแล้ว ตรวจว่าบรรทัดนี้ควรอยู่ในบล็อกไหน` });
                }
            }
            level = stack.length - 1;
        }
        const r = _pyFormatLine(content, st);
        out.push('    '.repeat(level) + r.text);
        continuation = st.depth > 0 || r.cont;
        expectIndent = continuation ? false : r.endsColon;
        if (continuation && r.endsColon) expectIndent = true;
    });

    while (out.length && out[out.length - 1] === '') out.pop();
    return { code: out.join('\n'), notes };
}

function _countBraces(line) {
    let opens = 0, closes = 0;
    let inStr = false, inChar = false, inLC = false;
    for (let ci = 0; ci < line.length; ci++) {
        const ch = line[ci];
        if (inLC) break;
        if (inStr)  { if (ch === '\\') ci++; else if (ch === '"')  inStr  = false; continue; }
        if (inChar) { if (ch === '\\') ci++; else if (ch === "'")  inChar = false; continue; }
        if (ch === '/' && line[ci + 1] === '/') { inLC = true; break; }
        if (ch === '"')  { inStr  = true; continue; }
        if (ch === "'")  { inChar = true; continue; }
        if (ch === '{') opens++;
        if (ch === '}') closes++;
    }
    return { opens, closes };
}

const _C_SPACED_OPS = ['<<=', '>>=', '==', '!=', '>=', '<=', '&&', '||', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^='];
const _C_RAW_OPS = ['->', '++', '--', '::'];
const _C_KW_PAREN = new Set(['if', 'for', 'while', 'switch', 'catch', 'return']);

// Spacing for one C/C++/Java line. Strings, chars and comments are copied untouched.
// st.inBlock carries an open /* comment */ across lines.
function _cFormatLine(s, lang, st) {
    let out = '';
    let i = 0;
    let depth = 0;
    const generic = lang !== 'c';                    // C++ templates / Java generics: < > may be brackets
    let genericOpen = 0;
    const stmt = () => out.slice(out.lastIndexOf(';') + 1);
    // '<' is a comparison when inside ( ) and not right after a type name like vector / List / Map
    const isCompare = () => {
        if (!generic) return true;
        if (depth === 0) return false;
        const w = (out.trimEnd().match(/([A-Za-z_]\w*)$/) || [])[1] || '';
        return !(/^[A-Z]/.test(w) || /^(vector|map|set|pair|queue|stack|deque|list|array|priority_queue|unordered_map|unordered_set|multiset|multimap|tuple|function|static_cast|make_pair)$/.test(w));
    };
    const skip = () => { while (s[i] === ' ' || s[i] === '\t') i++; };
    while (i < s.length) {
        const c = s[i];
        if (st.inBlock) {
            const k = s.indexOf('*/', i);
            if (k < 0) { out += s.slice(i); i = s.length; break; }
            out += s.slice(i, k + 2); i = k + 2; st.inBlock = false; continue;
        }
        if (c === '/' && s[i + 1] === '/') { out = (out.trim() ? out.trimEnd() + ' ' : out) + s.slice(i).trimEnd(); break; }
        if (c === '/' && s[i + 1] === '*') { st.inBlock = true; out += '/*'; i += 2; continue; }
        if (c === '"' || c === "'") {
            let j = i + 1;
            while (j < s.length && s[j] !== c) { if (s[j] === '\\') j++; j++; }
            out += s.slice(i, j + 1); i = j + 1; continue;
        }
        if (c === ' ' || c === '\t') { skip(); if (out && !out.endsWith(' ') && i < s.length) out += ' '; continue; }
        if (c === '(') {
            const w = (out.trimEnd().match(/([A-Za-z_]\w*)$/) || [])[1];
            if (w && _C_KW_PAREN.has(w)) out = out.trimEnd() + ' ';
            else if (w) out = out.trimEnd();
            depth++; out += c; i++; skip(); continue;
        }
        if (c === ')' || c === ']') { depth = Math.max(0, depth - 1); out = out.trimEnd() + c; i++; continue; }
        if (c === '[') { depth++; out += c; i++; continue; }
        if (c === '{') {
            if (out && !/[\s([{=]$/.test(out)) out += ' ';
            out += c; i++; continue;
        }
        if (c === '}') { out += c; i++; skip(); if (i < s.length && /[A-Za-z_]/.test(s[i])) out += ' '; continue; }
        if (c === ',' || (c === ';' && depth > 0)) {
            out = out.trimEnd() + c; i++; skip();
            if (i < s.length && !')]}'.includes(s[i]) && s[i] !== ';') out += ' ';
            continue;
        }
        if (c === ';') {
            out = out.trimEnd() + c; i++; skip();
            if (i < s.length && !s.startsWith('//', i) && s[i] !== '}') out += ' ';
            continue;
        }
        const raw = _C_RAW_OPS.find(op => s.startsWith(op, i));
        if (raw) { out += raw; i += raw.length; continue; }
        if (s[i + 2] !== '=' && ((s.startsWith('<<', i) && (lang === 'c' || /\b(cout|cerr|clog)\b/.test(stmt())))
            || (s.startsWith('>>', i) && genericOpen === 0 && (lang === 'c' || /\bcin\b/.test(stmt()))))) {
            out = out.trimEnd() + ' ' + s.substr(i, 2) + ' '; i += 2; skip(); continue;
        }
        if (generic && genericOpen > 0 && c === '>') { out = out.trimEnd() + c; genericOpen--; i++; continue; }
        const sp = _C_SPACED_OPS.find(op => s.startsWith(op, i));
        if (sp) { out = out.trimEnd() + ' ' + sp + ' '; i += sp.length; skip(); continue; }
        if (c === '<' || c === '>') {
            if (isCompare()) { out = out.trimEnd() + ' ' + c + ' '; i++; skip(); continue; }
            if (c === '<') genericOpen++;
            out = out.trimEnd() + c; i++; continue;
        }
        if (c === '=') { out = out.trimEnd() + ' = '; i++; skip(); continue; }
        out += c; i++;
    }
    return out.trimEnd();
}

function _formatCLike(code, language) {
    const IND = '    ';
    const lang = language || 'c';
    const src = code.replace(/\r\n|\r/g, '\n').split('\n').map(l => l.trim());

    // "}" alone followed by "else ..." → "} else ..."
    const lines = [];
    for (let k = 0; k < src.length; k++) {
        const nextIdx = src.findIndex((l, j) => j > k && l);
        if (src[k] === '}' && nextIdx > 0 && /^else\b/.test(src[nextIdx]) && src.slice(k + 1, nextIdx).every(l => !l)) {
            lines.push('} ' + src[nextIdx]); k = nextIdx; continue;
        }
        lines.push(src[k]);
    }

    const out = [];
    const st = { inBlock: false };
    const frames = [];      // one per open brace: { isSwitch, inCase }
    let pendingSwitch = false;

    for (let li = 0; li < lines.length; li++) {
        const startsInComment = st.inBlock;
        const rawTrim = lines[li];

        // Max 1 consecutive blank line
        if (!rawTrim) {
            if (out.length && out[out.length - 1] === '') continue;
            out.push('');
            continue;
        }

        // Preprocessor directives stay at column 0 and are not re-spaced
        if (!startsInComment && rawTrim[0] === '#') { out.push(rawTrim); continue; }

        const raw = startsInComment ? rawTrim : _cFormatLine(rawTrim, lang, st);
        if (startsInComment && rawTrim.includes('*/')) st.inBlock = false;
        const { opens, closes } = startsInComment ? { opens: 0, closes: 0 } : _countBraces(raw.replace(/\/\*.*?(\*\/|$)/g, ''));

        const isLabel = /^(case\b[^:]*|default\s*):/.test(raw);
        const leadingCloses = (raw.match(/^\}+/) || [''])[0].length;
        // indent = open braces + 1 for every enclosing switch currently inside a case body
        const level = (fs) => fs.length + fs.filter(f => f.isSwitch && f.inCase).length;
        let effFrames = frames.slice(0, Math.max(0, frames.length - leadingCloses));
        if (isLabel && effFrames.length && effFrames[effFrames.length - 1].isSwitch) {
            effFrames[effFrames.length - 1].inCase = false;
        }
        out.push(IND.repeat(level(effFrames)) + raw);
        if (isLabel && effFrames.length && effFrames[effFrames.length - 1].isSwitch) effFrames[effFrames.length - 1].inCase = true;

        if (/\bswitch\s*\(/.test(raw)) pendingSwitch = true;
        // leading "}" close first, then braces opened on this line, then the rest closes (e.g. "{1, 2}")
        for (let k = 0; k < leadingCloses; k++) frames.pop();
        for (let k = 0; k < opens; k++) { frames.push({ isSwitch: pendingSwitch, inCase: false }); pendingSwitch = false; }
        for (let k = 0; k < closes - leadingCloses; k++) frames.pop();
    }

    return out.join('\n').trimEnd();
}

// Expose globally so CodingWorkspace Format button can call it
window.formatCCode = formatCCode;
window.formatCodeDetailed = formatCodeDetailed;

// closebrackets does not pair a quote typed right after a letter, so f" r" b" (Python) and L" u8" (C/C++)
// got no closing quote. Pair it ourselves when the letters before the cursor are exactly a string prefix.
const _PY_STR_PREFIX = /(?:^|[^\w])(f|r|b|u|fr|rf|br|rb)$/i;
const _C_STR_PREFIX = /(?:^|[^\w])(L|u|U|u8|R|LR|uR|UR|u8R)$/;
function _pairPrefixedQuote(ed, q, lang) {
    if (ed.somethingSelected() || ed.getOption('readOnly')) return CodeMirror.Pass;
    const cur = ed.getCursor();
    const line = ed.getLine(cur.line);
    const before = line.slice(0, cur.ch), after = line.slice(cur.ch);
    const re = lang === 'python' ? _PY_STR_PREFIX : (q === '"' ? _C_STR_PREFIX : null);
    if (!re || !re.test(before) || /^[\w]/.test(after)) return CodeMirror.Pass;
    // count quotes on the line before the prefix — inside an open string, let the default handle it
    const prior = before.replace(/\\./g, '').split(q).length - 1;
    if (prior % 2 === 1) return CodeMirror.Pass;
    ed.replaceSelection(q + q);
    ed.setCursor({ line: cur.line, ch: cur.ch + 1 });
}

// Inject Loop Tracer highlight CSS once
if (!document.getElementById('cm-trace-style')) {
    const _s = document.createElement('style');
    _s.id = 'cm-trace-style';
    _s.textContent = '.cm-trace-highlight { background: rgba(234,179,8,0.22) !important; }';
    document.head.appendChild(_s);
}

// ── CodeEditor React component ───────────────────────────────────────────────
const EDITOR_MODES = {
    c:      'text/x-csrc',
    cpp:    'text/x-c++src',
    java:   'text/x-java',
    python: 'python',
};

const CodeEditor = ({ value, onChange, language, placeholder, minHeight = '400px', fontSize = 14, theme = 'dracula', fontFamily = 'Consolas', highlightLine = null }) => {
    const containerRef = React.useRef(null);
    const cmRef        = React.useRef(null);
    const suppressRef  = React.useRef(false);
    const onChangeRef  = React.useRef(onChange);
    const langRef      = React.useRef(language || 'c');
    onChangeRef.current = onChange;
    langRef.current     = language || 'c';

    // Initialize once on mount
    React.useEffect(() => {
        if (!containerRef.current || cmRef.current) return;

        const hasFold = !!(typeof CodeMirror !== 'undefined' && CodeMirror.fold && CodeMirror.fold.brace);
        const hasHint = !!(typeof CodeMirror !== 'undefined' && CodeMirror.showHint);

        const gutters = ['CodeMirror-linenumbers'];
        if (hasFold) gutters.push('CodeMirror-foldgutter');

        const cm = CodeMirror(containerRef.current, {
            value:            value || '',
            mode:             EDITOR_MODES[language] || 'text/x-csrc',
            theme:            theme || 'dracula',
            lineNumbers:      true,
            tabSize:          4,
            indentUnit:       4,
            indentWithTabs:   false,
            smartIndent:      true,
            autoCloseBrackets: true,
            matchBrackets:    true,
            styleActiveLine:  true,
            lineWrapping:     false,
            autofocus:        false,
            placeholder:      placeholder || '',
            foldGutter:       hasFold,
            gutters,
            foldOptions:      hasFold ? { rangeFinder: CodeMirror.fold.brace } : undefined,

            extraKeys: {
                // Autocomplete — Ctrl+Space
                'Ctrl-Space': hasHint
                    ? (ed) => ed.showHint({ hint: _codeHint, completeSingle: false, language: langRef.current })
                    : undefined,

                // Indentation
                'Tab':       (ed) => ed.somethingSelected()
                    ? ed.indentSelection('add')
                    : ed.replaceSelection('    ', 'end'),
                'Shift-Tab': (ed) => ed.indentSelection('subtract'),

                // f"..." / r'...' / L"..." — close the quote like a normal string
                "'\"'": (ed) => _pairPrefixedQuote(ed, '"', langRef.current),
                "'''": (ed) => _pairPrefixedQuote(ed, "'", langRef.current),

                // Toggle comment — Ctrl+/
                'Ctrl-/': (ed) => ed.execCommand('toggleComment'),

                // Format code — Alt+Shift+F (VSCode style)
                'Shift-Alt-F': (ed) => {
                    const fmt = formatCCode(ed.getValue(), langRef.current);
                    suppressRef.current = true;
                    const cur = ed.getCursor();
                    ed.setValue(fmt);
                    suppressRef.current = false;
                    try { ed.setCursor(cur); } catch (e) {}
                    onChangeRef.current(fmt);
                },

                // Duplicate line — Ctrl+D
                'Ctrl-D': (ed) => {
                    const doc = ed.getDoc();
                    const cur = doc.getCursor();
                    const txt = doc.getLine(cur.line);
                    doc.replaceRange('\n' + txt, { line: cur.line, ch: txt.length });
                    doc.setCursor({ line: cur.line + 1, ch: cur.ch });
                },

                // Delete line — Ctrl+Shift+K
                'Ctrl-Shift-K': (ed) => {
                    const doc = ed.getDoc();
                    const cur = doc.getCursor();
                    const last = doc.lineCount() - 1;
                    if (last === 0) {
                        doc.replaceRange('', { line: 0, ch: 0 }, { line: 0, ch: doc.getLine(0).length });
                    } else if (cur.line < last) {
                        doc.replaceRange('', { line: cur.line, ch: 0 }, { line: cur.line + 1, ch: 0 });
                    } else {
                        doc.replaceRange('',
                            { line: cur.line - 1, ch: doc.getLine(cur.line - 1).length },
                            { line: cur.line,     ch: doc.getLine(cur.line).length });
                    }
                },

                // Move line up — Alt+Up
                'Alt-Up': (ed) => {
                    const doc = ed.getDoc();
                    const cur = doc.getCursor();
                    if (cur.line === 0) return;
                    const a = doc.getLine(cur.line), b = doc.getLine(cur.line - 1);
                    doc.replaceRange(a, { line: cur.line - 1, ch: 0 }, { line: cur.line - 1, ch: b.length });
                    doc.replaceRange(b, { line: cur.line,     ch: 0 }, { line: cur.line,     ch: a.length });
                    doc.setCursor({ line: cur.line - 1, ch: cur.ch });
                },

                // Move line down — Alt+Down
                'Alt-Down': (ed) => {
                    const doc = ed.getDoc();
                    const cur = doc.getCursor();
                    if (cur.line >= doc.lineCount() - 1) return;
                    const a = doc.getLine(cur.line), b = doc.getLine(cur.line + 1);
                    doc.replaceRange(b, { line: cur.line,     ch: 0 }, { line: cur.line,     ch: a.length });
                    doc.replaceRange(a, { line: cur.line + 1, ch: 0 }, { line: cur.line + 1, ch: b.length });
                    doc.setCursor({ line: cur.line + 1, ch: cur.ch });
                },
            },
        });

        cm.on('change', () => {
            if (!suppressRef.current) onChangeRef.current(cm.getValue());
        });

        // Auto-trigger autocomplete after typing 2+ word chars
        if (hasHint) {
            cm.on('inputRead', (ed, change) => {
                if (change.origin === 'paste') return;
                if (!change.text[0] || change.text[0] === '\n') return;
                if (ed.state.completionActive) return;
                const cur = ed.getCursor();
                const lineStr = ed.getLine(cur.line);
                let s = cur.ch;
                while (s > 0 && /\w/.test(lineStr[s - 1])) s--;
                if (cur.ch - s >= 2) {
                    ed.showHint({ hint: _codeHint, completeSingle: false, language: langRef.current });
                }
            });
        }

        cmRef.current = cm;
        return () => {
            if (containerRef.current) containerRef.current.innerHTML = '';
            cmRef.current = null;
        };
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // Sync external value → editor (e.g., switching assignment)
    React.useEffect(() => {
        if (!cmRef.current) return;
        if (cmRef.current.getValue() !== (value || '')) {
            suppressRef.current = true;
            const cur = cmRef.current.getCursor();
            cmRef.current.setValue(value || '');
            suppressRef.current = false;
            try { cmRef.current.setCursor(cur); } catch (e) {}
        }
    }, [value]);

    // Sync language / syntax mode
    React.useEffect(() => {
        if (!cmRef.current) return;
        cmRef.current.setOption('mode', EDITOR_MODES[language] || 'text/x-csrc');
    }, [language]);

    // Sync font size — force reflow so CM measures the new size before refresh
    React.useEffect(() => {
        if (!cmRef.current) return;
        const cm = cmRef.current;
        const wrapper = cm.getWrapperElement();
        wrapper.style.fontSize = fontSize + 'px';
        wrapper.style.lineHeight = '1.6';
        void wrapper.offsetHeight;   // force synchronous browser reflow
        cm.refresh();
        cm.setSize(null, null);      // re-measure gutter + char dimensions
    }, [fontSize]);

    // Load CodeMirror theme CSS on demand
    React.useEffect(() => {
        if (!theme || theme === 'default') return;
        const id = 'cm-theme-' + theme;
        if (document.getElementById(id)) return;
        const link = document.createElement('link');
        link.id = id; link.rel = 'stylesheet';
        link.href = `https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.16/theme/${theme}.min.css`;
        document.head.appendChild(link);
    }, [theme]);

    // Sync theme change to existing editor instance
    React.useEffect(() => {
        if (!cmRef.current) return;
        cmRef.current.setOption('theme', theme || 'dracula');
    }, [theme]);

    // Sync font family + always disable ligatures (<=, >= must not show as ≤, ≥)
    React.useEffect(() => {
        if (!cmRef.current) return;
        const wrapper = cmRef.current.getWrapperElement();
        wrapper.style.fontFamily = `'${fontFamily}', 'Consolas', monospace`;
        wrapper.style.fontVariantLigatures = 'none';
        wrapper.style.fontFeatureSettings = '"liga" 0, "calt" 0';
        void wrapper.offsetHeight;
        cmRef.current.refresh();
    }, [fontFamily]);

    // Highlight a specific line for Loop Tracer (highlightLine = 1-indexed, null = clear)
    React.useEffect(() => {
        const cm = cmRef.current;
        if (!cm) return;
        cm.eachLine(h => cm.removeLineClass(h, 'background', 'cm-trace-highlight'));
        if (highlightLine != null && highlightLine >= 1) {
            const h = cm.getLineHandle(highlightLine - 1);
            if (h) cm.addLineClass(h, 'background', 'cm-trace-highlight');
        }
    }, [highlightLine]);

    return (
        <div
            ref={containerRef}
            style={{
                height: '100%',
                minHeight,
                borderRadius: '0.75rem',
                overflow: 'hidden',
                border: '1px solid #3c3c3c',
            }}
        />
    );
};
