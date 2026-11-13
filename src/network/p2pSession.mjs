/**
 * Honest zero-backend-required P2P 1v1 session manager.
 * Supports:
 * 1) Same-browser 2-tab BroadcastChannel rooms (zero setup, local instant sync)
 * 2) Serverless WebRTC DataChannel with copy/paste Offer/Answer codes (LAN by default, iceServers: [])
 * 3) Optional user-supplied WebSocket relay URL (paired with scripts/relay-server.mjs)
 */
export function generateRoomCode(rng = Math.random) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
        code += chars[Math.floor(rng() * chars.length)];
    }
    return code;
}

function encodeSignalPayload(obj) {
    const json = JSON.stringify(obj);
    if (typeof btoa === 'function') {
        const bytes = new TextEncoder().encode(json);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        return 'PW1:' + btoa(bin);
    }
    return 'PW1:' + Buffer.from(json, 'utf8').toString('base64');
}

function decodeSignalPayload(code) {
    const trimmed = String(code || '').trim();
    const raw = trimmed.startsWith('PW1:') ? trimmed.slice(4) : trimmed;
    if (!raw) throw new Error('Geçersiz davet kodu.');
    let json = '';
    if (typeof atob === 'function') {
        const bin = atob(raw);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        json = new TextDecoder().decode(bytes);
    } else {
        json = Buffer.from(raw, 'base64').toString('utf8');
    }
    const parsed = JSON.parse(json);
    if (!parsed || !parsed.sdp || !parsed.type) {
        throw new Error('Eksik sinyal verisi.');
    }
    return parsed;
}

export class P2PSession {
    constructor(options = {}) {
        this.BroadcastChannelCtor = options.BroadcastChannelCtor
            || (typeof BroadcastChannel !== 'undefined' ? BroadcastChannel : null);
        this.RTCPeerConnectionCtor = options.RTCPeerConnectionCtor
            || (typeof RTCPeerConnection !== 'undefined' ? RTCPeerConnection : null);
        this.WebSocketCtor = options.WebSocketCtor
            || (typeof WebSocket !== 'undefined' ? WebSocket : null);

        this.transport = 'NONE'; // 'BROADCAST' | 'WEBRTC' | 'WS'
        this.role = null; // 'HOST' | 'GUEST'
        this.roomCode = '';
        this.connected = false;
        this.pingMs = null;

        this.channel = null;
        this.pc = null;
        this.dc = null;
        this.ws = null;
        this.pingTimer = null;

        this.onMessage = options.onMessage || (() => {});
        this.onStatus = options.onStatus || (() => {});
        this.lang = options.lang === 'en' ? 'en' : 'tr';
        this.senderId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    }

    setLanguage(lang) {
        this.lang = lang === 'en' ? 'en' : 'tr';
    }

    txt(tr, en) {
        return this.lang === 'en' ? en : tr;
    }

    emitStatus(state, detail = '') {
        this.onStatus({
            transport: this.transport,
            role: this.role,
            roomCode: this.roomCode,
            connected: this.connected,
            pingMs: this.pingMs,
            state,
            detail
        });
    }

    close() {
        if (this.pingTimer) {
            clearInterval(this.pingTimer);
            this.pingTimer = null;
        }
        if (this.channel) {
            try { this.channel.close(); } catch (_) { /* noop */ }
            this.channel = null;
        }
        if (this.dc) {
            try { this.dc.close(); } catch (_) { /* noop */ }
            this.dc = null;
        }
        if (this.pc) {
            try { this.pc.close(); } catch (_) { /* noop */ }
            this.pc = null;
        }
        if (this.ws) {
            try { this.ws.close(); } catch (_) { /* noop */ }
            this.ws = null;
        }
        this.connected = false;
        this.transport = 'NONE';
        this.role = null;
        this.pingMs = null;
        this.emitStatus('CLOSED', this.txt('Oda kapatıldı.', 'Room closed.'));
    }

    startPingLoop() {
        if (this.pingTimer) clearInterval(this.pingTimer);
        this.pingTimer = setInterval(() => {
            if (!this.connected) return;
            this.sendRaw({ t: 'PING', ts: Date.now() });
        }, 1800);
    }

