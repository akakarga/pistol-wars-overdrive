/**
 * Lightweight zero-dependency portal lifecycle adapter.
 * Connects cleanly to PokiSDK or CrazyGames SDK when hosted on portals,
 * and operates as safe no-op under file://, localhost, and headless CI.
 */
export function createPortalAdapter(win = typeof window !== 'undefined' ? window : null) {
    let gameplayActive = false;

    const getPoki = () => (win && win.PokiSDK ? win.PokiSDK : null);
    const getCrazyGames = () => (win && win.CrazyGames && win.CrazyGames.SDK && win.CrazyGames.SDK.game ? win.CrazyGames.SDK.game : null);

    return {
        isPortalHosted() {
            return Boolean(getPoki() || getCrazyGames());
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
        }
    };
}
