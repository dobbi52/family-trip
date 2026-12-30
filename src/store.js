// 화면과 서버 사이. 고친 내용은 화면에 먼저 보이고, 서버로는 바뀐 칸만 보낸다.
import * as B from 'BACK';
let docs = new Map(), key = null, cur = null, onFail = () => {};
const clean = o => JSON.parse(JSON.stringify(o));
const strip = ({ id, ...r }) => clean(r);
export const newId = () => 'i' + Date.now().toString(36) + [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, '0')).join('');
const today = () => { const d = window.TEST_NOW ? new Date(window.TEST_NOW) : new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// 서버에는 한 번에 500건까지 보낼 수 있다.
const send = ops => { for (let i = 0; i < ops.length; i += 400) B.commit(key, ops.slice(i, i + 400)).catch(e => onFail(e)); };
const put = l => { l.forEach(x => docs.set(x.id, x)); send(l.map(x => ({ id: x.id, set: strip(x) }))); };
const drop = l => { l.forEach(x => docs.delete(x.id)); send(l.map(x => ({ id: x.id }))); return () => put(l); };
const upd = (id, p) => {
  const x = docs.get(id); if (!x) return; p = clean(p);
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
export function connect(k, cb, err, fail) { key = k; onFail = fail; return B.watch(k, (l, m) => { docs = new Map(l.map(x => [x.id, x])); cb(m); }, err); }
