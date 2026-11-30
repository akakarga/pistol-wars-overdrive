import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const MAX_BUNDLE_BYTES = 960 * 1024;

const MODULE_ORDER = [
    'src/core/constants.mjs',
    'src/core/i18n.mjs',
    'src/core/geometry.mjs',
    'src/core/modes.mjs',
    'src/core/persistence.mjs',
    'src/core/entities.mjs',
    'src/core/ai.mjs',
    'src/core/simulation.mjs',
    'src/platform/portalAdapter.mjs',
    'src/audio/soundEngine.mjs',
    'src/input/inputManager.mjs',
    'src/render/replayRecorder.mjs',
    'src/render/verletPhysics.mjs',
    'src/render/webglPostProcessor.mjs',
    'src/render/renderer.mjs',
    'src/render/synergyPreview.mjs',
    'src/render/shareCard.mjs',
    'src/network/qrSvg.mjs',
    'src/network/p2pSession.mjs',
    'src/ui/domController.mjs',
    'src/main.mjs'
];

const REGEX_PREFIX_KEYWORDS = new Set([
    'return', 'case', 'throw', 'delete', 'void', 'typeof',
    'yield', 'await', 'in', 'instanceof', 'new', 'else', 'do', 'of',
    'export', 'default'
]);

function isIdentStart(ch) {
    const c = ch.charCodeAt(0);
    return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || c === 36;
}

function isIdentPart(ch) {
    const c = ch.charCodeAt(0);
    return isIdentStart(ch) || (c >= 48 && c <= 57);
}

function isDigit(ch) {
    const c = ch.charCodeAt(0);
    return c >= 48 && c <= 57;
}

function needsSpaceBetween(prevCh, nextCh) {
    if (!prevCh || !nextCh) return false;
    if (isIdentPart(prevCh) && isIdentPart(nextCh)) return true;
    if ((prevCh === '+' || prevCh === '-') && prevCh === nextCh) return true;
    if (prevCh === '/' && (nextCh === '/' || nextCh === '*')) return true;
    return false;
}