    handleIncoming(envelope) {
        if (!envelope || envelope.senderId === this.senderId) return;
        if (envelope.t === 'HELLO') {
            if (this.role === 'HOST') {
                this.connected = true;
                this.sendRaw({ t: 'WELCOME' });
                this.startPingLoop();
                this.emitStatus('CONNECTED', this.txt(`Misafir bağlandı (${this.roomCode})`, `Guest connected (${this.roomCode})`));
                this.onMessage(envelope);
            }
            return;
        }
        if (envelope.t === 'WELCOME') {
            this.connected = true;
            this.startPingLoop();
            this.emitStatus('CONNECTED', this.txt(`Ev sahibine bağlandı (${this.roomCode})`, `Connected to host (${this.roomCode})`));
            this.onMessage(envelope);
            return;
        }
        if (envelope.t === 'PING') {
            this.sendRaw({ t: 'PONG', ts: envelope.ts });
            return;
        }
        if (envelope.t === 'PONG' && typeof envelope.ts === 'number') {
            this.pingMs = Math.max(1, Date.now() - envelope.ts);
            this.emitStatus('CONNECTED', this.txt(`Bağlı (${this.pingMs} ms)`, `Connected (${this.pingMs} ms)`));
            return;
        }
        if (envelope.t === 'LEAVE') {
            this.connected = false;
            this.emitStatus('DISCONNECTED', this.txt('Karşı oyuncu odadan ayrıldı.', 'Opponent left the room.'));
            this.onMessage(envelope);
            return;
        }
        this.onMessage(envelope);
    }

    sendRaw(payload) {
        const envelope = { ...payload, senderId: this.senderId };
        if (this.transport === 'BROADCAST' && this.channel) {
            this.channel.postMessage(envelope);
            return true;
        }
        if (this.transport === 'WEBRTC' && this.dc && this.dc.readyState === 'open') {
            this.dc.send(JSON.stringify(envelope));
            return true;
        }
        if (this.transport === 'WS' && this.ws && this.ws.readyState === 1) {
            this.ws.send(JSON.stringify({ room: this.roomCode, envelope }));
            return true;
        }
        return false;
    }

    send(payload) {
        if (!this.connected && payload.t !== 'HELLO' && payload.t !== 'WELCOME') return false;
        return this.sendRaw(payload);
    }

    openBroadcastRoom(roomCode, role = 'HOST') {
        this.close();
        if (!this.BroadcastChannelCtor) {
            this.emitStatus('ERROR', this.txt('Tarayıcı BroadcastChannel desteklemiyor.', 'Browser does not support BroadcastChannel.'));
            return false;
        }
        const cleanCode = String(roomCode || generateRoomCode()).trim().toUpperCase();
        this.transport = 'BROADCAST';
        this.role = role;
        this.roomCode = cleanCode;
        this.channel = new this.BroadcastChannelCtor(`pistol_wars_room_${cleanCode}`);
        this.channel.onmessage = (ev) => this.handleIncoming(ev.data);

        if (role === 'GUEST') {
            this.emitStatus('CONNECTING', this.txt(`${cleanCode} odası aranıyor...`, `Searching for room ${cleanCode}...`));
            this.sendRaw({ t: 'HELLO' });
        } else {
            this.emitStatus('WAITING', this.txt(
                `Oda ${cleanCode} açık. Aynı tarayıcıda ikinci sekmeden bağlanabilir.`,
                `Room ${cleanCode} open. Join from a second tab in the same browser.`
            ));
        }
        return cleanCode;
    }

    waitForIceComplete(pc, timeoutMs = 1200) {
        if (pc.iceGatheringState === 'complete') return Promise.resolve();
        return new Promise((resolve) => {
            const timer = setTimeout(resolve, timeoutMs);
            const onChange = () => {
                if (pc.iceGatheringState === 'complete') {
                    clearTimeout(timer);
                    pc.removeEventListener('icegatheringstatechange', onChange);
                    resolve();
                }
            };
            pc.addEventListener('icegatheringstatechange', onChange);
        });
    }

    attachDataChannel(dc) {
        this.dc = dc;
        dc.onopen = () => {
            this.connected = true;
            this.startPingLoop();
            this.emitStatus('CONNECTED', this.txt('WebRTC P2P bağlantısı kuruldu!', 'WebRTC P2P link established!'));
            this.sendRaw({ t: 'HELLO' });
        };
        dc.onclose = () => {
            this.connected = false;
            this.emitStatus('DISCONNECTED', this.txt('WebRTC kanalı kapandı.', 'WebRTC channel closed.'));
        };
        dc.onmessage = (ev) => {
            try {
                this.handleIncoming(JSON.parse(ev.data));
            } catch (_) { /* ignore malformed packet */ }
        };
    }

