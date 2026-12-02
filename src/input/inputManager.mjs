import { CONTROL_PRESETS } from '../core/constants.mjs';

export const GAMEPAD_PRESS_THRESHOLD = 0.25;
export const GAMEPAD_RELEASE_THRESHOLD = 0.10;

const PRESET_KEY_FALLBACK = {
    DEFAULT: { ' ': 'P1', ArrowUp: 'P2', Enter: 'P2' },
    WIDE_AL: { a: 'P1', ' ': 'P1', l: 'P2', ArrowUp: 'P2', Enter: 'P2' },
    LAPTOP_EO: { e: 'P1', ' ': 'P1', o: 'P2', ArrowUp: 'P2', Enter: 'P2' },
    WIDE_QP: { q: 'P1', ' ': 'P1', p: 'P2', ArrowUp: 'P2', Enter: 'P2' }
};

export function resolveKeyFireSide(code, key = '', presetId = 'DEFAULT') {
    const preset = CONTROL_PRESETS[presetId] || CONTROL_PRESETS.DEFAULT;
    if (code) {
        if (preset.p1Keys.includes(code)) return 'P1';
        if (preset.p2Keys.includes(code)) return 'P2';
    }
    if (key) {
        const normalizedKey = key.length === 1 ? key.toLowerCase() : key;
        const map = PRESET_KEY_FALLBACK[preset.id] || PRESET_KEY_FALLBACK.DEFAULT;
        if (map[normalizedKey]) return map[normalizedKey];
    }
    return null;
}

