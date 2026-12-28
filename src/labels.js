// 지도 번호 옆에 이름을 붙인다. 번호가 서로 가리면 살짝 벌리고, 몰려 있으면 이름을 번호 순서대로 한 칸에 모아 곁에 둔다. 선으로 잇지 않는다.
const hit = (a, b, m = 2) => a[0] < b[2] + m && a[2] > b[0] - m && a[1] < b[3] + m && a[3] > b[1] - m;
const R = 14, half = p => Math.max(R, p.pw / 2);
// 겹친 번호를 서로 밀어낸다. 멀리 옮기면 틀린 자리로 보이므로 24px까지만 민다.
export function spread(ps) {
  const q = ps.map((p, i) => ({ ...p, x0: p.x, y0: p.y, x: p.x + Math.cos(i * 2.4) * .5, y: p.y + Math.sin(i * 2.4) * .5 }));
  for (let n = 0; n < 60; n++) {
    let moved = false;
    for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) {
      const a = q[i], b = q[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .01, need = half(a) + half(b) - 1; if (d >= need) continue;
      const k = (need - d) / 2 / d; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; moved = true;
    }
    for (const p of q) { const d = Math.hypot(p.x - p.x0, p.y - p.y0); if (d > 24) { p.x = p.x0 + (p.x - p.x0) * 24 / d; p.y = p.y0 + (p.y - p.y0) * 24 / d; } }
    if (!moved) break;
  }
  for (const p of q) if (Math.hypot(p.x - p.x0, p.y - p.y0) < 1.5) { p.x = p.x0; p.y = p.y0; }
  return q;
}
// ps: 벌린 뒤의 번호들. 돌려주는 값: { one: [번호별 이름 자리], cards: [{ ids, x, y }] }
export function place(ps, W, H, walls, cardSize) {
  const live = ps.map((p, i) => i).filter(i => ps[i].x > 0 && ps[i].y > 0 && ps[i].x < W && ps[i].y < H);
  const dots = ps.map(p => [p.x - half(p) - 1, p.y - R - 1, p.x + half(p) + 1, p.y + R + 1]), put = [], one = ps.map(() => null), cards = [];
  const free = b => b[0] >= 4 && b[1] >= 4 && b[2] <= W - 4 && b[3] <= H - 4 && ![...walls, ...put].some(r => hit(b, r)) && !dots.some(r => hit(b, r, 0));
  const beside = i => { const p = ps[i], g = half(p) + 4; for (const [x, y] of [[p.x + g, p.y - p.h / 2], [p.x - g - p.w, p.y - p.h / 2]]) { const b = [x, y, x + p.w, y + p.h]; if (free(b)) return b; } return null; };
  // 가까이 모인 것끼리 묶는다.
  const groups = [], seen = new Set();
  for (const i of live) { if (seen.has(i)) continue; const g = [i]; seen.add(i); for (const a of g) for (const j of live) if (!seen.has(j) && Math.hypot(ps[a].x - ps[j].x, ps[a].y - ps[j].y) < 46) { seen.add(j); g.push(j); } groups.push(g.sort((a, b) => a - b)); }
  for (const g of groups.sort((a, b) => a.length - b.length)) {
    const mark = put.length, got = []; let ok = true;
    for (const i of g) { const b = beside(i); if (!b) { ok = false; break; } put.push(b); got.push([i, b]); }
    if (ok) { for (const [i, b] of got) one[i] = b; continue; }
    put.length = mark;
    const [w, h] = cardSize(g), x1 = Math.min(...g.map(i => dots[i][0])), x2 = Math.max(...g.map(i => dots[i][2])), y1 = Math.min(...g.map(i => dots[i][1])), y2 = Math.max(...g.map(i => dots[i][3])), cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    let best = null;
    const test = (x, y, v) => { x = Math.min(Math.max(x, 5), W - w - 5); y = Math.min(Math.max(y, 5), H - h - 5); const b = [x, y, x + w, y + h], d = v + Math.hypot(x + w / 2 - cx, y + h / 2 - cy) * .3; if ((!best || d < best.d) && free(b)) best = { b, d }; };
    for (let s = 0; s <= 120; s += 10) for (const k of [0, -30, 30, -60, 60, -90, 90]) { test(x2 + 6 + s, cy - h / 2 + k, s + Math.abs(k) * .3); test(x1 - 6 - s - w, cy - h / 2 + k, s + Math.abs(k) * .3); test(cx - w / 2 + k, y2 + 6 + s, s + 12 + Math.abs(k) * .3); test(cx - w / 2 + k, y1 - 6 - s - h, s + 12 + Math.abs(k) * .3); }
    if (best) { put.push(best.b); cards.push({ ids: g, x: best.b[0], y: best.b[1] }); }
  }
  return { one, cards };
}
// host: 지도 위에 얹을 칸, list: [{ no, name, on, dot }], at(i): 화면에서의 위치
export function layer(host, list, at, walls) {
  const el = document.createElement('div'); el.className = 'labs'; host.append(el);
  const row = o => { const b = document.createElement('button'); b.type = 'button'; b.className = 'lab'; b.tabIndex = -1; const n = document.createElement('b'), s = document.createElement('span'); n.textContent = o.no; s.textContent = o.name; b.append(n, s); b.onclick = e => { e.stopPropagation(); o.on(); }; return b; };
  const card = ids => { const c = document.createElement('div'); c.className = 'labc'; ids.forEach(i => c.append(row(list[i]))); el.append(c); return c; };
  let base = null;
  const draw = () => {
    if (!el.isConnected) return; const W = host.clientWidth, H = host.clientHeight; if (!W) return; el.style.transform = ''; el.replaceChildren();
    const chips = list.map(o => { const b = row(o); el.append(b); return b; });
    const ps = spread(list.map((o, i) => { const c = at(i); return { x: c[0], y: c[1], w: chips[i].offsetWidth, h: chips[i].offsetHeight, pw: o.no.length > 2 ? 18 + o.no.length * 9 : 28 }; }));
    base = [ps[0].x0, ps[0].y0]; ps.forEach((p, i) => { const d = list[i].dot(); if (d) d.style.translate = `${p.x - p.x0}px ${p.y - p.y0}px`; });
    const made = new Map(), size = g => { const c = card(g); made.set(g, c); return [c.offsetWidth, c.offsetHeight]; };
    const r = place(ps, W, H, walls(W, H), size);
    chips.forEach((b, i) => { const k = r.one[i]; if (k) { b.style.left = k[0] + 'px'; b.style.top = k[1] + 'px'; } else b.remove(); });
    for (const [g, c] of made) { const k = r.cards.find(x => x.ids === g); if (k) { c.style.left = k.x + 'px'; c.style.top = k.y + 'px'; } else c.remove(); }
    el.classList.remove('wait');
  };
  return { draw, move() { if (base) { const c = at(0); el.style.transform = `translate(${c[0] - base[0]}px,${c[1] - base[1]}px)`; } }, wait() { el.classList.add('wait'); }, off(v) { el.classList.toggle('off', v); }, remove() { el.remove(); } };
}
