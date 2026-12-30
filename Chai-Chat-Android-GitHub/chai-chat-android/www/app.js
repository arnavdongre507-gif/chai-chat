const db = supabase.createClient(CONFIG.url, CONFIG.key);
const $ = id => document.getElementById(id);
let groups = [], me, peer, people = [], unread = new Set(), whisper = false, fileFor = 'chat';
const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text || '', className: cls || '' });
const check = ({ data, error }) => { if (error) { alert(error.message); throw error; } return data; };

// Sign in, email codes, password reset
let mode, verified;
const say = t => $('err').textContent = t;
const askCode = (m, t) => { mode = m; verified = false; $('code').hidden = $('confirm').hidden = false; say(t); };
async function auth(signup) {
  const email = $('email').value.trim(), password = $('pass').value;
  const { data, error } = signup
    ? await db.auth.signUp({ email, password, options: { data: { name: $('name').value.trim() || email.split('@')[0] } } })
    : await db.auth.signInWithPassword({ email, password });
  if (error?.code === 'email_not_confirmed') { await db.auth.resend({ type: 'signup', email }); return askCode('signup', 'Enter the code we emailed you.'); }
  if (error) return say(error.message);
  if (!data.session) return askCode('signup', 'Enter the code we emailed you. No code? You may already have an account.');
  start(data.session.user);
}
$('auth').onsubmit = e => { e.preventDefault(); auth(false); };
$('signup').onclick = () => $('auth').reportValidity() && auth(true);
$('forgot').onclick = async () => {
  if (!$('email').value || !$('email').reportValidity()) return say('Type your email first.');
  const { error } = await db.auth.resetPasswordForEmail($('email').value.trim());
  if (error) return say(error.message);
  $('pass').value = ''; askCode('recovery', 'Enter the emailed code and a new password, then Confirm.');
};
$('confirm').onclick = async () => {
  if (mode === 'recovery' && !$('pass').reportValidity()) return;
  if (!verified) {
    const { error } = await db.auth.verifyOtp({ email: $('email').value.trim(), token: $('code').value.trim(), type: mode });
    if (error) return say(error.message);
    verified = true;
  }
  if (mode === 'recovery') {
    const { error } = await db.auth.updateUser({ password: $('pass').value });
    if (error) return say(error.message);
  }
  const { data } = await db.auth.getSession(); start(data.session.user);
};
$('out').onclick = async () => { hangup(true); await db.auth.signOut(); location.reload(); };
db.auth.getSession().then(({ data }) => data.session && start(data.session.user));

async function start(user) {
  if (me) return;
  me = user; await initKeys(me.id); $('auth').hidden = true; $('app').hidden = false;
  db.channel('inbox')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, async ({ new: m }) => {
      const key = m.group_id || (m.sender === me.id ? m.receiver : m.sender), mine = m.sender === me.id;
      if (key === peer?.id && !$('v-chats').hidden) { show(m); $('typing').hidden = true; if (!mine) seen(); }
      else if (key === peer?.id) show(m);
      if (!mine && (key !== peer?.id || $('v-chats').hidden)) { unread.add(key); ![...groups, ...people].some(p => p.id === key) ? refresh() : drawPeople(); }
      if (!mine && (document.hidden || key !== peer?.id)) notify(nameOf(m.sender), m.expires_at ? 'Whisper message' : (await read(m)).text || 'New file');
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, ({ new: m }) => {
      const t = document.querySelector('#m' + m.id + ' .tick'); if (t && m.read_at) tick(t, true);
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'signals', filter: `receiver=eq.${me.id}` }, ({ new: s }) => onSignal(s))
    .subscribe();
  refresh(); setInterval(refresh, 30000);
}
async function refresh() {
  people = check(await db.from('profiles').select().neq('id', me.id).order('name'));
  groups = check(await db.from('groups').select().order('name')).map(g => ({ ...g, group: true }));
  drawPeople(); drawStatuses();
}
const nameOf = id => people.find(p => p.id === id)?.name || 'Someone';
const notify = (title, body) => new Notification(title, { body });
const tick = (t, read) => { t.textContent = read ? ' ✓✓' : ' ✓'; t.classList.toggle('read', read); };
const seen = () => !document.hidden && !$('v-chats').hidden && peer && !peer.group && db.rpc('mark_read', { other: peer.id }).then(check);
document.addEventListener('visibilitychange', seen);

