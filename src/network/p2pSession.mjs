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
        this.senderId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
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
        this.emitStatus('CLOSED', 'Oda kapatıldı.');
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
                this.emitStatus('CONNECTED', `Misafir bağlandı (${this.roomCode})`);
                this.onMessage(envelope);
            }
            return;
        }
        if (envelope.t === 'WELCOME') {
            this.connected = true;
            this.startPingLoop();
            this.emitStatus('CONNECTED', `Ev sahibine bağlandı (${this.roomCode})`);
            this.onMessage(envelope);
            return;
        }
        if (envelope.t === 'PING') {
            this.sendRaw({ t: 'PONG', ts: envelope.ts });
            return;
        }
        if (envelope.t === 'PONG' && typeof envelope.ts === 'number') {
            this.pingMs = Math.max(1, Date.now() - envelope.ts);
            this.emitStatus('CONNECTED', `Bağlı (${this.pingMs} ms)`);
            return;
        }
        if (envelope.t === 'LEAVE') {
            this.connected = false;
            this.emitStatus('DISCONNECTED', 'Karşı oyuncu odadan ayrıldı.');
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
            this.emitStatus('ERROR', 'Tarayıcı BroadcastChannel desteklemiyor.');
            return false;
        }
        const cleanCode = String(roomCode || generateRoomCode()).trim().toUpperCase();
        this.transport = 'BROADCAST';
        this.role = role;
        this.roomCode = cleanCode;
        this.channel = new this.BroadcastChannelCtor(`pistol_wars_room_${cleanCode}`);
        this.channel.onmessage = (ev) => this.handleIncoming(ev.data);

        if (role === 'GUEST') {
            this.emitStatus('CONNECTING', `${cleanCode} odası aranıyor...`);
            this.sendRaw({ t: 'HELLO' });
        } else {
            this.emitStatus('WAITING', `Oda ${cleanCode} açık. Aynı tarayıcıda ikinci sekmeden bağlanabilir.`);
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
            this.emitStatus('CONNECTED', 'WebRTC P2P bağlantısı kuruldu!');
            this.sendRaw({ t: 'HELLO' });
        };
        dc.onclose = () => {
            this.connected = false;
            this.emitStatus('DISCONNECTED', 'WebRTC kanalı kapandı.');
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
            throw new Error('Bu tarayıcı WebRTC desteklemiyor.');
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
        this.emitStatus('WAITING', 'Teklif kodu hazır! Rakibe gönderip Yanıt kodunu yapıştır.');
        return encodeSignalPayload(this.pc.localDescription);
    }

    async acceptWebRtcOfferAndCreateAnswer(offerCode) {
        this.close();
        if (!this.RTCPeerConnectionCtor) {
            throw new Error('Bu tarayıcı WebRTC desteklemiyor.');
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
        this.emitStatus('WAITING', 'Yanıt kodu hazır! Ev sahibine geri gönder.');
        return encodeSignalPayload(this.pc.localDescription);
    }

    async completeWebRtcAnswer(answerCode) {
        if (!this.pc || this.transport !== 'WEBRTC') {
            throw new Error('Aktif WebRTC teklifi bulunamadı.');
        }
        const remoteDesc = decodeSignalPayload(answerCode);
        await this.pc.setRemoteDescription(remoteDesc);
        return true;
    }

    connectWebSocket({ url, roomCode, role = 'HOST' }) {
        this.close();
        if (!this.WebSocketCtor) {
            this.emitStatus('ERROR', 'Tarayıcı WebSocket desteklemiyor.');
            return false;
        }
        const cleanUrl = String(url || '').trim();
        const cleanCode = String(roomCode || generateRoomCode()).trim().toUpperCase();
        if (!/^wss?:\/\//i.test(cleanUrl)) {
            this.emitStatus('ERROR', 'Geçerli ws:// veya wss:// adresi girin.');
            return false;
        }
        this.transport = 'WS';
        this.role = role;
        this.roomCode = cleanCode;
        this.emitStatus('CONNECTING', `${cleanUrl} bağlantısı açılıyor...`);

        const ws = new this.WebSocketCtor(cleanUrl);
        this.ws = ws;
        ws.onopen = () => {
            ws.send(JSON.stringify({ type: 'JOIN', room: cleanCode, role }));
            if (role === 'GUEST') {
                this.sendRaw({ t: 'HELLO' });
                this.emitStatus('CONNECTING', `Relay odası ${cleanCode} bekleniyor...`);
            } else {
                this.emitStatus('WAITING', `Relay odası ${cleanCode} hazır.`);
            }
        };
        ws.onmessage = (ev) => {
            try {
                const msg = JSON.parse(ev.data);
                if (msg && msg.envelope) this.handleIncoming(msg.envelope);
            } catch (_) { /* noop */ }
        };
        ws.onerror = () => {
            this.emitStatus('ERROR', 'WebSocket sunucusuna ulaşılamadı.');
        };
        ws.onclose = () => {
            this.connected = false;
            this.emitStatus('DISCONNECTED', 'WebSocket bağlantısı kapandı.');
        };
        return true;
    }
}
