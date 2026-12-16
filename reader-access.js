import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup,
  signInWithRedirect, getRedirectResult, signOut, setPersistence, browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { firebaseConfig, firebaseConfigured } from "./contribute/firebase-config.js";

const message = document.getElementById("accessMessage");
const identity = document.getElementById("accessIdentity");
const signInButton = document.getElementById("accessSignIn");
const signOutButton = document.getElementById("accessSignOut");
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
  if (error?.code?.includes("popup-blocked")) return "Browser ने Google sign-in popup रोखला. पुन्हा प्रयत्न करा.";
  return error?.message || "प्रवेश करताना त्रुटी आली.";
}

// Every Google-authenticated account is allowed to use the reader.
// Authentication is still mandatory; individual readerAccess approval is no longer required.
function hasReaderAccess() {
  return true;
}

if (!firebaseConfigured) {
  showMessage("Firebase configuration उपलब्ध नाही. प्रवेश सुरू करता येत नाही.", true);
} else {
  try {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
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

    signOutButton.addEventListener("click", async () => {
      signOutButton.disabled = true;
      try {
        await signOut(auth);
        identity.hidden = true;
        signOutButton.hidden = true;
        signInButton.hidden = false;
        signInButton.disabled = false;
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
        showMessage("संकेतस्थळ वापरण्यासाठी Google खात्याने प्रवेश करा.");
        return;
      }

      signInButton.hidden = true;
      signOutButton.hidden = false;
      showIdentity(user);
      showMessage("Google प्रवेश निश्चित झाला. संकेतस्थळ उघडत आहे…");
      try {
        if (hasReaderAccess()) {
          showMessage("प्रवेश मंजूर. संकेतस्थळ उघडत आहे…");
          if (!readerStarted) {
            readerStarted = true;
            await startReader();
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
