import { CONTROL_PRESETS } from '../core/constants.mjs';

export const P1_FIRE_KEYS = new Set(['Space', 'KeyW', 'KeyA', 'KeyD']);
export const P2_FIRE_KEYS = new Set(['ArrowUp', 'ArrowRight', 'Enter', 'NumpadEnter']);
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
        this.simultaneousSeen = false;

        this.handleMouseDown = this.handleMouseDown.bind(this);
        this.handleContextMenu = this.handleContextMenu.bind(this);
        this.handleTouchStart = this.handleTouchStart.bind(this);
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
        if (this.heldKeys.size === 0) return;
        this.heldKeys.clear();
        this.notifyKeyState();
    }

    attach() {
        if (this.canvas) {
            this.canvas.addEventListener('mousedown', this.handleMouseDown);
            this.canvas.addEventListener('contextmenu', this.handleContextMenu);
            this.canvas.addEventListener('touchstart', this.handleTouchStart, { passive: false });
            this.canvas.addEventListener('touchend', this.handleTouchEnd);
        }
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
            this.canvas.removeEventListener('touchend', this.handleTouchEnd);
        }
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
        this.onAction({
            type: 'POINTER_FIRE',
            clientX: e.clientX,
            viewW: window.innerWidth,
            isRightClick: e.button === 2
        });
    }

    handleContextMenu(e) {
        e.preventDefault();
    }

    handleTouchStart(e) {
        this.blurForeignControl();
        e.preventDefault();
        if (this.onUserGesture) this.onUserGesture();
        const viewW = window.innerWidth;
        for (let i = 0; i < e.changedTouches.length; i++) {
            this.onAction({
                type: 'POINTER_FIRE',
                clientX: e.changedTouches[i].clientX,
                viewW,
                isRightClick: false
            });
        }
    }

    handleTouchEnd() {
        if (this.onUserGesture) this.onUserGesture();
    }

    handleKeyDown(e) {
        const editable = isEditableTarget(e.target);

        if (e.code === 'Escape') {
            if (e.repeat) {
                this.onAction({ type: 'KEY_FIRE', side: null, code: e.code, isRepeat: true, isEditableTarget: editable, prevent: () => e.preventDefault() });
                return;
            }
            e.preventDefault();
            this.onAction({ type: 'TOGGLE_MENU', isEditableTarget: editable, prevent: () => e.preventDefault() });
            return;
        }

        if (!editable && !e.repeat && (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3')) {
            const index = Number(e.code.replace('Digit', '')) - 1;
            this.onAction({ type: 'SELECT_CARD', index, isEditableTarget: false, prevent: () => e.preventDefault() });
            return;
        }

        if (!editable && !e.repeat && e.code === 'KeyR') {
            this.onAction({ type: 'DRAFT_REROLL', isEditableTarget: false, prevent: () => e.preventDefault() });
        }

        const side = resolveKeyFireSide(e.code, e.key, this.presetId);
        if (!side) return;

        if (!editable) {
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
            prevent: () => e.preventDefault()
        });
    }

    handleKeyUp(e) {
        const editable = isEditableTarget(e.target);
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
            if (checkEdge('FIRE', [0, 2, 5, 7])) {
                this.onAction({ type: 'GAMEPAD_FIRE', side: padRole });
            }
            if (checkEdge('CARD1', [14])) this.onAction({ type: 'SELECT_CARD', index: 0 });
            if (checkEdge('CARD2', [12, 3])) this.onAction({ type: 'SELECT_CARD', index: 1 });
            if (checkEdge('CARD3', [15, 1])) this.onAction({ type: 'SELECT_CARD', index: 2 });

            this.prevPadButtons.set(pad.index, prev);
        }

        for (const idx of this.prevPadButtons.keys()) {
            if (!connectedNow.has(idx)) {
                this.prevPadButtons.delete(idx);
                this.padSlots.delete(idx);
            }
        }
    }
}
