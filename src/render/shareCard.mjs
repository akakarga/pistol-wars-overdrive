import { ARENAS, CARD_SYNERGIES, MUTATORS, OVERDRIVE_CARDS, WEAPONS } from '../core/constants.mjs';
import { localizeArena, localizeCard, localizeModeButton, localizeMutator, localizeSynergy, localizeWeaponName } from '../core/i18n.mjs';

/**
 * Pure Canvas 2D offscreen Victory / Record Share Card generator (1200x630 PNG).
 * All internal helpers are sc*-prefixed for safe single-file IIFE bundling.
 */

function scRoundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
}

export function drawMatchShareCard(canvas, payload = {}) {
    const W = 1200;
    const H = 630;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    const lang = payload.lang === 'en' ? 'en' : 'tr';
    const en = lang === 'en';
    const colorblind = Boolean(payload.colorblindMode);
    const summary = payload.summary || {};
    const blueWon = Boolean(summary.blueWon);
    const isSurvivalHigh = summary.mode === 'SURVIVAL' && (summary.survivalWave || 1) >= 5;
    const isTournamentChamp = summary.mode === 'TOURNAMENT' && Boolean(summary.tournamentChampion);
    const p1Col = '#38bdf8';
    const p2Col = colorblind ? '#f59e0b' : '#f43f5e';
    const p2Soft = colorblind ? 'rgba(245, 158, 11, 0.22)' : 'rgba(244, 63, 94, 0.22)';
    const p2PillFill = colorblind ? 'rgba(245, 158, 11, 0.16)' : 'rgba(244, 63, 94, 0.16)';
    const p2PillText = colorblind ? '#fef3c7' : '#fecdd3';

    let accent = blueWon ? p1Col : p2Col;
    let accentSoft = blueWon ? 'rgba(56, 189, 248, 0.22)' : p2Soft;
    if (isTournamentChamp) {
        accent = '#fbbf24';
        accentSoft = 'rgba(251, 191, 36, 0.24)';
    } else if (isSurvivalHigh) {
        accent = '#34d399';
        accentSoft = 'rgba(52, 211, 153, 0.22)';
    }

    // Background obsidian gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#070c18');
    bg.addColorStop(0.55, '#0d1629');
    bg.addColorStop(1, '#091122');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle tactical grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    for (let gx = 40; gx < W; gx += 48) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
    }
    for (let gy = 40; gy < H; gy += 48) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
    }

    // Radial highlight wash
    const glow = ctx.createRadialGradient(W * 0.5, 190, 20, W * 0.5, 190, 540);
    glow.addColorStop(0, accentSoft);
    glow.addColorStop(1, 'rgba(9, 13, 22, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Outer frame
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = 2;
    scRoundRect(ctx, 24, 24, W - 48, H - 48, 22);
    ctx.stroke();

    // Header bar
    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 18px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('PISTOL WARS: RECOIL OVERDRIVE', 56, 72, 420);

    if (payload.careerRank && payload.careerRank.title) {
        const rankText = `★ ${String(payload.careerRank.title).toUpperCase()}`;
        ctx.font = '800 12px "JetBrains Mono", ui-monospace, monospace';
        const rw = Math.min(200, ctx.measureText(rankText).width + 22);
        const rx = 436;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.strokeStyle = payload.careerRank.color || '#38bdf8';
        ctx.lineWidth = 1.4;
        scRoundRect(ctx, rx, 54, rw, 24, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = payload.careerRank.color || '#38bdf8';
        ctx.textAlign = 'center';
        ctx.fillText(rankText, rx + rw * 0.5, 70, rw - 12);

        if (payload.pilotTitle) {
            const tText = String(payload.pilotTitle).toUpperCase();
            const tw = Math.min(180, ctx.measureText(tText).width + 18);
            const tx = rx + rw + 8;
            ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
            ctx.lineWidth = 1.2;
            scRoundRect(ctx, tx, 54, tw, 24, 12);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#e2e8f0';
            ctx.fillText(tText, tx + tw * 0.5, 70, tw - 10);
        }
    }

    const trModeFallbacks = {
        AI: 'VS AI',
        PVP: '2P EKRAN',
        ARCADE: 'ARCADE KUPA',
        SURVIVAL: 'HAYATTA KALMA',
        TRIALS: 'GÖREVLER',
        DAILY: 'GÜNLÜK',
        BOSS_RUSH: 'BOSS RUSH',
        TOURNAMENT: 'TURNUVA',
        TRAINING: 'POLİGON',
        P2P: 'ONLINE 1v1'
    };
    const rawMode = summary.mode || 'AI';
    const modeName = localizeModeButton(rawMode, trModeFallbacks[rawMode] || rawMode, lang).toUpperCase();
    const arenaObj = ARENAS[summary.arena || 'CYBER'] || ARENAS.CYBER;
    const arenaLabel = localizeArena(arenaObj, lang).label.toUpperCase();
    const mutObj = MUTATORS[summary.mutator || 'NONE'];
    const mutTag = summary.mutator && summary.mutator !== 'NONE' && mutObj
        ? ` • ${localizeMutator(mutObj, lang).label.toUpperCase()}`
        : '';
    const seedTag = summary.matchSeed ? `SEED #${summary.matchSeed}` : '';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 14px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${modeName} • ${arenaLabel}${mutTag}${seedTag ? ` • ${seedTag}` : ''}`, W - 56, 72, 500);

    // Outcome badge pill + optional Daily Medal / Boss Heat crest
    const medalTag = summary.dailyMedal && summary.dailyMedal !== 'NONE'
        ? ` • ★ ${summary.dailyMedal}`
        : ((summary.bossRushHeatLevel || 0) > 0 ? ` • 🔥 HEAT ${summary.bossRushHeatLevel}/4` : '');
    const outcomeBadge = `${String(payload.badgeText || (blueWon ? (en ? 'VICTORY' : 'ZAFER') : (en ? 'DEFEAT' : 'MAĞLUBİYET'))).toUpperCase()}${medalTag}`;
    ctx.font = '800 16px "JetBrains Mono", ui-monospace, monospace';
    const bw = Math.min(620, ctx.measureText(outcomeBadge).width + 44);
    ctx.fillStyle = accentSoft;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8;
    scRoundRect(ctx, (W - bw) * 0.5, 98, bw, 34, 17);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.fillText(outcomeBadge, W * 0.5, 120, bw - 20);

    // Headline + optional subline + Big Score
    const headline = String(payload.headlineText || (blueWon ? (en ? 'VICTORY IS YOURS!' : 'ZAFER SENİN!') : (en ? 'MATCH COMPLETE' : 'MAÇ SONU')));
    ctx.fillStyle = accent;
    ctx.font = '900 44px "Outfit", "Bahnschrift", system-ui, sans-serif';
    ctx.fillText(headline, W * 0.5, 188, W - 120);

    const autoSub = payload.sublineText
        || (summary.tournamentChampion ? `${en ? 'CHAMPION' : 'ŞAMPİYON'}: ${summary.tournamentChampion}` : '')
        || (summary.bossName ? `${en ? 'BOSS' : 'BOSS'}: ${summary.bossName}` : '');
    if (autoSub) {
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '600 15px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText(String(autoSub), W * 0.5, 214, W - 140);
    }

    const scoreLine = summary.mode === 'SURVIVAL'
        ? (en ? `WAVE ${summary.survivalWave || 1} • ${summary.blueScore || 0} CLEARED` : `DALGA ${summary.survivalWave || 1} • ${summary.blueScore || 0} TEMİZLENDİ`)
        : `${summary.blueScore ?? 0}  —  ${summary.redScore ?? 0}`;
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 50px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(scoreLine, W * 0.5, autoSub ? 268 : 262, W - 120);

    const isTwoHuman = summary.mode === 'PVP' || summary.mode === 'TOURNAMENT' || summary.mode === 'P2P';
    const isBossMode = summary.mode === 'BOSS_RUSH' || Boolean(summary.bossName);
    const p1Tag = isTwoHuman ? 'P1' : (en ? 'YOU' : 'SEN');
    const p2Tag = isTwoHuman ? 'P2' : (isBossMode ? 'BOSS' : 'AI');

    // Round Timeline strip (final 12 rounds)
    const hist = Array.isArray(summary.roundHistory) ? summary.roundHistory.slice(-12) : [];
    if (hist.length > 0) {
        const chipW = 78;
        const gap = 8;
        const totalW = hist.length * chipW + (hist.length - 1) * gap;
        const startX = (W - totalW) * 0.5;
        for (let i = 0; i < hist.length; i++) {
            const h = hist[i];
            const rx = startX + i * (chipW + gap);
            const isB = h.winner === 'blue';
            ctx.fillStyle = isB ? 'rgba(56, 189, 248, 0.16)' : p2PillFill;
            ctx.strokeStyle = isB ? p1Col : p2Col;
            ctx.lineWidth = 1.4;
            scRoundRect(ctx, rx, 294, chipW, 34, 8);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = isB ? '#bae6fd' : p2PillText;
            ctx.font = '800 12px "JetBrains Mono", ui-monospace, monospace';
            ctx.textAlign = 'center';
            const tagMark = Array.isArray(h.tags) && h.tags.length > 0 ? '★' : '';
            ctx.fillText(`R${h.round || i + 1} ${isB ? p1Tag : p2Tag}${tagMark}`, rx + chipW * 0.5, 316, chipW - 8);
        }
    }

    // Two Loadout Boxes (Blue vs Red)
    const drawSideBox = (x, title, wpnId, cards, synergies, col) => {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.6;
        scRoundRect(ctx, x, 352, 524, 124, 14);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = col;
        ctx.font = '800 14px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText(title, x + 20, 380, 484);

        const wObj = WEAPONS[wpnId] || WEAPONS.PISTOL;
        ctx.fillStyle = '#f8fafc';
        ctx.font = '900 22px "Outfit", "Bahnschrift", system-ui, sans-serif';
        ctx.fillText(localizeWeaponName(wObj, lang), x + 20, 412, 484);

        const cardNames = (cards || []).slice(0, 4).map(cid => {
            const rc = OVERDRIVE_CARDS.find(c => c.id === cid);
            return rc ? localizeCard(rc, lang).name : cid;
        });
        const synNames = (synergies || []).slice(0, 2).map(sid => {
            const rs = CARD_SYNERGIES.find(s => s.id === sid);
            return rs ? `⚡${localizeSynergy(rs, lang).name}` : sid;
        });
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '600 13px "JetBrains Mono", ui-monospace, monospace';
        const buildLine = cardNames.length > 0
            ? cardNames.join(' • ')
            : (en ? 'Classic Loadout' : 'Klasik Dizilim');
        ctx.fillText(buildLine, x + 20, 442, 484);
        if (synNames.length > 0) {
            ctx.fillStyle = '#34d399';
            ctx.fillText(synNames.join('  '), x + 20, 464, 484);
        }
    };

    const tourParts = typeof summary.tournamentMatchup === 'string' && summary.tournamentMatchup.includes(' vs ')
        ? summary.tournamentMatchup.split(' vs ')
        : null;
    const tourP1 = summary.tournamentMatchup?.p1 || tourParts?.[0] || '';
    const tourP2 = summary.tournamentMatchup?.p2 || tourParts?.[1] || '';
    const p1Title = summary.mode === 'TOURNAMENT' && tourP1
        ? `${tourP1.toUpperCase()} (P1)`
        : (isTwoHuman ? (en ? 'BLUE DUELIST (P1)' : 'MAVİ NİŞANCI (P1)') : (en ? 'PLAYER (BLUE)' : 'OYUNCU (MAVİ)'));
    const p2Title = summary.mode === 'TOURNAMENT' && tourP2
        ? `${tourP2.toUpperCase()} (P2)`
        : (isTwoHuman
            ? (en ? 'OPPONENT (P2)' : 'RAKİP (P2)')
            : (isBossMode
                ? (summary.bossName ? summary.bossName.toUpperCase() : (en ? 'BOSS OPPONENT' : 'BOSS RAKİP'))
                : (en ? 'AI BOT' : 'YAPAY ZEKA')));

    drawSideBox(56, p1Title, summary.blueWeapon, summary.blueCards, summary.blueSynergies, p1Col);
    drawSideBox(620, p2Title, summary.redWeapon, summary.redCards, summary.redSynergies, p2Col);

    // Bottom KPI Strip
    const st = summary.matchStats || {};
    const bStyle = (st.ricochetKills?.blue || 0) + (st.airKills?.blue || 0);
    const rStyle = (st.ricochetKills?.red || 0) + (st.airKills?.red || 0);
    const secStr = `${((st.matchElapsedMs || 0) / 1000).toFixed(1)}s`;
    const kpis = [
        [en ? 'SHOTS FIRED' : 'ATIŞ', `${st.shotsFired?.blue || 0} / ${st.shotsFired?.red || 0}`],
        [en ? 'PARRY CLASHES' : 'PARRY ÇARPIŞMASI', `${st.bulletParries || 0}`],
        [en ? 'STYLE KOs' : 'STİL İMHASI', `${bStyle} / ${rStyle}`],
        [en ? 'DURATION' : 'SÜRE', secStr]
    ];
    for (let i = 0; i < kpis.length; i++) {
        const kx = 56 + i * 276;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        ctx.lineWidth = 1.2;
        scRoundRect(ctx, kx, 496, 260, 82, 12);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 12px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText(kpis[i][0], kx + 130, 524, 240);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '900 24px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText(kpis[i][1], kx + 130, 558, 240);
    }

    return true;
}

export function renderMatchShareCardBlob(payload = {}) {
    if (typeof document === 'undefined') return Promise.resolve(null);
    const canvas = document.createElement('canvas');
    const ok = drawMatchShareCard(canvas, payload);
    if (!ok) return Promise.resolve(null);
    return new Promise((resolve) => {
        if (typeof canvas.toBlob === 'function') {
            canvas.toBlob((blob) => resolve(blob || null), 'image/png');
        } else {
            resolve(null);
        }
    });
}
