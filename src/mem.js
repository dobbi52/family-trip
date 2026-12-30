// 시험용 저장소: 같은 브라우저의 두 탭이 이어지는 것처럼 흉내 낸다. 배포 파일에는 들어가지 않는다.
const rd = () => JSON.parse(localStorage.getItem('MEM') || '{"spaces":{}}'), wr = d => { localStorage.setItem('MEM', JSON.stringify(d)); };
const ls = [];
export const init = () => {};
export const claimed = async () => !!rd().claimed;
export async function create(k) { const d = rd(); d.claimed = 1; d.spaces[k] = {}; wr(d); }
export const exists = async k => !!rd().spaces[k];
export function watch(k, cb, err, root) { if (root === 'shares') { const go = () => cb(Object.entries(rd().shares?.[k] || {}).map(([id, x]) => ({ ...x, id })), {}); ls.push(go); addEventListener('storage', e => e.key === 'MEM' && go()); setTimeout(go, 30); return () => {}; } const go = () => { const s = rd().spaces[k]; s ? cb(Object.entries(s).map(([id, x]) => ({ ...x, id })), {}) : err({ code: 'permission-denied' }); }; ls.push(go); addEventListener('storage', e => e.key === 'MEM' && go()); setTimeout(go, 30); return () => {}; }
export async function commit(k, ops) { const d = rd(), s = d.spaces[k]; for (const o of ops) { if (o.set) s[o.id] = o.set; else if (o.upd) { if (!s[o.id]) throw { code: 'not-found' }; Object.assign(s[o.id], o.upd); } else delete s[o.id]; } wr(d); setTimeout(() => ls.forEach(f => f()), 5); }
export async function publish(k, sk, ops, main = []) { if (window.NOSHARE) throw { code: 'permission-denied' }; const d = rd(); if (!d.spaces[k]) throw { code: 'permission-denied' }; const s = (d.shares ||= {})[sk] ||= {}; for (const o of ops) o.set ? s[o.id] = o.set : delete s[o.id]; for (const o of main) Object.assign(d.spaces[k][o.id], o.upd); wr(d); window.PUBS = (window.PUBS || 0) + 1; setTimeout(() => ls.forEach(f => f()), 5); }
