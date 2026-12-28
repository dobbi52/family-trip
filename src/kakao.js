// 카카오맵: 일정 이름으로 장소를 찾아 지도에 표시한다.
// 카카오에서 받은 좌표는 저장하지 않고, 앱을 열 때마다 이름으로 다시 찾는다. 저장하는 위치는 사람이 지도에 직접 찍은 것뿐이다.
export let K = null, bad = false;
let wait = null;
export const load = () => wait ||= new Promise(ok => {
  const s = document.createElement('script'), end = v => { clearTimeout(t); K = v; bad = !v; ok(!!v); }, t = setTimeout(() => end(null), 12000);
  s.src = 'https://dapi.kakao.com/v2/maps/sdk.js?libraries=services&autoload=false&appkey=' + window.KAKAO_KEY;
  s.onload = () => { try { window.kakao.maps.load(() => end(window.kakao.maps)); } catch { end(null); } }; s.onerror = () => end(null); document.head.append(s);
});
export const retry = () => { if (bad) { bad = false; wait = null; } };
const flat = s => s.replace(/[\s()·,.\-&]/g, '').toLowerCase();
const inOrder = (q, n) => { let i = 0; for (const c of n) if (c === q[i]) i++; return i === q.length; };
// 찾은 이름이 적은 이름과 얼마나 맞는지. 0이면 다른 곳으로 보고 버린다.
const score = (q, n) => n === q ? 4 : n === q + '본점' ? 3.5 : q.length < 3 ? 0 : n.startsWith(q) ? 3 : n.includes(q) ? 2.5 : inOrder(q, n) ? 2 : 0;
const PLAIN = new Set('출발 도착 이동 귀가 집 집으로 아침 점심 저녁 식사 밥 간식 야식 브런치 맛집 식당 카페 커피 디저트 구경 산책 휴식 낮잠 쇼핑 관광 관람 체험 방문 자유시간 시장 마트 숙소 체크인 체크아웃 호텔 가기 먹기 놀기 들르기 근처 주변 에서 및 후'.split(' '));
// 일정 제목에서 장소 이름으로 볼 만한 것들. 괄호 안을 먼저 본다.
export function names(title, skip) {
  const l = [], put = s => { s = s.trim().replace(/\s+/g, ' '); const rest = s.split(' ').filter(w => w && !PLAIN.has(w) && !skip.includes(w)); if (rest.length && flat(s).length > 1) for (const x of [s, s.split(' ').filter(w => !PLAIN.has(w)).join(' ')]) if (!l.includes(x)) l.push(x); };
  for (const m of title.matchAll(/[(（]([^)）]+)[)）]/g)) put(m[1]); put(title.replace(/[(（][^)）]*[)）]/g, ' ')); return l;
}
const ask = (q, o) => new Promise((ok, no) => new K.services.Places().keywordSearch(q, (d, s) => s === K.services.Status.OK ? ok(d) : s === K.services.Status.ZERO_RESULT ? ok([]) : no(s), o));
const addr = q => new Promise(ok => new K.services.Geocoder().addressSearch(q, (d, s) => ok(s === K.services.Status.OK && d[0] ? { p: [Number(d[0].y), Number(d[0].x)], n: q } : null)));
export async function find(q, city, at) {
  if (/[가-힣]\s*\d/.test(q)) { const a = await addr(q); if (a) return a; }
  const qs = [flat(q)]; if (city && qs[0].startsWith(city) && qs[0].length > city.length + 1) qs.push(qs[0].slice(city.length));
  const tries = [...(at ? [[q, { location: new K.LatLng(at[0], at[1]), radius: 20000 }]] : []), [q.includes(city) ? q : city + ' ' + q, {}]];
  for (const [t, o] of tries) {
    let best = null, top = 0;
    for (const d of await ask(t, o)) { const n = flat(d.place_name), v = Math.max(score(qs[0], n), qs[1] ? score(qs[1], n) - .2 : 0); if (v > top) { top = v; best = d; } }
    if (best) return { p: [Number(best.y), Number(best.x)], n: best.place_name, id: best.id };
  }
  return null;
}
export const LL = p => new K.LatLng(p[0], p[1]);
export const pin = (map, p, html, cls, z) => { const e = document.createElement(cls.includes('tap') ? 'button' : 'div'); e.className = 'kp ' + cls; e.innerHTML = html; const o = new K.CustomOverlay({ map, position: LL(p), content: e, xAnchor: .5, yAnchor: .5, zIndex: z || 3, clickable: true }); return { e, o }; };
// 지도에 붙일 짧은 이름: '점심(김화칼국수)'처럼 앞이 흔한 말뿐이면 괄호 안을 쓴다.
export const brief = t => { const m = t.match(/^\s*(.*?)\s*[(（]([^)）]+)[)）]\s*$/); return m && m[1].split(/\s+/).every(w => PLAIN.has(w)) && !m[1].includes(' ') ? m[2].trim() : t; };