export function isEditableTarget(target) {
    if (!target) return false;
    if (target.isContentEditable) return true;
    const tag = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : '';
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export class InputManager {
    constructor({
        canvas,
        presetId = 'DEFAULT',
        onAction,
        onPadChange = null,
        onUserGesture = null,
        onKeyStateChange = null
    }) {
        this.canvas = canvas;
        this.presetId = CONTROL_PRESETS[presetId] ? presetId : 'DEFAULT';
        this.onAction = onAction;
        this.onPadChange = onPadChange;
        this.onUserGesture = onUserGesture;
        this.onKeyStateChange = onKeyStateChange;
        this.prevPadButtons = new Map();
        this.padSlots = new Map();
        this.connectedPads = 0;
        this.heldKeys = new Map();
        this.activeTouches = new Map();
        this.activeMouseButtons = new Map();
        this.activeMouse = null;
        this.simultaneousSeen = false;

        this.handleMouseDown = this.handleMouseDown.bind(this);
        this.handleMouseUp = this.handleMouseUp.bind(this);
        this.handleContextMenu = this.handleContextMenu.bind(this);
        this.handleTouchStart = this.handleTouchStart.bind(this);
        this.handleTouchMove = this.handleTouchMove.bind(this);
        this.handleTouchEnd = this.handleTouchEnd.bind(this);
        this.handleKeyDown = this.handleKeyDown.bind(this);
        this.handleKeyUp = this.handleKeyUp.bind(this);
        this.handleWindowBlur = this.handleWindowBlur.bind(this);
        this.handleVisibilityChange = this.handleVisibilityChange.bind(this);
        this.handlePadChange = this.handlePadChange.bind(this);
    }

    setPreset(presetId) {
        this.presetId = CONTROL_PRESETS[presetId] ? presetId : 'DEFAULT';
        this.clearHeldKeys();
    }

    getHeldKeyState() {
        let p1Down = false;
        let p2Down = false;
        for (const side of this.heldKeys.values()) {
            if (side === 'P1') p1Down = true;
            else if (side === 'P2') p2Down = true;
        }
        return { p1Down, p2Down, simultaneousSeen: this.simultaneousSeen };
    }

    notifyKeyState() {
        const state = this.getHeldKeyState();
        if (state.p1Down && state.p2Down) {
            this.simultaneousSeen = true;
            state.simultaneousSeen = true;
        }
        if (this.onKeyStateChange) this.onKeyStateChange(state);
    }

    clearHeldKeys() {
        const hadTouches = this.activeTouches.size > 0;
        const hadMouse = Boolean(this.activeMouse || (this.activeMouseButtons && this.activeMouseButtons.size > 0));
        let hadLeft = false;
        let hadRight = false;
        const fallbackViewW = typeof window !== 'undefined' ? (window.innerWidth || 1280) : 1280;
        if (hadTouches) {
            for (const t of this.activeTouches.values()) {
                if (t.sideHalf ? t.sideHalf === 'right' : t.clientX > (t.viewW || fallbackViewW) / 2) hadRight = true;
                else hadLeft = true;
            }
        }
        if (this.activeMouseButtons && this.activeMouseButtons.size > 0) {
            for (const m of this.activeMouseButtons.values()) {
                if (m.isRightClick || m.clientX > (m.viewW || fallbackViewW) / 2) hadRight = true;
                else hadLeft = true;
            }
        } else if (this.activeMouse) {
            if (this.activeMouse.isRightClick || this.activeMouse.clientX > (this.activeMouse.viewW || fallbackViewW) / 2) hadRight = true;
            else hadLeft = true;
        }
        this.activeTouches.clear();
        if (this.activeMouseButtons) this.activeMouseButtons.clear();
        this.activeMouse = null;
        if (hadTouches || hadMouse) {
            if (hadLeft) {
                this.onAction({
                    type: 'POINTER_UP',
                    clientX: 0,
                    viewW: fallbackViewW,
                    isRightClick: false,
                    remainingCount: 0,
                    remainingOnHalf: 0
                });
            }
            if (hadRight) {
                this.onAction({
                    type: 'POINTER_UP',
                    clientX: fallbackViewW,
                    viewW: fallbackViewW,
                    isRightClick: true,
                    remainingCount: 0,
                    remainingOnHalf: 0
                });
            }
        }
        if (this.heldKeys.size === 0) return;
        this.heldKeys.clear();
        this.notifyKeyState();
    }

    attach() {
        if (this.canvas) {
            this.canvas.addEventListener('mousedown', this.handleMouseDown);
            this.canvas.addEventListener('contextmenu', this.handleContextMenu);
            this.canvas.addEventListener('touchstart', this.handleTouchStart, { passive: false });
            this.canvas.addEventListener('touchmove', this.handleTouchMove, { passive: true });
            this.canvas.addEventListener('touchend', this.handleTouchEnd);
            this.canvas.addEventListener('touchcancel', this.handleTouchEnd);
        }
        window.addEventListener('mouseup', this.handleMouseUp);
        window.addEventListener('keydown', this.handleKeyDown, { capture: true });
        window.addEventListener('keyup', this.handleKeyUp, { capture: true });
        window.addEventListener('blur', this.handleWindowBlur);
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', this.handleVisibilityChange);
        }
        window.addEventListener('gamepadconnected', this.handlePadChange);
        window.addEventListener('gamepaddisconnected', this.handlePadChange);
    }

    detach() {
        if (this.canvas) {
            this.canvas.removeEventListener('mousedown', this.handleMouseDown);
            this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
            this.canvas.removeEventListener('touchstart', this.handleTouchStart);
            this.canvas.removeEventListener('touchmove', this.handleTouchMove);
            this.canvas.removeEventListener('touchend', this.handleTouchEnd);
            this.canvas.removeEventListener('touchcancel', this.handleTouchEnd);
        }
        window.removeEventListener('mouseup', this.handleMouseUp);
        window.removeEventListener('keydown', this.handleKeyDown, { capture: true });
        window.removeEventListener('keyup', this.handleKeyUp, { capture: true });
        window.removeEventListener('blur', this.handleWindowBlur);
        if (typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', this.handleVisibilityChange);
        }
        window.removeEventListener('gamepadconnected', this.handlePadChange);
        window.removeEventListener('gamepaddisconnected', this.handlePadChange);
    }

    handleWindowBlur() {
        this.clearHeldKeys();
    }

    handleVisibilityChange() {
        if (typeof document !== 'undefined' && document.hidden) {
            this.clearHeldKeys();
        }
    }

    handlePadChange(e) {
        if (e && e.type === 'gamepaddisconnected' && e.gamepad) {
            this.prevPadButtons.delete(e.gamepad.index);
            this.padSlots.delete(e.gamepad.index);
        }
        const count = this.countConnectedPads();
        if (this.onPadChange) this.onPadChange(count);
    }

    countConnectedPads() {
        if (typeof navigator === 'undefined' || !navigator.getGamepads) {
            this.connectedPads = 0;
            return 0;
        }
        const pads = navigator.getGamepads();
        let count = 0;
        const activeIndices = new Set();
        for (let i = 0; i < pads.length; i++) {
            const pad = pads[i];
            if (pad && pad.connected) {
                count++;
                activeIndices.add(pad.index);
            }
        }
        for (const idx of this.padSlots.keys()) {
            if (!activeIndices.has(idx)) {
                this.padSlots.delete(idx);
                this.prevPadButtons.delete(idx);
            }
        }
        this.connectedPads = count;
        return count;
    }

    getPadSlot(padIndex) {
        if (this.padSlots.has(padIndex)) return this.padSlots.get(padIndex);
        const used = new Set(this.padSlots.values());
        const role = !used.has('P1') ? 'P1' : (!used.has('P2') ? 'P2' : 'P1');
        this.padSlots.set(padIndex, role);
        return role;
    }

    blurForeignControl() {
        if (typeof document === 'undefined' || !this.canvas) return;
        const active = document.activeElement;
        if (active && active !== this.canvas && typeof active.blur === 'function') {
            active.blur();
        }
        if (typeof this.canvas.focus === 'function') {
            try { this.canvas.focus({ preventScroll: true }); } catch (_) { /* noop */ }
        }
    }

    handleMouseDown(e) {
        this.blurForeignControl();
        e.preventDefault();
        if (this.onUserGesture) this.onUserGesture();
        const viewW = window.innerWidth || 1280;
        const btnKey = typeof e.button === 'number' ? e.button : 0;
        if (!this.activeMouseButtons) this.activeMouseButtons = new Map();
        const rec = {
            clientX: e.clientX,
            clientY: e.clientY,
            viewW,
            isRightClick: btnKey === 2
        };
        this.activeMouseButtons.set(btnKey, rec);
        this.activeMouse = rec;
        this.onAction({
            type: 'POINTER_FIRE',
            clientX: e.clientX,
            clientY: e.clientY,
            viewW,
            isRightClick: btnKey === 2
        });
    }

    handleMouseUp(e) {
        const btnKey = typeof e?.button === 'number' ? e.button : null;
        const down = (this.activeMouseButtons && btnKey !== null && this.activeMouseButtons.has(btnKey))
            ? this.activeMouseButtons.get(btnKey)
            : this.activeMouse;
        if (!down) return;
        if (this.activeMouseButtons && btnKey !== null) {
            this.activeMouseButtons.delete(btnKey);
        } else if (this.activeMouseButtons) {
            this.activeMouseButtons.clear();
        }
        const remMouse = this.activeMouseButtons ? this.activeMouseButtons.size : 0;
        this.activeMouse = remMouse > 0 ? Array.from(this.activeMouseButtons.values())[remMouse - 1] : null;
        let remainingOnHalf = 0;
        const wasRightHalf = down.isRightClick || down.clientX > down.viewW / 2;
        if (this.activeMouseButtons) {
            for (const m of this.activeMouseButtons.values()) {
                if ((m.isRightClick || m.clientX > m.viewW / 2) === wasRightHalf) remainingOnHalf++;
            }
        }
        for (const t of this.activeTouches.values()) {
            if ((t.clientX > t.viewW / 2) === wasRightHalf) remainingOnHalf++;
        }
        this.onAction({
            type: 'POINTER_UP',
            clientX: down.clientX,
            viewW: down.viewW,
            isRightClick: down.isRightClick,
            remainingCount: this.activeTouches.size + remMouse,
            remainingOnHalf
        });
    }

    handleContextMenu(e) {
        e.preventDefault();
    }

    getActiveTouchPoints() {
        return Array.from(this.activeTouches.values());
    }

    handleTouchStart(e) {
        this.blurForeignControl();
        e.preventDefault();
        if (this.onUserGesture) this.onUserGesture();
        const viewW = window.innerWidth || 1280;
        const nowMs = Date.now();
        for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            const sideHalf = t.clientX <= viewW / 2 ? 'left' : 'right';
            this.activeTouches.set(t.identifier, {
                clientX: t.clientX,
                clientY: t.clientY,
                startClientX: t.clientX,
                sideHalf,
                startedAt: nowMs,
                viewW
            });
            this.onAction({
                type: 'POINTER_FIRE',
                clientX: t.clientX,
                sideHalf,
                viewW,
                isRightClick: false
            });
        }
    }

    handleTouchMove(e) {
        if (!e || !e.changedTouches) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            const rec = this.activeTouches.get(t.identifier);
            if (rec) {
                rec.clientX = t.clientX;
                rec.clientY = t.clientY;
            }
        }
    }

    handleTouchEnd(e) {
        if (this.onUserGesture) this.onUserGesture();
        const viewW = typeof window !== 'undefined' ? (window.innerWidth || 1280) : 1280;
        if (e && e.changedTouches && e.changedTouches.length > 0) {
            for (let i = 0; i < e.changedTouches.length; i++) {
                const t = e.changedTouches[i];
                const saved = this.activeTouches.get(t.identifier);
                this.activeTouches.delete(t.identifier);
                const vw = saved ? saved.viewW : viewW;
                const sideHalf = saved?.sideHalf || (t.clientX <= vw / 2 ? 'left' : 'right');
                const isLeft = sideHalf === 'left';
                const cx = saved && typeof saved.startClientX === 'number'
                    ? saved.startClientX
                    : (isLeft ? 0 : vw);
                let remainingOnHalf = 0;
                for (const active of this.activeTouches.values()) {
                    const activeLeft = active.sideHalf ? active.sideHalf === 'left' : (active.clientX <= active.viewW / 2);
                    if (activeLeft === isLeft) remainingOnHalf++;
                }
                this.onAction({
                    type: 'POINTER_UP',
                    clientX: cx,
                    sideHalf,
                    viewW: vw,
                    isRightClick: false,
                    remainingCount: this.activeTouches.size,
                    remainingOnHalf
                });
            }
            return;
        }
        this.activeTouches.clear();
        this.onAction({
            type: 'POINTER_UP',
            isRightClick: false,
            remainingCount: 0,
            remainingOnHalf: 0
        });
    }

    handleKeyDown(e) {
        const editable = isEditableTarget(e.target);
        const interactiveCtrl = Boolean(e.target && typeof e.target.closest === 'function' && e.target.closest('button, summary, a'));

        if (e.code === 'Escape') {
            if (e.repeat) {
                this.onAction({ type: 'KEY_FIRE', side: null, code: e.code, isRepeat: true, isEditableTarget: editable, isInteractiveTarget: interactiveCtrl, prevent: () => e.preventDefault() });
                return;
            }
            e.preventDefault();
            this.onAction({ type: 'TOGGLE_MENU', isEditableTarget: editable, isInteractiveTarget: interactiveCtrl, prevent: () => e.preventDefault() });
            return;
        }

        if (!editable && !e.repeat && (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3')) {
            const index = Number(e.code.replace('Digit', '')) - 1;
            this.onAction({ type: 'SELECT_CARD', index, isEditableTarget: false, isInteractiveTarget: interactiveCtrl, prevent: () => e.preventDefault() });
            return;
        }

        if (!editable && !e.repeat && (/^Digit([4-9]|0)$/.test(e.code) || e.code === 'Minus' || e.code === 'Equal')) {
            const index = e.code === 'Digit0'
                ? 9
                : (e.code === 'Minus' ? 10 : (e.code === 'Equal' ? 11 : Number(e.code.replace('Digit', '')) - 1));
            this.onAction({ type: 'TRAINING_WEAPON_HOTKEY', index, isEditableTarget: false, isInteractiveTarget: interactiveCtrl, prevent: () => e.preventDefault() });
            return;
        }

        if (!editable && !e.repeat && e.code === 'KeyR') {
            this.onAction({ type: 'DRAFT_REROLL', isEditableTarget: false, isInteractiveTarget: interactiveCtrl, prevent: () => e.preventDefault() });
        }

        const side = resolveKeyFireSide(e.code, e.key, this.presetId);
        if (!side) return;

        if (!editable && !interactiveCtrl) {
            if (this.onUserGesture && !e.repeat) this.onUserGesture();
            const keyId = e.code || e.key;
            if (!e.repeat && this.heldKeys.get(keyId) !== side) {
                this.heldKeys.set(keyId, side);
                this.notifyKeyState();
            }
        }

        this.onAction({
            type: 'KEY_FIRE',
            side,
            code: e.code,
            isRepeat: Boolean(e.repeat),
            isEditableTarget: editable,
            isInteractiveTarget: interactiveCtrl,
            prevent: () => e.preventDefault()
        });
    }

    handleKeyUp(e) {
        const editable = isEditableTarget(e.target);
        const interactiveCtrl = Boolean(e.target && typeof e.target.closest === 'function' && e.target.closest('button, summary, a'));
        const keyId = e.code || e.key;
        if (this.heldKeys.has(keyId)) {
            this.heldKeys.delete(keyId);
            this.notifyKeyState();
        }
        const side = resolveKeyFireSide(e.code, e.key, this.presetId);
        if (!side) return;

        this.onAction({
            type: 'KEY_UP',
            side,
            code: e.code,
            isEditableTarget: editable,
            isInteractiveTarget: interactiveCtrl,
            prevent: () => e.preventDefault()
        });
    }

    pollGamepads() {
        if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
        const pads = navigator.getGamepads();
        if (!pads) return;

        const connectedNow = new Set();
        for (let i = 0; i < pads.length; i++) {
            const pad = pads[i];
            if (!pad || !pad.connected) continue;
            connectedNow.add(pad.index);

            const padRole = this.getPadSlot(pad.index);
            const prev = this.prevPadButtons.get(pad.index) || {};

            const readAnalogButton = (btnIdx, wasDown) => {
                const btn = pad.buttons[btnIdx];
                if (!btn) return false;
                if (typeof btn.value === 'number') {
                    return wasDown ? btn.value > GAMEPAD_RELEASE_THRESHOLD : btn.value > GAMEPAD_PRESS_THRESHOLD;
                }
                return Boolean(btn.pressed);
            };

            const checkEdge = (key, indices) => {
                const wasDown = Boolean(prev[key]);
                const downNow = indices.some(idx => readAnalogButton(idx, wasDown));
                prev[key] = downNow;
                return downNow && !wasDown;
            };

            if (checkEdge('MENU', [9])) {
                this.onAction({ type: 'TOGGLE_MENU' });
            }
            if (checkEdge('BACK', [1])) {
                this.onAction({ type: 'MENU_BACK' });
            }
            const wasFireDown = Boolean(prev.FIRE);
            if (checkEdge('FIRE', [0, 2, 5, 7])) {
                this.onAction({ type: 'GAMEPAD_FIRE', side: padRole, padIndex: pad.index });
            }
            if (Boolean(prev.FIRE) !== wasFireDown) {
                this.onAction({ type: 'GAMEPAD_HOLD', side: padRole, held: Boolean(prev.FIRE) });
            }
            if (checkEdge('NAV_UP', [12])) {
                this.onAction({ type: 'NAV_MOVE', dir: 'UP' });
            }
            if (checkEdge('NAV_DOWN', [13])) {
                this.onAction({ type: 'NAV_MOVE', dir: 'DOWN' });
            }
            if (checkEdge('NAV_LEFT', [14])) {
                this.onAction({ type: 'NAV_MOVE', dir: 'LEFT' });
            }
            if (checkEdge('NAV_RIGHT', [15])) {
                this.onAction({ type: 'NAV_MOVE', dir: 'RIGHT' });
            }
            if (checkEdge('DRAFT_REROLL_Y', [3])) {
                this.onAction({ type: 'DRAFT_REROLL' });
            }

            this.prevPadButtons.set(pad.index, prev);
        }

        for (const idx of this.prevPadButtons.keys()) {
            if (!connectedNow.has(idx)) {
                this.prevPadButtons.delete(idx);
                this.padSlots.delete(idx);
            }
        }
    }

    triggerHaptic(durationMs = 28, weak = 0.25, strong = 0.15) {
        try {
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                navigator.vibrate(Math.max(8, Math.min(80, durationMs)));
            }
            if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
                const pads = navigator.getGamepads();
                if (!pads) return;
                for (let i = 0; i < pads.length; i++) {
                    const act = pads[i]?.vibrationActuator;
                    if (act && typeof act.playEffect === 'function') {
                        act.playEffect('dual-rumble', {
                            startDelay: 0,
                            duration: Math.max(15, Math.min(120, durationMs)),
                            weakMagnitude: Math.min(1, Math.max(0, weak)),
                            strongMagnitude: Math.min(1, Math.max(0, strong))
                        }).catch(() => {});
                    }
                }
            }
        } catch (_) {
            // Haptics remain best-effort across restricted browsers.
        }
    }
}
