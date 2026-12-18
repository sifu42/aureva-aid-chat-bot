(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const s = io();
  const ROOMS = ['General', 'Help', 'Events'];
  let matched = false, seenConnect = false, mutedTimer = null, toastTimer = null, mode = null;

  const REASONS = {
    link: "Message not sent. Links, email addresses and phone numbers can't be shared.",
    language: "Message not sent. Please keep the conversation respectful and appropriate."
  };

  // ---------- helpers ----------
  function toast(msg) {
    const el = $('toast'); el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.hidden = true, 4500);
  }
  function add(m) {
    const d = document.createElement('div');
    const mine = m.id && m.id === s.id;
    d.className = 'm' + (m.sys ? ' sys' : mine ? ' me' : '');
    if (!m.sys) { const b = document.createElement('b'); b.textContent = mine ? 'You' : m.n; d.appendChild(b); }
    d.appendChild(document.createTextNode(m.x));
    $('log').appendChild(d); $('log').scrollTop = 1e9;
  }
  const sys = x => add({ sys: 1, x });
  const clearLog = () => { $('log').innerHTML = ''; };
  function setStatus(t) { $('status').textContent = t; }
  function setComposer(on) {
    $('t').disabled = !on; $('t').placeholder = on ? 'Type a message…' : 'Messaging is paused…';
    updateSend();
  }
  function updateSend() {
    const v = $('t').value.trim();
    $('send').disabled = $('t').disabled || !v;
    $('count').textContent = $('t').value.length + '/500';
  }
  function show(view) {
    $('home').hidden = view !== 'home'; $('chat').hidden = view !== 'chat';
    document.body.classList.toggle('inchat', view === 'chat');
    if (view === 'chat') $('t').focus();
  }
  function openChat(title, rand) {
    clearLog(); $('title').textContent = title;
    $('next').hidden = !rand; $('rep').hidden = !rand;
    setComposer(true); show('chat');
  }
  function goHome() { matched = false; mode = null; show('home'); }

  // ---------- age / rules gate ----------
  let pending = null;
  function gate(fn) {
    let ok = false; try { ok = localStorage.getItem('aac_ok') === '1'; } catch (e) {}
    if (ok) return fn();
    pending = fn; $('agree').checked = false; $('tgo').disabled = true; $('terms').hidden = false; $('agree').focus();
  }
  $('agree').onchange = () => { $('tgo').disabled = !$('agree').checked; };
  $('tcancel').onclick = () => { $('terms').hidden = true; pending = null; };
  $('tgo').onclick = () => {
    try { localStorage.setItem('aac_ok', '1'); } catch (e) {}
    $('terms').hidden = true; const f = pending; pending = null; if (f) f();
  };

  // ---------- actions ----------
  ROOMS.forEach(r => {
    const b = document.createElement('button'); b.textContent = r;
    b.onclick = () => gate(() => { mode = 'room'; openChat(r + ' room', false); setStatus('Open room'); s.emit('join', r); });
    $('rooms').appendChild(b);
  });
  $('rand').onclick = () => gate(() => {
    mode = 'rand'; matched = false; openChat('Random chat', true);
    setStatus('Searching…'); sys('Looking for someone to chat with…'); s.emit('find');
  });
  $('next').onclick = () => { matched = false; clearLog(); setStatus('Searching…'); sys('Looking for someone new…'); s.emit('find'); };
  $('rep').onclick = () => {
    if (!matched) return toast('There is nobody to report right now.');
    if (confirm('Report this person for inappropriate behaviour?')) {
      s.emit('report'); matched = false; clearLog(); setStatus('Searching…');
      sys('Thanks, your report was received. Looking for someone new…'); s.emit('find');
    }
  };
  $('back').onclick = () => { s.emit('leave'); goHome(); };
  $('t').addEventListener('input', updateSend);
  $('f').onsubmit = e => {
    e.preventDefault();
    const v = $('t').value.trim(); if (!v || $('t').disabled) return;
    s.emit('msg', v); $('t').value = ''; updateSend();
  };

  // ---------- socket events ----------
  s.on('connect', () => {
    if (seenConnect) { toast('You were reconnected. Please start a new chat.'); goHome(); }
    seenConnect = true;
    $('online').classList.remove('off');
  });
  s.on('disconnect', () => {
    matched = false; $('online').classList.add('off'); $('online').lastChild.textContent = 'Reconnecting…';
    if (!$('chat').hidden) { sys('Connection lost. Reconnecting…'); setStatus('Offline'); }
  });
  s.on('online', n => { $('online').classList.remove('off'); $('online').lastChild.textContent = n + (n === 1 ? ' person online' : ' people online'); });
  s.on('matched', n => { matched = true; clearLog(); setStatus('Connected'); $('title').textContent = n; sys('You are now chatting with ' + n + '. Say hello!'); });
  s.on('partner_left', () => { matched = false; setStatus('Disconnected'); $('title').textContent = 'Random chat'; sys('The other person has left. Tap Next to meet someone new.'); });
  s.on('joined', (r, h) => { clearLog(); sys('Welcome to the ' + r + ' room.'); h.forEach(add); });
  s.on('msg', add);
  s.on('nochat', () => toast('You are not connected to anyone yet. Please wait a moment.'));
  s.on('rejected', r => toast(REASONS[r] || REASONS.language));
  s.on('muted', ms => {
    const min = Math.max(1, Math.round(ms / 60000));
    toast('Messaging is paused for ' + min + ' min because several messages broke the rules.');
    setComposer(false); clearTimeout(mutedTimer); mutedTimer = setTimeout(() => setComposer(true), ms);
  });
  s.on('blocked', () => {
    document.body.innerHTML = '<main class="blk"><h1>Access paused</h1><p>Because of multiple reports, access has been paused for one hour. Please come back later and treat others with respect.</p></main>';
  });
})();
