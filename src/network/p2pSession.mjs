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
        this.dcCtrl = null;
        this.ws = null;
        this.pingTimer = null;
        this.welcomeReceived = false;
        this.helloRetryTimer = null;
        this.helloRetries = 0;
        this.lastPeerActivityMs = 0;
        this.peerTimeoutMs = typeof options.peerTimeoutMs === 'number' ? options.peerTimeoutMs : 6500;

        this.onMessage = options.onMessage || (() => {});
        this.onStatus = options.onStatus || (() => {});
        this.lang = options.lang === 'en' ? 'en' : 'tr';
        this.iceServers = Array.isArray(options.iceServers)
            ? options.iceServers
            : [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
        this.senderId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    }

    getEffectiveIceServers() {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            return [];
        }
        return this.iceServers;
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
        if (this.connected) {
            try { this.sendRaw({ t: 'LEAVE' }); } catch (_) { /* noop */ }
        }
        if (this.pingTimer) {
            clearInterval(this.pingTimer);
            this.pingTimer = null;
        }
        this.stopHelloRetry();
        this.welcomeReceived = false;
        if (this.channel) {
            const ch = this.channel;
            this.channel = null;
            ch.onmessage = null;
            ch.onerror = null;
            try { ch.close(); } catch (_) { /* noop */ }
        }
        const closeDc = (ch) => {
            if (!ch) return;
            ch.onopen = null;
            ch.onmessage = null;
            ch.onerror = null;
            ch.onclose = null;
            try { ch.close(); } catch (_) { /* noop */ }
        };
        if (this.dc) {
            const dc = this.dc;
            this.dc = null;
            closeDc(dc);
        }
        if (this.dcCtrl) {
            const dcc = this.dcCtrl;
            this.dcCtrl = null;
            closeDc(dcc);
        }
        if (this.pc) {
            const pc = this.pc;
            this.pc = null;
            pc.ondatachannel = null;
            pc.oniceconnectionstatechange = null;
            pc.onicecandidate = null;
            try { pc.close(); } catch (_) { /* noop */ }
        }
        if (this.ws) {
            const ws = this.ws;
            this.ws = null;
            ws.onopen = null;
            ws.onmessage = null;
            ws.onerror = null;
            ws.onclose = null;
            try { ws.close(); } catch (_) { /* noop */ }
        }
        this.connected = false;
        this.transport = 'NONE';
        this.role = null;
        this.pingMs = null;
        this.emitStatus('CLOSED', this.txt('Oda kapatıldı.', 'Room closed.'));
    }

    startPingLoop() {
        if (this.pingTimer) clearInterval(this.pingTimer);
        this.lastPeerActivityMs = Date.now();
        this.pingTimer = setInterval(() => {
            if (!this.connected) return;
            const now = Date.now();
            if (this.peerTimeoutMs > 0 && this.lastPeerActivityMs > 0 && (now - this.lastPeerActivityMs) > this.peerTimeoutMs) {
                this.connected = false;
                clearInterval(this.pingTimer);
                this.pingTimer = null;
                this.emitStatus('DISCONNECTED', this.txt('Rakip bağlantısı zaman aşımına uğradı.', 'Peer connection timed out.'));
                return;
            }
            this.sendRaw({ t: 'PING', ts: now });
        }, 1800);
    }

    handleIncoming(envelope) {
        if (!envelope || envelope.senderId === this.senderId) return;
        this.lastPeerActivityMs = Date.now();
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
            this.welcomeReceived = true;
            this.stopHelloRetry();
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
        if (this.transport === 'WEBRTC') {
            const isReliableMsg = payload.reliable || payload.t !== 'STATE';
            const targetDc = (isReliableMsg && this.dcCtrl && this.dcCtrl.readyState === 'open')
                ? this.dcCtrl
                : this.dc;
            if (targetDc && targetDc.readyState === 'open') {
                targetDc.send(JSON.stringify(envelope));
                return true;
            }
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
            let done = false;
            const finish = () => {
                if (done) return;
                done = true;
                clearTimeout(timer);
                pc.removeEventListener('icegatheringstatechange', onChange);
                resolve();
            };
            const timer = setTimeout(finish, timeoutMs);
            const onChange = () => {
                if (pc.iceGatheringState === 'complete') {
                    finish();
                }
            };
            pc.addEventListener('icegatheringstatechange', onChange);
        });
    }

    stopHelloRetry() {
        if (this.helloRetryTimer) {
            clearInterval(this.helloRetryTimer);
            this.helloRetryTimer = null;
        }
        this.helloRetries = 0;
    }

    startHelloRetry() {
        if (this.role !== 'GUEST' || this.welcomeReceived) return;
        this.stopHelloRetry();
        this.helloRetries = 0;
        this.helloRetryTimer = setInterval(() => {
            if (this.welcomeReceived || this.role !== 'GUEST' || this.transport === 'NONE') {
                this.stopHelloRetry();
                return;
            }
            this.helloRetries++;
            if (this.helloRetries > 8) {
                this.stopHelloRetry();
                return;
            }
            this.sendRaw({ t: 'HELLO', reliable: true });
        }, 400);
    }

    attachCtrlChannel(ch) {
        this.dcCtrl = ch;
        ch.onopen = () => {
            if (this.role === 'GUEST' && !this.welcomeReceived) {
                this.sendRaw({ t: 'HELLO', reliable: true });
                this.startHelloRetry();
            }
        };
        ch.onclose = () => {
            if (this.connected) {
                this.connected = false;
                this.emitStatus('DISCONNECTED', this.txt('WebRTC kontrol kanalı kapandı.', 'WebRTC control channel closed.'));
            }
        };
        ch.onerror = () => {
            if (this.connected) {
                this.connected = false;
                this.emitStatus('DISCONNECTED', this.txt('WebRTC kontrol bağlantısı kesildi.', 'WebRTC control connection lost.'));
            }
        };
        ch.onmessage = (ev) => {
            try {
                this.handleIncoming(JSON.parse(ev.data));
            } catch (_) { /* ignore malformed packet */ }
        };
    }

    attachDataChannel(dc) {
        this.dc = dc;
        dc.onopen = () => {
            this.connected = true;
            this.startPingLoop();
            this.emitStatus('CONNECTED', this.txt('WebRTC P2P bağlantısı kuruldu!', 'WebRTC P2P link established!'));
            if (this.role === 'GUEST' && !this.welcomeReceived) {
                this.sendRaw({ t: 'HELLO', reliable: true });
                this.startHelloRetry();
            } else {
                this.sendRaw({ t: 'HELLO' });
            }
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
        this.pc = new this.RTCPeerConnectionCtor({ iceServers: this.getEffectiveIceServers() });
        this.pc.onconnectionstatechange = () => {
            const st = this.pc?.connectionState;
            if ((st === 'disconnected' || st === 'failed' || st === 'closed') && this.connected) {
                this.connected = false;
                this.emitStatus('DISCONNECTED', this.txt('WebRTC bağlantısı kesildi.', 'WebRTC peer connection lost.'));
            }
        };
        const dc = this.pc.createDataChannel('pistol-wars', { ordered: false, maxRetransmits: 0 });
        const dcCtrl = this.pc.createDataChannel('pistol-wars-ctrl', { ordered: true });
        this.attachDataChannel(dc);
        this.attachCtrlChannel(dcCtrl);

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
        this.pc = new this.RTCPeerConnectionCtor({ iceServers: this.getEffectiveIceServers() });
        this.pc.onconnectionstatechange = () => {
            const st = this.pc?.connectionState;
            if ((st === 'disconnected' || st === 'failed' || st === 'closed') && this.connected) {
                this.connected = false;
                this.emitStatus('DISCONNECTED', this.txt('WebRTC bağlantısı kesildi.', 'WebRTC peer connection lost.'));
            }
        };
        this.pc.ondatachannel = (ev) => {
            if (ev.channel?.label === 'pistol-wars-ctrl') {
                this.attachCtrlChannel(ev.channel);
            } else {
                this.attachDataChannel(ev.channel);
            }
        };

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

        let ws;
        try {
            ws = new this.WebSocketCtor(cleanUrl);
        } catch (err) {
            this.connected = false;
            this.transport = 'NONE';
            this.role = null;
            this.emitStatus('ERROR', err?.message || this.txt('WebSocket adresi geçersiz.', 'Invalid WebSocket URL.'));
            return false;
        }
        this.ws = ws;
        ws.onopen = () => {
            if (this.ws !== ws) return;
            ws.send(JSON.stringify({ type: 'JOIN', room: cleanCode, role }));
            if (role === 'GUEST') {
                this.sendRaw({ t: 'HELLO' });
                this.emitStatus('CONNECTING', this.txt(`Relay odası ${cleanCode} bekleniyor...`, `Waiting on relay room ${cleanCode}...`));
            } else {
                this.emitStatus('WAITING', this.txt(`Relay odası ${cleanCode} hazır.`, `Relay room ${cleanCode} ready.`));
            }
        };
        ws.onmessage = (ev) => {
            if (this.ws !== ws) return;
            try {
                const msg = JSON.parse(ev.data);
                if (msg && msg.envelope) this.handleIncoming(msg.envelope);
            } catch (_) { /* noop */ }
        };
        ws.onerror = () => {
            if (this.ws !== ws) return;
            this.emitStatus('ERROR', this.txt('WebSocket sunucusuna ulaşılamadı.', 'Could not reach WebSocket server.'));
        };
        ws.onclose = () => {
            if (this.ws !== ws) return;
            this.connected = false;
            this.emitStatus('DISCONNECTED', this.txt('WebSocket bağlantısı kapandı.', 'WebSocket connection closed.'));
        };
        return true;
    }
}
