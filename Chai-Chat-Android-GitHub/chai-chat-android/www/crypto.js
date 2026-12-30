// End-to-end encryption: one AES key per message, wrapped for each reader with ECDH
let myPriv, myPub;
const EC = { name: 'ECDH', namedCurve: 'P-256' }, AES = { name: 'AES-GCM', length: 256 };
const b64 = b => btoa(Array.from(new Uint8Array(b), c => String.fromCharCode(c)).join(''));
const unb = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function seal(key, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
  const out = new Uint8Array(12 + ct.byteLength); out.set(iv); out.set(new Uint8Array(ct), 12); return out;
}
const unseal = (key, b) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12));
const shared = async pub => crypto.subtle.deriveKey({ name: 'ECDH', public: await crypto.subtle.importKey('jwk', JSON.parse(pub), EC, false, []) }, myPriv, AES, false, ['encrypt', 'decrypt']);
async function initKeys(id) {
  let saved = JSON.parse(localStorage['key:' + id] || 'null');
  if (!saved) {
    const old = check(await db.from('profiles').select('pubkey').eq('id', id).single()).pubkey;
    if (old) alert('New device: earlier encrypted messages cannot be read here.');
    const pair = await crypto.subtle.generateKey(EC, true, ['deriveKey']);
    saved = { priv: await crypto.subtle.exportKey('jwk', pair.privateKey), pub: JSON.stringify(await crypto.subtle.exportKey('jwk', pair.publicKey)) };
    localStorage['key:' + id] = JSON.stringify(saved);
  }
  myPriv = await crypto.subtle.importKey('jwk', saved.priv, EC, false, ['deriveKey']); myPub = saved.pub;
  check(await db.from('profiles').update({ pubkey: myPub }).eq('id', id));
}
// Returns the message key and text; old unencrypted messages pass through
async function read(m) {
  if (!m.keys) return { text: m.body };
  try {
    const key = await crypto.subtle.importKey('raw', await unseal(await shared(m.spub), unb(m.keys[me.id])), AES, false, ['decrypt']);
    return { key, text: m.body ? new TextDecoder().decode(await unseal(key, unb(m.body))) : '' };
  } catch { return { text: 'Cannot decrypt on this device' }; }
}
const memberIds = async g => check(await db.from('members').select('user_id').eq('group_id', g)).map(r => r.user_id);
