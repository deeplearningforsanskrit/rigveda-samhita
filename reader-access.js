import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup,
  signInWithRedirect, getRedirectResult, signOut, setPersistence, browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig, firebaseConfigured } from "./contribute/firebase-config.js";

const message = document.getElementById("accessMessage");
const identity = document.getElementById("accessIdentity");
const signInButton = document.getElementById("accessSignIn");
const signOutButton = document.getElementById("accessSignOut");
const requestButton = document.getElementById("accessRequest");
const requestStatus = document.getElementById("accessRequestStatus");
let auth;

function showMessage(text, error = false) {
  message.textContent = text;
  message.classList.toggle("access-error", error);
}
function showIdentity(user) {
  identity.hidden = false;
  identity.textContent = "Google खाते: " + (user.email || "") + " · UID: " + user.uid;
}
function loadClassicScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error(src + " लोड झाले नाही."));
    document.body.appendChild(script);
  });
}
async function startReader() {
  document.body.classList.remove("access-locked");
  document.getElementById("accessGate").hidden = true;
  await loadClassicScript("./app.js");
  await loadClassicScript("./first-tour.js");
  await import("./published-suktas.js");
}
function friendlyError(error) {
  if (error?.code?.includes("unauthorized-domain")) return "हा domain Firebase Authentication मध्ये अधिकृत नाही. Firebase Console मधील Authorized domains तपासा.";
  if (error?.code?.includes("permission-denied")) return "प्रवेश तपासता आला नाही. Firestore Security Rules लागू आहेत का ते तपासा.";
  if (error?.code?.includes("popup-blocked")) return "Browser ने Google sign-in popup रोखला. पुन्हा प्रयत्न करा.";
  return error?.message || "प्रवेश करताना त्रुटी आली.";
}

// Reader access is granted to explicitly approved users OR a provisioned admin.
// Admin status is checked independently; it must not depend on readerAccess/{uid}.
async function hasReaderAccess(db, user) {
  const admin = await getDoc(doc(db, "admins", user.uid));
  if (admin.exists()) return true;
  const access = await getDoc(doc(db, "readerAccess", user.uid));
  return access.exists() && access.data().enabled === true;
}

