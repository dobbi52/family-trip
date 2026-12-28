// 지도 번호 옆에 이름을 붙인다. 겹치면 가까운 빈자리로 옮기고 가는 선으로 잇는다. 자리가 없으면 그 배율에서는 숨긴다.
const hit = (a, b, m = 2) => a[0] < b[2] + m && a[2] > b[0] - m && a[1] < b[3] + m && a[3] > b[1] - m;
const box = (x, y, w, h) => [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
const cross = (x1, y1, x2, y2, r) => { for (let i = 1; i < 12; i++) { const x = x1 + (x2 - x1) * i / 12, y = y1 + (y2 - y1) * i / 12; if (x > r[0] && x < r[2] && y > r[1] && y < r[3]) return true; } return false; };
const side = (a, b, c, d, x, y) => (c - a) * (y - b) - (d - b) * (x - a);
const cut = (a, b, c, d, e, f, g, h) => side(a, b, c, d, e, f) * side(a, b, c, d, g, h) < 0 && side(e, f, g, h, a, b) * side(e, f, g, h, c, d) < 0;
export function place(pins, W, H, walls) {
  const R = 15, dots = pins.map(p => box(p.x, p.y, Math.max(R * 2, p.pw), R * 2)), put = [], out = pins.map(() => null);
  const crowd = pins.map((p, i) => pins.filter((q, j) => j !== i && Math.hypot(p.x - q.x, p.y - q.y) < 34).length);
  const order = pins.map((_, i) => i).filter(i => pins[i].x > 0 && pins[i].y > 0 && pins[i].x < W && pins[i].y < H).sort((a, b) => crowd[a] - crowd[b] || a - b);
  for (const i of order) {
    const p = pins[i]; let best = null;
    const test = (x, y, w, far) => {
      const b = box(x, y, w, p.h); if (b[0] < 4 || b[1] < 4 || b[2] > W - 4 || b[3] > H - 4) return;
      if (walls.some(r => hit(b, r)) || dots.some(r => hit(b, r, 0)) || put.some(r => hit(b, r))) return;
      const v = Math.hypot(x - p.x, y - p.y) + far * 20 + (far ? put.filter(r => cross(p.x, p.y, x, y, r)).length * 60 + out.filter((o, j) => o?.far && cut(p.x, p.y, x, y, pins[j].x, pins[j].y, o.x, o.y)).length * 70 : 0); if (!best || v < best.v) best = { x, y, w, v, far };
    };
    const g = dots[i][2] - p.x + 3;
    if (!crowd[i]) for (const [x, y] of [[p.x + g + p.w / 2, p.y], [p.x - g - p.w / 2, p.y], [p.x, p.y + R + 3 + p.h / 2], [p.x, p.y - R - 3 - p.h / 2]]) if (!best) test(x, y, p.w, 0);
    if (!best) for (let d = 30; d <= 190; d += 16) { for (let a = 0; a < 24; a++) { const t = a * Math.PI / 12; test(p.x + Math.cos(t) * (d + p.wn / 2), p.y + Math.sin(t) * d, p.wn, 1); } if (best && best.v < d) break; }
    if (best) { put.push(box(best.x, best.y, best.w, p.h)); out[i] = best; }
  }
  return out;
}
// host: 지도 위에 얹을 칸, list: [{no, name, on}], at(i): 화면에서의 위치
export function layer(host, list, at, walls) {
  const el = document.createElement('div'); el.className = 'labs'; host.append(el);
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); el.append(svg);
  const chips = list.map(o => { const b = document.createElement('button'); b.type = 'button'; b.className = 'lab'; b.tabIndex = -1; const n = document.createElement('b'), s = document.createElement('span'); n.textContent = o.no; s.textContent = o.name; b.append(n, s); b.onclick = e => { e.stopPropagation(); o.on(); }; el.append(b); return b; });
  let base = null;
  const draw = () => {
    if (!el.isConnected) return; const W = host.clientWidth, H = host.clientHeight; if (!W) return; el.style.transform = ''; svg.replaceChildren(); svg.setAttribute('width', W); svg.setAttribute('height', H);
    const ps = list.map((o, i) => { const c = at(i), b = chips[i]; b.hidden = false; b.classList.add('n'); const wn = b.offsetWidth; b.classList.remove('n'); return { x: c[0], y: c[1], w: b.offsetWidth, wn, h: b.offsetHeight, pw: 18 + o.no.length * 9 }; });
    base = [ps[0].x, ps[0].y];
    place(ps, W, H, walls(W, H)).forEach((r, i) => {
      const b = chips[i]; b.hidden = !r; if (!r) return; b.classList.toggle('n', !!r.far); b.style.left = r.x - r.w / 2 + 'px'; b.style.top = r.y - ps[i].h / 2 + 'px';
      if (r.far) { const l = document.createElementNS(NS, 'line'); for (const [k, v] of [['x1', ps[i].x], ['y1', ps[i].y], ['x2', r.x], ['y2', r.y]]) l.setAttribute(k, v); svg.append(l); }
    });
    el.classList.remove('wait');
  };
  return { draw, move() { if (base) { const c = at(0); el.style.transform = `translate(${c[0] - base[0]}px,${c[1] - base[1]}px)`; } }, wait() { el.classList.add('wait'); }, off(v) { el.classList.toggle('off', v); }, remove() { el.remove(); } };
}
