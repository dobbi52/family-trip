import { Store, Share, back, connect, setHash } from './store.js';
import L from 'leaflet';
import * as KM from './kakao.js';
import { layer } from './labels.js';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const ls = { get(k) { try { return localStorage.getItem('ft_' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('ft_' + k, v); } catch {} } };
let tab = 'home', day = null, tag = 'all', pkOf = 'baby', wxTry = {}, fx = null, fxTry = 0, meta = {}, code = null, RO = false; // RO: 가족에게 준 공유 주소로 열어 보기만 하는 화면
const SHARE_ON = !!window.SHARE_ON; // 여행별 공유 단추. 서버 규칙(firestore.rules)을 올린 뒤 config.js에서 켠다.
let wx = {}; try { wx = JSON.parse(ls.get('wx')) || {}; } catch {}
const T = () => Store.trip(), of = t => Store.items().filter(x => x.type === t).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)), byId = i => Store.get(i);

/* 날짜 */
const p2 = n => String(n).padStart(2, '0');
const now = () => { const d = window.TEST_NOW ? new Date(window.TEST_NOW) : new Date(); return { d: `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, t: p2(d.getHours()) + ':' + p2(d.getMinutes()) }; };
const addDay = (d, n) => new Date(Date.parse(d + 'T00:00Z') + n * 864e5).toISOString().slice(0, 10);
const diff = (a, b) => Math.round((Date.parse(a + 'T00:00Z') - Date.parse(b + 'T00:00Z')) / 864e5);
const dl = d => { const x = new Date(d + 'T00:00Z'); return { m: x.getUTCMonth() + 1, d: x.getUTCDate(), w: '일월화수목금토'[x.getUTCDay()] }; };
const md = d => { const x = dl(d); return `${x.m}월 ${x.d}일(${x.w})`; };
const range = t => md(t.start) + (t.end === t.start ? '' : ' – ' + (dl(t.end).m === dl(t.start).m ? `${dl(t.end).d}일(${dl(t.end).w})` : md(t.end)));
const len = () => diff(T().end, T().start) + 1;

const PEOPLE = [['용수', '용수'], ['다은', '다은']];
const BY = [['car', '자동차'], ['train', '기차'], ['plane', '비행기']];
const EK = [['see', '구경'], ['meal', '식사'], ['nap', '낮잠·휴식'], ['go', '이동']];
const PK = ['맛집', '카페', '볼거리', '놀이'], TAGS = [['baby', '아기와 가기 좋음'], ['in', '실내']];
const CATS = ['식비', '숙소', '주유·통행료', '입장료', '쇼핑', '기타'];
const CUR = { JPY: ['엔', 100], USD: ['달러', 1], EUR: ['유로', 1], TWD: ['대만 달러', 1], THB: ['바트', 1], VND: ['동', 100] };
const pairs = a => a.map(x => [x, x]);
const num = n => Math.round(n).toLocaleString('ko-KR');
// 국내는 카카오맵, 해외는 구글 지도
const mapUrl = q => T().abroad ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q) : 'https://map.kakao.com/link/search/' + encodeURIComponent(q);
const mapA = (q, cls, t = '지도') => `<a ${cls ? `class="${cls}"` : ''} target="_blank" rel="noopener" href="${esc(mapUrl(q))}">${t}</a>`;
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '';

let toastT;
function toast(m, act) {
  const t = $('#toast'), off = () => t.classList.remove('on'); t.textContent = m; clearTimeout(toastT);
  if (act) { const b = document.createElement('button'); b.textContent = act[0]; b.onclick = () => { off(); act[1](); render(); }; t.append(b); }
  t.classList.add('on'); toastT = setTimeout(off, act ? 8000 : 2600);
}
const del = i => { const undo = Store.del(i); render(); toast('지웠습니다.', ['되돌리기', undo]); };
const fail = e => { console.error(e); toast('저장하지 못했습니다. 잠시 뒤 다시 해주세요.'); };

/* 날씨: 여행지 이름으로 위치를 찾아 16일 예보를 받는다. 6시간마다 새로 받고, 실패하면 10분 뒤 다시 해본다. */
const WX = c => c < 2 ? '맑음' : c === 2 ? '구름' : c === 3 ? '흐림' : c < 50 ? '안개' : c < 60 ? '이슬비' : c < 70 ? '비' : c < 80 ? '눈' : c < 83 ? '소나기' : c < 90 ? '눈' : '번개';
const PLACE = { 서울: [37.57, 126.98], 인천: [37.46, 126.71], 수원: [37.26, 127.03], 용인: [37.24, 127.18], 가평: [37.83, 127.51], 춘천: [37.88, 127.73], 강릉: [37.75, 128.88], 속초: [38.21, 128.59], 평창: [37.37, 128.39], 대전: [36.35, 127.38], 세종: [36.48, 127.29], 청주: [36.64, 127.49], 단양: [36.98, 128.37], 공주: [36.45, 127.12], 부여: [36.28, 126.91], 태안: [36.75, 126.3], 보령: [36.33, 126.61], 전주: [35.82, 127.15], 군산: [35.97, 126.74], 남원: [35.42, 127.39], 광주: [35.16, 126.85], 담양: [35.32, 126.99], 목포: [34.81, 126.39], 여수: [34.76, 127.66], 순천: [34.95, 127.49], 대구: [35.87, 128.6], 경주: [35.86, 129.22], 포항: [36.02, 129.34], 안동: [36.57, 128.73], 울산: [35.54, 129.31], 부산: [35.18, 129.08], 창원: [35.23, 128.68], 진주: [35.18, 128.11], 통영: [34.85, 128.43], 거제: [34.88, 128.62], 남해: [34.84, 127.89], 하동: [35.07, 127.75], 제주: [33.5, 126.53], 서귀포: [33.25, 126.56] };
const getJ = async u => { const r = await fetch(u); if (!r.ok) throw r.status; return r.json(); };
async function syncWx() {
  const t = T(), k = t.name; if (diff(t.start, now().d) > 15 || now().d > t.end || Date.now() - (wx[k]?.t || 0) < 216e5 || Date.now() - (wxTry[k] || 0) < 6e5) return; wxTry[k] = Date.now();
  try {
    const p = !t.abroad && Object.keys(PLACE).find(n => k.includes(n));
    let at = PLACE[p]; if (!at) { const g = (await getJ('https://geocoding-api.open-meteo.com/v1/search?count=1&language=ko&name=' + encodeURIComponent(k))).results?.[0]; if (!g) return; at = [g.latitude, g.longitude]; }
    const d = (await getJ(`https://api.open-meteo.com/v1/forecast?latitude=${at[0]}&longitude=${at[1]}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=16`)).daily, o = {};
    d.time.forEach((x, i) => { if (d.weather_code[i] !== null) o[x] = [d.weather_code[i], Math.round(d.temperature_2m_max[i]), Math.round(d.temperature_2m_min[i]), d.precipitation_probability_max[i]]; });
    wx = { ...wx, [k]: { t: Date.now(), d: o } }; ls.set('wx', JSON.stringify(wx)); render();
  } catch (e) { console.error(e); }
}
const wxAt = i => wx[T().name]?.d?.[addDay(T().start, i)];
async function syncFx() {
  if (fx || !T().abroad || Date.now() - fxTry < 6e5) return; fxTry = Date.now();
  try { const r = (await getJ('https://open.er-api.com/v6/latest/KRW')).rates, o = {}; for (const c in CUR) if (r[c]) o[c] = CUR[c][1] / r[c]; fx = o; render(); } catch (e) { console.error(e); }
}
const rateOf = () => T().rate || fx?.[T().money] || 0;
const won = e => e.cur && e.cur !== 'KRW' ? e.amount * (e.rate || rateOf()) / CUR[e.cur][1] : e.amount;
const rawAmt = e => num(e.amount) + (e.cur && e.cur !== 'KRW' ? CUR[e.cur][0] : '원');

