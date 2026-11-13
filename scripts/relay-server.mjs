import http from 'node:http';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME_BYTES = 64 * 1024;

function encodeFrame(opcode, payloadBuf) {
    const payload = Buffer.isBuffer(payloadBuf) ? payloadBuf : Buffer.from(String(payloadBuf), 'utf8');
    const len = payload.length;
    let header;
    if (len < 126) {
        header = Buffer.alloc(2);
        header[0] = 0x80 | opcode;
        header[1] = len;
    } else if (len <= 65535) {
        header = Buffer.alloc(4);
        header[0] = 0x80 | opcode;
        header[1] = 126;
        header.writeUInt16BE(len, 2);
    } else {
        header = Buffer.alloc(10);
        header[0] = 0x80 | opcode;
        header[1] = 127;
        header.writeBigUInt64BE(BigInt(len), 2);
    }
    return Buffer.concat([header, payload]);
}

function sendText(socket, objOrText) {
    if (!socket || socket.destroyed) return;
    const str = typeof objOrText === 'string' ? objOrText : JSON.stringify(objOrText);
    try {
        socket.write(encodeFrame(0x1, Buffer.from(str, 'utf8')));
    } catch (_) { /* ignore broken pipe */ }
}

export function createRelayServer() {
    const rooms = new Map(); // roomCode -> Set<socket>

    const detachSocket = (socket) => {
        const roomCode = socket.__pwRoom;
        if (!roomCode) return;
        const set = rooms.get(roomCode);
        if (set) {
            set.delete(socket);
            for (const peer of set) {
                sendText(peer, { room: roomCode, envelope: { t: 'LEAVE', senderId: socket.__pwSenderId || 'peer' } });
            }
            if (set.size === 0) rooms.delete(roomCode);
        }
        socket.__pwRoom = null;
    };

    const handlePayloadText = (socket, text) => {
        let data;
        try {
            data = JSON.parse(text);
        } catch (_) {
            return;
        }
        if (!data || typeof data !== 'object') return;

        if (data.type === 'JOIN' && typeof data.room === 'string') {
            const roomCode = data.room.trim().toUpperCase().slice(0, 12);
            if (!roomCode) return;
            if (socket.__pwRoom && socket.__pwRoom !== roomCode) {
                detachSocket(socket);
            }
            if (!rooms.has(roomCode)) rooms.set(roomCode, new Set());
            const set = rooms.get(roomCode);
            if (set.size >= 4 && !set.has(socket)) {
                try { socket.end(encodeFrame(0x8, Buffer.alloc(0))); } catch (_) { /* noop */ }
                return;
            }
            set.add(socket);
            socket.__pwRoom = roomCode;
            return;
        }

        if (data.envelope && socket.__pwRoom) {
            const set = rooms.get(socket.__pwRoom);
            if (!set) return;
            if (data.envelope.senderId) socket.__pwSenderId = data.envelope.senderId;
            const out = JSON.stringify({ room: socket.__pwRoom, envelope: data.envelope });
            for (const peer of set) {
                if (peer !== socket && !peer.destroyed) {
                    sendText(peer, out);
                }
            }
        }
    };

    const server = http.createServer((req, res) => {
        res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Access-Control-Allow-Origin': '*'
        });
        res.end(JSON.stringify({
            service: 'pistol-wars-p2p-relay',
            ok: true,
            activeRooms: rooms.size
        }));
    });

    server.on('upgrade', (req, socket) => {
        const key = req.headers['sec-websocket-key'];
        if (!key || typeof key !== 'string') {
            socket.destroy();
            return;
        }
        const accept = crypto
            .createHash('sha1')
            .update(key + WS_GUID)
            .digest('base64');

        socket.write(
            'HTTP/1.1 101 Switching Protocols\r\n' +
            'Upgrade: websocket\r\n' +
            'Connection: Upgrade\r\n' +
            `Sec-WebSocket-Accept: ${accept}\r\n` +
            '\r\n'
        );

        let rxBuffer = Buffer.alloc(0);

        socket.on('data', (chunk) => {
            rxBuffer = Buffer.concat([rxBuffer, chunk]);
            while (rxBuffer.length >= 2) {
                const first = rxBuffer[0];
                const second = rxBuffer[1];
                const opcode = first & 0x0f;
                const masked = (second & 0x80) !== 0;
                let payloadLen = second & 0x7f;
                let offset = 2;

                if (payloadLen === 126) {
                    if (rxBuffer.length < 4) break;
                    payloadLen = rxBuffer.readUInt16BE(2);
                    offset = 4;
                } else if (payloadLen === 127) {
                    if (rxBuffer.length < 10) break;
                    const bigLen = rxBuffer.readBigUInt64BE(2);
                    if (bigLen > BigInt(MAX_FRAME_BYTES)) {
                        socket.destroy();
                        return;
                    }
                    payloadLen = Number(bigLen);
                    offset = 10;
                }

                if (payloadLen > MAX_FRAME_BYTES) {
                    socket.destroy();
                    return;
                }

                const maskLen = masked ? 4 : 0;
                const totalLen = offset + maskLen + payloadLen;
                if (rxBuffer.length < totalLen) break;

                let payload = Buffer.from(rxBuffer.subarray(offset + maskLen, totalLen));
                if (masked) {
                    const mask = rxBuffer.subarray(offset, offset + 4);
                    for (let i = 0; i < payload.length; i++) {
                        payload[i] ^= mask[i % 4];
                    }
                }
                rxBuffer = rxBuffer.subarray(totalLen);

                if (opcode === 0x8) {
                    detachSocket(socket);
                    try { socket.end(encodeFrame(0x8, Buffer.alloc(0))); } catch (_) { /* noop */ }
                    return;
                }
                if (opcode === 0x9) {
                    try { socket.write(encodeFrame(0xA, payload)); } catch (_) { /* noop */ }
                    continue;
                }
                if (opcode === 0x1 || opcode === 0x0) {
                    handlePayloadText(socket, payload.toString('utf8'));
                }
            }
        });

        socket.on('close', () => detachSocket(socket));
        socket.on('error', () => detachSocket(socket));
    });

    return { server, rooms };
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isCli) {
    const port = Number(process.env.PORT || 8787);
    const host = process.env.HOST || '0.0.0.0';
    const { server } = createRelayServer();
    server.listen(port, host, () => {
        console.log(`Pistol Wars P2P Relay listening on ws://${host}:${port}`);
    });
}