function minifyJsSafely(code) {
    const len = code.length;
    let i = 0;
    let out = '';
    let lastCh = '';
    let prevIsVal = false;
    let prevWasDot = false;
    let pendingSpace = false;
    let pendingNewline = false;
    const templateBraceStack = [];

    function emitRaw(text) {
        if (!text) return;
        const first = text[0];
        if (pendingNewline) {
            const dropNl = ';{,(=:?+-*/&|![('.includes(lastCh) || ',;:?)'.includes(first);
            if (!dropNl && lastCh !== '' && lastCh !== '\n') {
                out += '\n';
                lastCh = '\n';
            } else if (needsSpaceBetween(lastCh, first)) {
                out += ' ';
                lastCh = ' ';
            }
        } else if (pendingSpace && needsSpaceBetween(lastCh, first)) {
            out += ' ';
            lastCh = ' ';
        }
        pendingSpace = false;
        pendingNewline = false;
        out += text;
        lastCh = text[text.length - 1];
    }

    function readQuoted(quote) {
        let tok = code[i++];
        while (i < len) {
            const ch = code[i++];
            tok += ch;
            if (ch === '\\' && i < len) {
                tok += code[i++];
            } else if (ch === quote) {
                break;
            }
        }
        return tok;
    }

    function readTemplateChunk(fromBraceEnd) {
        let tok = fromBraceEnd ? '}' : code[i++];
        while (i < len) {
            const ch = code[i++];
            if (ch === '\\' && i < len) {
                tok += ch + code[i++];
            } else if (ch === '`') {
                tok += ch;
                emitRaw(tok);
                prevIsVal = true;
                prevWasDot = false;
                return;
            } else if (ch === '$' && i < len && code[i] === '{') {
                tok += '${';
                i++;
                emitRaw(tok);
                templateBraceStack.push(0);
                prevIsVal = false;
                prevWasDot = false;
                return;
            } else {
                tok += ch;
            }
        }
        emitRaw(tok);
        prevIsVal = true;
        prevWasDot = false;
    }

    while (i < len) {
        const ch = code[i];

        if (ch === ' ' || ch === '\t' || ch === '\r') {
            pendingSpace = true;
            i++;
            continue;
        }
        if (ch === '\n') {
            pendingNewline = true;
            i++;
            continue;
        }

        // Comments
        if (ch === '/' && i + 1 < len && code[i + 1] === '/') {
            i += 2;
            while (i < len && code[i] !== '\n') i++;
            pendingSpace = true;
            continue;
        }
        if (ch === '/' && i + 1 < len && code[i + 1] === '*') {
            i += 2;
            while (i + 1 < len && !(code[i] === '*' && code[i + 1] === '/')) {
                if (code[i] === '\n') pendingNewline = true;
                i++;
            }
            i = Math.min(len, i + 2);
            pendingSpace = true;
            continue;
        }

        // String & template literals
        if (ch === '\'' || ch === '"') {
            emitRaw(readQuoted(ch));
            prevIsVal = true;
            prevWasDot = false;
            continue;
        }
        if (ch === '`') {
            readTemplateChunk(false);
            continue;
        }

        // Template expression closing brace
        if (ch === '}' && templateBraceStack.length > 0) {
            const topIdx = templateBraceStack.length - 1;
            if (templateBraceStack[topIdx] === 0) {
                templateBraceStack.pop();
                i++;
                readTemplateChunk(true);
                continue;
            }
            templateBraceStack[topIdx]--;
        } else if (ch === '{' && templateBraceStack.length > 0) {
            templateBraceStack[templateBraceStack.length - 1]++;
        }

        // Regex literal vs division
        if (ch === '/' && !prevIsVal) {
            let tok = '/';
            i++;
            let inCharClass = false;
            while (i < len) {
                const rc = code[i++];
                tok += rc;
                if (rc === '\\' && i < len) {
                    tok += code[i++];
                } else if (rc === '[' && !inCharClass) {
                    inCharClass = true;
                } else if (rc === ']' && inCharClass) {
                    inCharClass = false;
                } else if (rc === '/' && !inCharClass) {
                    break;
                }
            }
            while (i < len && isIdentStart(code[i])) {
                tok += code[i++];
            }
            emitRaw(tok);
            prevIsVal = true;
            prevWasDot = false;
            continue;
        }

        // Identifiers / keywords
        if (isIdentStart(ch)) {
            let j = i + 1;
            while (j < len && isIdentPart(code[j])) j++;
            const word = code.slice(i, j);
            i = j;
            emitRaw(word);
            prevIsVal = prevWasDot || !REGEX_PREFIX_KEYWORDS.has(word);
            prevWasDot = false;
            continue;
        }

        // Numbers (including .5 decimal starts)
        if (isDigit(ch) || (ch === '.' && i + 1 < len && isDigit(code[i + 1]))) {
            let j = i;
            if (ch === '0' && i + 1 < len && (code[i + 1] === 'x' || code[i + 1] === 'X' || code[i + 1] === 'b' || code[i + 1] === 'B' || code[i + 1] === 'o' || code[i + 1] === 'O')) {
                j += 2;
                while (j < len && (isIdentPart(code[j]) || code[j] === '_')) j++;
            } else {
                while (j < len && (isDigit(code[j]) || code[j] === '_')) j++;
                if (j < len && code[j] === '.') {
                    j++;
                    while (j < len && (isDigit(code[j]) || code[j] === '_')) j++;
                }
                if (j < len && (code[j] === 'e' || code[j] === 'E')) {
                    j++;
                    if (j < len && (code[j] === '+' || code[j] === '-')) j++;
                    while (j < len && (isDigit(code[j]) || code[j] === '_')) j++;
                }
                if (j < len && code[j] === 'n') j++;
            }
            emitRaw(code.slice(i, j));
            i = j;
            prevIsVal = true;
            prevWasDot = false;
            continue;
        }

        // Two-char postfix ++ / -- vs multi-char operators
        if ((ch === '+' || ch === '-') && i + 1 < len && code[i + 1] === ch) {
            emitRaw(ch + ch);
            i += 2;
            prevIsVal = true;
            prevWasDot = false;
            continue;
        }
        if (ch === '=' && i + 1 < len && code[i + 1] === '>') {
            emitRaw('=>');
            i += 2;
            prevIsVal = false;
            prevWasDot = false;
            continue;
        }

        emitRaw(ch);
        i++;
        prevIsVal = ch === ')' || ch === ']';
        prevWasDot = ch === '.';
    }

    return out.trim() + '\n';
}

