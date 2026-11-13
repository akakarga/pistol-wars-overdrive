export const P1_FIRE_KEYS = new Set(['Space', 'KeyW', 'KeyA', 'KeyD']);
export const P2_FIRE_KEYS = new Set(['ArrowUp', 'Enter', 'NumpadEnter']);
export const GAMEPAD_PRESS_THRESHOLD = 0.25;
export const GAMEPAD_RELEASE_THRESHOLD = 0.10;

export class InputManager {
    constructor({ canvas, onAction, onPadChange = null, onUserGesture = null }) {
        this.canvas = canvas;
        this.onAction = onAction;
        this.onPadChange = onPadChange;
        this.onUserGesture = onUserGesture;
        this.prevPadButtons = new Map();
        this.padSlots = new Map();
        this.connectedPads = 0;

        this.handleMouseDown = this.handleMouseDown.bind(this);
        this.handleContextMenu = this.handleContextMenu.bind(this);
        this.handleTouchStart = this.handleTouchStart.bind(this);
        this.handleTouchEnd = this.handleTouchEnd.bind(this);
        this.handleKeyDown = this.handleKeyDown.bind(this);
        this.handlePadChange = this.handlePadChange.bind(this);
    }

    attach() {
        if (this.canvas) {
            this.canvas.addEventListener('mousedown', this.handleMouseDown);
            this.canvas.addEventListener('contextmenu', this.handleContextMenu);
            this.canvas.addEventListener('touchstart', this.handleTouchStart, { passive: false });
            this.canvas.addEventListener('touchend', this.handleTouchEnd);
        }
        window.addEventListener('keydown', this.handleKeyDown);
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
        window.removeEventListener('keydown', this.handleKeyDown);
        window.removeEventListener('gamepadconnected', this.handlePadChange);
        window.removeEventListener('gamepaddisconnected', this.handlePadChange);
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

    handleMouseDown(e) {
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
        const isP1Key = P1_FIRE_KEYS.has(e.code);
        const isP2Key = P2_FIRE_KEYS.has(e.code);

        if (e.repeat) {
            if (isP1Key || isP2Key || e.code === 'Escape') {
                this.onAction({ type: 'CHECK_REPEAT_PREVENT', prevent: () => e.preventDefault() });
            }
            return;
        }

        if (e.code === 'Escape') {
            e.preventDefault();
            this.onAction({ type: 'TOGGLE_MENU' });
            return;
        }

        if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
            const index = Number(e.code.replace('Digit', '')) - 1;
            this.onAction({ type: 'SELECT_CARD', index, prevent: () => e.preventDefault() });
            return;
        }

        if (isP1Key) {
            this.onAction({ type: 'KEY_FIRE', side: 'P1', code: e.code, prevent: () => e.preventDefault() });
        }

        if (isP2Key) {
            this.onAction({ type: 'KEY_FIRE', side: 'P2', code: e.code, prevent: () => e.preventDefault() });
        }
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
