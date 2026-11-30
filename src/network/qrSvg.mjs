/**
 * Zero-dependency ISO-18004 QR Code SVG generator (Byte mode, ECC Level L, Versions 1..10).
 * All internal helpers are qr*-prefixed for safe single-file IIFE bundling.
 */

const qrExp = new Uint8Array(512);
const qrLog = new Uint8Array(256);
(() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
        qrExp[i] = x;
        qrLog[x] = i;
        x <<= 1;
        if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) qrExp[i] = qrExp[i - 255];
})();

// [version, size, ecPerBlock, [[blockCount, dataCwPerBlock], ...], alignmentCenters]
const qrSpecTable = [
    [1, 21, 7, [[1, 19]], []],
    [2, 25, 10, [[1, 34]], [6, 18]],
    [3, 29, 15, [[1, 55]], [6, 22]],
    [4, 33, 20, [[1, 80]], [6, 26]],
    [5, 37, 26, [[1, 108]], [6, 30]],
    [6, 41, 18, [[2, 68]], [6, 34]],
    [7, 45, 20, [[2, 78]], [6, 22, 38]],
    [8, 49, 24, [[2, 97]], [6, 24, 42]],
    [9, 53, 30, [[2, 116]], [6, 26, 46]],
    [10, 57, 18, [[2, 68], [2, 69]], [6, 28, 50]]
];

function qrGfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return qrExp[qrLog[a] + qrLog[b]];
}

function qrRsGenPoly(deg) {
    let poly = [1];
    for (let i = 0; i < deg; i++) {
        const next = new Array(poly.length + 1).fill(0);
        const factor = qrExp[i];
        for (let j = 0; j < poly.length; j++) {
            next[j] ^= poly[j];
            next[j + 1] ^= qrGfMul(poly[j], factor);
        }
        poly = next;
    }
    return poly;
}

function qrRsCompute(dataBytes, ecLen) {
    const gen = qrRsGenPoly(ecLen);
    const rem = new Uint8Array(ecLen);
    for (let i = 0; i < dataBytes.length; i++) {
        const factor = dataBytes[i] ^ rem[0];
        for (let j = 0; j < ecLen - 1; j++) rem[j] = rem[j + 1];
        rem[ecLen - 1] = 0;
        if (factor !== 0) {
            for (let j = 0; j < ecLen; j++) {
                rem[j] ^= qrGfMul(gen[j + 1], factor);
            }
        }
    }
    return rem;
}

function qrFormatBits(maskIdx) {
    // ECC Level L = 0b01
    const data = (0b01 << 3) | (maskIdx & 7);
    let rem = data << 10;
    for (let i = 14; i >= 10; i--) {
        if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
    }
    return ((data << 10) | rem) ^ 0x5412;
}

function qrVersionBits(ver) {
    let rem = ver << 12;
    for (let i = 17; i >= 12; i--) {
        if ((rem >>> i) & 1) rem ^= 0x1f25 << (i - 12);
    }
    return (ver << 12) | rem;
}

function qrUtf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
        return new TextEncoder().encode(str);
    }
    const out = [];
    for (let i = 0; i < str.length; i++) {
        let cp = str.charCodeAt(i);
        if (cp < 0x80) out.push(cp);
        else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
        else out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    }
    return new Uint8Array(out);
}

function qrMaskFn(maskIdx, r, c) {
    switch (maskIdx) {
        case 0: return ((r + c) & 1) === 0;
        case 1: return (r & 1) === 0;
        case 2: return (c % 3) === 0;
        case 3: return ((r + c) % 3) === 0;
        case 4: return (((r >> 1) + Math.floor(c / 3)) & 1) === 0;
        case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
        case 6: return ((((r * c) % 2) + ((r * c) % 3)) & 1) === 0;
        default: return ((((r + c) % 2) + ((r * c) % 3)) & 1) === 0;
    }
}

