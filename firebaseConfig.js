// Config Firebase du projet ustify-a27ea (app web "Ustify").
// Auth (email/mot de passe + anonyme) et Firestore sont activés côté projet.
export default {
  apiKey: "AIzaSyC5PDejKCy9S0UydGHvA2Wq2wHuXxxFyHo",
  authDomain: "ustify-a27ea.firebaseapp.com",
  projectId: "ustify-a27ea",
  storageBucket: "ustify-a27ea.firebasestorage.app",
  messagingSenderId: "676120419307",
  appId: "1:676120419307:web:28cb64869f539384d2d7ae",
  measurementId: "G-N0PHMK7M67",
  // Cloud Function de recherche YouTube (proxy CORS) — nécessite le plan Blaze.
  // Laisser vide : la recherche passe par les API Invidious (CORS natif).
  searchFunctionUrl: "",
};
