const { initializeApp } = require("firebase/app");
const { getAuth, signInWithEmailAndPassword } = require("firebase/auth");
const { getFirestore, collection, getDocs } = require("firebase/firestore");
(async () => {
  const app = initializeApp({ apiKey: "AIzaSyC5PDejKCy9S0UydGHvA2Wq2wHuXxxFyHo", projectId: "ustify-a27ea", appId: "1:676120419307:web:28cb64869f539384d2d7ae", authDomain: "ustify-a27ea.firebaseapp.com" });
  const auth = getAuth(app);
  await signInWithEmailAndPassword(auth, "testeur9x2k@example.com", "MotDePasse123!");
  const db = getFirestore(app);
  const snap = await getDocs(collection(db, "tracks"));
  console.log("tracks avant:", snap.size);
  process.exit(0);
})();
