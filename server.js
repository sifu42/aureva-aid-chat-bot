const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { check } = require('./filter');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1e4 });
app.set('trust proxy', true);
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'self'; connect-src 'self' ws: wss:; img-src 'self' data:; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  });
  next();
});
app.use(express.static(path.join(__dirname, 'public')));
app.get('/healthz', (req, res) => res.send('ok'));   // for Render health check

const TTL = 20 * 60 * 1000;            // messages vanish after 20 minutes
const BLOCK_MS = 3600e3;               // 1 hour block
const REPORT_WINDOW = 3600e3;          // reports expire after 1 hour
const REPORTS_TO_BLOCK = 3;            // distinct reporters needed
const STRIKES_TO_MUTE = 3;             // rejected messages (10 min) before a mute
const STRIKE_WINDOW = 10 * 60e3;
const MUTE_MS = 10 * 60e3;
const ROOMS = ['General', 'Help', 'Events'];
const history = Object.fromEntries(ROOMS.map(r => [r, []]));
const blocked = new Map();             // ip -> blocked until
const reports = new Map();             // reported ip -> Map(reporter ip -> time)
let waiting = null;

const A = ['Blue','Green','Red','Golden','Silent','Happy','Brave','Calm','Swift','Kind'];
const B = ['Tiger','Eagle','Lotus','River','Moon','Falcon','Panda','Star','Cloud','Fox'];
const rnd = a => a[Math.floor(Math.random() * a.length)];
const newName = () => `${rnd(A)} ${rnd(B)} ${10 + Math.floor(Math.random() * 90)}`;

setInterval(() => {
  const now = Date.now();
  for (const r of ROOMS) history[r] = history[r].filter(m => now - m.t < TTL);
  for (const [ip, u] of blocked) if (u < now) blocked.delete(ip);
  for (const [ip, m] of reports) {
    for (const [rep, t] of m) if (now - t > REPORT_WINDOW) m.delete(rep);
    if (!m.size) reports.delete(ip);
  }
}, 30000);

io.on('connection', s => {
  const ip = (s.handshake.headers['x-forwarded-for'] || s.handshake.address || '').split(',')[0].trim();
  if ((blocked.get(ip) || 0) > Date.now()) { s.emit('blocked'); return s.disconnect(true); }
  s.data = { name: newName(), last: 0, partner: null, room: null, ip, strikes: [], mutedUntil: 0 };
  s.emit('hello', s.data.name);
  io.emit('online', io.engine.clientsCount);

  const leavePartner = () => {
    if (waiting === s) waiting = null;
    const p = s.data.partner;
    if (p) { p.data.partner = null; p.emit('partner_left'); }
    s.data.partner = null;
  };
  const leaveRoom = () => { if (s.data.room) { s.leave(s.data.room); s.data.room = null; } };

  s.on('find', () => {
    leaveRoom(); leavePartner();
    if (waiting && waiting !== s && waiting.connected) {
      const p = waiting; waiting = null;
      s.data.partner = p; p.data.partner = s;
      s.emit('matched', p.data.name); p.emit('matched', s.data.name);
    } else waiting = s;
  });

  s.on('join', r => {
    if (!ROOMS.includes(r)) return;
    leavePartner(); leaveRoom();
    s.join(r); s.data.room = r;
    s.emit('joined', r, history[r].filter(m => Date.now() - m.t < TTL));
  });

  s.on('msg', t => {
    if (typeof t !== 'string') return;               // text only: no images or files
    t = t.trim().slice(0, 500);
    const now = Date.now();
    if (!t || now - s.data.last < 500) return;       // 1 message per 0.5s
    s.data.last = now;
    if (s.data.mutedUntil > now) return s.emit('muted', s.data.mutedUntil - now);
    if (!s.data.partner && !s.data.room) return s.emit('nochat');
    const v = check(t);
    if (!v.ok) {
      s.data.strikes = s.data.strikes.filter(x => now - x < STRIKE_WINDOW);
      s.data.strikes.push(now);
      if (s.data.strikes.length >= STRIKES_TO_MUTE) {
        s.data.mutedUntil = now + MUTE_MS; s.data.strikes = [];
        return s.emit('muted', MUTE_MS);
      }
      return s.emit('rejected', v.reason);
    }
    const m = { id: s.id, n: s.data.name, x: t, t: now };
    if (s.data.partner) { s.emit('msg', m); s.data.partner.emit('msg', m); }
    else {
      const h = history[s.data.room]; h.push(m); if (h.length > 200) h.shift();
      io.to(s.data.room).emit('msg', m);
    }
  });

  s.on('report', () => {
    const p = s.data.partner; if (!p) return;
    // Needs several DIFFERENT people to report; one person cannot block someone alone.
    if (p.data.ip !== s.data.ip) {
      const m = reports.get(p.data.ip) || new Map();
      m.set(s.data.ip, Date.now());
      reports.set(p.data.ip, m);
      if (m.size >= REPORTS_TO_BLOCK) {
        blocked.set(p.data.ip, Date.now() + BLOCK_MS);
        reports.delete(p.data.ip);
        p.emit('blocked'); p.disconnect(true);
      }
    }
    s.emit('reported');
  });

  s.on('leave', () => { leavePartner(); leaveRoom(); });
  s.on('disconnect', () => { leavePartner(); io.emit('online', io.engine.clientsCount); });
});

server.listen(process.env.PORT || 3000, () => console.log('Aureva Aid Chat running'));