// Chats
function drawPeople() {
  const q = $('search').value.toLowerCase();
  $('badge').hidden = !unread.size;
  $('people').replaceChildren(...[...groups, ...people].filter(p => p.name.toLowerCase().includes(q)).map(p => {
    const b = row(p.name, p.group ? 'Group' : unread.has(p.id) ? 'New message' : '', p.id === peer?.id);
    b.onclick = () => openChat(p); return b;
  }));
}
function row(name, note, on) {
  const b = el('button', '', 'item' + (on ? ' on' : '')), t = el('span', name);
  t.append(el('small', note)); b.append(el('i', name[0]?.toUpperCase()), t); return b;
}
$('search').oninput = drawPeople;
async function openChat(p) {
  peer = p; $('chat').classList.remove('empty'); unread.delete(p.id); $('peer').textContent = p.name; $('log').replaceChildren(); drawPeople();
  $('typing').hidden = true;
  const rows = check(await db.from('messages').select()
    .or(p.group ? `group_id.eq.${p.id}` : `and(sender.eq.${me.id},receiver.eq.${p.id}),and(sender.eq.${p.id},receiver.eq.${me.id})`)
    .order('created_at', { ascending: false }).limit(100));
  if (peer === p) { rows.reverse().forEach(show); seen(); }
}
const signed = async path => check(await db.storage.from('media').createSignedUrl(path, 3600)).signedUrl;
const isImage = path => /\.(png|jpe?g|gif|webp)$/i.test(path);
async function fill(m, text, box) {
  const r = await read(m);
  text.textContent = m.file_path && isImage(m.file_path) ? '' : r.text;
  if (m.file_path) {
    let url = await signed(m.file_path);
    if (r.key) url = URL.createObjectURL(new Blob([await unseal(r.key, new Uint8Array(await (await fetch(url)).arrayBuffer()))]));
    box.append(isImage(m.file_path) ? Object.assign(el('img'), { src: url }) : Object.assign(el('a', 'Download'), { href: url, download: r.text || 'file' }));
  }
  $('log').scrollTop = 1e9;
}
function show(m) {
  if ($('m' + m.id)) return;
  const d = el('div', '', 'msg' + (m.sender === me.id ? ' me' : '') + (m.expires_at ? ' whisper' : '')), text = el('div'), box = el('div');
  d.id = 'm' + m.id;
  if (m.group_id && m.sender !== me.id) d.append(el('small', nameOf(m.sender)));
  d.append(text, box, el('small', new Date(m.created_at).toLocaleTimeString([], { timeStyle: 'short' }) + (m.expires_at ? ' whisper' : '')));
  if (m.sender === me.id && !m.group_id) { const t = el('span', '', 'tick'); tick(t, !!m.read_at); d.lastChild.append(t); }
  $('log').append(d); fill(m, text, box);
  if (m.expires_at) setTimeout(() => d.remove(), Math.max(0, new Date(m.expires_at) - Date.now()));
}
async function send(body, file) {
  const to = peer, expires_at = whisper ? new Date(Date.now() + 60000).toISOString() : null;
  if (!to || (!body && !file)) return;
  const ids = [...new Set([...(to.group ? await memberIds(to.id) : [to.id]), me.id])];
  const readers = check(await db.from('profiles').select('id, name, pubkey').in('id', ids));
  const missing = readers.filter(p => !p.pubkey);
  if (missing.length) { alert(missing.map(p => p.name).join(', ') + ' must sign in to the new app first.'); throw new Error('No key'); }
  const key = await crypto.subtle.generateKey(AES, true, ['encrypt', 'decrypt']), raw = await crypto.subtle.exportKey('raw', key), keys = {};
  for (const p of readers) keys[p.id] = b64(await seal(await shared(p.pubkey), raw));
  const file_path = file ? await upload(new Blob([await seal(key, await file.arrayBuffer())]), file.name) : null;
  check(await db.from('messages').insert({ sender: me.id, receiver: to.group ? null : to.id, group_id: to.group ? to.id : null,
    body: b64(await seal(key, new TextEncoder().encode(body))), keys, spub: myPub, file_path, expires_at }));
}
$('send').onclick = () => { const t = $('text').value.trim(); $('text').value = ''; send(t).catch(() => $('text').value = t); };
// Braces matter: returning false from onkeydown would block typing
$('text').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) $('send').click(); };
$('whisper').onclick = () => { whisper = !whisper; $('whisper').classList.toggle('on', whisper); };
$('brew').onclick = () => send('☕ Chai break? 5 minutes, you and me.');

