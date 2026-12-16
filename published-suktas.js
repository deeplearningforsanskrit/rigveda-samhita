import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getFirestore, collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig, firebaseConfigured } from "./contribute/firebase-config.js";

// Only approved collection metadata is public. Drafts and submissions remain
// protected by the Firestore rules and require Google authentication.
if (firebaseConfigured) {
  try {
    const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    const db = getFirestore(app);
    const snapshot = await getDocs(query(
      collection(db, "publishedSuktas"),
      where("status", "==", "published")
    ));
    const records = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
    window.dispatchEvent(new CustomEvent("rigveda:published-suktas", { detail: records }));
  } catch (error) {
    console.warn("[Suktani] Could not load community-published Suktas:", error);
  }
}