if (!firebaseConfigured) {
  showMessage("Firebase configuration उपलब्ध नाही. प्रवेश सुरू करता येत नाही.", true);
} else {
  try {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    const db = getFirestore(app);
    const provider = new GoogleAuthProvider();
    // Force Google to display its OAuth consent screen, including the profile/email permissions.
    // select_account alone only asks which account to use and may skip the consent screen.
    provider.addScope("email");
    provider.addScope("profile");
    provider.setCustomParameters({ prompt: "consent select_account" });
    const persistenceReady = setPersistence(auth, browserLocalPersistence);

    // Keep the gate in a loading state until Firebase has restored the session and
    // any pending Google redirect result has been processed.
    signInButton.hidden = true;
    showMessage("Google प्रवेशाची स्थिती तपासत आहोत…");
    signInButton.addEventListener("click", async () => {
      signInButton.disabled = true;
      showMessage("Google खात्याशी जोडत आहोत…");
      try {
        await persistenceReady;
        // Use the same popup flow on mobile and desktop. The redirect flow can
        // lose Firebase's auth state on mobile browsers that restrict cross-site storage.
        const credential = await signInWithPopup(auth, provider);
        // Process the popup result immediately instead of waiting only for
        // onAuthStateChanged. This also makes mobile popup failures easier to isolate.
        if (credential?.user) {
          await handleAuthUser(credential.user);
        } else {
          showMessage("Google sign-in पूर्ण झाले, पण Firebase कडून वापरकर्त्याची माहिती मिळाली नाही. पुन्हा प्रयत्न करा.", true);
          signInButton.disabled = false;
        }
      } catch (error) {
        showMessage(friendlyError(error), true);
        signInButton.disabled = false;
      }
    });

    requestButton.addEventListener("click", async () => {
      if (!auth?.currentUser) return;
      requestButton.disabled = true;
      requestStatus.textContent = "प्रवेश विनंती पाठवत आहोत…";
      try {
        const requestRef = doc(db, "accessRequests", auth.currentUser.uid);
        const existing = await getDoc(requestRef);
        if (existing.exists() && existing.data().status === "pending") {
          requestStatus.textContent = "आपली विनंती आधीच पाठवली आहे. प्रशासकाच्या मंजुरीची प्रतीक्षा करा.";
        } else {
          await setDoc(requestRef, {
            uid: auth.currentUser.uid,
            email: auth.currentUser.email || "",
            displayName: auth.currentUser.displayName || "",
            status: "pending",
            requestedAt: serverTimestamp()
          }, { merge: true });
          requestStatus.textContent = "प्रवेश विनंती पाठवली आहे. मंजुरी मिळाल्यावर याच Google खात्याने पुन्हा प्रवेश करा.";
        }
      } catch (error) {
        requestStatus.textContent = friendlyError(error);
      } finally {
        requestButton.disabled = false;
      }
    });

    signOutButton.addEventListener("click", async () => {
      signOutButton.disabled = true;
      try {
        await signOut(auth);
        identity.hidden = true;
        signOutButton.hidden = true;
        signInButton.hidden = false;
        signInButton.disabled = false;
        requestButton.hidden = true;
        requestStatus.textContent = "";
        showMessage("प्रवेशासाठी Google खात्याने sign in करा.");
      } catch (error) {
        showMessage(friendlyError(error), true);
      } finally {
        signOutButton.disabled = false;
      }
    });

    let readerStarted = false;

    async function handleAuthUser(user) {
      if (!user) {
        signInButton.hidden = false;
        signInButton.disabled = false;
        signOutButton.hidden = true;
        identity.hidden = true;
        requestButton.hidden = true;
        showMessage("या संकेतस्थळासाठी मंजूर Google खात्याने प्रवेश करा.");
        return;
      }

      signInButton.hidden = true;
      signOutButton.hidden = false;
      showIdentity(user);
      showMessage("आपल्या खात्याची प्रवेश परवानगी तपासत आहोत…");
      try {
        if (await hasReaderAccess(db, user)) {
          requestButton.hidden = true;
          requestStatus.textContent = "";
          showMessage("प्रवेश मंजूर. संकेतस्थळ उघडत आहे…");
          if (!readerStarted) {
            readerStarted = true;
            await startReader();
          }
        } else {
          showMessage("या Google खात्यासाठी अद्याप प्रवेश मंजूर केलेला नाही. खालील बटणाद्वारे प्रवेशाची विनंती करा.", true);
          const requestSnap = await getDoc(doc(db, "accessRequests", user.uid));
          if (requestSnap.exists() && requestSnap.data().status === "pending") {
            requestButton.hidden = true;
            requestStatus.textContent = "आपली प्रवेश विनंती प्राप्त झाली आहे. प्रशासकाच्या मंजुरीची प्रतीक्षा करा.";
          } else {
            requestButton.hidden = false;
            requestStatus.textContent = "";
          }
        }
      } catch (error) {
        showMessage(friendlyError(error), true);
      }
    }

    async function initializeAuthFlow() {
      // Restore persistence before processing the redirect. On mobile, Firebase
      // may return the signed-in user in getRedirectResult before the observer
      // delivers its first state change, so handle that result explicitly.
      await persistenceReady;
      try {
        const redirectResult = await getRedirectResult(auth);
        if (redirectResult?.user) {
          await handleAuthUser(redirectResult.user);
        }
      } catch (error) {
        showMessage(friendlyError(error), true);
      }

      onAuthStateChanged(auth, (user) => {
        handleAuthUser(user);
      }, (error) => showMessage(friendlyError(error), true));
    }
    initializeAuthFlow().catch((error) => {
      showMessage(friendlyError(error), true);
      signInButton.hidden = false;
      signInButton.disabled = false;
    });
  } catch (error) {
    showMessage(friendlyError(error), true);
  }
}
