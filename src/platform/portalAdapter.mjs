/**
 * Zero-dependency portal lifecycle & certification adapter.
 * Connects cleanly to PokiSDK v2 or CrazyGames SDK v3 when hosted on portals,
 * and operates as a strictly honest offline/disabled stub under file://, localhost, and headless CI.
 */
export function createPortalAdapter(win = typeof window !== 'undefined' ? window : null) {
    let gameplayActive = false;
    let platformMuted = false;

    const getPoki = () => (win && win.PokiSDK ? win.PokiSDK : null);
    const getCrazyRoot = () => (win && win.CrazyGames && win.CrazyGames.SDK ? win.CrazyGames.SDK : null);
    const getCrazyGames = () => {
        const root = getCrazyRoot();
        return root && root.game ? root.game : null;
    };
    const getCrazyAd = () => {
        const root = getCrazyRoot();
        return root && root.ad ? root.ad : null;
    };

    return {
        getPlatformName() {
            if (getPoki()) return 'POKI';
            if (getCrazyRoot()) return 'CRAZYGAMES';
            return 'OFFLINE';
        },
        isPortalHosted() {
            return Boolean(getPoki() || getCrazyGames());
        },
        isPlatformMuted() {
            return platformMuted;
        },
        canRequestAd() {
            const poki = getPoki();
            const cgAd = getCrazyAd();
            return Boolean(
                (poki && typeof poki.commercialBreak === 'function') ||
                (cgAd && typeof cgAd.requestAd === 'function')
            );
        },
        canRewardedRevive() {
            const poki = getPoki();
            const cgAd = getCrazyAd();
            return Boolean(
                (poki && typeof poki.rewardedBreak === 'function') ||
                (cgAd && typeof cgAd.requestAd === 'function')
            );
        },
        async initSdk({ onPlatformMute } = {}) {
            try {
                const poki = getPoki();
                if (poki && typeof poki.init === 'function') {
                    await Promise.resolve(poki.init()).catch(() => {});
                }
                const cgRoot = getCrazyRoot();
                if (cgRoot && typeof cgRoot.init === 'function') {
                    await Promise.resolve(cgRoot.init()).catch(() => {});
                }
                const cg = getCrazyGames();
                if (cg && cg.settings) {
                    platformMuted = Boolean(cg.settings.muteAudio);
                    if (typeof onPlatformMute === 'function') onPlatformMute(platformMuted);
                    if (typeof cg.settings.addSettingsChangeListener === 'function') {
                        cg.settings.addSettingsChangeListener((settings) => {
                            platformMuted = Boolean(settings && settings.muteAudio);
                            if (typeof onPlatformMute === 'function') onPlatformMute(platformMuted);
                        });
                    }
                }
            } catch (_) { /* never fail game boot if portal script blocked */ }
        },
        notifyLoadingFinished() {
            try {
                const poki = getPoki();
                if (poki && typeof poki.gameLoadingFinished === 'function') poki.gameLoadingFinished();
            } catch (_) { /* noop */ }
        },
        gameplayStart() {
            if (gameplayActive) return;
            gameplayActive = true;
            try {
                const poki = getPoki();
                if (poki && typeof poki.gameplayStart === 'function') poki.gameplayStart();
                const cg = getCrazyGames();
                if (cg && typeof cg.gameplayStart === 'function') cg.gameplayStart();
            } catch (_) { /* noop */ }
        },
        gameplayStop() {
            if (!gameplayActive) return;
            gameplayActive = false;
            try {
                const poki = getPoki();
                if (poki && typeof poki.gameplayStop === 'function') poki.gameplayStop();
                const cg = getCrazyGames();
                if (cg && typeof cg.gameplayStop === 'function') cg.gameplayStop();
            } catch (_) { /* noop */ }
        },
        happyTime() {
            try {
                const cg = getCrazyGames();
                if (cg && typeof cg.happytime === 'function') cg.happytime();
            } catch (_) { /* noop */ }
        },
        async requestCommercialBreak({ onAdStart, onAdEnd } = {}) {
            this.gameplayStop();
            try {
                const poki = getPoki();
                if (poki && typeof poki.commercialBreak === 'function') {
                    if (typeof onAdStart === 'function') onAdStart();
                    await Promise.resolve(poki.commercialBreak(() => {})).catch(() => {});
                    if (typeof onAdEnd === 'function') onAdEnd();
                    return true;
                }
                const cgAd = getCrazyAd();
                if (cgAd && typeof cgAd.requestAd === 'function') {
                    return await new Promise((resolve) => {
                        let ended = false;
                        const finish = () => {
                            if (ended) return;
                            ended = true;
                            if (typeof onAdEnd === 'function') onAdEnd();
                            resolve(true);
                        };
                        cgAd.requestAd('midgame', {
                            adStarted: () => { if (typeof onAdStart === 'function') onAdStart(); },
                            adFinished: finish,
                            adError: finish
                        });
                    });
                }
            } catch (_) { /* noop */ }
            return false;
        },
        async requestRewardedBreak({ onAdStart, onAdEnd } = {}) {
            this.gameplayStop();
            try {
                const poki = getPoki();
                if (poki && typeof poki.rewardedBreak === 'function') {
                    if (typeof onAdStart === 'function') onAdStart();
                    const success = await Promise.resolve(poki.rewardedBreak(() => {})).catch(() => false);
                    if (typeof onAdEnd === 'function') onAdEnd();
                    return { granted: Boolean(success) };
                }
                const cgAd = getCrazyAd();
                if (cgAd && typeof cgAd.requestAd === 'function') {
                    return await new Promise((resolve) => {
                        let settled = false;
                        const finish = (granted) => {
                            if (settled) return;
                            settled = true;
                            if (typeof onAdEnd === 'function') onAdEnd();
                            resolve({ granted });
                        };
                        cgAd.requestAd('rewarded', {
                            adStarted: () => { if (typeof onAdStart === 'function') onAdStart(); },
                            adFinished: () => finish(true),
                            adError: () => finish(false)
                        });
                    });
                }
            } catch (_) { /* noop */ }
            return { granted: false };
        }
    };
}
