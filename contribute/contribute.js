import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup,
  signInWithRedirect, getRedirectResult, signOut, setPersistence, browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, onSnapshot, query, orderBy,
  runTransaction, writeBatch, serverTimestamp, deleteField, setDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig, firebaseConfigured } from "./firebase-config.js";

const $ = (id) => document.getElementById(id);
const loginPanel = $("loginPanel"), accountPanel = $("accountPanel"), portal = $("portal");
const signInButton = $("googleSignIn"), signOutButton = $("signOut");
const authStatus = $("authStatus"), accountStatus = $("accountStatus");
const userName = $("userName"), userEmail = $("userEmail"), userPhoto = $("userPhoto");
const requestAccessButton = $("requestAccess"), requestAccessStatus = $("requestAccessStatus");
let auth, db, currentUser = null, isAdmin = false, unsubscribers = [];
let suktas = [], submissions = [];

function status(element, message, error = false) {
  element.textContent = message;
  element.classList.toggle("error", error);
}
function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
function dateLabel(value) {
  if (!value?.toDate) return "";
  return value.toDate().toLocaleDateString("mr-IN", {year:"numeric",month:"short",day:"numeric"});
}
function normalizeName(value) { return String(value || "").trim().replace(/\s+/g, "").toLocaleLowerCase(); }
function parseMantraRefs(value) {
  const refs = String(value || "").split(/[\s,;]+/).map((ref) => ref.trim()).filter(Boolean);
  if (!refs.length) throw new Error("किमान एक मंत्र क्रमांक द्या.");
  if (refs.some((ref) => !/^\d{2}\.\d{3}\.\d{2}$/.test(ref))) {
    throw new Error("मंत्र क्रमांक 01.003.02 या स्वरूपात असावा.");
  }
  if (new Set(refs).size !== refs.length) throw new Error("एकच मंत्र क्रमांक एकापेक्षा जास्त वेळा दिला आहे.");
  return refs;
}
function mantraRefsToSections(refs) {
  const groups = new Map();
  for (const ref of refs) {
    const [mandala, sukta, mantra] = ref.split(".").map(Number);
    const key = mandala + "." + sukta;
    if (!groups.has(key)) groups.set(key, {mandala, sukta, mantras:[]});
    groups.get(key).mantras.push(mantra);
  }
  return [...groups.values()].map((section) => ({
    ...section,
    mantras:section.mantras.sort((a,b)=>a-b)
  }));
}
function makeSuktaSlug(name, id) {
  const base = String(name || "sukta").normalize("NFKC").trim()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu,"-").replace(/^-|-$/g,"").toLowerCase();
  return (base || "sukta") + "-" + id.slice(0,8);
}
function stopListeners() { unsubscribers.forEach((unsubscribe) => unsubscribe()); unsubscribers = []; }
function friendlyError(error) {
  const code = error?.code || "";
  if (code.includes("unauthorized-domain")) return "हा website domain Firebase Authentication मध्ये अधिकृत नाही. Firebase Console मधील Authorized domains मध्ये तो जोडा.";
  if (code.includes("permission-denied")) return "परवानगी नाकारली. Firestore Security Rules लागू आहेत का आणि आपले खाते प्रशासक म्हणून नोंदले आहे का ते तपासा.";
  if (code.includes("popup-closed-by-user")) return "Google sign-in विंडो बंद केली गेली.";
  if (code.includes("popup-blocked")) return "Browser ने popup रोखला. पुन्हा प्रयत्न करा.";
  if (code.includes("network-request-failed")) return "नेटवर्कची समस्या आहे. इंटरनेट तपासून पुन्हा प्रयत्न करा.";
  return error?.message || "काहीतरी चुकले. कृपया पुन्हा प्रयत्न करा.";
}
function showSignedOut(message = "Google प्रवेशासाठी खालील बटण दाबा.") {
  loginPanel.hidden = false; accountPanel.hidden = true; portal.hidden = true;
  signInButton.disabled = false; status(authStatus, message);
  stopListeners();
}
function showSignedIn(user) {
  loginPanel.hidden = true; accountPanel.hidden = false; portal.hidden = false;
  userName.textContent = user.displayName || "Contributor";
  userEmail.textContent = user.email || "";
  if (user.photoURL) { userPhoto.src = user.photoURL; userPhoto.hidden = false; }
  else userPhoto.hidden = true;
  status(accountStatus, "आपण Google खात्याने प्रवेश केला आहे.");
}
function renderPublicSuggestions() {
  const list = $("publicSuggestionList");
  const entries = suktas;
  if (!entries.length) { list.innerHTML = '<p class="empty-state">अद्याप कोणतेही सूक्त सुचवलेले नाही.</p>'; return; }
  list.innerHTML = entries.map((item) => {
    const label = item.status === "submitted" ? "योगदान सादर · तपासणी सुरू" :
      item.status === "published" ? "प्रकाशित" : "योगदानासाठी उपलब्ध";
    const pill = item.status === "submitted" ? "pending-pill" :
      item.status === "published" ? "published-pill" : "open-pill";
    return '<article class="entry-card"><div class="entry-main"><h3>' + escapeHtml(item.name) + '</h3>' +
      (item.description ? '<p>' + escapeHtml(item.description) + '</p>' : '') +
      '<span class="meta"><span class="pill ' + pill + '">' + label + '</span> · ' + dateLabel(item.createdAt) + '</span></div></article>';
  }).join("");
}
function renderSuktas() {
  const list = $("suktaList");
  if (!suktas.length) { list.innerHTML = '<p class="empty-state">सध्या कोणतेही सूक्त उपलब्ध नाही.</p>'; return; }
  list.innerHTML = suktas.map((sukta) => {
    const state = sukta.status === "available" ? '<span class="pill open-pill">योगदानासाठी उपलब्ध</span>' :
      sukta.status === "submitted" ? '<span class="pill pending-pill">योगदान सादर · तपासणी बाकी</span>' :
      '<span class="pill published-pill">प्रकाशित</span>';
    const action = sukta.status !== "available"
      ? '<button class="text-button" data-view="' + escapeHtml(sukta.submissionId || "") + '">सादर केलेले योगदान पाहा</button>'
      : '<button class="primary-button small-button" data-contribute="' + escapeHtml(sukta.id) + '">योगदान द्या</button>';
    return '<article class="entry-card"><div class="entry-main"><h3>' + escapeHtml(sukta.name) + '</h3>' +
      (sukta.description ? '<p>' + escapeHtml(sukta.description) + '</p>' : '') +
      '<span class="meta">' + state + (sukta.submittedAt ? ' · ' + dateLabel(sukta.submittedAt) : '') + '</span></div><div class="entry-actions">' + action + '</div></article>';
  }).join("");
  list.querySelectorAll("[data-contribute]").forEach((button) => button.addEventListener("click", () => openSubmission(button.dataset.contribute)));
  list.querySelectorAll("[data-view]").forEach((button) => button.addEventListener("click", () => viewSubmission(button.dataset.view)));
}
function renderAdmin() {
  if (!isAdmin) return;
  const submissionQueue = $("submissionQueue");
  const pendingSubmissions = submissions.filter((item) => item.status === "pending");
  submissionQueue.innerHTML = pendingSubmissions.length ? pendingSubmissions.map((item) =>
    '<article class="queue-card"><h4>' + escapeHtml(item.suktaName) + '</h4><p>' + escapeHtml((item.mantraRefs || []).join(", ")) + '</p><small>' + escapeHtml(item.submittedByName || item.submittedByEmail || "") + '</small><div class="button-row"><button class="text-button" data-admin-view="' + item.id + '">पूर्ण तपशील</button><button class="primary-button small-button" data-approve-submission="' + item.id + '">मंजूर / प्रकाशित</button><button class="text-button" data-reject-submission="' + item.id + '">नाकारा</button></div></article>'
  ).join("") : '<p class="empty-state">तपासणीसाठी योगदान नाही.</p>';
  submissionQueue.querySelectorAll("[data-admin-view]").forEach((b) => b.addEventListener("click", () => viewSubmission(b.dataset.adminView)));
  submissionQueue.querySelectorAll("[data-approve-submission]").forEach((b) => b.addEventListener("click", () => approveSubmission(b.dataset.approveSubmission)));
  submissionQueue.querySelectorAll("[data-reject-submission]").forEach((b) => b.addEventListener("click", () => rejectSubmission(b.dataset.rejectSubmission)));
}
function openSubmission(suktaId) {
  const sukta = suktas.find((item) => item.id === suktaId);
  if (!sukta || sukta.status !== "available") return;
  $("submissionTitle").textContent = sukta.name + " — योगदान";
  $("submissionSuktaId").value = suktaId;
  $("submissionForm").reset();
  $("submissionSuktaId").value = suktaId;
  status($("submissionStatus"), "");
  $("submissionDialog").showModal();
}
function viewSubmission(submissionId) {
  const item = submissions.find((entry) => entry.id === submissionId);
  if (!item) return;
  $("viewTitle").textContent = item.suktaName || "सादर केलेले योगदान";
  const section = (title, value) => value ? '<section><h3>' + title + '</h3><pre>' + escapeHtml(value) + '</pre></section>' : "";
  $("viewContent").innerHTML = '<p class="muted-copy">सादरकर्ते: ' + escapeHtml(item.submittedByName || item.submittedByEmail || "Contributor") + ' · ' + dateLabel(item.createdAt) + '</p>' +
    section("मंत्र क्रमांक", (item.finalMantraRefs || item.mantraRefs || []).join("\n")) +
    section("टीप / संदर्भ", item.notes) +
    ((item.finalMantraRefs && JSON.stringify(item.finalMantraRefs) !== JSON.stringify(item.mantraRefs)) ? section("प्रशासकाने संपादित केलेली अंतिम मंत्रसूची", item.finalMantraRefs.join("\n")) : "");
  $("viewDialog").showModal();
}
async function approveSubmission(id) {
  const item = submissions.find((entry) => entry.id === id);
  if (!item) return;
  const edited = window.prompt("प्रकाशित करावयाची अंतिम मंत्रसूची तपासा / आवश्यक बदल करा (प्रत्येक ओळीत एक ID):", (item.mantraRefs || []).join("\n"));
  if (edited === null) return;
  let finalMantraRefs;
  try { finalMantraRefs = parseMantraRefs(edited); }
  catch (error) { alert(error.message); return; }
  const sukta = suktas.find((entry) => entry.id === item.suktaId);
  if (!sukta) { alert("सूक्त सापडले नाही. पुन्हा refresh करा."); return; }
  const slug = makeSuktaSlug(sukta.name, item.suktaId);
  const batch = writeBatch(db);
  batch.update(doc(db,"suktaSubmissions",id), {status:"approved", finalMantraRefs, reviewedAt:serverTimestamp(), reviewedBy:currentUser.uid});
  batch.update(doc(db,"suktas",item.suktaId), {status:"published", publishedSubmissionId:id, publishedAt:serverTimestamp()});
  batch.set(doc(db,"publishedSuktas",item.suktaId), {
    id:item.suktaId, name:sukta.name, slug, sections:mantraRefsToSections(finalMantraRefs),
    status:"published", submissionId:id, publishedAt:serverTimestamp()
  });
  await batch.commit();
}
async function rejectSubmission(id) {
  const item = submissions.find((entry) => entry.id === id);
  if (!item) return;
  const batch = writeBatch(db);
  batch.update(doc(db,"suktaSubmissions",id), {status:"rejected", reviewedAt:serverTimestamp(), reviewedBy:currentUser.uid});
  batch.update(doc(db,"suktas",item.suktaId), {status:"available", submissionId:deleteField(), submittedBy:deleteField(), submittedAt:deleteField()});
  await batch.commit();
}
function subscribeData() {
  stopListeners();
  unsubscribers.push(onSnapshot(query(collection(db,"suktas"),orderBy("createdAt","desc")), (snap) => {
    suktas = snap.docs.map((d) => ({id:d.id,...d.data()}));
    renderSuktas(); renderPublicSuggestions(); renderAdmin();
  }, (error) => status(accountStatus,friendlyError(error),true)));
  unsubscribers.push(onSnapshot(query(collection(db,"suktaSubmissions"),orderBy("createdAt","desc")), (snap) => {
    submissions = snap.docs.map((d) => ({id:d.id,...d.data()})); renderAdmin(); renderSuktas();
  }, (error) => status(accountStatus,friendlyError(error),true)));
}
$("suggestionForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const proposedName = $("suggestionName").value.trim();
    const duplicate = suktas.some((item) => normalizeName(item.name) === normalizeName(proposedName));
    if (duplicate) {
      status($("suggestionStatus"),"हे सूक्त आधीच सुचवलेले किंवा उपलब्ध आहे. खालील सूची तपासा.",true);
      return;
    }
    const suktaRef = doc(collection(db,"suktas"));
    await runTransaction(db, async (tx) => {
      const existing = await getDocs(query(collection(db,"suktas")));
      if (existing.docs.some((d) => normalizeName(d.data().name) === normalizeName(proposedName))) {
        throw new Error("हे सूक्त आधीच सुचवलेले किंवा उपलब्ध आहे. खालील सूची तपासा.");
      }
      tx.set(suktaRef, {
        name:proposedName, description:$("suggestionDescription").value.trim(),
        reference:$("suggestionReference").value.trim(), status:"available",
        submittedBy:currentUser.uid, submittedByName:currentUser.displayName || "",
        submittedByEmail:currentUser.email || "", createdBy:currentUser.uid, createdAt:serverTimestamp()
      });
    });
    $("suggestionForm").reset(); status($("suggestionStatus"),"सूक्त योगदान सूचीमध्ये जोडले आहे. आता कोणीही त्यासाठी योगदान देऊ शकते.");
  } catch (error) { status($("suggestionStatus"),friendlyError(error),true); }
  finally { button.disabled = false; }
});
$("submissionForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button[type=submit]");
  const suktaId = $("submissionSuktaId").value;
  button.disabled = true; status($("submissionStatus"),"योगदान सादर करत आहोत…");
  try {
    const suktaRef = doc(db,"suktas",suktaId), submissionRef = doc(collection(db,"suktaSubmissions"));
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(suktaRef);
      if (!snap.exists() || snap.data().status !== "available") throw new Error("या सूक्तासाठी आधीच योगदान सादर झाले आहे. सूची refresh करा.");
      const sukta = snap.data();
      const mantraRefs = parseMantraRefs($("mantraRefs").value);
      tx.set(submissionRef, {suktaId, suktaName:sukta.name, mantraRefs,
        notes:$("contentNotes").value.trim(), status:"pending", submittedBy:currentUser.uid,
        submittedByName:currentUser.displayName || "", submittedByEmail:currentUser.email || "", createdAt:serverTimestamp()});
      tx.update(suktaRef, {status:"submitted", submissionId:submissionRef.id, submittedBy:currentUser.uid, submittedAt:serverTimestamp()});
    });
    $("submissionDialog").close(); $("submissionForm").reset();
  } catch (error) { status($("submissionStatus"),friendlyError(error),true); }
  finally { button.disabled = false; }
});
$("closeSubmission").addEventListener("click",()=>$("submissionDialog").close());
$("closeView").addEventListener("click",()=>$("viewDialog").close());
$("refreshButton").addEventListener("click",() => { renderSuktas(); renderAdmin(); });