function qrScoreMatrix(mat, size) {
    let score = 0;
    for (let r = 0; r < size; r++) {
        let runColor = mat[r * size];
        let runLen = 1;
        for (let c = 1; c < size; c++) {
            const v = mat[r * size + c];
            if (v === runColor) {
                runLen++;
            } else {
                if (runLen >= 5) score += 3 + (runLen - 5);
                runColor = v;
                runLen = 1;
            }
        }
        if (runLen >= 5) score += 3 + (runLen - 5);
    }
    for (let c = 0; c < size; c++) {
        let runColor = mat[c];
        let runLen = 1;
        for (let r = 1; r < size; r++) {
            const v = mat[r * size + c];
            if (v === runColor) {
                runLen++;
            } else {
                if (runLen >= 5) score += 3 + (runLen - 5);
                runColor = v;
                runLen = 1;
            }
        }
        if (runLen >= 5) score += 3 + (runLen - 5);
    }
    let dark = 0;
    for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
            const v = mat[r * size + c];
            if (v && mat[r * size + c + 1] && mat[(r + 1) * size + c] && mat[(r + 1) * size + c + 1]) score += 3;
            else if (!v && !mat[r * size + c + 1] && !mat[(r + 1) * size + c] && !mat[(r + 1) * size + c + 1]) score += 3;
        }
    }
    for (let i = 0; i < mat.length; i++) if (mat[i]) dark++;
    const pct = Math.abs((dark * 100) / mat.length - 50);
    score += Math.floor(pct / 5) * 10;
    return score;
}