/* 화면 */
const CAR = '<svg viewBox="0 0 52 28" aria-hidden="true"><path d="M3 21v-6q0-3 3-4l6-1 6-6q2-2 5-2h10q3 0 5 2l6 6 3 1q3 1 3 4v6z" fill="#FFC629"/><path d="M17 10l5-5h5v5zM30 5h4l5 5h-9z" fill="#12372A"/><circle cx="14" cy="22" r="5" fill="#14201B"/><circle cx="39" cy="22" r="5" fill="#14201B"/><circle cx="14" cy="22" r="2" fill="#fff"/><circle cx="39" cy="22" r="2" fill="#fff"/></svg>';
const TRAIN = '<svg viewBox="0 0 52 28" aria-hidden="true"><path d="M2 24V8q0-3 3-3h30q9 0 14 12 2 7-3 7z" fill="#FFC629"/><path d="M7 10h6v6H7zM17 10h6v6h-6zM27 10h6v6h-6zM37 10q4 1 6 6h-6z" fill="#12372A"/></svg>';
const PLANE = '<svg viewBox="0 0 52 28" aria-hidden="true"><path d="M3 6l5 0 6 7h13L18 1h6l14 12h7q5 0 5 3t-5 3H38L26 27h-6l6-8H11z" fill="#FFC629"/></svg>';
const ARROW = '<svg viewBox="0 0 30 38" aria-hidden="true" class="ar"><path d="M15 2L28 17H19V36H11V17H2z" fill="#fff"/></svg>';
// 날씨 그림: 해, 구름, 안개, 비, 눈, 번개
const CLOUD = '<path d="M7 16a4 4 0 0 1 0-8 5.5 5.5 0 0 1 10.500-1A4.500 4.500 0 0 1 17.500 16z" fill="#fff"/>', drop = (c, w) => `<path d="M8 18.500v3M12 18.500v3M16 18.500v3" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
const wxIcon = c => `<svg viewBox="0 0 24 24" aria-hidden="true">${c < 2 ? '<circle cx="12" cy="12" r="5" fill="#FFC629"/><path d="M12 1.500v2.600M12 19.900v2.600M1.500 12h2.600M19.900 12h2.600M4.600 4.600l1.800 1.800M17.600 17.600l1.800 1.800M4.600 19.400l1.800-1.800M17.600 6.400l1.800-1.800" stroke="#FFC629" stroke-width="2.400" stroke-linecap="round"/>' : c === 2 ? '<circle cx="16" cy="7" r="5" fill="#FFC629"/>' + CLOUD : c === 3 ? CLOUD : c < 50 ? '<path d="M3 7h18M5 12h14M3 17h18" stroke="#fff" stroke-width="2.600" stroke-linecap="round"/>' : WX(c) === '눈' ? CLOUD + '<g fill="#fff"><circle cx="8" cy="20" r="1.500"/><circle cx="12.500" cy="21.500" r="1.500"/><circle cx="17" cy="20" r="1.500"/></g>' : WX(c) === '번개' ? CLOUD + '<path d="M13 14l-4 5h3l-1 4 4-5.500h-3z" fill="#FFC629"/>' : CLOUD + drop('#8FD3FF', 2)}</svg>`;
const head = (t, a, l) => `<header class="hd"><h1>${t}</h1>${a ? `<button class="pri" data-a="${a}">${l}</button>` : ''}</header>`;
const sorted = l => l.sort((x, y) => x.day - y.day || ((x.time || '99') < (y.time || '99') ? -1 : 1));
// 준비물 갈래. 아기 이름은 공개되는 코드에 적지 않고 여행 정보(아기 이름 칸)에서 가져온다.
const babyName = () => T()?.baby || Store.trips().find(t => t.baby)?.baby || '';
// 다른 여행의 준비물 가운데 새로 넣을 것. '이번만'으로 적은 것과 같은 탭에 이미 있는 것은 뺀다.
const pkKey = x => x.group + '|' + String(x.text).replace(/\s/g, '').toLowerCase();
const pkFrom = id => { const s = new Set(of('pack').map(pkKey)); return Store.itemsOf(id).filter(x => x.type === 'pack' && x.keep && !s.has(pkKey(x)) && s.add(pkKey(x))).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)); };
const packTabs = () => [['baby', babyName() || '아기'], ['all', '함께 쓸 것'], ['다은', '다은이'], ['용수', '용수']];
const who = w => w || '담당 미정';
const ck = x => `<div class="ck" data-k="${x.id}"><label><input type="checkbox" data-c="${x.id}" ${x.done ? 'checked' : ''}><span>${esc(x.text)}</span></label><button class="who" data-a="pkEdit" data-id="${x.id}" aria-label="${esc(x.text)} 고치기">${x.group === 'baby' || x.group === 'all' ? esc(who(x.who)) : '고치기'}</button></div>`;
const evRow = (e, past, n) => `<div class="tr${past ? ' past' : ''}" data-k="${e.id}"><button class="tb" data-a="evEdit" data-id="${e.id}"><span class="tm">${esc(e.time || '미정')}</span><i class="st ${esc(e.kind || '')}${n ? ' no' : ''}">${n || ''}</i><span class="tt">${esc(e.title)}${e.memo ? `<small>${esc(e.memo)}</small>` : ''}</span></button>${e.map && !e.hide ? mapA(e.map) : ''}</div>`;
const stay = (h, home) => `<div class="card ho" data-k="${h.id}"><div class="sb"><h2>${esc(h.name)}</h2><button class="txt" data-a="stEdit" data-id="${h.id}">고치기</button></div>${h.addr ? `<p>${esc(h.addr)}</p>` : ''}<div class="sb s14"><span><b>${esc(h.in || '미정')}</b> 체크인</span><span><b>${esc(h.out || '미정')}</b> 체크아웃</span></div>${h.tel ? `<p>전화 <a href="tel:${esc(h.tel.replace(/[^\d+]/g, ''))}">${esc(h.tel)}</a></p>` : ''}${h.memo ? `<p>${esc(h.memo)}</p>` : ''}${home ? '' : `<div class="two">${h.addr ? `<button data-a="stCopy" data-id="${h.id}">주소 복사</button>` : ''}${mapA(h.addr || h.name, '', '지도 열기')}</div>`}</div>`;
const stays = home => of('stay').map(h => stay(h, home)).join('') + (home && of('stay').length ? '' : `<button class="add" data-a="stAdd">${of('stay').length ? '숙소 더 추가' : '숙소 추가'}</button>`);

// 가는 사람: 쉼표로 나누고, 쉼표가 없으면 띄어쓰기로 나눈다.
const names = t => { const w = (t.with || '').trim(); return w.split(/[,，、·\/]/.test(w) ? /[,，、·\/]/ : /\s+/).map(x => x.trim()).filter(Boolean); };
function vHome() {
  const t = T(), n = now(), cd = diff(n.d, t.start), dur = cd >= 0 && cd < len();
  const next = sorted(of('event')).find(e => !dur || e.day > cd || (e.day === cd && (!e.time || e.time >= n.t)));
  const wi = dur ? cd : 0, wd = addDay(t.start, wi), f = cd < len() && wxAt(wi);
  return `<header class="hd"><div><button class="tname" data-a="trips" aria-label="${esc(t.name)} 여행, 다른 여행 보기">${esc(t.name)} 여행</button><div class="sub">${range(t)}${t.people || names(t).length ? `, ${esc(t.people || names(t).length)}명` : ''}</div>${names(t).length ? `<div class="wh" role="group" aria-label="가는 사람">${names(t).map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}</div><div class="dd">${cd < 0 ? 'D-' + -cd : dur ? cd + 1 + '일째' : ''}</div></header>
  <section class="sign"><div class="in"><div class="sb"><div class="to">${{ train: TRAIN, plane: PLANE }[t.by] || ARROW}<div><b>${esc(t.name)}</b><span>${esc(t.from || '집')}에서 출발</span></div></div>${f ? `<div class="wt"><b>${wxIcon(f[0])}${WX(f[0])}</b><span>${f[2]}~${f[1]}도</span>${f[3] > 30 ? `<span>비나 눈 ${f[3]}%</span>` : ''}</div>` : ''}</div>
  <div class="nxt">${cd >= len() ? '<span>즐거운 여행이었습니다. 기록은 그대로 남아 있습니다.</span>' : next ? `<i>${dur ? '다음 일정' : '첫 일정'}</i><span>${dur && next.day === cd ? '' : `${dl(addDay(t.start, next.day)).d}일 `}${esc(next.time || '')} <b>${esc(next.title)}</b></span>${next.map ? mapA(next.map) : ''}` : `<span>${dur ? '남은 일정이 없습니다.' : '아직 일정이 없습니다.'}</span><button data-a="evAdd">일정 추가</button>`}</div></div></section>
  <section><div class="sb h2r"><h2>${dur ? '오늘 일정' : '첫날 일정'} <span class="sub">${md(wd)}</span></h2><button class="txt" data-a="toDay" data-id="${wi}">모두 보기</button></div><div class="tl">${sorted(of('event').filter(e => e.day === wi)).map(e => evRow(e, dur && e.time && e.time < n.t && e !== next)).join('') || `<p class="emp">${RO ? '아직 일정이 없습니다.' : '아직 비어 있습니다. 모두 보기를 눌러 넣어주세요.'}</p>`}</div></section>
  <section><div class="sb h2r"><h2>숙소</h2></div>${stays(1)}</section>`;
}
function vPlan() {
  const t = T(), cd = diff(now().d, t.start); if (day === null || day >= len()) day = cd >= 0 && cd < len() ? cd : 0;
  const at = wxAt, f = at(day), evs = sorted(of('event').filter(e => e.day === day)), onMap = evs.filter(e => !e.hide), stops = stopsOf(onMap), busyK = useK() && onMap.length && (!KM.K || asking > 0), off = busyK || RO ? [] : onMap.filter(e => !spot(e));
  if (useK() && onMap.length && !KM.K) KM.load().then(() => render());
  return head('일정', 'evAdd', '일정 추가') + `<section><div class="days" role="group" aria-label="날짜">${Array.from({ length: len() }, (_, i) => { const d = dl(addDay(t.start, i)); return `<button data-a="day" data-id="${i}" aria-pressed="${i === day}"><b>${d.d}</b>${d.w}${at(i) ? `<small>${WX(at(i)[0])}</small>` : ''}</button>`; }).join('')}</div>${f ? `<p class="wx">${WX(f[0])}, ${f[2]}~${f[1]}도 <a target="_blank" rel="noopener" href="https://open-meteo.com/">Open-Meteo</a></p>` : ''}
  <div class="tl">${evs.map(e => evRow(e, 0, stops.findIndex(s => s.id === e.id) + 1)).join('') || `<p class="emp">${RO ? '이 날은 아직 일정이 없습니다.' : '이 날은 비어 있습니다. 직접 추가하거나 가고 싶은 곳에서 골라 넣으세요.'}</p>`}</div></section>
  ${onMap.length && !(RO && !stops.length && !busyK) ? `<section><h2>동선</h2>${stops.length && !busyK ? `<div id="mp" class="mp" data-p="${esc(JSON.stringify([!!useK(), stops]))}"><button class="mpb" data-a="mapBig">크게 보기</button></div>` : ''}${busyK ? '<p class="note mpw" role="status">지도에서 장소를 찾는 중입니다.</p>' : ''}${off.length ? `<p class="note">${useK() ? '장소를 찾지 못한 일정입니다. 누르면 이름을 고치거나, 지도에서 뺄 수 있습니다.' : (stops.length ? '지도에 없는 일정입니다. ' : '') + '누르면 지도에 위치를 찍을 수 있습니다.'}</p><div class="offs">${off.map(e => `<button data-a="evEdit" data-id="${e.id}">${esc(e.title)}</button>`).join('')}</div>` : ''}</section>` : ''}
  <button class="yel" data-a="share">단톡방에 보낼 일정 복사</button>`;
}
function vPlaces() {
  const l = of('place').filter(p => tag === 'all' || (p.tags || []).includes(tag) || p.kind === tag), ev = p => sorted(of('event').filter(e => e.place === p.id))[0];
  const row = p => { const e = ev(p), d = e && dl(addDay(T().start, e.day)), u = safeUrl(p.url);
    return `<div class="plw" data-k="${p.id}"><div class="plr"><button class="pn" data-a="${e ? 'evEdit' : 'plPut'}" data-id="${e ? e.id : p.id}"><i class="${e ? 'on' : 'plus'}"></i><span><b>${esc(p.name)}</b><small>${e ? `${d.d}일(${d.w}) ${esc(e.time || '')}` : esc(p.kind || '')}</small></span></button>${u ? `<a target="_blank" rel="noopener" href="${esc(u)}">링크</a>` : ''}${mapA(p.name + (T().abroad ? ' ' + T().name : ''))}<button class="who" data-a="plEdit" data-id="${p.id}" aria-label="${esc(p.name)} 고치기">고치기</button></div>${p.memo || p.tags?.length ? `<div class="pd"><div>${TAGS.filter(x => p.tags?.includes(x[0])).map(x => `<span class="tg">${x[1]}</span>`).join('')}</div>${p.memo ? `<div class="s14">${esc(p.memo)}</div>` : ''}</div>` : ''}</div>`; };
  const a = l.filter(p => !ev(p)), b = l.filter(ev);
  return head('가고 싶은 곳', 'plAdd', '장소 추가') + `<div class="chips kd" role="group" aria-label="골라 보기">${[['all', '전체'], ...TAGS, ...pairs(PK)].map(([k, t]) => `<button data-a="tag" data-id="${k}" aria-pressed="${k === tag}">${t}</button>`).join('')}</div>`
    + `<section><h2>아직 안 정한 곳</h2><div class="card">${a.map(row).join('') || '<p class="emp">없습니다.</p>'}</div>${a.length && !RO ? '<p class="note">장소를 누르면 일정에 넣을 수 있습니다.</p>' : ''}</section>${b.length ? `<section><h2>일정에 넣은 곳</h2><div class="card">${b.map(row).join('')}</div></section>` : ''}`;
}
function vPack() {
  const p = of('pack'), d = p.filter(x => x.done).length, l = p.filter(x => x.group === pkOf).sort((a, b) => !!a.done - !!b.done || (a.done ? (a.doneAt || 0) - (b.doneAt || 0) : 0));
  return head('준비물', 'pkAdd', '준비물 추가') + `<div class="pkt" role="group" aria-label="누구 것">${packTabs().map(([k, t]) => { const a = p.filter(x => x.group === k), n = a.filter(x => x.done).length; return `<button data-a="pkTab" data-id="${k}" aria-pressed="${k === pkOf}"><b>${esc(t)}</b><small>${a.length ? n === a.length ? '다 챙김' : `${n}/${a.length}` : '없음'}</small></button>`; }).join('')}</div><div class="sb"><span class="sub">모두 ${p.length}개 중 ${d}개 챙김</span></div><section><div class="card">${l.map(ck).join('') || '<p class="emp">아직 없습니다. 위의 준비물 추가를 눌러 적어두세요.</p>'}</div></section><button class="add" data-a="pkGet">다른 여행 준비물 가져오기</button><p class="note">오른쪽을 누르면 내용을 바꾸거나 다른 탭으로 옮깁니다. 새 여행을 만들면 이 목록이 체크가 풀린 채로 따라갑니다.</p>`;
}
function vBook() {
  const ex = of('expense').sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.at - a.at), sum = ex.reduce((s, e) => s + won(e), 0), t = T();
  const cs = CATS.map(c => [c, ex.filter(e => e.cat === c).reduce((s, e) => s + won(e), 0)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
  return head('예약·지출', 'exAdd', '쓴 돈 적기') + `<section class="blue"><div class="s14">이번 여행에 쓴 돈</div><div class="big" id="sum" data-n="${Math.round(sum)}">${num(sum)}원</div>${t.abroad ? `<button class="cur" data-a="rate">${rateOf() ? `${num(CUR[t.money][1])}${CUR[t.money][0]} = ${rateOf().toLocaleString('ko-KR', { maximumFractionDigits: 2 })}원` : '환율 정하기'}</button>` : ''}</section>
  <section><h2>숙소</h2>${stays()}</section>
  <section><div class="sb h2r"><h2>식당, 입장권 예약</h2><button class="txt" data-a="bkAdd">추가</button></div><div class="card">${of('booking').map(b => `<button class="ex" data-k="${b.id}" data-a="bkEdit" data-id="${b.id}"><span><b>${esc(b.title)}</b>${b.memo ? `<small>${esc(b.memo)}</small>` : ''}</span><b>${esc(b.when || '')}</b></button>`).join('') || `<p class="emp">${RO ? '아직 없습니다.' : '예약한 곳이 있으면 적어두세요.'}</p>`}</div></section>
  <section><h2>쓴 돈</h2><div class="card">${cs.map(([c, v]) => `<div class="rw" style="border:0"><span>${c}</span><b>${num(v)}원</b></div><div class="catb" data-c="${c}"><i style="width:${v / cs[0][1] * 100}%"></i></div>`).join('')}${ex.map(e => `<button class="ex" data-k="${e.id}" data-a="exEdit" data-id="${e.id}"><span><b>${esc(e.title)}</b><small>${md(e.date)}, ${esc(e.cat)}</small></span><b>${rawAmt(e)}</b></button>`).join('') || `<p class="emp">${RO ? '아직 없습니다.' : '주유비나 식비를 적으면 분류별로 더해 보여줍니다.'}</p>`}</div></section>
  ${RO ? '' : `${SHARE_ON ? `<section><h2>가족과 함께 보기</h2><div class="card ho"><p>${t.share ? '이 여행은 공유 중입니다. 링크를 받은 가족은 이 여행만 볼 수 있습니다.' : '링크를 받은 가족은 이 여행만 볼 수 있고, 고칠 수는 없습니다.'}</p><div class="two"><button data-a="trShare">${t.share ? '공유 링크 보기' : '이 여행 공유하기'}</button></div></div></section>` : ''}
  <section><h2>두 사람이 함께 쓰기</h2><div class="card ho"><p>같은 주소로 들어오면 고친 내용이 바로 이어집니다. 주소를 아는 사람은 누구나 볼 수 있으니 둘만 알고 계세요.</p><div class="two"><button data-a="invite">앱 주소 복사</button></div></div></section>`}
  <section><h2>화면 색</h2><div class="nms" style="grid-template-columns:1fr 1fr">${[['light', '밝게'], ['dark', '어둡게']].map(([k, l]) => `<button data-a="theme" data-id="${k}" aria-pressed="${document.documentElement.dataset.theme === k}">${l}</button>`).join('')}</div></section>`;
}
const TABS = [['home', '홈', vHome], ['plan', '일정', vPlan], ['places', '가고 싶은 곳', vPlaces], ['pack', '준비물', vPack], ['book', '예약·지출', vBook]];
const calm = matchMedia('(prefers-reduced-motion: reduce)'), EASE = 'cubic-bezier(.2,.7,.2,1)', spring = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim() || EASE;
// 보기 전용: 고치는 버튼은 없애고, 내용이 담긴 줄은 눌리지 않는 칸으로 바꾼다.
const VIEW = new Set(['tab', 'day', 'tag', 'toDay', 'mapBig', 'stCopy', 'share', 'theme']);
function viewOnly(m) {
  for (const b of m.querySelectorAll('button[data-a]')) {
    if (VIEW.has(b.dataset.a)) continue;
    if (!b.matches('.tb,.ex,.pn,.tname,.cur') || b.dataset.a === 'rate' && !rateOf()) { b.remove(); continue; }
    const d = document.createElement(b.matches('.tname') ? 'h1' : 'div'); d.className = b.className + ' ro'; if (b.dataset.k) d.dataset.k = b.dataset.k; d.append(...b.childNodes); d.querySelector('i.plus')?.remove(); b.replaceWith(d);
  }
}
let html = '', sum = 0, sumT = 0, busy = 0;
// how: r·l 탭 방향, dr·dl 날짜 방향, up 여행을 바꿀 때. 없으면 바뀐 줄만 움직인다.
function render(how) {
  if (!T()) return none();
  const TB = RO ? TABS.filter(t => t[0] !== 'pack') : TABS, i = TB.findIndex(t => t[0] === tab), m = $('#main'), n = $('#nav'), h = TB[i][2]();
  if (!n.children.length) n.style.setProperty('--n', TB.length), n.innerHTML = TB.map(([k, t]) => `<button data-a="tab" data-id="${k}">${t}</button>`).join('');
  [...n.children].forEach((b, j) => j === i ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); n.style.setProperty('--i', i);
  net(); syncWx(); syncFx();
  if (h === html && !how) return;
  const move = !how && html && !calm.matches && !document.hidden, was = new Map(move ? [...m.querySelectorAll('[data-k]')].map(e => [e.dataset.k, e.getBoundingClientRect().top]) : []);
  const bars = move ? [...m.querySelectorAll('.catb')].map(e => [e.dataset.c, e.firstChild.style.width]) : [], sc = m.querySelector('.days')?.scrollLeft;
  html = h; m.className = how ? 'go ' + how : ''; m.innerHTML = h; if (RO) viewOnly(m);
  const ds = m.querySelector('.days'); if (ds) { if (sc) ds.scrollLeft = sc; const on = ds.querySelector('[aria-pressed=true]'), x = on.offsetLeft - ds.offsetLeft; if (x < ds.scrollLeft || x + on.offsetWidth > ds.scrollLeft + ds.clientWidth) ds.scrollLeft = x - ds.clientWidth / 2 + on.offsetWidth / 2; }
  if (move) {
    const s1 = spring('--s1'), s2 = spring('--s2');
    for (const e of m.querySelectorAll('[data-k]')) {
      const o = was.get(e.dataset.k), d = o - e.getBoundingClientRect().top;
      if (o === undefined) e.animate([{ opacity: 0, transform: 'translateY(12px) scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: 650, easing: s2 });
      else if (Math.abs(d) > 1) e.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 600, easing: s1 });
    }
    for (const e of m.querySelectorAll('.catb')) e.firstChild.animate([{ width: bars.find(x => x[0] === e.dataset.c)?.[1] || 0 }, {}], { duration: 420, easing: EASE });
  }
  count(how === 'l' || how === 'r'); drawMap();
}
// 쓴 돈의 숫자가 올라가는 효과. 화면 갱신이 멈추는 기기에서도 마지막 값은 반드시 보인다.
function count(fresh) {
  cancelAnimationFrame(sumT); const e = $('#sum'); if (!e) return;
  const to = Number(e.dataset.n), from = fresh ? 0 : sum, end = e.textContent; sum = to;
  if (from === to || calm.matches || document.hidden) return;
  const t0 = performance.now(), step = () => { const p = Math.min(1, (performance.now() - t0) / 600); if (!e.isConnected) return; e.textContent = p < 1 ? num(from + (to - from) * (1 - (1 - p) ** 3)) + '원' : end; if (p < 1) sumT = requestAnimationFrame(step); };
  sumT = requestAnimationFrame(step); setTimeout(() => { if (e.isConnected) e.textContent = end; }, 750);
}
function net() { const off = !navigator.onLine; $('#net').hidden = !off; $('#net').textContent = meta.pending ? '인터넷이 끊겼습니다. 고친 내용은 연결되면 올라갑니다.' : '인터넷이 끊겼습니다. 마지막으로 본 내용입니다.'; }
// 여행이 하나도 없을 때
function none() { html = ''; $('#main').className = 'go r'; $('#nav').innerHTML = ''; $('#main').innerHTML = head('가족 여행') + '<p class="emp big">아직 여행이 없습니다. 첫 여행을 만들어 보세요.</p><button class="yel" data-a="trAdd">새 여행 만들기</button>'; net(); }

/* 지도: 그 날 일정 가운데 위치를 찍은 것만 순서대로 번호를 매겨 잇는다. 선은 길이 아니라 순서를 뜻하는 직선이다. */
// 국내는 카카오맵에서 이름으로 찾고, 해외이거나 카카오맵이 안 열리면 직접 찍은 곳만 보인다.
const useK = () => !T().abroad && !!window.KAKAO_KEY && !KM.bad;
const center = () => PLACE[Object.keys(PLACE).find(n => T().name.includes(n))] || null;
const found = new Map(); let asking = 0;
const keyFor = e => { const st = /숙소|체크인|체크아웃/.test(e.title) && !e.map && of('stay')[0]; return [T().name, e.map || (st ? st.addr || st.name : '') || e.title, e.map || st ? 1 : 0]; };
async function seek(k) { const [city, q, exact] = k, l = exact ? [q] : KM.names(q, [city, T().from, ...Object.keys(PLACE)]); for (const n of l) { const r = await KM.find(n, city, center()); if (r) return r; } return null; }
function look(e) {
  const k = keyFor(e), id = k.join('|'); if (found.has(id)) return found.get(id); if (!KM.K) return undefined;
  found.set(id, undefined); asking++;
  seek(k).then(r => found.set(id, r), x => { console.error(x); found.set(id, null); }).then(() => { if (!--asking && !D.open) render(); });
  return undefined;
}
const spot = e => e.hide ? null : e.pos ? { p: e.pos } : useK() ? look(e) : null;
const stopsOf = l => l.map(e => [e, spot(e)]).filter(x => x[1]).map(([e, s]) => ({ id: e.id, t: e.time || '', n: e.title, p: s.p, at: s.n || '', kid: s.id || '' }));
const toUrl = s => s.kid ? 'https://map.kakao.com/link/to/' + s.kid : T().abroad ? `https://www.google.com/maps/dir/?api=1&destination=${s.p}` : `https://map.kakao.com/link/to/${encodeURIComponent(s.n.replace(/[,/]/g, ' '))},${s.p}`;
const pin = (t, on) => L.divIcon({ className: 'pin' + (on ? ' on' : ''), html: `<b>${t}</b>`, iconSize: null });
// 지도 그림은 어느 사이트에서 쓰는지 알려야 받을 수 있다. 주소의 열쇠(# 뒤)는 보내지지 않는다.
const tiles = m => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin', attribution: '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(m);
// 카카오맵 쪽
const chip = (o, on) => ({ no: o.i.join('·'), name: KM.brief(o.l[0].n) + (o.l.length > 1 ? ` 외 ${o.l.length - 1}곳` : ''), on, dot: () => o.dot?.() });
// 이름이 가리면 안 되는 자리: 크게 보기 단추, 확대 단추, 지도 회사 표시
const walls = (W, H) => [[W - 112, 0, W, 56], [0, H - 26, W, H], ...($('#mp')?.classList.contains('mbig') ? [[0, 0, 46, 200], [0, H - 110, 60, H]] : [])];
let kmG = [], kmTag = null, kmZoom = null, km = null, kmBox = null, kmLay = [], kmWas = '', kmL = [], kmPop = null;
const kPop = o => { kmPop?.setMap(null); kmPop = o; kmTag?.off(!!o); };
const kFit = () => { kPop(null); const b = new KM.K.LatLngBounds(); kmL.forEach(s => b.extend(KM.LL(s.p))); km.relayout(); km.setBounds(b, 56, 26, 34, 26); if (km.getLevel() < 4) { km.setLevel(4); km.setCenter(KM.LL(kmL.length === 1 ? kmL[0].p : [kmL.reduce((a, s) => a + s.p[0], 0) / kmL.length, kmL.reduce((a, s) => a + s.p[1], 0) / kmL.length])); } kmTag?.draw(); };
const kZoom = on => { if (on && !kmZoom) km.addControl(kmZoom = new KM.K.ZoomControl(), KM.K.ControlPosition.LEFT); else if (!on && kmZoom) { km.removeControl(kmZoom); kmZoom = null; } };
const near15 = (a, b) => Math.hypot((a[0] - b[0]) * 111e3, (a[1] - b[1]) * 9e4) < 15;
const tagK = at => { kmTag?.remove(); kmTag = layer(at, kmG.map(o => chip(o, o.on)), i => { const c = km.getProjection().containerPointFromCoords(KM.LL(kmG[i].p)); return [c.x, c.y]; }, walls); };
function drawK(at, l) {
  if (!km) { kmBox = document.createElement('div'); kmBox.className = 'mpi'; at.append(kmBox); km = new KM.K.Map(kmBox, { center: KM.LL(l[0].p), level: 6 });
    const on = (n, f) => KM.K.event.addListener(km, n, f); on('click', () => kPop(null)); on('idle', () => kmTag?.draw()); on('zoom_start', () => kmTag?.wait()); on('center_changed', () => kmTag?.move()); } else at.append(kmBox);
  kZoom(false);
  kmL = l; const w = JSON.stringify(l); if (w === kmWas) { tagK(at); return kFit(); } kmWas = w; kmLay.forEach(x => x.setMap(null)); kmLay = [];
  for (const [c, n] of [['#fff', 7], ['#0B6B45', 3.5]]) kmLay.push(new KM.K.Polyline({ map: km, path: l.map(s => KM.LL(s.p)), strokeWeight: n, strokeColor: c, strokeOpacity: 1, strokeStyle: 'solid' }));
  const g = []; l.forEach((s, i) => { const o = g.find(x => near15(x.p, s.p)); o ? (o.i.push(i + 1), o.l.push(s)) : g.push({ p: s.p, i: [i + 1], l: [s] }); });
  for (const o of g) {
    const { e, o: ov } = KM.pin(km, o.p, `<b>${o.i.join('·')}</b>`, 'tap'); e.setAttribute('aria-label', o.l.map(s => s.n).join(', ')); kmLay.push(ov); o.on = () => e.onclick(); o.dot = () => e;
    e.onclick = v => { v?.stopPropagation(); kPop(null); const s = o.l[0], x = KM.pin(km, o.p, o.l.map(s => `<b>${esc(s.t)} ${esc(s.n)}</b>`).join('') + (s.at && s.at !== s.n ? `<span>${esc(s.at)}</span>` : '') + `<div><a target="_blank" rel="noopener" href="${esc(toUrl(s))}">길찾기</a><button type="button">위치 고치기</button></div>`, 'pop', 9); kPop(x.o); x.e.querySelector('button').onclick = v => { v.stopPropagation(); A.evEdit(s.id); }; km.panTo(KM.LL(o.p)); };
  }
  kmG = g; tagK(at); kFit();
}
const fitMap = () => { mp.closePopup(); mp.fitBounds(L.latLngBounds(JSON.parse(mpWas)[1].map(s => s.p)), { paddingTopLeft: [24, 50], paddingBottomRight: [24, 24], maxZoom: 16, animate: false }); mpTag?.draw(); };
const tagL = at => { mpTag?.remove(); mpTag = layer(at, mpG.map(o => chip(o, o.on)), i => { const c = mp.latLngToContainerPoint(mpG[i].p); return [c.x, c.y]; }, walls); };
// 작은 지도에서 손가락 하나는 화면을 내리는 데 쓴다. 크게 보면 손가락 하나로 지도를 움직인다.
const drag = big => { mp.dragging[big || !matchMedia('(pointer:coarse)').matches ? 'enable' : 'disable'](); };
let mpG = [], mpTag = null, mp = null, mpBox = null, mpLay = null, mpWas = '';
function drawMap() {
  if (!D.open) unlock(); const at = $('#mp'); if (!at) return;
  { const [k, l] = JSON.parse(at.dataset.p); if (k) return drawK(at, l); }
  if (!mp) {
    mpBox = document.createElement('div'); mpBox.className = 'mpi'; at.append(mpBox);
    mp = L.map(mpBox, { scrollWheelZoom: false, zoomControl: false, attributionControl: false }); L.control.attribution({ prefix: false }).addTo(mp); L.control.zoom({ position: 'bottomleft' }).addTo(mp); tiles(mp); mpLay = L.layerGroup().addTo(mp);
    mp.on('move', () => mpTag?.move()).on('zoomstart', () => mpTag?.wait()).on('moveend', () => mpTag?.draw()).on('popupopen', () => mpTag?.off(true)).on('popupclose', () => mpTag?.off(false));
  } else at.append(mpBox);
  drag(false); mp.invalidateSize(false); if (mpWas === at.dataset.p) { tagL(at); return fitMap(); } mpWas = at.dataset.p;
  const l = JSON.parse(mpWas)[1], g = [];
  l.forEach((s, i) => { const o = g.find(x => mp.distance(x.p, s.p) < 15); o ? (o.i.push(i + 1), o.l.push(s)) : g.push({ p: s.p, i: [i + 1], l: [s] }); });
  mp.closePopup(); mpLay.clearLayers();
  for (const [c, w] of [['#fff', 7], ['#0B6B45', 3.5]]) L.polyline(l.map(s => s.p), { color: c, weight: w, interactive: false }).addTo(mpLay);
  for (const o of g) { const k = L.marker(o.p, { icon: pin(o.i.join('·')), title: o.l.map(s => s.n).join(', ') }).addTo(mpLay).bindPopup(o.l.map(s => `<b>${esc(s.t)} ${esc(s.n)}</b>`).join('<br>') + `<br><a target="_blank" rel="noopener" href="${esc(toUrl(o.l[0]))}">길찾기</a>`, { closeButton: false, offset: [0, -8], autoPanPaddingTopLeft: [10, 60] }); o.on = () => k.openPopup(); o.dot = () => k.getElement()?.firstChild; }
  mpG = g; tagL(at); fitMap();
}
// 일정 입력 창의 위치 찍기
let pk = null;
const near = () => { const e = of('event').find(x => x.pos && x.day === day) || of('event').find(x => x.pos); return e ? e.pos : center(); };
// 카카오맵으로 고르기: 이름을 고쳐 찾거나, 지도를 눌러 직접 찍는다.
async function pickK(box) {
  const say = D.querySelector('.pks'), clr = D.querySelector('.pkx'), inp = D.querySelector('input[name=pos]'), q = D.querySelector('.pkq'), ti = D.querySelector('input[name=title]');
  say.textContent = '지도를 여는 중입니다.'; await KM.load(); if (!box.isConnected) return; if (!KM.K) { say.textContent = '지금은 지도를 열 수 없습니다. 이름만 적어두면 나중에 찾습니다.'; return; }
  const c = near() || center() || [36.3, 127.8], m = new KM.K.Map(box, { center: KM.LL(c), level: near() || center() ? 7 : 12 }); let k = null, turn = 0;
  const mark = (p, cls) => { k?.setMap(null); k = p && KM.pin(m, p, '<b></b>', cls).o; if (p) { m.setLevel(4); m.setCenter(KM.LL(p)); } };
  const hint = '이름을 고쳐 다시 찾거나, 지도를 눌러 직접 찍으세요.';
  const run = async () => {
    const n = ++turn, t = q.value.trim() || ti.value.trim(); if (!t) { say.textContent = '이름을 적으면 카카오맵에서 찾아 표시합니다.'; return; }
    say.textContent = '찾는 중입니다.'; let r = null; try { r = await seek(keyFor({ title: ti.value.trim(), map: q.value.trim() })); } catch (e) { console.error(e); }
    if (n !== turn || !box.isConnected || inp.value) return; mark(r?.p, 'on'); say.textContent = r ? `${r.n} 위치로 표시합니다. 다르면 ${hint}` : `찾지 못했습니다. ${hint}`;
  };
  const own = p => { turn++; inp.value = p ? JSON.stringify(p.map(x => Math.round(x * 1e5) / 1e5)) : ''; clr.hidden = !p; if (p) { mark(null); k = KM.pin(m, p, '<b></b>', 'on').o; say.textContent = '직접 찍은 위치로 표시합니다.'; } else run(); };
  KM.K.event.addListener(m, 'click', e => own([e.latLng.getLat(), e.latLng.getLng()])); clr.onclick = () => own(null);
  D.querySelector('.pkf').onclick = () => { inp.value = ''; clr.hidden = true; run(); }; q.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); D.querySelector('.pkf').click(); } };
  ti.onchange = () => { if (!q.value.trim() && !inp.value) run(); };
  if (inp.value) { const p = JSON.parse(inp.value); own(p); m.setLevel(4); m.setCenter(KM.LL(p)); } else run();
}
function pickMap() {
  pk?.remove(); pk = null; const box = D.querySelector('.pk'); if (!box) return; const no = !!D.querySelector('input[name=hide]:checked'); D.querySelector('.mapf').hidden = no; box.innerHTML = ''; if (no) return; if (D.querySelector('.pkr.k')) return pickK(box);
  const inp = D.querySelector('input[name=pos]'), say = D.querySelector('.pks'), clr = D.querySelector('.pkx'), has = inp.value ? JSON.parse(inp.value) : null, c = has || near();
  const m = pk = L.map(box, { attributionControl: false, zoomControl: true }); L.control.attribution({ prefix: false }).addTo(m); tiles(m); m.setView(c || [36.3, 127.8], has ? 16 : c ? 13 : 7);
  let k = null;
  const set = (p, go) => { p = p && p.map(x => Math.round(x * 1e5) / 1e5); inp.value = p ? JSON.stringify(p) : ''; k?.remove(); k = p && L.marker(p, { icon: pin('', 1) }).addTo(m); if (go) m.setView(p, 16); clr.hidden = !p; say.textContent = p ? '위치를 찍었습니다. 다른 곳을 누르면 옮겨집니다.' : '지도를 누르면 그 자리에 찍힙니다.'; };
  set(has); m.on('click', e => set([e.latlng.lat, e.latlng.lng])); clr.onclick = () => set(null);
  const q = D.querySelector('.pkq'), find = async () => {
    const v = q.value.trim(), ll = v.match(/^(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)$/); if (!v) return; if (ll && Math.abs(ll[1]) <= 90) return set([Number(ll[1]), Number(ll[2])], 1); say.textContent = '찾는 중입니다.';
    try {
      const b = c ? `&viewbox=${c[1] - .4},${c[0] + .4},${c[1] + .4},${c[0] - .4}` : '', r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=ko' + (T().abroad ? '' : '&countrycodes=kr') + b + '&q=' + encodeURIComponent(v), { referrerPolicy: 'strict-origin-when-cross-origin' });
      if (!r.ok) throw r.status; const x = (await r.json())[0]; if (pk !== m) return;
      if (x) { set([Number(x.lat), Number(x.lon)], 1); say.textContent = '찾은 자리에 찍었습니다. 다르면 지도를 눌러 옮기세요.'; } else say.textContent = '찾지 못했습니다. 지도를 움직여 직접 눌러주세요.';
    } catch (e) { console.error(e); if (pk === m) say.textContent = '지금은 찾기가 안 됩니다. 지도를 움직여 직접 눌러주세요.'; }
  };
  D.querySelector('.pkf').onclick = find; q.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); find(); } };
}