// Files and status
async function upload(data, name = data.name) {
  const path = `${me.id}/${crypto.randomUUID()}.${name.split('.').pop()}`;
  check(await db.storage.from('media').upload(path, data, { contentType: data.type || 'application/octet-stream' }));
  return path;
}
$('attach').onclick = () => { if (peer) { fileFor = 'chat'; $('file').click(); } };
$('sphoto').onclick = () => { fileFor = 'status'; $('file').click(); };
$('file').onchange = async () => {
  const f = $('file').files[0], to = peer; if (!f) return;
  try {
    if (fileFor === 'status') await postStatus(await upload(f)); else if (to === peer) await send(f.name, f);
  } finally { $('file').value = ''; }
};
async function postStatus(file_path) {
  const body = $('stext').value.trim(); if (!body && !file_path) return;
  check(await db.from('statuses').insert({ user_id: me.id, body, file_path }));
  $('stext').value = ''; drawStatuses();
}
$('spost').onclick = () => postStatus();
async function drawStatuses() {
  const rows = check(await db.from('statuses').select('*, profiles(name)').order('created_at', { ascending: false }));
  if (!rows.length) return $('statuses').replaceChildren(el('p', 'No updates yet. Post the first one.'));
  $('statuses').replaceChildren(...rows.map(s => {
    const who = s.profiles?.name || 'You', b = row(who, s.body || 'Photo');
    b.onclick = async () => {
      const v = $('viewer'); v.replaceChildren(el('h2', who), el('p', s.body));
      if (s.file_path) v.append(Object.assign(el('img'), { src: await signed(s.file_path) }));
      v.hidden = false; v.onclick = () => v.hidden = true;
    };
    return b;
  }));
}

$('add').onclick = async () => {
  if (!$('mail').reportValidity() || !$('mail').value) return;
  const id = check(await db.rpc('add_contact', { mail: $('mail').value }));
  if (!id) return alert('No confirmed account has that exact email.');
  $('mail').value = ''; await refresh(); openChat(people.find(p => p.id === id));
};
$('newgroup').onclick = () => {
  const v = $('viewer'), form = el('form', '', 'card'), name = el('input');
  name.placeholder = 'Group name'; name.required = true; v.onclick = null;
  const boxes = people.map(p => { const l = el('label'), c = Object.assign(el('input'), { type: 'checkbox', value: p.id }); l.append(c, ' ' + p.name); return l; });
  const cancel = Object.assign(el('button', 'Cancel', 'alt'), { type: 'button', onclick: () => v.hidden = true });
  form.append(name, ...boxes, el('button', 'Create group'), cancel);
  form.onsubmit = async e => {
    e.preventDefault();
    check(await db.rpc('create_group', { title: name.value, ids: [...form.querySelectorAll(':checked')].map(c => c.value) }));
    v.hidden = true; refresh();
  };
  v.replaceChildren(form); v.hidden = false;
};

// Opening animation
// Opening animation - reliable on mobile
setTimeout(() => {
  const splash = document.getElementById('splash');
  if (splash) {
    splash.style.opacity = '0';
    setTimeout(() => splash.remove(), 600);
  }
}, 1800);

// Force remove splash after 5 seconds no matter what
setTimeout(() => {
  const splash = document.getElementById('splash');
  if (splash) splash.remove();
}, 5000);

// Sections and day/night mode
document.querySelectorAll('nav [data-v]').forEach(b => b.onclick = () => {
  const targetId = 'v-' + b.dataset.v;
  const current = document.querySelector('.view:not([hidden])');
  const next = document.getElementById(targetId);
  if (!next || current === next) return;

  document.querySelectorAll('nav [data-v]').forEach(x => x.classList.toggle('on', x === b));

  if (current) {
    current.classList.add('leaving');
    setTimeout(() => {
      current.hidden = true;
      current.classList.remove('leaving');
    }, 380);
  }

  next.hidden = false;
  next.classList.add('entering');
  // force reflow
  void next.offsetWidth;
  requestAnimationFrame(() => next.classList.remove('entering'));

  if (b.dataset.v !== 'games') window.stopGame?.();
  if (b.dataset.v === 'chats' && peer) { unread.delete(peer.id); drawPeople(); seen(); $('log').scrollTop = 1e9; }
});
const theme = t => { document.documentElement.dataset.theme = localStorage.theme = t; $('theme').textContent = t === 'dark' ? 'Day' : 'Night'; };
theme(localStorage.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
$('theme').onclick = () => theme(localStorage.theme === 'dark' ? 'light' : 'dark');