export function encodeQrMatrix(text) {
    const str = String(text || '');
    const bytes = qrUtf8Bytes(str);
    let chosen = null;
    for (let i = 0; i < qrSpecTable.length; i++) {
        const spec = qrSpecTable[i];
        const ver = spec[0];
        const totalDataCw = spec[3].reduce((acc, grp) => acc + grp[0] * grp[1], 0);
        const lenBits = ver >= 10 ? 16 : 8;
        const neededBits = 4 + lenBits + bytes.length * 8;
        if (neededBits <= totalDataCw * 8) {
            chosen = { ver, size: spec[1], ecLen: spec[2], groups: spec[3], align: spec[4], totalDataCw, lenBits };
            break;
        }
    }
    if (!chosen) {
        return { ok: false, reason: 'TOO_LONG', maxBytes: 271, byteLength: bytes.length };
    }

    const bitBuf = [];
    const pushBits = (val, count) => {
        for (let i = count - 1; i >= 0; i--) bitBuf.push((val >>> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, chosen.lenBits);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
    const maxDataBits = chosen.totalDataCw * 8;
    const termBits = Math.min(4, maxDataBits - bitBuf.length);
    for (let i = 0; i < termBits; i++) bitBuf.push(0);
    while (bitBuf.length % 8 !== 0) bitBuf.push(0);

    const dataCw = new Uint8Array(chosen.totalDataCw);
    let cwIdx = 0;
    for (let i = 0; i < bitBuf.length; i += 8) {
        let b = 0;
        for (let k = 0; k < 8; k++) b = (b << 1) | bitBuf[i + k];
        dataCw[cwIdx++] = b;
    }
    const pads = [0xec, 0x11];
    let padToggle = 0;
    while (cwIdx < chosen.totalDataCw) {
        dataCw[cwIdx++] = pads[padToggle++ & 1];
    }

    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let g = 0; g < chosen.groups.length; g++) {
        const [blkCount, blkLen] = chosen.groups[g];
        for (let b = 0; b < blkCount; b++) {
            const slice = dataCw.subarray(offset, offset + blkLen);
            offset += blkLen;
            dataBlocks.push(slice);
            ecBlocks.push(qrRsCompute(slice, chosen.ecLen));
        }
    }

    const finalBytes = [];
    const maxBlkLen = Math.max(...dataBlocks.map(b => b.length));
    for (let i = 0; i < maxBlkLen; i++) {
        for (let b = 0; b < dataBlocks.length; b++) {
            if (i < dataBlocks[b].length) finalBytes.push(dataBlocks[b][i]);
        }
    }
    for (let i = 0; i < chosen.ecLen; i++) {
        for (let b = 0; b < ecBlocks.length; b++) {
            finalBytes.push(ecBlocks[b][i]);
        }
    }

    const size = chosen.size;
    const base = new Uint8Array(size * size);
    const isFunc = new Uint8Array(size * size);
    const setFunc = (r, c, dark) => {
        if (r < 0 || c < 0 || r >= size || c >= size) return;
        base[r * size + c] = dark ? 1 : 0;
        isFunc[r * size + c] = 1;
    };

    const drawFinder = (tr, tc) => {
        for (let dr = -1; dr <= 7; dr++) {
            for (let dc = -1; dc <= 7; dc++) {
                const r = tr + dr;
                const c = tc + dc;
                if (r < 0 || c < 0 || r >= size || c >= size) continue;
                const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
                const onRing = dr === 0 || dr === 6 || dc === 0 || dc === 6;
                const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
                setFunc(r, c, inOuter && (onRing || inCore));
            }
        }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    for (let i = 8; i < size - 8; i++) {
        setFunc(6, i, (i & 1) === 0);
        setFunc(i, 6, (i & 1) === 0);
    }

    const align = chosen.align;
    for (let i = 0; i < align.length; i++) {
        for (let j = 0; j < align.length; j++) {
            const ar = align[i];
            const ac = align[j];
            if ((ar <= 8 && ac <= 8) || (ar <= 8 && ac >= size - 8) || (ar >= size - 8 && ac <= 8)) continue;
            for (let dr = -2; dr <= 2; dr++) {
                for (let dc = -2; dc <= 2; dc++) {
                    const dist = Math.max(Math.abs(dr), Math.abs(dc));
                    setFunc(ar + dr, ac + dc, dist === 0 || dist === 2);
                }
            }
        }
    }

    // Reserve format areas + dark module
    for (let i = 0; i <= 8; i++) {
        if (i !== 6) {
            setFunc(8, i, false);
            setFunc(i, 8, false);
        }
    }
    for (let i = size - 8; i < size; i++) {
        setFunc(8, i, false);
        setFunc(i, 8, false);
    }
    setFunc(size - 8, 8, true);

    if (chosen.ver >= 7) {
        const vBits = qrVersionBits(chosen.ver);
        for (let i = 0; i < 18; i++) {
            const bit = Boolean((vBits >>> i) & 1);
            const a = Math.floor(i / 3);
            const b = size - 11 + (i % 3);
            setFunc(a, b, bit);
            setFunc(b, a, bit);
        }
    }

    // Place data bits in upward/downward zigzag
    let bitIdx = 0;
    const totalBits = finalBytes.length * 8;
    let upward = true;
    for (let col = size - 1; col >= 1; col -= 2) {
        if (col === 6) col--;
        for (let step = 0; step < size; step++) {
            const r = upward ? (size - 1 - step) : step;
            for (let dx = 0; dx < 2; dx++) {
                const c = col - dx;
                if (isFunc[r * size + c]) continue;
                let bit = 0;
                if (bitIdx < totalBits) {
                    bit = (finalBytes[bitIdx >> 3] >>> (7 - (bitIdx & 7))) & 1;
                    bitIdx++;
                }
                base[r * size + c] = bit;
            }
        }
        upward = !upward;
    }

    const writeFormat = (mat, fmt) => {
        for (let i = 0; i <= 5; i++) mat[i * size + 8] = (fmt >>> i) & 1;
        mat[7 * size + 8] = (fmt >>> 6) & 1;
        mat[8 * size + 8] = (fmt >>> 7) & 1;
        mat[8 * size + 7] = (fmt >>> 8) & 1;
        for (let i = 9; i < 15; i++) mat[8 * size + (14 - i)] = (fmt >>> i) & 1;
        for (let i = 0; i < 8; i++) mat[8 * size + (size - 1 - i)] = (fmt >>> i) & 1;
        for (let i = 8; i < 15; i++) mat[(size - 15 + i) * size + 8] = (fmt >>> i) & 1;
        mat[(size - 8) * size + 8] = 1;
    };

    let bestMat = null;
    let bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
        const cand = new Uint8Array(base);
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                if (!isFunc[r * size + c] && qrMaskFn(m, r, c)) {
                    cand[r * size + c] ^= 1;
                }
            }
        }
        writeFormat(cand, qrFormatBits(m));
        const sc = qrScoreMatrix(cand, size);
        if (sc < bestScore) {
            bestScore = sc;
            bestMat = cand;
        }
    }

    return { ok: true, version: chosen.ver, size, modules: bestMat };
}

export function renderQrSvg(text, options = {}) {
    const res = encodeQrMatrix(text);
    if (!res.ok) return res;
    const quiet = typeof options.quiet === 'number' ? Math.max(0, Math.round(options.quiet)) : 4;
    const px = typeof options.size === 'number' && options.size > 0 ? Math.round(options.size) : 156;
    const fg = options.fg || '#090d16';
    const bg = options.bg || '#f8fafc';
    const ariaLabel = String(options.ariaLabel || 'QR Invite').replace(/["<>]/g, '');
    const total = res.size + quiet * 2;
    let pathD = '';
    for (let r = 0; r < res.size; r++) {
        for (let c = 0; c < res.size; c++) {
            if (res.modules[r * res.size + c]) {
                pathD += `M${c + quiet},${r + quiet}h1v1h-1z`;
            }
        }
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="${ariaLabel}"><rect width="${total}" height="${total}" fill="${bg}"/><path d="${pathD}" fill="${fg}"/></svg>`;
    return { ok: true, version: res.version, size: res.size, svg };
}
