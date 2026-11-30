import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildProject } from './build.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST_WEB = path.join(ROOT, 'dist', 'web');

function buildIconSvg(size) {
    return [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 192 192" fill="none">`,
        `<defs><radialGradient id="bg" cx="50%" cy="45%" r="65%"><stop offset="0%" stop-color="#172542"/><stop offset="100%" stop-color="#090d16"/></radialGradient></defs>`,
        `<rect width="192" height="192" rx="38" fill="url(#bg)"/>`,
        `<rect x="10" y="10" width="172" height="172" rx="30" stroke="#38bdf8" stroke-opacity="0.35" stroke-width="3"/>`,
        `<g transform="translate(96 96) rotate(-18) translate(-52 -24)">`,
        `<rect x="0" y="8" width="84" height="22" rx="5" fill="#38bdf8"/>`,
        `<rect x="12" y="28" width="24" height="34" rx="5" fill="#0284c7"/>`,
        `<rect x="84" y="12" width="14" height="12" rx="3" fill="#bae6fd"/>`,
        `</g>`,
        `<g transform="translate(96 96) scale(-1 1) rotate(-18) translate(-52 -24)">`,
        `<rect x="0" y="8" width="84" height="22" rx="5" fill="#f43f5e"/>`,
        `<rect x="12" y="28" width="24" height="34" rx="5" fill="#be123c"/>`,
        `<rect x="84" y="12" width="14" height="12" rx="3" fill="#fecdd3"/>`,
        `</g>`,
        `<circle cx="96" cy="92" r="10" fill="#fde047" opacity="0.9"/>`,
        `</svg>`
    ].join('\n');
}

function buildManifestJson() {
    return JSON.stringify({
        name: 'Pistol Wars: Recoil Overdrive',
        short_name: 'Pistol Wars',
        description: 'Geri tepme fizikli taktik 2D düello arenası — 10 Arena, 12 Silah, 18 Kart, 21 Sinerji, 5 Boss, Solo Kupa ve Online 1v1 P2P.',
        start_url: './index.html',
        scope: './',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#090d16',
        theme_color: '#090d16',
        icons: [
            { src: './icon-192.svg', sizes: '192x192', type: 'image/svg+xml', purpose: 'any maskable' },
            { src: './icon-512.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'any maskable' }
        ]
    }, null, 2);
}

function buildServiceWorkerJs() {
    return `const CACHE_NAME = 'pistol-wars-overdrive-v52';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.svg', './icon-512.svg'];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => Promise.all(
            keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;
    const url = new URL(event.request.url);
    if (url.origin !== self.location.origin) return;
    event.respondWith(
        fetch(event.request)
            .then((res) => {
                if (res && res.status === 200) {
                    const copy = res.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
                }
                return res;
            })
            .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
    );
});
`;
}

export function packagePortalBuild() {
    const buildResult = buildProject();
    const singleFileHtml = fs.readFileSync(buildResult.outPath, 'utf8');

    const headInjection = [
        '    <meta name="theme-color" content="#090d16">',
        '    <link rel="manifest" href="./manifest.webmanifest">',
        '    <link rel="icon" type="image/svg+xml" href="./icon-192.svg">'
    ].join('\n');

    const swScript = `<script>if('serviceWorker' in navigator && location.protocol.startsWith('http')){navigator.serviceWorker.register('./sw.js').catch(function(){});}</script>`;

    let portalHtml = singleFileHtml.replace('</head>', `${headInjection}\n</head>`);
    portalHtml = portalHtml.replace('</body>', `    ${swScript}\n</body>`);

    fs.mkdirSync(DIST_WEB, { recursive: true });
    fs.writeFileSync(path.join(DIST_WEB, 'index.html'), portalHtml, 'utf8');
    fs.writeFileSync(path.join(DIST_WEB, 'manifest.webmanifest'), buildManifestJson(), 'utf8');
    fs.writeFileSync(path.join(DIST_WEB, 'sw.js'), buildServiceWorkerJs(), 'utf8');
    fs.writeFileSync(path.join(DIST_WEB, 'icon-192.svg'), buildIconSvg(192), 'utf8');
    fs.writeFileSync(path.join(DIST_WEB, 'icon-512.svg'), buildIconSvg(512), 'utf8');

    return {
        distDir: DIST_WEB,
        files: ['index.html', 'manifest.webmanifest', 'sw.js', 'icon-192.svg', 'icon-512.svg'],
        sizeKb: (Buffer.byteLength(portalHtml, 'utf8') / 1024).toFixed(1)
    };
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isCli) {
    const res = packagePortalBuild();
    console.log(`Packaged portal PWA bundle in dist/web/ (${res.files.length} files, index.html ${res.sizeKb} KB).`);
}
