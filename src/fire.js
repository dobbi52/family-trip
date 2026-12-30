// Firestore 연결. 문서 모양: spaces/{key}/items/{id} — type이 'trip'이면 여행, 나머지는 trip 칸에 여행 id를 적은 항목이다.
import { initializeApp } from 'firebase/app';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, collection, getDocFromServer, onSnapshot, writeBatch, serverTimestamp } from 'firebase/firestore';
let db;
export const init = cfg => { db = initializeFirestore(initializeApp(cfg), { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); };
export const claimed = async () => (await getDocFromServer(doc(db, 'config', 'claimed'))).exists();
export async function create(key) {
  const b = writeBatch(db);
  b.set(doc(db, 'config', 'claimed'), { v: true }); b.set(doc(db, 'spaces', key), { v: 1 });
  await b.commit();
}
export const exists = async key => (await getDocFromServer(doc(db, 'spaces', key))).exists();
export const watch = (key, cb, err, root = 'spaces') => onSnapshot(collection(db, root, key, 'items'), { includeMetadataChanges: true },
  s => cb(s.docs.map(d => ({ ...d.data(), id: d.id })), { cached: s.metadata.fromCache, pending: s.metadata.hasPendingWrites }), err);
// ops: { id, set } 새로 쓰기, { id, upd } 바뀐 칸만 고치기, { id } 지우기
export async function commit(key, ops) {
  const b = writeBatch(db);
  for (const o of ops) { const r = doc(db, 'spaces', key, 'items', o.id); o.set ? b.set(r, o.set) : o.upd ? b.update(r, o.upd) : b.delete(r); }
  await b.commit();
}
// 가족에게 보여줄 사본을 고친다. tickets에 앱 열쇠를 함께 내야 서버가 받아준다. main: 같이 고칠 본래 항목들
export async function publish(key, sk, ops, main = []) {
  const b = writeBatch(db);
  b.set(doc(db, 'tickets', sk), { key, t: serverTimestamp() });
  for (const o of ops) { const r = doc(db, 'shares', sk, 'items', o.id); o.set ? b.set(r, o.set) : b.delete(r); }
  for (const o of main) b.update(doc(db, 'spaces', key, 'items', o.id), o.upd);
  await b.commit();
}
