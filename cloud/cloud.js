/* Accounts and shared charts, on Firebase. Built into ../cloud.js with `npm run build`; loaded only when someone signs in or opens an invite. */
import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, sendPasswordResetEmail, updateProfile, signOut as authSignOut, deleteUser, connectAuthEmulator } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator, collection, doc, query, where, onSnapshot, setDoc, updateDoc, deleteDoc, getDoc, getDocs, writeBatch, deleteField, arrayUnion, arrayRemove, FieldPath, terminate, clearIndexedDbPersistence } from 'firebase/firestore';

let auth, db;
const me = () => auth.currentUser;
const chart = id => doc(db, 'charts', id), invite = code => doc(db, 'invites', code);
const myName = () => (me().displayName || 'Someone').slice(0, 30);
const code = () => Array.from(crypto.getRandomValues(new Uint8Array(20)), b => (b % 36).toString(36)).join('');

export function start(config, { onUser, onCharts, onError }) {
  const app = initializeApp(config);
  auth = getAuth(app);
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  if (config.emulator) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(db, '127.0.0.1', 8180); }
  let stop = null;
  onAuthStateChanged(auth, user => {
    if (stop) { stop(); stop = null; }
    onUser(user && { uid: user.uid, name: user.displayName || '', email: user.email || '' });
    if (user) stop = onSnapshot(query(collection(db, 'charts'), where('memberIds', 'array-contains', user.uid)),
      snap => onCharts(snap.docs.map(d => ({ id: d.id, data: d.data() })), snap.metadata.fromCache), onError);
  });
}

/* Accounts */
export async function signUp(name, email, password) {
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(user, { displayName: name });
  return { uid: user.uid, name, email };
}
export const signIn = (email, password) => signInWithEmailAndPassword(auth, email, password);
export const google = () => signInWithPopup(auth, new GoogleAuthProvider());
export const resetPassword = email => sendPasswordResetEmail(auth, email);
// Leave nothing behind on a shared computer
async function forget() { await terminate(db); await clearIndexedDbPersistence(db).catch(() => {}); }
export async function signOut() { await authSignOut(auth); await forget(); }
export async function rename(name, charts) {
  await updateProfile(me(), { displayName: name });
  await Promise.all(charts.map(c => setMe(c.id, { ...c.members[me().uid], name })));
}
export async function deleteAccount() {
  if (Date.now() - new Date(me().metadata.lastSignInTime) > 4 * 60e3) throw { code: 'auth/requires-recent-login' };
  const mine = await getDocs(query(collection(db, 'charts'), where('memberIds', 'array-contains', me().uid)));
  await Promise.all(mine.docs.map(d => d.data().owner === me().uid ? remove(d.id, d.data().code) : leave(d.id)));
  await deleteUser(me()); await forget();
}

/* Charts */
export async function create(c) {
  const uid = me().uid, stars = {};
  c.stars.forEach(s => { stars[s.id || code()] = { t: s.t, n: s.n, by: uid }; });
  await setDoc(chart(c.id), {
    action: c.action, reward: c.reward, treat: c.treat, count: c.count, shape: c.shape, foil: c.foil, style: c.style, made: c.made, claimed: c.claimed || 0,
    owner: uid, code: '', memberIds: [uid], members: { [uid]: { name: myName(), foil: c.foil, style: c.style, via: '' } }, stars, last: ''
  });
}
export async function update(id, fields) { await updateDoc(chart(id), fields); }
export async function remove(id, inviteCode) {
  const b = writeBatch(db); if (inviteCode) b.delete(invite(inviteCode)); b.delete(chart(id)); await b.commit();
}
export const putStar = (id, s) => updateDoc(chart(id), new FieldPath('stars', s.id), { t: s.t, n: s.n, by: s.by }, 'last', s.id);
export const dropStar = (id, s) => updateDoc(chart(id), new FieldPath('stars', s.id), deleteField(), 'last', s.id);

/* People */
export const setMe = (id, m) => updateDoc(chart(id), new FieldPath('members', me().uid, 'name'), m.name, new FieldPath('members', me().uid, 'foil'), m.foil, new FieldPath('members', me().uid, 'style'), m.style);
export async function makeInvite(c) {
  const key = c.code || code(), b = writeBatch(db);
  if (!c.code) b.update(chart(c.id), { code: key });
  b.set(invite(key), { chart: c.id, by: me().uid, name: myName(), action: c.action, reward: c.reward, count: c.count });
  await b.commit(); return key;
}
export async function stopInvite(c) {
  const b = writeBatch(db); b.update(chart(c.id), { code: '' }); if (c.code) b.delete(invite(c.code)); await b.commit();
}
export async function peek(key) { const d = await getDoc(invite(key)); return d.exists() ? d.data() : null; }
export async function join(key, look) {
  const to = await peek(key); if (!to) throw { code: 'invite-gone' };
  const uid = me().uid;
  await updateDoc(chart(to.chart), 'memberIds', arrayUnion(uid), new FieldPath('members', uid), { name: myName(), ...look, via: key });
  return to.chart;
}
export const leave = id => updateDoc(chart(id), 'memberIds', arrayRemove(me().uid), new FieldPath('members', me().uid), deleteField());
// Also ends the old link, so a removed person can't walk back in
export async function kick(c, uid) {
  const b = writeBatch(db);
  b.update(chart(c.id), 'memberIds', arrayRemove(uid), new FieldPath('members', uid), deleteField(), 'code', '');
  if (c.code) b.delete(invite(c.code)); await b.commit();
}
