// Calls: peer-to-peer mesh, the database only carries the handshake
let room, ringing, stream;
const peers = new Map();
const signal = (to, data) => db.from('signals').insert({ sender: me.id, receiver: to, data }).then(check);
const tellAll = (r, data) => r.members.filter(i => i !== me.id).forEach(i => signal(i, data));
function screen(text, incoming) { $('cstate').textContent = text; $('accept').hidden = !incoming; $('call').hidden = false; $('cstate').classList.toggle('ring', text !== 'Connected'); }
async function media() {
  const r = room, s = await navigator.mediaDevices.getUserMedia({ audio: true, video: r.video });
  if (room !== r) { s.getTracks().forEach(t => t.stop()); throw new Error('Call ended'); }
  stream = s; $('local').srcObject = s; $('local').hidden = !r.video;
}
function shut(id) { peers.get(id)?.close(); peers.delete(id); $('v' + id)?.remove(); }
function drop(id) { shut(id); if (room && !room.group && !peers.size) hangup(false); }
function connect(id) {
  shut(id);
  const c = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
  peers.set(id, c); stream.getTracks().forEach(t => c.addTrack(t, stream));
  c.ontrack = e => {
    let v = $('v' + id);
    if (!v) { v = Object.assign(el('video'), { id: 'v' + id, autoplay: true, playsInline: true }); $('remote').append(v); }
    v.srcObject = e.streams[0];
  };
  c.onconnectionstatechange = () => {
    if (peers.get(id) !== c) return;
    if (c.connectionState === 'connected') screen('Connected');
    if (c.connectionState === 'failed') drop(id);
  };
  return c;
}
// Wait for network candidates so one message holds the whole offer or answer
const gathered = c => new Promise(done => {
  if (c.iceGatheringState === 'complete') return done();
  setTimeout(done, 3000); c.onicegatheringstatechange = () => c.iceGatheringState === 'complete' && done();
});
async function describe(id, c, type) {
  await c.setLocalDescription(); await gathered(c);
  if (peers.get(id) === c) await signal(id, { type, room: room.id, sdp: c.localDescription });
}
const failed = e => { alert('Call problem: ' + e.message); hangup(true); };
async function call(video) {
  if (!peer || room || ringing) return;
  const p = peer, members = p.group ? await memberIds(p.id) : [me.id, p.id];
  if (members.length > 6) return alert('Group calls support up to 6 people.');
  room = { id: crypto.randomUUID(), members, video, group: !!p.group }; screen('Calling ' + p.name);
  try { await media(); tellAll(room, { type: 'ring', call: room }); } catch (e) { failed(e); }
}
async function onSignal({ sender, data }) {
  if (data.type === 'typing') {
    if (sender === peer?.id) { $('typing').hidden = false; clearTimeout(typingTimer); typingTimer = setTimeout(() => $('typing').hidden = true, 3000); }
    return;
  }
  if (data.type === 'ring') {
    if (room || ringing) return signal(sender, { type: 'leave', room: data.call.id });
    ringing = { ...data.call, from: sender };
    notify('Incoming call', nameOf(sender));
    return screen(`${data.call.group ? 'Group ' : ''}${data.call.video ? 'video' : 'voice'} call from ${nameOf(sender)}`, true);
  }
  if (data.type === 'leave') {
    if (ringing?.id === data.room && sender === ringing.from) return hangup(false);
    if (room?.id === data.room) drop(sender);
    return;
  }
  if (room?.id !== data.room || !stream) return;
  try {
    let c = peers.get(sender);
    if (data.type === 'join') await describe(sender, connect(sender), 'offer');
    if (data.type === 'offer') {
      if (c?.signalingState === 'have-local-offer' && me.id < sender) return; // both offered: smaller id wins
      c = connect(sender); await c.setRemoteDescription(data.sdp); await describe(sender, c, 'answer');
    }
    if (data.type === 'answer' && c?.signalingState === 'have-local-offer') await c.setRemoteDescription(data.sdp);
  } catch (e) { failed(e); }
}
$('accept').onclick = async () => {
  room = ringing; ringing = null; screen('Connecting');
  try { await media(); tellAll(room, { type: 'join', room: room.id }); } catch (e) { failed(e); }
};
function hangup(tell) {
  const r = room || ringing;
  if (tell && r) tellAll(r, { type: 'leave', room: r.id });
  room = ringing = null; [...peers.keys()].forEach(shut);
  stream?.getTracks().forEach(t => t.stop()); stream = $('local').srcObject = null;
  $('mute').textContent = 'Mute'; $('call').hidden = true;
}
$('voice').onclick = () => call(false);
$('video').onclick = () => call(true);
$('end').onclick = () => hangup(true);
$('mute').onclick = () => stream?.getAudioTracks().forEach(t => { t.enabled = !t.enabled; $('mute').textContent = t.enabled ? 'Mute' : 'Unmute'; });
let typingSent = 0, typingTimer;
$('text').oninput = () => {
  if (!peer || peer.group || Date.now() - typingSent < 2000) return;
  typingSent = Date.now(); signal(peer.id, { type: 'typing' });
};
