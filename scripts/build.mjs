import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const MAX_BUNDLE_BYTES = 500 * 1024;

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
    'src/render/renderer.mjs',
    'src/network/p2pSession.mjs',
    'src/ui/domController.mjs',
    'src/main.mjs'
];

function stripModuleSyntax(code, filePath) {
    // Remove single-line and multi-line ES imports cleanly
    let cleaned = code.replace(/^\s*import\s+[\s\S]*?\s+from\s+['"][^'"]+['"];?\s*\r?\n?/gm, '');
    cleaned = cleaned.replace(/^\s*import\s+['"][^'"]+['"];?\s*\r?\n?/gm, '');
    // Strip leading export keyword from declarations
    cleaned = cleaned.replace(/^\s*export\s+(?=(const|let|var|function|async\s+function|class)\b)/gm, '');

    if (/^\s*(export|import)\b/m.test(cleaned)) {
        throw new Error(`Unsupported remaining ES module syntax in ${filePath}`);
    }
    return `// --- ${filePath} ---\n${cleaned.trim()}\n`;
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

    const html = template
        .replace('/* __INLINE_CSS__ */', () => css.trim())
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
