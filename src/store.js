// 화면과 서버 사이. 고친 내용은 화면에 먼저 보이고, 서버로는 바뀐 칸만 보낸다.
import * as B from 'BACK';
let docs = new Map(), key = null, cur = null, onFail = () => {};
const clean = o => JSON.parse(JSON.stringify(o));
const strip = ({ id, ...r }) => clean(r);
export const newId = () => 'i' + Date.now().toString(36) + [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, '0')).join('');
const today = () => { const d = window.TEST_NOW ? new Date(window.TEST_NOW) : new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// 서버에는 한 번에 500건까지 보낼 수 있다.
let ro = false, fresh = false;
const send = ops => { if (ro) return; later(250); for (let i = 0; i < ops.length; i += 400) B.commit(key, ops.slice(i, i + 400)).catch(e => onFail(e)); };
const put = l => { if (ro) return; l.forEach(x => docs.set(x.id, x)); send(l.map(x => ({ id: x.id, set: strip(x) }))); };
const drop = l => { if (ro) return () => {}; l.forEach(x => docs.delete(x.id)); send(l.map(x => ({ id: x.id }))); return () => put(l); };
const upd = (id, p) => {
  const x = docs.get(id); if (!x || ro) return; p = clean(p);
  for (const k in p) if (JSON.stringify(p[k]) === JSON.stringify(x[k])) delete p[k];
  if (Object.keys(p).length) { docs.set(id, { ...x, ...p }); send([{ id, upd: p }]); }
};
export const Store = {
  trips: () => [...docs.values()].filter(x => x.type === 'trip'),
  // 고른 여행이 없으면 진행 중이거나 가장 가까운 여행, 모두 끝났으면 가장 최근 여행을 연다.
  trip() {
    const l = Store.trips(), t = today(); if (docs.get(cur)?.type === 'trip') return docs.get(cur);
    return l.filter(x => x.end >= t).sort((a, b) => a.start < b.start ? -1 : 1)[0] || l.sort((a, b) => a.end < b.end ? 1 : -1)[0];
  },
  items: () => { const t = Store.trip()?.id; return [...docs.values()].filter(x => x.trip === t); },
  get: id => docs.get(id),
  pick(id) { cur = id; },
  addTrip(t, items) { const id = newId(); put([{ id, type: 'trip', at: Date.now(), ...t }, ...items.map(x => ({ ...x, id: newId(), trip: id }))]); cur = id; },
  updTrip: p => upd(Store.trip().id, p),
  delTrip() { const t = Store.trip(), u = drop([t, ...Store.items()]); cur = null; return () => { u(); cur = t.id; }; },
  add: o => put([{ id: newId(), at: Date.now(), trip: Store.trip().id, ...o }]), upd,
  itemsOf: t => [...docs.values()].filter(x => x.trip === t),
  // 여러 개를 한 번에 넣고, 되돌리는 함수를 돌려준다. 그사이 체크하거나 고친 것도 넣었던 것이면 함께 뺀다.
  addAll(l) { const n = l.map((x, i) => ({ at: Date.now() + i, trip: Store.trip().id, ...x, id: newId() })); put(n); return () => drop(n.map(x => docs.get(x.id)).filter(Boolean)); },
  del: id => docs.has(id) ? drop([docs.get(id)]) : () => {}
};
export const back = B;
export function connect(k, cb, err, fail, viewOnly) {
  key = k; onFail = fail; ro = !!viewOnly;
  return B.watch(k, (l, m) => { docs = new Map(l.map(x => [x.id, x])); fresh = !m.cached; if (!ro) { follow(); if (!timer) later(1500); } cb(m); }, err, ro ? 'shares' : 'spaces');
}

/* 여행별 공유: 공유한 여행은 준비물을 뺀 사본을 따로 두고, 가족 주소로는 그 사본만 읽는다.
   사본이 본래 내용과 다르면 두 사람 중 누구든 앱이 켜져 있을 때 맞춘다. */
const shared = new Map(); // 공유 코드 → { sk, docs(서버에서 받은 사본), fresh }
let timer = 0, hash = async c => c;
export const setHash = f => { hash = f; };
const later = ms => { if (ro || !Store.trips().some(t => t.share) && !shared.size) return; clearTimeout(timer); timer = setTimeout(() => { timer = 0; mirror(); }, ms); };
const flat = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);
const copyOf = c => { const t = Store.trips().find(x => x.share === c); if (!t) return []; const { share, baby, ...r } = t; return [r, ...Store.itemsOf(t.id).filter(x => x.type !== 'pack')]; };
const gap = (s, want) => { const w = new Map(want.map(x => [x.id, x])); return [...want.filter(x => !s.docs.has(x.id) || flat(s.docs.get(x.id)) !== flat(clean(x))).map(x => ({ id: x.id, set: strip(x) })), ...[...s.docs.keys()].filter(i => !w.has(i)).map(id => ({ id }))]; };
async function follow() {
  for (const { share: c } of Store.trips()) if (c && !shared.has(c)) {
    const s = { sk: null, docs: new Map(), fresh: false }; shared.set(c, s); s.sk = await hash(c);
    B.watch(s.sk, (l, m) => { s.docs = new Map(l.map(x => [x.id, x])); s.fresh = !m.cached; if (!timer) later(1500); }, e => { console.error(e); s.fresh = false; }, 'shares');
  }
}
async function mirror() {
  if (!fresh) return;
  for (const [c, s] of shared) { if (!s.fresh || !s.sk) continue; const ops = gap(s, copyOf(c)); for (let i = 0; i < ops.length; i += 400) await B.publish(key, s.sk, ops.slice(i, i + 400)).catch(e => console.error(e)); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden && timer) { clearTimeout(timer); timer = 0; mirror(); } });
export const Share = {
  // 끄거나 여행을 지우려면 사본까지 지워야 하므로 서버와 이어져 있어야 한다.
  ready: c => fresh && navigator.onLine && (!c || !!shared.get(c)?.fresh),
  async on(c) {
    const t = Store.trip(), sk = await hash(c), { share, baby, ...r } = t, l = [r, ...Store.items().filter(x => x.type !== 'pack')].map(x => ({ id: x.id, set: strip(x) }));
    for (let i = 400; i < l.length; i += 400) await B.publish(key, sk, l.slice(i, i + 400));
    await B.publish(key, sk, l.slice(0, 400), [{ id: t.id, upd: { share: c } }]);
    if (docs.has(t.id)) docs.set(t.id, { ...docs.get(t.id), share: c }); follow();
  },
  async off() {
    const t = Store.trip(), s = shared.get(t.share), ops = [...s.docs.keys()].map(id => ({ id }));
    for (let i = 400; i < ops.length; i += 400) await B.publish(key, s.sk, ops.slice(i, i + 400));
    await B.publish(key, s.sk, ops.slice(0, 400), [{ id: t.id, upd: { share: '' } }]);
    if (docs.has(t.id)) docs.set(t.id, { ...docs.get(t.id), share: '' });
  }
};