function stripModuleSyntax(code, filePath) {
    // Remove single-line and multi-line ES imports cleanly
    let cleaned = code.replace(/^\s*import\s+[\s\S]*?\s+from\s+['"][^'"]+['"];?\s*\r?\n?/gm, '');
    cleaned = cleaned.replace(/^\s*import\s+['"][^'"]+['"];?\s*\r?\n?/gm, '');
    // Strip leading export keyword from declarations
    cleaned = cleaned.replace(/^\s*export\s+(?=(const|let|var|function|async\s+function|class)\b)/gm, '');

    if (/^\s*(export|import)\b/m.test(cleaned)) {
        throw new Error(`Unsupported remaining ES module syntax in ${filePath}`);
    }
    return minifyJsSafely(cleaned);
}

function compactCss(cssText) {
    return cssText
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\s+/g, ' ')
        .replace(/\s*([{};,>])\s*/g, '$1')
        .replace(/:\s+/g, ':')
        .replace(/([:\s,(])0+\.(\d+)/g, '$1.$2')
        .replace(/;}/g, '}')
        .trim();
}

function compactHtml(htmlText) {
    return htmlText
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/>\s*\r?\n\s*</g, '><')
        .replace(/^\s+/gm, '')
        .replace(/\r?\n/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim();
}

export function buildProject() {
    const templatePath = path.join(ROOT, 'src/template.html');
    const cssPath = path.join(ROOT, 'src/styles/main.css');
    const outPath = path.join(ROOT, 'index.html');

    const template = fs.readFileSync(templatePath, 'utf8');
    const css = fs.readFileSync(cssPath, 'utf8');

    const chunks = MODULE_ORDER.map(relPath => {
        const absPath = path.join(ROOT, relPath);
        const src = fs.readFileSync(absPath, 'utf8');
        return stripModuleSyntax(src, relPath);
    });

    const bundledJs = `(() => {\n'use strict';\n\n${chunks.join('\n')}\n})();`;

    // Parse bundled JS to catch syntax/duplicate identifier errors immediately at build time
    new vm.Script(bundledJs, { filename: 'index.html.bundled.js' });

    if (!template.includes('/* __INLINE_CSS__ */') || !template.includes('/* __INLINE_JS__ */')) {
        throw new Error('Template missing __INLINE_CSS__ or __INLINE_JS__ markers');
    }

    const html = compactHtml(template)
        .replace('/* __INLINE_CSS__ */', () => compactCss(css))
        .replace('/* __INLINE_JS__ */', () => bundledJs);

    fs.writeFileSync(outPath, html, { encoding: 'utf8' });
    const bytes = Buffer.byteLength(html, 'utf8');
    if (bytes > MAX_BUNDLE_BYTES) {
        throw new Error(`Bundle exceeds ${MAX_BUNDLE_BYTES} bytes (${bytes} bytes)`);
    }

    console.log(`Built ${path.basename(outPath)} cleanly (${(bytes / 1024).toFixed(1)} KB, ${MODULE_ORDER.length} modules).`);
    return { outPath, bytes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
    buildProject();
}
