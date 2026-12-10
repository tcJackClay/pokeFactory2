import crypto from 'node:crypto';
import { getUserFromToken } from './auth.mjs';
import { db } from './db.mjs';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const clients = new Set(); // { socket, topics: Set<string>, userId: string|null }

function sendFrame(socket, text) {
  if (socket.destroyed || !socket.writable) return;
  const payload = Buffer.from(text, 'utf8');
  let header;
  if (payload.length < 126) {
    header = Buffer.from([0x81, payload.length]);
  } else if (payload.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  try {
    socket.write(Buffer.concat([header, payload]));
  } catch {}
}

function sendPong(socket, payload) {
  if (socket.destroyed || !socket.writable) return;
  const header = Buffer.from([0x8a, payload.length]);
  try { socket.write(Buffer.concat([header, payload])); } catch {}
}

export function broadcastEvent(channelName, event, payload) {
  const topics = new Set([channelName, `realtime:${channelName}`]);
  for (const c of clients) {
    for (const t of c.topics) {
      if (topics.has(t)) {
        sendFrame(c.socket, JSON.stringify({
          topic: t,
          event: 'broadcast',
          payload: { type: 'broadcast', event, payload },
          ref: null,
        }));
      }
    }
  }
}

export function handleUpgrade(req, socket) {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );

  let initialUid = null;
  try {
    const authHeader = String(req.headers.authorization || '');
    const m = authHeader.match(/^Bearer\s+(.+)$/i);
    if (m) initialUid = getUserFromToken(m[1].trim())?.id || null;
  } catch {}

  const client = { socket, topics: new Set(), userId: initialUid };
  clients.add(client);

  let buf = Buffer.alloc(0);
  socket.on('data', chunk => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const b0 = buf[0];
      const b1 = buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let off = 2;
      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        len = Number(buf.readBigUInt64BE(2));
        off = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (buf.length < off + maskLen + len) return;
      const mask = masked ? buf.subarray(off, off + 4) : null;
      const data = Buffer.from(buf.subarray(off + maskLen, off + maskLen + len));
      buf = buf.subarray(off + maskLen + len);
      if (mask) {
        for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      }
      if (opcode === 0x8) {
        socket.end();
        return;
      }
      if (opcode === 0x9) {
        sendPong(socket, data);
        continue;
      }
      if (opcode === 0x1) {
        try {
          const msg = JSON.parse(data.toString('utf8'));
          onPhoenixMessage(client, msg);
        } catch {}
      }
    }
  });

  const cleanup = () => { clients.delete(client); };
  socket.on('close', cleanup);
  socket.on('error', cleanup);
}

function onPhoenixMessage(client, msg) {
  const { topic, event, ref, join_ref } = msg || {};
  if (event === 'heartbeat') {
    sendFrame(client.socket, JSON.stringify({
      topic: 'phoenix',
      event: 'phx_reply',
      payload: { status: 'ok', response: {} },
      ref,
    }));
    return;
  }
  if (event === 'phx_join') {
    const tok = msg?.payload?.access_token;
    if (tok) {
      const u = getUserFromToken(String(tok));
      client.userId = u?.id || null;
    }
    const cleanTopic = String(topic || '').replace(/^realtime:/, '');
    const roomMatch = cleanTopic.match(/^raid:room:(.+)$/);
    if (roomMatch) {
      const room = db.coop?.rooms?.[roomMatch[1]];
      if (room?.isPrivate && (!client.userId || !room.players?.[client.userId])) {
        sendFrame(client.socket, JSON.stringify({
          topic,
          event: 'phx_reply',
          payload: { status: 'error', response: { reason: 'unauthorized_private_room' } },
          ref,
          join_ref,
        }));
        return;
      }
    }
    if (topic) client.topics.add(topic);
    sendFrame(client.socket, JSON.stringify({
      topic,
      event: 'phx_reply',
      payload: { status: 'ok', response: {} },
      ref,
      join_ref,
    }));
    return;
  }
  if (event === 'phx_leave') {
    if (topic) client.topics.delete(topic);
    sendFrame(client.socket, JSON.stringify({
      topic,
      event: 'phx_reply',
      payload: { status: 'ok', response: {} },
      ref,
      join_ref,
    }));
    return;
  }
  if (event === 'access_token') {
    const tok = msg?.payload?.access_token;
    client.userId = tok ? (getUserFromToken(String(tok))?.id || null) : null;
    sendFrame(client.socket, JSON.stringify({
      topic,
      event: 'phx_reply',
      payload: { status: 'ok', response: {} },
      ref,
    }));
  }
}
