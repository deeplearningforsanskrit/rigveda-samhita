import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { firebaseConfig, firebaseConfigured } from "./firebase-config.js";

const loginPanel = document.getElementById("loginPanel");
const accountPanel = document.getElementById("accountPanel");
const signInButton = document.getElementById("googleSignIn");
const signOutButton = document.getElementById("signOut");
const authStatus = document.getElementById("authStatus");
const accountStatus = document.getElementById("accountStatus");
const userName = document.getElementById("userName");
const userEmail = document.getElementById("userEmail");
const userPhoto = document.getElementById("userPhoto");

function setStatus(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle("error", isError);
}

function showSignedOut(message = "Google प्रवेशासाठी खालील बटण दाबा.") {
  loginPanel.hidden = false;
  accountPanel.hidden = true;
  signInButton.disabled = false;
  setStatus(authStatus, message);
}

function showSignedIn(user) {
  loginPanel.hidden = true;
  accountPanel.hidden = false;
  userName.textContent = user.displayName || "Contributor";
  userEmail.textContent = user.email || "";
  if (user.photoURL) {
    userPhoto.src = user.photoURL;
    userPhoto.hidden = false;
  } else {
    userPhoto.hidden = true;
  }
  setStatus(accountStatus, "आपण Google खात्याने प्रवेश केला आहे.");
}

function friendlyError(error) {
  const code = error?.code || "";
  if (code.includes("unauthorized-domain")) {
    return "हा website domain Firebase Authentication मध्ये अधिकृत नाही. Firebase Console मधील Authorized domains मध्ये तो जोडा.";
  }
  if (code.includes("popup-closed-by-user")) return "Google sign-in विंडो बंद केली गेली.";
  if (code.includes("popup-blocked")) return "Browser ने popup रोखला. पुन्हा प्रयत्न करा.";
  if (code.includes("network-request-failed")) return "नेटवर्कची समस्या आहे. इंटरनेट तपासून पुन्हा प्रयत्न करा.";
  return error?.message || "प्रवेश करताना त्रुटी आली. कृपया पुन्हा प्रयत्न करा.";
}

if (!firebaseConfigured) {
  showSignedOut("Firebase जोडलेले नाही. प्रथम contribute/firebase-config.js मधील माहिती तपासा.");
  signInButton.disabled = true;
} else {
  try {
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    // Attach UI handlers immediately; a persistence or redirect issue must not
    // leave the sign-in button inert or the initial status message unchanged.
    onAuthStateChanged(auth, (user) => {
      if (user) showSignedIn(user);
      else showSignedOut();
    }, (error) => {
      showSignedOut(friendlyError(error));
      authStatus.classList.add("error");
    });

    const persistenceReady = setPersistence(auth, browserLocalPersistence)
      .catch((error) => {
        setStatus(authStatus, friendlyError(error), true);
        throw error;
      });

    signInButton.addEventListener("click", async () => {
      signInButton.disabled = true;
      setStatus(authStatus, "Google खात्याशी जोडत आहोत…");
      try {
        await persistenceReady;
        const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
        if (isMobile) await signInWithRedirect(auth, provider);
        else await signInWithPopup(auth, provider);
      } catch (error) {
        setStatus(authStatus, friendlyError(error), true);
        signInButton.disabled = false;
      }
    });

    signOutButton.addEventListener("click", async () => {
      signOutButton.disabled = true;
      try {
        await signOut(auth);
      } catch (error) {
        setStatus(accountStatus, friendlyError(error), true);
      } finally {
        signOutButton.disabled = false;
      }
    });

    getRedirectResult(auth).catch((error) => {
      setStatus(authStatus, friendlyError(error), true);
    });
  } catch (error) {
    showSignedOut(friendlyError(error));
    authStatus.classList.add("error");
    signInButton.disabled = true;
  }
}
