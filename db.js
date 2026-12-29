import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile, signOut } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, getDocs, deleteDoc, collection, onSnapshot, increment } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";
import { firebaseConfig } from "./config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const ref = (...p) => doc(db, ...p);

export const login = () => signInWithPopup(auth, new GoogleAuthProvider());
export const onUser = cb => onAuthStateChanged(auth, cb);
export const read = async (...p) => (await getDoc(ref(...p))).data();
export const write = (data, ...p) => setDoc(ref(...p), data, { merge: true });
export const list = async (...p) => (await getDocs(collection(db, ...p))).docs.map(d => d.data());
export const watch = (cb, ...p) => p.length % 2
  ? onSnapshot(collection(db, ...p), s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))))
  : onSnapshot(ref(...p), s => cb(s.data()));
export const getStats = async key => (await read("model", key)) || { s: 0, f: 0 };
export const feedback = (key, liked) =>
  write({ s: increment(liked ? 1 : 0), f: increment(liked ? 0 : 1) }, "model", key);

export const signIn = (email, pass) => signInWithEmailAndPassword(auth, email, pass);
export const signUp = async (name, email, pass) => {
  const { user } = await createUserWithEmailAndPassword(auth, email, pass);
  await updateProfile(user, { displayName: name });
};
export const logout = () => signOut(auth);
// average with 3 imaginary 3.5-star reviews, so one review cannot dominate
export const getRating = async name => {
  const all = await list("ratings", encodeURIComponent(name), "users");
  return { n: all.length, avg: (10.5 + all.reduce((t, r) => t + r.stars, 0)) / (3 + all.length) };
};
export const remove = (...p) => deleteDoc(ref(...p));
