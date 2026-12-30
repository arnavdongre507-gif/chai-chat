// Gemini assistant. Each user uses their own key, kept on this device only.
(() => {
  let history = [];
  const keyName = () => 'gemini:' + me.id;
  const add = (text, mine) => { const d = el('div', text, 'msg' + (mine ? ' me' : '')); $('ailog').append(d); $('ailog').scrollTop = 1e9; return d; };
  function askKey() {
    const v = $('viewer'), f = el('form', '', 'card'), i = el('input');
    i.type = 'password'; i.placeholder = 'Paste Gemini API key';
    const cancel = Object.assign(el('button', 'Cancel', 'alt'), { type: 'button', onclick: () => v.hidden = true });
    f.append(el('p', 'Get a key at aistudio.google.com/apikey. Save it empty to remove it.'), i, el('button', 'Save key'), cancel);
    f.onsubmit = e => { e.preventDefault(); localStorage[keyName()] = i.value.trim(); v.hidden = true; };
    v.onclick = null; v.replaceChildren(f); v.hidden = false;
  }
  async function ask() {
    const q = $('aitext').value.trim(), key = localStorage[keyName()];
    if (!q || $('aisend').disabled) return;
    if (!key) return askKey();
    $('aitext').value = ''; $('aisend').disabled = true; add(q, true);
    const out = add('Thinking…'), turn = { role: 'user', parts: [{ text: q }] }, mine = history;
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [...mine.slice(-20), turn] }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error?.message || r.status);
      const text = data.candidates?.[0]?.content?.parts?.filter(p => !p.thought).map(p => p.text || '').join('');
      if (!text) throw new Error('No answer came back. Try rewording.');
      out.textContent = text; mine.push(turn, { role: 'model', parts: [{ text }] });
    } catch (e) { out.textContent = 'Gemini error: ' + e.message; $('aitext').value = q; }
    $('aisend').disabled = false; $('ailog').scrollTop = 1e9;
  }
  $('aikey').onclick = askKey;
  $('aiclear').onclick = () => { history = []; $('ailog').replaceChildren(); };
  $('aisend').onclick = ask;
  // Braces matter: returning false from onkeydown would block typing
  $('aitext').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) ask(); };
})();