if (!firebaseConfigured) {
  showSignedOut("Firebase जोडलेले नाही. contribute/firebase-config.js तपासा.");
  signInButton.disabled = true;
} else {
  try {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app); db = getFirestore(app);
    const provider = new GoogleAuthProvider(); provider.setCustomParameters({prompt:"select_account"});
    // Match the reader's local persistence and wait for Firebase to restore the
    // existing Google session before deciding whether to show the sign-in panel.
    const persistenceReady = setPersistence(auth,browserLocalPersistence).catch((error) => {
      status(authStatus,friendlyError(error),true); throw error;
    });
    await persistenceReady;
    try { await getRedirectResult(auth); }
    catch (error) { status(authStatus,friendlyError(error),true); }

    onAuthStateChanged(auth, async (user) => {
      currentUser = user;
      if (!user) { isAdmin = false; $("adminPanel").hidden = true; showSignedOut(); return; }
      stopListeners();
      try {
        const accessSnap = await getDoc(doc(db,"readerAccess",user.uid));
        if (!accessSnap.exists() || accessSnap.data().enabled !== true) {
          requestAccessButton.hidden = false;
          requestAccessButton.onclick = async () => {
            requestAccessButton.disabled = true;
            status(requestAccessStatus, "प्रवेश विनंती पाठवत आहोत…");
            try {
              const requestRef = doc(db, "accessRequests", user.uid);
              const existing = await getDoc(requestRef);
              if (existing.exists() && existing.data().status === "pending") {
                status(requestAccessStatus, "आपली विनंती आधीच पाठवली आहे. प्रशासकाच्या मंजुरीची प्रतीक्षा करा.");
              } else {
                await setDoc(requestRef, {
                  uid:user.uid, email:user.email || "", displayName:user.displayName || "",
                  status:"pending", requestedAt:serverTimestamp()
                }, {merge:true});
                status(requestAccessStatus, "प्रवेश विनंती पाठवली आहे. मंजुरी मिळाल्यावर याच Google खात्याने पुन्हा प्रवेश करा.");
                requestAccessButton.hidden = true;
              }
            } catch (error) { status(requestAccessStatus, friendlyError(error), true); }
            finally { requestAccessButton.disabled = false; }
          };
          const requestSnap = await getDoc(doc(db, "accessRequests", user.uid));
          if (requestSnap.exists() && requestSnap.data().status === "pending") {
            requestAccessButton.hidden = true;
            status(requestAccessStatus, "आपली प्रवेश विनंती प्राप्त झाली आहे. प्रशासकाच्या मंजुरीची प्रतीक्षा करा.");
          }
          loginPanel.hidden = true; accountPanel.hidden = false; portal.hidden = true;
          userName.textContent = user.displayName || "Google account";
          userEmail.textContent = user.email || "";
          if (user.photoURL) { userPhoto.src = user.photoURL; userPhoto.hidden = false; }
          else userPhoto.hidden = true;
          status(accountStatus,"या खात्यासाठी अद्याप संकेतस्थळाचा प्रवेश मंजूर नाही. खालील बटणाद्वारे प्रवेशाची विनंती करा.",true);
          signOutButton.disabled = false;
          $("adminPanel").hidden = true;
          return;
        }
        showSignedIn(user);
        const adminSnap = await getDoc(doc(db,"admins",user.uid));
        isAdmin = adminSnap.exists();
        $("adminPanel").hidden = !isAdmin;
        subscribeData();
        status(accountStatus,isAdmin ? "आपण प्रशासक म्हणून प्रवेश केला आहे." : "आपण योगदानकर्ता म्हणून प्रवेश केला आहे.");
      } catch (error) {
        loginPanel.hidden = true; accountPanel.hidden = false; portal.hidden = true;
        status(accountStatus,friendlyError(error),true);
      }
    }, (error) => showSignedOut(friendlyError(error)));
    signInButton.addEventListener("click",async () => {
      signInButton.disabled = true; status(authStatus,"Google खात्याशी जोडत आहोत…");
      try {
        await persistenceReady;
        if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) await signInWithRedirect(auth,provider);
        else await signInWithPopup(auth,provider);
      } catch (error) { status(authStatus,friendlyError(error),true); signInButton.disabled = false; }
    });
    signOutButton.addEventListener("click",async () => {
      signOutButton.disabled = true;
      try { await signOut(auth); } catch (error) { status(accountStatus,friendlyError(error),true); }
      finally { signOutButton.disabled = false; }
    });
  } catch (error) { showSignedOut(friendlyError(error)); signInButton.disabled = true; }
}