    async createWebRtcOffer() {
        this.close();
        if (!this.RTCPeerConnectionCtor) {
            throw new Error(this.txt('Bu tarayıcı WebRTC desteklemiyor.', 'Browser does not support WebRTC.'));
        }
        this.transport = 'WEBRTC';
        this.role = 'HOST';
        this.roomCode = generateRoomCode();
        this.pc = new this.RTCPeerConnectionCtor({ iceServers: [] });
        const dc = this.pc.createDataChannel('pistol-wars', { ordered: false, maxRetransmits: 0 });
        this.attachDataChannel(dc);

        const offer = await this.pc.createOffer();
        await this.pc.setLocalDescription(offer);
        await this.waitForIceComplete(this.pc);
        this.emitStatus('WAITING', this.txt('Teklif kodu hazır! Rakibe gönderip Yanıt kodunu yapıştır.', 'Offer ready! Send it to your rival and paste the Answer.'));
        return encodeSignalPayload(this.pc.localDescription);
    }

    async acceptWebRtcOfferAndCreateAnswer(offerCode) {
        this.close();
        if (!this.RTCPeerConnectionCtor) {
            throw new Error(this.txt('Bu tarayıcı WebRTC desteklemiyor.', 'Browser does not support WebRTC.'));
        }
        const remoteDesc = decodeSignalPayload(offerCode);
        this.transport = 'WEBRTC';
        this.role = 'GUEST';
        this.roomCode = 'WEBRTC';
        this.pc = new this.RTCPeerConnectionCtor({ iceServers: [] });
        this.pc.ondatachannel = (ev) => this.attachDataChannel(ev.channel);

        await this.pc.setRemoteDescription(remoteDesc);
        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);
        await this.waitForIceComplete(this.pc);
        this.emitStatus('WAITING', this.txt('Yanıt kodu hazır! Ev sahibine geri gönder.', 'Answer ready! Send it back to the host.'));
        return encodeSignalPayload(this.pc.localDescription);
    }

    async completeWebRtcAnswer(answerCode) {
        if (!this.pc || this.transport !== 'WEBRTC') {
            throw new Error(this.txt('Aktif WebRTC teklifi bulunamadı.', 'No active WebRTC offer found.'));
        }
        const remoteDesc = decodeSignalPayload(answerCode);
        await this.pc.setRemoteDescription(remoteDesc);
        return true;
    }

    connectWebSocket({ url, roomCode, role = 'HOST' }) {
        this.close();
        if (!this.WebSocketCtor) {
            this.emitStatus('ERROR', this.txt('Tarayıcı WebSocket desteklemiyor.', 'Browser does not support WebSocket.'));
            return false;
        }
        const cleanUrl = String(url || '').trim();
        const cleanCode = String(roomCode || generateRoomCode()).trim().toUpperCase();
        if (!/^wss?:\/\//i.test(cleanUrl)) {
            this.emitStatus('ERROR', this.txt('Geçerli ws:// veya wss:// adresi girin.', 'Enter a valid ws:// or wss:// URL.'));
            return false;
        }
        this.transport = 'WS';
        this.role = role;
        this.roomCode = cleanCode;
        this.emitStatus('CONNECTING', this.txt(`${cleanUrl} bağlantısı açılıyor...`, `Connecting to ${cleanUrl}...`));

        const ws = new this.WebSocketCtor(cleanUrl);
        this.ws = ws;
        ws.onopen = () => {
            ws.send(JSON.stringify({ type: 'JOIN', room: cleanCode, role }));
            if (role === 'GUEST') {
                this.sendRaw({ t: 'HELLO' });
                this.emitStatus('CONNECTING', this.txt(`Relay odası ${cleanCode} bekleniyor...`, `Waiting on relay room ${cleanCode}...`));
            } else {
                this.emitStatus('WAITING', this.txt(`Relay odası ${cleanCode} hazır.`, `Relay room ${cleanCode} ready.`));
            }
        };
        ws.onmessage = (ev) => {
            try {
                const msg = JSON.parse(ev.data);
                if (msg && msg.envelope) this.handleIncoming(msg.envelope);
            } catch (_) { /* noop */ }
        };
        ws.onerror = () => {
            this.emitStatus('ERROR', this.txt('WebSocket sunucusuna ulaşılamadı.', 'Could not reach WebSocket server.'));
        };
        ws.onclose = () => {
            this.connected = false;
            this.emitStatus('DISCONNECTED', this.txt('WebSocket bağlantısı kapandı.', 'WebSocket connection closed.'));
        };
        return true;
    }
}