/* 입력 창 */
let F = null; const D = $('#dlg');
function form(o) {
  F = { fields: [], ...o }; const v = o.val || {};
  D.innerHTML = `<form novalidate><h2 tabindex="-1" autofocus>${esc(o.title)}</h2>${o.body || ''}${F.fields.map(f => {
    const id = 'f_' + f.k, x = v[f.k] ?? f.def ?? '';
    if (f.t === 'pick' || f.t === 'multi') return `<fieldset data-k="${f.k}"><legend>${f.l}</legend><div class="opts">${f.o.map(([k, t]) => `<label><input type="${f.t === 'multi' ? 'checkbox' : 'radio'}" name="${f.k}" value="${esc(k)}" ${(f.t === 'multi' ? x.includes(k) : String(x) === String(k)) ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div></fieldset>`;
    if (f.t === 'check') return `<label class="ckf"><input type="checkbox" name="${f.k}" value="1" ${x ? 'checked' : ''}><span>${f.l}</span></label>`;
    if (f.t === 'hid') return `<input type="hidden" name="${f.k}" value="${x ? esc(JSON.stringify(x)) : ''}">`;
    if (f.t === 'find') return `<div class="mapf"><label class="fl" for="${id}">${f.l}</label><div class="pkr k"><input id="${id}" name="${f.k}" class="pkq" type="text" maxlength="100" value="${esc(x)}" placeholder="${esc(f.p)}" autocomplete="off" enterkeyhint="search"><button class="pkf" type="button">찾기</button></div><div class="pk"></div><div class="sb"><p class="note pks" role="status"></p><button class="txt pkx" type="button" hidden>찍은 위치 빼기</button></div></div>`;
    if (f.t === 'pos') return `<div class="mapf"><label class="fl" for="${id}">${f.l}</label><div class="pkr"><input id="${id}" class="pkq" type="text" maxlength="100" placeholder="${esc(f.p)}" autocomplete="off" enterkeyhint="search"><button class="pkf" type="button">찾기</button></div><input type="hidden" name="${f.k}" value="${x ? esc(JSON.stringify(x)) : ''}"><div class="pk"></div><div class="sb"><p class="note pks" role="status"></p><button class="txt pkx" type="button" hidden>위치 빼기</button></div></div>`;
    return `<label class="fl" for="${id}">${f.l}</label><input id="${id}" name="${f.k}" type="${f.t === 'number' ? 'text' : f.t || 'text'}" ${f.t === 'number' ? 'inputmode="decimal" data-num' : 'maxlength="300"'} value="${esc(f.t === 'number' && x ? Number(x).toLocaleString('ko-KR') : x)}" placeholder="${esc(f.p || '')}" autocomplete="off">`;
  }).join('')}<p class="err" role="alert"></p>${o.save ? `<button class="yel" type="submit">${o.ok || '저장'}</button>` : ''}${(o.extra || []).map((e, i) => `<button class="sec" type="button" data-f="${i}">${e[0]}</button>`).join('')}${o.del ? '<button class="red" type="button" data-f="del">' + (o.delL?.[0] || '지우기') + '</button>' : ''}<button class="sec" type="button" data-f="x">닫기</button></form>`;
  if (D.open) { if (!calm.matches) D.firstChild.animate([{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }], { duration: 550, easing: spring('--s2') }); D.querySelector('h2').focus(); } else { lock(); fit(); D.showModal(); }
  D.scrollTop = 0; showMoney(); pickMap();
}
// 창이 열려 있는 동안 뒤 화면을 고정하고, 창을 키보드를 뺀 공간에 맞춘다 (아이폰은 overflow만으로 막히지 않는다).
let lockY = null; const vv = window.visualViewport;
function lock() { if (lockY !== null) return; lockY = scrollY; Object.assign(document.body.style, { position: 'fixed', top: -lockY + 'px', left: 0, right: 0 }); }
function unlock() { if (lockY === null) return; const y = lockY; lockY = null; document.body.removeAttribute('style'); scrollTo(0, y); }
function fit() { if (!vv || vv.scale > 1.01) return; D.style.setProperty('--vh', vv.height + 'px'); D.style.setProperty('--kb', Math.max(0, innerHeight - vv.height - vv.offsetTop) + 'px'); }
vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit);
const shut = () => { D.close(); unlock(); };
D.addEventListener('close', () => { if (!D.open) { unlock(); pk?.remove(); pk = null; } });
D.addEventListener('touchmove', e => { if (e.touches.length === 1 && !e.target.closest('textarea') && !e.target.closest('.pk') && (!e.target.closest('form') || D.scrollHeight <= D.clientHeight + 1)) e.preventDefault(); }, { passive: false });
const showMoney = () => { const m = D.querySelector('[data-k=money]'); if (m) m.hidden = !D.querySelector('input[name=abroad]:checked')?.value; };
D.addEventListener('change', e => { showMoney(); if (e.target.name === 'hide') pickMap(); });
D.addEventListener('input', e => { const i = e.target; if (!i.matches('[data-num]') || e.isComposing) return; const [a, b] = i.value.replace(/[^\d.]/g, '').split('.'); const tail = i.value.slice(i.selectionStart ?? 1e9).replace(/[^\d.]/g, '').length; i.value = a.replace(/^0+(?=\d)/, '').slice(0, 12).replace(/\B(?=(\d{3})+$)/g, ',') + (b === undefined ? '' : '.' + b.slice(0, 2)); let p = i.value.length, n = tail; while (p > 0 && n > 0) if (/[\d.]/.test(i.value[--p])) n--; if (i.value[p - 1] === ',') p--; i.setSelectionRange(p, p); });
D.addEventListener('submit', e => {
  e.preventDefault(); const d = new FormData(e.target), r = {}, bad = m => { D.querySelector('.err').textContent = m; };
  for (const f of F.fields) {
    r[f.k] = f.t === 'multi' ? d.getAll(f.k) : String(d.get(f.k) ?? '').trim();
    if (f.r && !r[f.k]) return bad(`${f.l} 칸을 채워주세요.`);
    if (f.t === 'number') { r[f.k] = Number(r[f.k].replace(/,/g, '')); if (f.r && !(r[f.k] > 0)) return bad(`${f.l} 칸에 0보다 큰 수를 넣어주세요.`); }
  }
  const m = F.check?.(r); if (m) return bad(m);
  const s = F.save; shut(); s(r); if (F.how) return; render();
});
D.addEventListener('click', e => {
  if (e.target === D) return shut();
  const b = e.target.closest('[data-f]'); if (!b) return; const k = b.dataset.f;
  if (k === 'x') return shut();
  if (k === 'del') { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = F.delL?.[1] || '한 번 더 누르면 지워집니다'; return; } const g = F.del; shut(); return g(); }
  F.extra[k][1]();
});
const shareLink = c => location.origin + (location.hostname === 'dobbi52.github.io' ? '/t/' : location.pathname) + '#' + c;
let sharing = false;
async function shareDo(t, on) {
  if (sharing) return; if (!Share.ready(on ? '' : t.share)) return toast('인터넷 연결을 확인한 뒤 다시 눌러주세요.');
  sharing = true; toast(on ? '링크를 만드는 중입니다.' : '공유를 끄는 중입니다.');
  try { on ? await Share.on('s' + newCode()) : await Share.off(); render(); if (on) { $('#toast').classList.remove('on'); if (!D.open && T().id === t.id) A.trShare(); } else toast('공유를 껐습니다. 전에 보낸 링크는 열리지 않습니다.'); }
  catch (e) { console.error(e); toast(on ? '링크를 만들지 못했습니다. 잠시 뒤 다시 해주세요.' : '공유를 끄지 못했습니다. 잠시 뒤 다시 해주세요.'); }
  sharing = false;
}
async function copy(t, ok) { try { await navigator.clipboard.writeText(t); toast(ok); return true; } catch { toast('복사가 막혀 있습니다. 글을 길게 눌러 복사하세요.'); return false; } }

const dayF = () => ({ k: 'day', l: '날짜', t: 'pick', def: day ?? 0, o: Array.from({ length: len() }, (_, i) => { const d = dl(addDay(T().start, i)); return [i, `${d.d}일(${d.w})`]; }) });
const evF = () => [{ k: 'title', l: '할 일이나 장소', r: 1 }, { k: 'kind', l: '종류', t: 'pick', def: 'see', o: EK }, dayF(), { k: 'time', l: '시간 (비워도 됩니다)', t: 'time' }, { k: 'memo', l: '메모' }, { k: 'hide', l: '지도에 넣지 않기', t: 'check' }, ...(useK() ? [{ k: 'map', l: '지도에서 찾을 이름', t: 'find', p: '비워두면 제목으로 찾습니다' }, { k: 'pos', t: 'hid' }] : [{ k: 'map', l: '지도에서 찾을 이름', p: '비워두면 지도 버튼이 없습니다' }, { k: 'pos', l: '지도에 찍을 위치', t: 'pos', p: '장소 이름이나 주소' }])];
const evS = r => ({ ...r, day: Number(r.day), ...(r.pos ? { pos: JSON.parse(r.pos) } : {}) });
const plF = [{ k: 'name', l: '이름', r: 1, p: '지도에 나오는 이름' }, { k: 'kind', l: '종류', t: 'pick', def: '볼거리', o: pairs(PK) }, { k: 'tags', l: '표시', t: 'multi', def: [], o: TAGS }, { k: 'url', l: '링크', p: 'https://' }, { k: 'memo', l: '메모', p: '쉬는 날, 예약 여부' }];
const pkF = () => [{ k: 'text', l: '준비물', r: 1 }, { k: 'group', l: '누구 것', t: 'pick', def: pkOf, o: packTabs() }, { k: 'who', l: '챙길 사람', t: 'pick', def: '', o: [['', '미정'], ...PEOPLE] }, { k: 'keep', l: '다음 여행에도 넣기', t: 'pick', def: '1', o: [['1', '네'], ['', '이번만']] }];
const stF = [{ k: 'name', l: '숙소 이름', r: 1 }, { k: 'addr', l: '주소' }, { k: 'in', l: '체크인', p: '29일 15:00' }, { k: 'out', l: '체크아웃', p: '30일 11:00' }, { k: 'tel', l: '전화번호', t: 'tel' }, { k: 'memo', l: '메모', p: '주차, 아기 침대, 방 배정' }];
const bkF = [{ k: 'title', l: '예약 이름', r: 1 }, { k: 'when', l: '날짜와 시간' }, { k: 'memo', l: '메모' }];
const curs = e => [...new Set([T().money, e?.cur].filter(c => c && c !== 'KRW'))];
const exF = e => [{ k: 'title', l: '어디에 썼나요', r: 1 }, { k: 'amount', l: '금액', t: 'number', r: 1 }, ...(T().abroad || (e?.cur && e.cur !== 'KRW') ? [{ k: 'cur', l: '통화', t: 'pick', def: T().abroad ? T().money : 'KRW', o: [...curs(e).map(c => [c, CUR[c][0]]), ['KRW', '원']] }] : []), { k: 'cat', l: '분류', t: 'pick', def: '식비', o: pairs(CATS) }, { k: 'date', l: '쓴 날짜', t: 'date', r: 1, def: now().d }];
const trF = [{ k: 'name', l: '여행지 (장소만)', r: 1, p: '부산' }, { k: 'start', l: '가는 날', t: 'date', r: 1 }, { k: 'end', l: '오는 날', t: 'date', r: 1 }, { k: 'abroad', l: '국내, 해외', t: 'pick', def: '', o: [['', '국내'], ['1', '해외']] }, { k: 'money', l: '쓸 돈', t: 'pick', def: 'JPY', o: Object.entries(CUR).map(([k, v]) => [k, v[0]]) }, { k: 'from', l: '출발지', def: '진주' }, { k: 'by', l: '가는 방법', t: 'pick', def: 'car', o: BY }, { k: 'with', l: '가는 사람', p: '용수, 다은, 이원' }, { k: 'people', l: '인원 (비우면 가는 사람 수로 셉니다)', t: 'number' }, { k: 'baby', l: '아기 이름 (준비물 탭에 나옵니다)' }];
const trC = r => r.end < r.start ? '오는 날이 가는 날보다 빠릅니다.' : diff(r.end, r.start) > 30 ? '여행은 31일까지 넣을 수 있습니다.' : '';
const need = () => rateOf() ? '' : '먼저 환율을 정해주세요.';
const edit = (id, title, fields, fix = r => r) => { const v = byId(id); if (!v) return; form({ title, fields, val: v, save: r => { r = fix(r); for (const f of fields) if (JSON.stringify(r[f.k]) === JSON.stringify(v[f.k] ?? f.def ?? '')) delete r[f.k]; Store.upd(id, r); }, del: () => del(id) }); };

function shareText() {
  const t = T(), o = [`${t.name} 여행 ${range(t)}`];
  for (let i = 0; i < len(); i++) { const l = sorted(of('event').filter(e => e.day === i)); if (l.length) o.push('', `[${md(addDay(t.start, i))}]`, ...l.map(e => `${e.time ? e.time + ' ' : ''}${e.title}${e.memo ? ` (${e.memo})` : ''}`)); }
  const s = of('stay'); if (s.length) o.push('', '[숙소]', ...s.flatMap(h => [h.name, h.addr, [h.in && '체크인 ' + h.in, h.out && '체크아웃 ' + h.out].filter(Boolean).join(', ')].filter(Boolean)));
  return o.join('\n');
}
const go = h => { day = null; tag = 'all'; tab = 'home'; scrollTo(0, 0); if (T()) render(h || 'up'); else none(); };
const A = {
  tab: k => { const ix = x => TABS.findIndex(t => t[0] === x), h = ix(k) > ix(tab) ? 'r' : 'l'; tab = k; scrollTo(0, 0); render(h); },
  toDay: i => { day = Number(i); A.tab('plan'); },
  day: i => { const h = i > day ? 'dr' : 'dl'; day = Number(i); render(h); }, tag: k => { tag = k; render(); }, pkTab: k => { const o = packTabs().map(x => x[0]), h = o.indexOf(k) > o.indexOf(pkOf) ? 'dr' : 'dl'; if (k === pkOf) return; pkOf = k; render(h); },
  theme: k => { document.documentElement.dataset.theme = k; $('meta[name=theme-color]').content = k === 'dark' ? '#0E1512' : '#F3F6F4'; ls.set('theme', k); render(); },
  trips: () => {
    const td = now().d, all = Store.trips().sort((a, b) => a.start < b.start ? -1 : 1), row = t => `<button class="ex ${t.id === T().id ? 'on' : ''}" type="button" data-a="open" data-id="${t.id}"><span><b>${esc(t.name)}</b><small>${t.start.slice(0, 4)}년 ${range(t)}${names(t).length ? '<br>' + esc(names(t).join(', ')) : ''}</small></span>${t.id === T().id ? '<b class="s14">보는 중</b>' : ''}</button>`;
    const a = all.filter(t => t.end >= td), b = all.filter(t => t.end < td).reverse();
    form({ title: '여행 고르기', body: a.map(row).join('') + (b.length ? '<p class="fl">지난 여행</p>' + b.map(row).join('') : ''), extra: [['새 여행 만들기', A.trAdd], ['지금 여행 고치기', A.trEdit], ...(SHARE_ON ? [[T().share ? '공유 링크 보기' : '이 여행 공유하기', A.trShare]] : [])] });
  },
  open: i => { shut(); Store.pick(i); go('up'); },
  trAdd: () => form({ title: '새 여행', how: 1, fields: trF, val: { baby: babyName() }, check: trC, ok: '여행 만들기', save: r => {
    const pack = (T() ? of('pack').filter(x => x.keep) : PACK).map((x, i) => ({ type: 'pack', text: x.text, group: x.group, who: x.who || '', keep: '1', done: false, at: Date.now() + i }));
    Store.addTrip(r, pack); go(); toast(`${r.name} 여행을 만들었습니다.`);
  } }),
  trEdit: () => { const t = T(); form({ title: '여행 고치기', fields: trF, val: t, check: r => { const m = trC(r); if (m) return m; const n = diff(r.end, r.start), x = of('event').filter(e => e.day > n).length; return x ? `줄어드는 날에 일정이 ${x}개 있습니다. 먼저 옮겨주세요.` : ''; }, save: r => { if (r.money !== t.money) r.rate = 0; Store.updTrip(r); }, del: () => { if (t.share && !Share.ready(t.share)) return toast('공유 중인 여행입니다. 인터넷에 연결한 뒤 지워주세요.'); const u = Store.delTrip(); go(); toast('여행을 지웠습니다.', ['되돌리기', () => { u(); go(); }]); } }); },
  evAdd: () => form({ title: '일정 추가', fields: evF(), save: r => { day = Number(r.day); Store.add({ type: 'event', ...evS(r) }); tab = 'plan'; } }),
  evEdit: i => edit(i, '일정 고치기', evF(), evS),
  plAdd: () => form({ title: '장소 추가', fields: plF, save: r => Store.add({ type: 'place', ...r }) }),
  plEdit: i => edit(i, '장소 고치기', plF, r => ({ ...r })),
  plPut: i => { const p = byId(i); form({ title: p.name + ' 일정에 넣기', fields: [dayF(), { k: 'time', l: '시간 (비워도 됩니다)', t: 'time' }], ok: '일정에 넣기', save: r => { day = Number(r.day); Store.add({ type: 'event', place: i, title: p.name, map: p.name, memo: p.memo, kind: /맛집|카페/.test(p.kind) ? 'meal' : 'see', ...evS(r) }); toast(`${md(addDay(T().start, day))} 일정에 넣었습니다.`, ['일정 보기', () => { tab = 'plan'; }]); } }); },
  pkGet: () => {
    const l = Store.trips().filter(t => t.id !== T().id).sort((a, b) => a.start < b.start ? 1 : -1);
    form({ title: '준비물 가져오기', body: l.length ? '<p class="s14">여행을 고르면 네 탭의 준비물이 한꺼번에 들어옵니다. 이미 있는 것은 건너뜁니다.</p>' + l.map(t => { const n = pkFrom(t.id).length; return `<button class="ex" type="button" data-a="pkTake" data-id="${t.id}"${n ? '' : ' disabled'}><span><b>${esc(t.name)}</b><small>${t.start.slice(0, 4)}년 ${range(t)}</small></span><b class="s14">${n ? `${n}개 가져오기` : '가져올 것 없음'}</b></button>`; }).join('') : '<p class="emp">아직 다른 여행이 없습니다. 여행이 두 개 이상이면 여기서 골라 가져올 수 있습니다.</p>' });
  },
  pkTake: i => {
    const l = pkFrom(i), n = byId(i)?.name; shut(); if (!l.length) return;
    const undo = Store.addAll(l.map(x => ({ type: 'pack', text: x.text, group: x.group, who: x.who || '', keep: '1', done: false })));
    if (!l.some(x => x.group === pkOf)) pkOf = packTabs().map(x => x[0]).find(k => l.some(x => x.group === k)) || pkOf;
    render(); toast(`${n} 준비물 ${l.length}개를 가져왔습니다.`, ['되돌리기', undo]);
  },
  pkAdd: () => form({ title: '준비물 추가', fields: pkF(), save: r => { pkOf = r.group; Store.add({ type: 'pack', done: false, ...r }); } }), pkEdit: i => edit(i, '준비물 고치기', pkF()),
  stAdd: () => form({ title: '숙소 추가', fields: stF, save: r => Store.add({ type: 'stay', ...r }) }), stEdit: i => edit(i, '숙소 고치기', stF), stCopy: i => copy(byId(i).addr, '주소를 복사했습니다.'),
  bkAdd: () => form({ title: '예약 추가', fields: bkF, save: r => Store.add({ type: 'booking', ...r }) }), bkEdit: i => edit(i, '예약 고치기', bkF),
  exAdd: () => form({ title: '쓴 돈 적기', fields: exF(), check: r => r.cur && r.cur !== 'KRW' ? need() : '', save: r => Store.add({ type: 'expense', ...r, rate: rateOf() }) }), exEdit: i => edit(i, '쓴 돈 고치기', exF(byId(i))),
  rate: () => form({ title: '환율', fields: [{ k: 'rate', l: `${CUR[T().money][1]}${CUR[T().money][0]}은 몇 원인가요`, t: 'number', r: 1 }], val: { rate: rateOf() ? Math.round(rateOf() * 100) / 100 : '' }, save: r => Store.updTrip(r) }),
  mapBig: () => { const m = $('#mp'), on = m.classList.toggle('mbig'); m.querySelector('.mpb').textContent = on ? '닫기' : '크게 보기'; on ? lock() : unlock(); if (JSON.parse(m.dataset.p)[0]) { kZoom(on); return kFit(); } drag(on); mp.invalidateSize(false); fitMap(); },
  trShare: () => {
    const t = T(), n = `${t.name} 여행`;
    if (t.share) { const u = shareLink(t.share); return form({ title: `${n} 공유 중`, body: `<p class="s14">링크를 받은 사람은 이 여행만 볼 수 있고 고칠 수는 없습니다. 준비물은 보이지 않습니다. 일정을 고치면 가족 화면에도 바로 나옵니다.</p><p class="lnk">${esc(u)}</p>`, how: 1, ok: '링크 복사', save: () => copy(u, '링크를 복사했습니다. 가족에게 보내주세요.'), extra: navigator.share ? [['카카오톡 등으로 바로 보내기', () => navigator.share({ title: n, text: `${n} 일정입니다.`, url: u }).catch(() => {})]] : [], delL: ['공유 끄기', '한 번 더 누르면 이 링크가 열리지 않습니다'], del: () => shareDo(t, 0) }); }
    form({ title: `${n} 공유하기`, how: 1, body: '<p class="s14">이 여행만 보이는 링크를 만듭니다. 받은 사람은 로그인 없이 볼 수 있고, 고칠 수는 없습니다.</p><p class="s14">일정, 가고 싶은 곳, 숙소, 예약, 쓴 돈이 보이고 준비물은 보이지 않습니다. 링크를 아는 사람은 누구나 볼 수 있으니 가족에게만 보내주세요.</p>', ok: '공유 링크 만들기', save: () => shareDo(t, 1) });
  },
  invite: () => copy(link(), '주소를 복사했습니다. 아내분에게만 보내주세요.'),
  share: () => { const t = shareText(); form({ title: '단톡방에 보낼 일정', body: `<textarea class="long" readonly aria-label="보낼 글">${esc(t)}</textarea>`, extra: navigator.share ? [['카카오톡 등으로 바로 보내기', () => navigator.share({ text: t }).catch(() => {})]] : [], save: () => copy(t, '복사했습니다. 단톡방에 붙여 넣으세요.'), ok: '복사하기' }); }
};
document.addEventListener('click', e => { const b = e.target.closest('button[data-a]'); if (b && (!RO || VIEW.has(b.dataset.a))) A[b.dataset.a](b.dataset.id); });
// 준비물을 체크하면 표시가 먼저 움직인 뒤에 화면을 맞춘다.
document.addEventListener('change', e => {
  const i = e.target.dataset.c, row = e.target.closest('.ck'); if (!i || !row) return;
  row.classList.remove('pop'); void row.offsetWidth; row.classList.add('pop');
  const t = Date.now(); busy = t; Store.upd(i, { done: e.target.checked, doneAt: e.target.checked ? t : 0 });
  setTimeout(() => { if (busy === t) { busy = 0; render(); } }, 320);
});
// 화면 자체는 확대되지 않게 한다. 아이폰은 viewport 설정만으로 막히지 않는다. 지도 안의 두 손가락 확대는 지도가 직접 처리한다.
for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1 && !e.target.closest('.mp,.pk') && e.cancelable) e.preventDefault(); }, { passive: false });
// 일정 화면은 옆으로 밀어 날짜를 넘길 수 있다.
let sw = null;
$('#main').addEventListener('touchstart', e => { sw = tab === 'plan' && e.touches.length === 1 && !e.target.closest('.days,.mp') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
$('#main').addEventListener('touchend', e => { if (!sw) return; const x = e.changedTouches[0].clientX - sw[0], y = e.changedTouches[0].clientY - sw[1]; sw = null; if (Math.abs(x) < 60 || Math.abs(y) > Math.abs(x) / 2) return; const d = day + (x < 0 ? 1 : -1); if (d >= 0 && d < len()) A.day(d); }, { passive: true });

/* ---------- 열기 ---------- */
// 주소의 # 뒤 열두 글자가 열쇠다. 서버에는 이 글자를 뒤섞은 값(SHA-256)만 문서 주소로 쓴다.
const CODE = /^[a-hjkmnp-z2-9]{12}$/, SHARE = /^s[a-hjkmnp-z2-9]{12}$/, AB = 'abcdefghjkmnpqrstuvwxyz23456789';
const PACK = [...['여벌 옷', '물티슈', '간식과 물', '낮잠 이불', '상비약, 체온계', '카시트 확인'].map(text => ({ text, group: 'baby' })), ...['휴대폰 충전기', '세면도구', '잠옷', '차량용 충전기'].map(text => ({ text, group: 'all' }))];
const keyOf = async c => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode((SHARE.test(c) ? 'family-share:' : 'family-trip:') + c)))].map(b => b.toString(16).padStart(2, '0')).join('');
const newCode = () => [...crypto.getRandomValues(new Uint32Array(12))].map(n => AB[n % AB.length]).join('');
setHash(keyOf);
// 나눠 줄 주소는 짧은 쪽(dobbi52/t 저장소가 이 앱으로 넘겨준다)을 쓴다.
const link = () => location.origin + (location.hostname === 'dobbi52.github.io' ? '/t/' : location.pathname) + '#' + code;
function gate(msg, btn) {
  document.body.className = 'in';
  $('#gate').innerHTML = `<div class="gt"><h1>가족 여행</h1><div class="road load"><i>${CAR}</i></div></div><div class="gf"><p class="lead" role="status">${esc(msg)}</p>${btn ? `<button class="yel">${btn[0]}</button>` : ''}</div>`;
  $('#gate').classList.toggle('still', !!btn || /주소/.test(msg)); if (btn) $('.gf .yel').onclick = btn[1];
}
async function open(c, seed) {
  code = c; RO = SHARE.test(c); let first = true;
  const slow = setTimeout(() => { if (first) gate('불러오는 데 시간이 걸립니다. 인터넷 연결을 확인해 주세요.', ['다시 열기', () => location.reload()]); }, 12000);
  connect(await keyOf(c), m => {
    if (first && m.cached && !Store.trips().length && navigator.onLine) return;
    meta = m; if (busy) return;
    if (RO && !Store.trips().length) { if (!m.cached) { first = false; clearTimeout(slow); shut(); gate('공유가 끝난 여행입니다. 링크를 보내준 가족에게 물어봐 주세요.'); $('#gate').classList.add('still'); } return; }
    if (RO && !first && document.body.className === 'in') { document.body.className = 'open'; return render('up'); }
    if (first) { first = false; clearTimeout(slow); ls.set(RO ? 'share' : 'code', c); history.replaceState(null, '', '#' + c); if (seed && !Store.trips().length) seed(); document.body.className = 'open'; render('up'); }
    else if (T()) render(); else none();
  }, e => { console.error(e); clearTimeout(slow); gate('주소가 맞지 않습니다. 받은 주소를 다시 눌러주세요.'); }, fail, RO);
}
// 맨 처음 한 번만 쓴다. 만들고 나면 서버 규칙이 다시 만들지 못하게 막는다.
async function setup() {
  gate('여행 수첩을 만드는 중입니다.');
  try {
    if (await back.claimed()) return gate('이미 만든 앱입니다. 받은 주소로 열어주세요.');
    const c = newCode();
    await back.create(await keyOf(c));
    open(c, () => { Store.addTrip({ name: '대전', from: '진주', start: '2026-12-29', end: '2026-12-30', by: 'car', abroad: '', money: 'JPY', people: 6 }, PACK.map((x, i) => ({ type: 'pack', who: '', keep: '1', done: false, at: Date.now() + i, ...x }))); Store.pick(null); });
  } catch (e) { console.error(e); gate('만들지 못했습니다. 잠시 뒤 다시 눌러주세요.', ['다시 만들기', setup]); }
}
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h !== code && (CODE.test(h) || SHARE.test(h) || h === 'new')) location.reload(); });
addEventListener('online', () => { KM.retry(); render(); }); addEventListener('offline', () => T() && net());
// 앱을 다시 켰을 때 날짜와 시간이 바뀌었으면 화면도 맞춘다.
document.addEventListener('visibilitychange', () => { if (!document.hidden && code && document.body.className !== 'in') render(); });
setInterval(() => { if (!document.hidden && document.body.className !== 'in' && !busy) render(); }, 6e4);
gate('여행 수첩을 펴는 중입니다.');
back.init(window.FIREBASE_CONFIG);
{ const h = location.hash.slice(1), c = CODE.test(h) || SHARE.test(h) ? h : ls.get('code') || ls.get('share'); if (h === 'new') setup(); else if (CODE.test(c || '') || SHARE.test(c || '')) open(c); else gate('받은 주소를 눌러 열어주세요. 이 화면에서는 주소를 모르면 열 수 없습니다.'); }
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
