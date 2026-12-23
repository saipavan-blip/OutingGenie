import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, collection, onSnapshot, increment }
  from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";
import { firebaseConfig } from "./config.js";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const { user } = await signInAnonymously(getAuth(app));

export const saveMember = (gid, m) => setDoc(doc(db, "groups", gid, "members", user.uid), m);
export const watchMembers = (gid, cb) =>
  onSnapshot(collection(db, "groups", gid, "members"), s => cb(s.docs.map(d => d.data())));
export const getStats = async key =>
  (await getDoc(doc(db, "model", key))).data() || { s: 0, f: 0 };
export const feedback = (key, liked) =>
  setDoc(doc(db, "model", key),
    { s: increment(liked ? 1 : 0), f: increment(liked ? 0 : 1) }, { merge: true });
