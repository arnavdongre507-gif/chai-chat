// Games run only while the Games section is open and a game is started
(() => {
  const cv = $('cv'), g = cv.getContext('2d'), btn = $('gbtn'), info = t => $('ginfo').textContent = t;
  // Draw at screen resolution so edges stay sharp
  const dpr = window.devicePixelRatio || 1; cv.width = cv.height = 400 * dpr; g.scale(dpr, dpr);
  let raf, later, game, keys, vsCpu = true;
  const stop = () => { cancelAnimationFrame(raf); clearTimeout(later); keys = cv.onclick = null; };
  // Calls frame(milliseconds since last frame) in step with the screen
  const loop = frame => {
    let last = performance.now();
    const tick = now => { const dt = Math.min(Math.max(now - last, 0), 50); last = now; raf = requestAnimationFrame(tick); frame(dt); };
    raf = requestAnimationFrame(tick);
  };
  const box = (x, y, w, h, c, r = 0) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const txt = (t, x, y, c = '#2e211b', s = 22) => { g.fillStyle = c; g.font = `600 ${s}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y); };
  const clear = () => box(0, 0, 400, 400, '#f1e8dd');
  const score = (n, extra = '') => { const k = 'best:' + game, best = Math.max(n, +localStorage[k] || 0); localStorage[k] = best; info(`Score ${n}, best ${best}. ${extra}`); };
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

  function stack() {
    let tower = [{ x: 120, w: 160 }], x = 0, dir = 1, speed = .22, lift = 0, over = false, bits = [];
    const draw = () => {
      clear(); const shown = tower.slice(-12);
      shown.forEach((b, i) => box(b.x, 376 - i * 28 - lift, b.w, 26, (tower.length - shown.length + i) % 2 ? '#a4471f' : '#4f6b46', 5));
      if (!over) box(x, 376 - shown.length * 28 - lift, tower.at(-1).w, 26, '#76604c', 5);
      bits.forEach(p => box(p.x, p.y, p.w, 26, '#c5a98a', 5));
    };
    const drop = () => {
      if (over) return;
      const top = tower.at(-1), left = Math.max(x, top.x), w = Math.min(x, top.x) + top.w - left;
      const y = 376 - Math.min(tower.length, 12) * 28;
      if (w <= 0) { over = true; bits.push({ x, y, w: top.w, v: 0 }); return info('Missed! Press Restart.'); }
      if (w < top.w) bits.push({ x: x < top.x ? x : left + w, y, w: top.w - w, v: 0 });
      if (tower.length >= 12) lift = -28;
      tower.push({ x: left, w }); x = 0; dir = 1; speed = Math.min(speed + .008, .55); score(tower.length - 1, 'Click or press Space.');
    };
    cv.onclick = drop; keys = k => k === ' ' && drop(); score(0, 'Click or press Space to drop.');
    loop(dt => {
      const max = 400 - tower.at(-1).w;
      x += dir * speed * dt; if (x <= 0 || x >= max) { dir = -dir; x = Math.max(0, Math.min(x, max)); }
      lift += -lift * Math.min(1, dt / 70);
      bits.forEach(p => { p.v += .0025 * dt; p.y += p.v * dt; }); bits = bits.filter(p => p.y < 400);
      draw();
    });
  }

  function snake() {
    let body = [[10, 10], [9, 10], [8, 10]], prev = body, d = [1, 0], queue = [], food = [15, 10], t = 0, time = 0, over = false;
    const STEP = 120, hit = (p, list = body) => list.some(b => b[0] === p[0] && b[1] === p[1]);
    // Quick double turns are remembered instead of lost
    keys = k => { const n = arrows[k], from = queue.at(-1) || d; if (n && queue.length < 2 && (n[0] !== -from[0] || n[1] !== -from[1]) && (n[0] !== from[0] || n[1] !== from[1])) queue.push(n); };
    const step = () => {
      d = queue.shift() || d; const h = [body[0][0] + d[0], body[0][1] + d[1]], eat = h[0] === food[0] && h[1] === food[1];
      if (h.some(v => v < 0 || v > 19) || hit(h, eat ? body : body.slice(0, -1))) { over = true; return info(`Crashed at ${body.length - 3}. Press Restart.`); }
      prev = body; body = [h, ...(eat ? body : body.slice(0, -1))];
      if (eat) { do food = [Math.random() * 20 | 0, Math.random() * 20 | 0]; while (hit(food)); score(body.length - 3); }
    };
    const draw = k => {
      clear(); dot(food[0] * 20 + 10, food[1] * 20 + 10, 7 + Math.sin(time / 180), '#a4471f');
      // Each segment glides from where it was to where it is now
      const pts = body.map((b, i) => { const a = prev[i] || prev.at(-1); return [(a[0] + (b[0] - a[0]) * k) * 20 + 10, (a[1] + (b[1] - a[1]) * k) * 20 + 10]; });
      g.strokeStyle = '#4f6b46'; g.lineWidth = 17; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(...pts[0]);
      // Passing through the previous cell keeps corners from being cut
      for (let i = 1; i < pts.length; i++) { const c = prev[i - 1]; if (c) g.lineTo(c[0] * 20 + 10, c[1] * 20 + 10); g.lineTo(...pts[i]); }
      g.stroke(); dot(pts[0][0] + d[0] * 3, pts[0][1] + d[1] * 3, 3, '#fff');
    };
    score(0, 'Steer with arrow keys.');
    loop(dt => {
      time += dt; if (!over) { t += dt; while (t >= STEP && !over) { t -= STEP; step(); } }
      draw(over ? 1 : t / STEP);
    });
  }

  function merge() {
    let n = Array(16).fill(0), points = 0, moves = [], fresh = [], merged = [], t = 1000;
    const spawn = () => { const free = n.flatMap((v, i) => v ? [] : [i]), i = free[Math.random() * free.length | 0]; n[i] = Math.random() < .9 ? 2 : 4; fresh.push(i); };
    const pos = i => [i % 4 * 100 + 50, (i / 4 | 0) * 100 + 50];
    const tile = (v, x, y, s = 1) => { const w = 90 * s; box(x - w / 2, y - w / 2, w, w, `hsl(${40 - Math.log2(v) * 3} 60% ${84 - Math.log2(v) * 5}%)`, 10); txt(v, x, y, v > 32 ? '#fff' : '#2e211b', 30 * s); };
    const draw = () => {
      clear(); for (let i = 0; i < 16; i++) { const [x, y] = pos(i); box(x - 45, y - 45, 90, 90, '#e6dacb', 10); }
      if (t < 100) { // tiles sliding
        const k = 1 - (1 - t / 100) ** 3;
        return moves.forEach(m => { const [a, b] = pos(m.from), [c, d] = pos(m.to); tile(m.v, a + (c - a) * k, b + (d - b) * k); });
      }
      const p = Math.min(1, (t - 100) / 120); // new tiles grow, joined tiles bounce
      n.forEach((v, i) => v && tile(v, ...pos(i), fresh.includes(i) ? .4 + .6 * p : merged.includes(i) ? 1 + .12 * Math.sin(Math.PI * p) : 1));
    };
    const lines = k => [0, 1, 2, 3].map(a => [0, 1, 2, 3].map(b => ({ ArrowLeft: a * 4 + b, ArrowRight: a * 4 + 3 - b, ArrowUp: b * 4 + a, ArrowDown: (3 - b) * 4 + a })[k]));
    const slide = (k, grid) => {
      let gain = 0; const out = Array(16).fill(0), path = [], joined = [];
      for (const l of lines(k)) {
        let at = 0, open = false;
        for (const from of l) {
          const v = grid[from]; if (!v) continue;
          if (open && out[l[at - 1]] === v) { const to = l[at - 1]; out[to] *= 2; gain += out[to]; joined.push(to); path.push({ v, from, to }); open = false; }
          else { const to = l[at++]; out[to] = v; path.push({ v, from, to }); open = true; }
        }
      }
      return { out, gain, path, joined, moved: out.some((v, i) => v !== grid[i]) };
    };
    keys = k => {
      if (!arrows[k]) return; const m = slide(k, n); if (!m.moved) return;
      n = m.out; moves = m.path; merged = m.joined; fresh = []; t = 0; points += m.gain; spawn(); score(points);
      if (!Object.keys(arrows).some(a => slide(a, n).moved)) { keys = null; info(`No moves left. Score ${points}.`); }
    };
    spawn(); spawn(); t = 100; score(0, 'Join tiles with arrow keys.');
    loop(dt => { t += dt; draw(); });
  }

  // Ludo: progress -1 = home yard, 0-50 track, 51-55 home lane, 56 finished
  function ludo() {
    const track = '1,6 2,6 3,6 4,6 5,6 6,5 6,4 6,3 6,2 6,1 6,0 7,0 8,0 8,1 8,2 8,3 8,4 8,5 9,6 10,6 11,6 12,6 13,6 14,6 14,7 14,8 13,8 12,8 11,8 10,8 9,8 8,9 8,10 8,11 8,12 8,13 8,14 7,14 6,14 6,13 6,12 6,11 6,10 6,9 5,8 4,8 3,8 2,8 1,8 0,8 0,7 0,6'.split(' ').map(s => s.split(',').map(Number));
    const safe = [0, 8, 13, 21, 26, 34, 39, 47], color = ['#c0392b', '#2867a8'], start = [0, 26], yard = [[1.5, 1.5], [10.5, 10.5]];
    const t = [[-1, -1, -1, -1], [-1, -1, -1, -1]], S = 400 / 15;
    let turn = 0, die = 0, face = 0, rolling = false, hops = [], time = 0;
    const name = () => vsCpu ? (turn ? 'Computer' : 'You') : (turn ? 'Blue' : 'Red');
    const cell = (p, i, n = t[p][i]) => {
      if (n < 0) return [yard[p][0] + i % 2 * 2, yard[p][1] + (i > 1) * 2];
      if (n > 55) return [p ? 8 - i * .1 : 6 + i * .1, 7];
      if (n > 50) return [p ? 13 - (n - 51) : 1 + n - 51, 7];
      return track[(start[p] + n) % 52];
    };
    const can = i => die && !rolling && !hops.length && (t[turn][i] < 0 ? die === 6 : t[turn][i] + die <= 56);
    const draw = () => {
      clear();
      track.forEach(([x, y], i) => box(x * S + 1, y * S + 1, S - 2, S - 2, i === 0 ? color[0] : i === 26 ? color[1] : safe.includes(i) ? '#c5a98a' : '#fff', 4));
      for (let i = 1; i < 6; i++) { box(i * S + 1, 7 * S + 1, S - 2, S - 2, '#e8a59d', 4); box((14 - i) * S + 1, 7 * S + 1, S - 2, S - 2, '#9fc1e0', 4); }
      t.forEach((list, p) => list.forEach((_, i) => {
        const h = hops[0], moving = h && h.p === p && h.i === i;
        let [x, y] = cell(p, i), up = 0;
        const waiting = hops.find(q => q.p === p && q.i === i);
        if (waiting) [x, y] = waiting.a;
        if (moving) { const k = Math.min(1, h.t / h.ms); x = h.a[0] + (h.b[0] - h.a[0]) * k; y = h.a[1] + (h.b[1] - h.a[1]) * k; up = Math.sin(Math.PI * k) * h.high; }
        const cx = (x + .5) * S + (i - 1.5) * 2, cy = (y + .5) * S - up, glow = p === turn && can(i), r = glow ? 10 + Math.sin(time / 150) : 10;
        dot(cx, cy + up + 3, 9, '#0003'); dot(cx, cy, r, color[p]);
        g.lineWidth = 3; g.strokeStyle = glow ? '#f4b400' : '#fff'; g.stroke(); txt(i + 1, cx, cy, '#fff', 11);
      }));
      if (die) { box(176, 176, 48, 48, '#fff', 10); txt(face, 200, 201, color[turn], 32); }
    };
    const begin = () => {
      die = 0; const cpu = vsCpu && turn;
      btn.textContent = 'Roll dice'; btn.disabled = cpu; btn.onclick = roll;
      info(`${name()} to roll. A 6 brings a token out.`); if (cpu) later = setTimeout(roll, 500);
    };
    const roll = () => {
      btn.disabled = true; rolling = true; let spins = 9;
      const spin = () => {
        die = face = 1 + Math.random() * 6 | 0;
        if (--spins) return later = setTimeout(spin, 55);
        rolling = false; const open = [0, 1, 2, 3].filter(can);
        info(`${name()} rolled ${die}. ${open.length ? 'Pick a glowing token.' : 'No move.'}`);
        if (!open.length) later = setTimeout(() => { turn = 1 - turn; begin(); }, 1000);
        else if (vsCpu && turn) later = setTimeout(() => move(open.sort((a, b) => t[1][b] - t[1][a])[0]), 600);
      };
      spin();
    };
    const move = i => {
      let again = die === 6; const from = t[turn][i], n = t[turn][i] = from < 0 ? 0 : from + die;
      // Hop one square at a time
      for (let s = from; s < n; s = s < 0 ? 0 : s + 1) hops.push({ p: turn, i, a: cell(turn, i, s), b: cell(turn, i, s < 0 ? 0 : s + 1), t: 0, ms: 130, high: 12 });
      if (n <= 50) {
        const at = (start[turn] + n) % 52, o = 1 - turn;
        if (!safe.includes(at)) t[o].forEach((m, k) => { if (m >= 0 && m <= 50 && (start[o] + m) % 52 === at) { hops.push({ p: o, i: k, a: cell(o, k), b: cell(o, k, -1), t: 0, ms: 380, high: 30 }); t[o][k] = -1; again = true; } });
      }
      after = () => {
        if (t[turn].every(v => v === 56)) { die = 0; btn.hidden = true; cv.onclick = null; return info(`${name()} won!`); }
        if (!again) turn = 1 - turn; begin();
      };
    };
    let after = null;
    cv.onclick = e => {
      if (!die || (vsCpu && turn)) return;
      const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 15, y = (e.clientY - r.top) / r.height * 15;
      const i = [0, 1, 2, 3].find(k => { const [a, b] = cell(turn, k); return can(k) && Math.hypot(a + .5 - x, b + .5 - y) < .9; });
      if (i !== undefined) move(i);
    };
    turn = 0; begin();
    loop(dt => {
      time += dt;
      if (hops.length && (hops[0].t += dt) >= hops[0].ms) hops.shift();
      if (!hops.length && after) { const next = after; after = null; next(); }
      draw();
    });
  }

  const games = { stack, snake, merge, ludo };
  function play(id) {
    stop(); game = id; cv.hidden = btn.hidden = false; btn.disabled = false; btn.textContent = 'Restart'; btn.onclick = () => play(id);
    $('mode').hidden = id !== 'ludo'; $('mode').textContent = vsCpu ? 'Switch to 2 players' : 'Play the computer';
    document.querySelectorAll('#pick button').forEach(b => b.classList.toggle('on', b.dataset.g === id));
    games[id](); btn.blur();
  }
  document.querySelectorAll('#pick button').forEach(b => b.onclick = () => { play(b.dataset.g); b.blur(); });
  $('mode').onclick = () => { vsCpu = !vsCpu; play('ludo'); };
  document.addEventListener('keydown', e => { if (keys && !$('v-games').hidden && (arrows[e.key] || e.key === ' ')) { e.preventDefault(); keys(e.key); } });
  window.stopGame = () => { stop(); cv.hidden = btn.hidden = $('mode').hidden = true; document.querySelectorAll('#pick button').forEach(b => b.classList.remove('on')); info('Choose a game. Nothing runs until you do.'); };
})();
