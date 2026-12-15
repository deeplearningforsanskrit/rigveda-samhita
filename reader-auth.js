import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged,
  signInWithPopup, signInWithRedirect, getRedirectResult,
  signOut, setPersistence, browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { getStorage, ref, getBytes } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-storage.js";
import { firebaseConfig, firebaseConfigured } from "./contribute/firebase-config.js";

const overlay = document.createElement("section");
overlay.id = "readerAuthGate";
overlay.className = "reader-auth-gate";
overlay.innerHTML = `
  <div class="reader-auth-card">
    <div class="reader-auth-symbol" aria-hidden="true">ऋ</div>
    <h1>ऋग्वेद संहिता</h1>
    <h2 id="readerAuthHeading">प्रवेश आवश्यक आहे</h2>
    <p id="readerAuthMessage">मंत्र वाचण्यासाठी कृपया अधिकृत Google खात्याने प्रवेश करा.</p>
    <button id="readerGoogleSignIn" type="button">Google खात्याने प्रवेश करा</button>
    <button id="readerGoogleSignOut" type="button" hidden>Sign out</button>
    <p id="readerAuthStatus" role="status" aria-live="polite"></p>
  </div>`;
document.body.appendChild(overlay);

const heading = overlay.querySelector("#readerAuthHeading");
const message = overlay.querySelector("#readerAuthMessage");
const status = overlay.querySelector("#readerAuthStatus");
const signInButton = overlay.querySelector("#readerGoogleSignIn");
const signOutButton = overlay.querySelector("#readerGoogleSignOut");

function setStatus(text, error = false) {
  status.textContent = text;
  status.classList.toggle("error", error);
}
function showGate(title, description, showSignIn = true) {
  heading.textContent = title;
  message.textContent = description;
  signInButton.hidden = !showSignIn;
  signOutButton.hidden = showSignIn;
  overlay.hidden = false;
}
function errorText(error) {
  if (error?.code === "auth/unauthorized-domain") {
    return "हा website domain Firebase Authentication मध्ये अधिकृत नाही. Firebase Console मधील Authorized domains तपासा.";
  }
  if (error?.code === "permission-denied" || error?.code === "storage/unauthorized") {
    return "या खात्यासाठी वाचण्याची परवानगी नाही किंवा Firebase Security Rules अद्याप लागू केलेले नाहीत.";
  }
  return error?.message || "प्रवेश करताना त्रुटी आली.";
}

if (!firebaseConfigured) {
  showGate("प्रवेश व्यवस्था तयार नाही", "Firebase configuration उपलब्ध नाही. संकेतस्थळाच्या व्यवस्थापकाशी संपर्क साधा.");
  signInButton.disabled = true;
  window.__rejectRigvedaAuth?.(new Error("Firebase is not configured"));
} else {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);
  const storage = getStorage(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  let grantedUid = null;
  let resolved = false;

  window.RIGVEDA_STORAGE = {
    async getJSON(fileName) {
      const allowedFiles = new Set([
        "rigveda.json", "rigveda_kannada.json",
        "rigveda_telugu.json", "suktas.json"
      ]);
      if (!allowedFiles.has(fileName)) throw new Error("Unknown protected data file");
      if (!auth.currentUser || !grantedUid || auth.currentUser.uid !== grantedUid) {
        throw new Error("Reader access is not authorised");
      }
      const bytes = await getBytes(ref(storage, `reader/${fileName}`), 30 * 1024 * 1024);
      return JSON.parse(new TextDecoder("utf-8").decode(bytes));
    }
  };

  signInButton.addEventListener("click", async () => {
    signInButton.disabled = true;
    setStatus("Google खात्याशी जोडत आहोत…");
    try {
      const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      if (mobile) await signInWithRedirect(auth, provider);
      else await signInWithPopup(auth, provider);
    } catch (error) {
      setStatus(errorText(error), true);
      signInButton.disabled = false;
    }
  });

  signOutButton.addEventListener("click", async () => {
    signOutButton.disabled = true;
    try { await signOut(auth); }
    catch (error) { setStatus(errorText(error), true); }
    finally { signOutButton.disabled = false; }
  });

  try { await setPersistence(auth, browserLocalPersistence); }
  catch (error) { setStatus(errorText(error), true); }
  try { await getRedirectResult(auth); }
  catch (error) { setStatus(errorText(error), true); }

  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      const hadAccess = Boolean(grantedUid);
      grantedUid = null;
      showGate("प्रवेश आवश्यक आहे", "मंत्र वाचण्यासाठी कृपया अधिकृत Google खात्याने प्रवेश करा.");
      if (hadAccess) window.location.reload();
      return;
    }

    showGate("परवानगी तपासत आहोत…", "आपल्या Google खात्याची वाचण्याची परवानगी तपासली जात आहे.", false);
    setStatus("कृपया थांबा…");
    try {
      const accessSnapshot = await getDoc(doc(db, "readerAccess", user.uid));
      if (accessSnapshot.exists() && accessSnapshot.data()?.enabled === true) {
        if (grantedUid && grantedUid !== user.uid) {
          window.location.reload();
          return;
        }
        grantedUid = user.uid;
        overlay.hidden = true;
        if (!resolved) {
          resolved = true;
          window.__resolveRigvedaAuth?.(user);
        }
      } else {
        const hadAccess = Boolean(grantedUid);
        grantedUid = null;
        showGate("प्रवेश मंजूर नाही", "या Google खात्याला ऋग्वेद संहिता वाचण्याची परवानगी दिलेली नाही. व्यवस्थापकाशी संपर्क साधा.", false);
        setStatus(user.email || "Signed-in account");
        if (hadAccess) window.location.reload();
      }
    } catch (error) {
      grantedUid = null;
      showGate("प्रवेश तपासता आला नाही", "Firebase Firestore आणि Security Rules ची मांडणी पूर्ण झाली आहे का ते तपासा.", false);
      setStatus(errorText(error), true);
      if (!resolved) window.__rejectRigvedaAuth?.(error);
    }
  });
}
