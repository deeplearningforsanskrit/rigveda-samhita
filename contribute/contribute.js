import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup,
  signInWithRedirect, getRedirectResult, signOut, setPersistence, browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, onSnapshot, query, orderBy,
  addDoc, runTransaction, writeBatch, serverTimestamp, deleteField
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig, firebaseConfigured } from "./firebase-config.js";

const $ = (id) => document.getElementById(id);
const loginPanel = $("loginPanel"), accountPanel = $("accountPanel"), portal = $("portal");
const signInButton = $("googleSignIn"), signOutButton = $("signOut");
const authStatus = $("authStatus"), accountStatus = $("accountStatus");
const userName = $("userName"), userEmail = $("userEmail"), userPhoto = $("userPhoto");
let auth, db, currentUser = null, isAdmin = false, unsubscribers = [];
let suktas = [], suggestions = [], submissions = [];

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
  const refs = String(value || "").split(/[\\s,;]+/).map((ref) => ref.trim()).filter(Boolean);
  if (!refs.length) throw new Error("किमान एक मंत्र क्रमांक द्या.");
  if (refs.some((ref) => !/^\\d{2}\\.\\d{3}\\.\\d{2}$/.test(ref))) {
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
  return [...groups.values()].map((section) => ({...section,mantras:section.mantras.sort((a,b)=>a-b}))
    ).sort((a,b)=>a.mandala-b.mandala || a.sukta-b.sukta);
}
function parseMantraRefs(value) {
  const refs = String(value || "").split(/[\\s,;]+/).map((ref) => ref.trim()).filter(Boolean);
  if (!refs.length) throw new Error("किमान एक मंत्र क्रमांक द्या.");
  if (refs.some((ref) => !/^\\d{2}\\.\\d{3}\\.\\d{2}$/.test(ref))) throw new Error("मंत्र क्रमांक 01.003.02 या स्वरूपात असावा.");
  if (new Set(refs).size !== refs.length) throw new Error("एकच मंत्र क्रमांक एकापेक्षा जास्त वेळा दिला आहे.");
  return refs;
}
function mantraRefsToSections(refs) {
  const groups = new Map();
  for (const ref of refs) {
    const [mandala, sukta, mantra] = ref.split(".").map(Number), key = mandala + "." + sukta;
    if (!groups.has(key)) groups.set(key, {mandala, sukta, mantras:[]});
    groups.get(key).mantras.push(mantra);
  }
  return [...groups.values()].map((section) => ({...section,mantras:section.mantras.sort((a,b)=>a-b)}))
    .sort((a,b)=>a.mandala-b.mandala || a.sukta-b.sukta);
}
function makeSuktaSlug(name, id) {
  const base = String(name || "sukta").normalize("NFKC").trim()
    .replace(/[^\\p{L}\\p{N}]+/gu,"-").replace(/^-|-$/g,"").toLowerCase();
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
  const pending = suggestions.filter((item) => item.status === "pending");
  if (!pending.length) { list.innerHTML = '<p class="empty-state">सध्या तपासणीसाठी सूचना नाहीत.</p>'; return; }
  list.innerHTML = pending.map((item) =>
    '<article class="entry-card"><div class="entry-main"><h3>' + escapeHtml(item.name) + '</h3>' +
    (item.description ? '<p>' + escapeHtml(item.description) + '</p>' : '') +
    '<span class="meta"><span class="pill pending-pill">प्रशासक तपासणी बाकी</span> · ' + dateLabel(item.createdAt) + '</span></div></article>'
  ).join("");
}
function renderSuktas() {
  const list = $("suktaList");
  if (!suktas.length) { list.innerHTML = '<p class="empty-state">सध्या कोणतेही सूक्त उपलब्ध नाही.</p>'; return; }
  list.innerHTML = suktas.map((sukta) => {
    const submitted = sukta.status === "submitted" || sukta.status === "published";
    const state = sukta.status === "available" ? '<span class="pill open-pill">योगदानासाठी उपलब्ध</span>' :
      sukta.status === "submitted" ? '<span class="pill pending-pill">योगदान सादर · तपासणी बाकी</span>' :
      '<span class="pill published-pill">प्रकाशित</span>';
    const action = submitted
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
  const suggestionQueue = $("suggestionQueue"), submissionQueue = $("submissionQueue");
  const pendingSuggestions = suggestions.filter((item) => item.status === "pending");
  const pendingSubmissions = submissions.filter((item) => item.status === "pending");
  suggestionQueue.innerHTML = pendingSuggestions.length ? pendingSuggestions.map((item) =>
    '<article class="queue-card"><h4>' + escapeHtml(item.name) + '</h4><p>' + escapeHtml(item.description || "वर्णन दिलेले नाही") + '</p><small>' + escapeHtml(item.submittedByName || item.submittedByEmail || "") + '</small><div class="button-row"><button class="primary-button small-button" data-approve-suggestion="' + item.id + '">मंजूर करा</button><button class="text-button" data-reject-suggestion="' + item.id + '">नाकारा</button></div></article>'
  ).join("") : '<p class="empty-state">प्रलंबित सूचना नाहीत.</p>';
  submissionQueue.innerHTML = pendingSubmissions.length ? pendingSubmissions.map((item) =>
    '<article class="queue-card"><h4>' + escapeHtml(item.suktaName) + '</h4><p>' + escapeHtml((item.mantraRefs || []).join(", ")) + '</p><small>' + escapeHtml(item.submittedByName || item.submittedByEmail || "") + '</small><div class="button-row"><button class="text-button" data-admin-view="' + item.id + '">पूर्ण मजकूर</button><button class="primary-button small-button" data-approve-submission="' + item.id + '">मंजूर / प्रकाशित</button><button class="text-button" data-reject-submission="' + item.id + '">नाकारा</button></div></article>'
  ).join("") : '<p class="empty-state">तपासणीसाठी योगदान नाही.</p>';
  suggestionQueue.querySelectorAll("[data-approve-suggestion]").forEach((b) => b.addEventListener("click", () => approveSuggestion(b.dataset.approveSuggestion)));
  suggestionQueue.querySelectorAll("[data-reject-suggestion]").forEach((b) => b.addEventListener("click", () => rejectSuggestion(b.dataset.rejectSuggestion)));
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
    section("मंत्र क्रमांक", (item.finalMantraRefs || item.mantraRefs || []).join("\\n")) +
    section("टीप / संदर्भ", item.notes) +
    ((item.finalMantraRefs && JSON.stringify(item.finalMantraRefs) !== JSON.stringify(item.mantraRefs)) ? section("प्रशासकाने संपादित केलेली अंतिम मंत्रसूची", item.finalMantraRefs.join("\\n")) : "");
  $("viewDialog").showModal();
}
async function approveSuggestion(id) {
  const suggestionRef = doc(db, "suktaSuggestions", id);
  const suktaRef = doc(db, "suktas", id);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(suggestionRef);
    if (!snap.exists() || snap.data().status !== "pending") throw new Error("ही सूचना आधीच तपासली गेली आहे.");
    const item = snap.data();
    tx.set(suktaRef, {name:item.name, description:item.description || "", reference:item.reference || "",
      status:"available", createdAt:serverTimestamp(), createdBy:currentUser.uid, sourceSuggestionId:id});
    tx.update(suggestionRef, {status:"approved", reviewedAt:serverTimestamp(), reviewedBy:currentUser.uid});
  });
}
async function rejectSuggestion(id) {
  await (await import("https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js")).updateDoc(doc(db,"suktaSuggestions",id), {
    status:"rejected", reviewedAt:serverTimestamp(), reviewedBy:currentUser.uid
  });
}
async function approveSubmission(id) {
  const item = submissions.find((entry) => entry.id === id);
  if (!item) return;
  const edited = window.prompt("प्रकाशित करावयाची अंतिम मंत्रसूची तपासा / आवश्यक बदल करा (प्रत्येक ओळीत एक ID):", (item.mantraRefs || []).join("\\n"));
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
  unsubscribers.push(onSnapshot(query(collection(db,"suktas"),orderBy("name")), (snap) => {
    suktas = snap.docs.map((d) => ({id:d.id,...d.data()})); renderSuktas();
  }, (error) => status(accountStatus,friendlyError(error),true)));
  unsubscribers.push(onSnapshot(query(collection(db,"suktaSuggestions"),orderBy("createdAt","desc")), (snap) => {
    suggestions = snap.docs.map((d) => ({id:d.id,...d.data()})); renderPublicSuggestions(); renderAdmin();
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
    const duplicate = [...suggestions, ...suktas].some((item) => normalizeName(item.name) === normalizeName(proposedName));
    if (duplicate) {
      status($("suggestionStatus"),"हे सूक्त आधीच सुचवलेले किंवा उपलब्ध आहे. खालील सूची तपासा.",true);
      return;
    }
    await addDoc(collection(db,"suktaSuggestions"), {
      name:proposedName, description:$("suggestionDescription").value.trim(),
      reference:$("suggestionReference").value.trim(), status:"pending", submittedBy:currentUser.uid,
      submittedByName:currentUser.displayName || "", submittedByEmail:currentUser.email || "", createdAt:serverTimestamp()
    });
    event.currentTarget.reset(); status($("suggestionStatus"),"सूक्त सूचना प्रशासकाकडे तपासणीसाठी पाठवली आहे.");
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
    $("submissionDialog").close(); event.currentTarget.reset();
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
    onAuthStateChanged(auth, async (user) => {
      currentUser = user;
      if (!user) { isAdmin = false; $("adminPanel").hidden = true; showSignedOut(); return; }
      showSignedIn(user);
      try {
        const adminSnap = await getDoc(doc(db,"admins",user.uid));
        isAdmin = adminSnap.exists();
        $("adminPanel").hidden = !isAdmin;
        subscribeData();
        status(accountStatus,isAdmin ? "आपण प्रशासक म्हणून प्रवेश केला आहे." : "आपण योगदानकर्ता म्हणून प्रवेश केला आहे.");
      } catch (error) { status(accountStatus,friendlyError(error),true); }
    }, (error) => showSignedOut(friendlyError(error)));
    const persistenceReady = setPersistence(auth,browserLocalPersistence).catch((error) => {
      status(authStatus,friendlyError(error),true); throw error;
    });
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
    getRedirectResult(auth).catch((error) => status(authStatus,friendlyError(error),true));
  } catch (error) { showSignedOut(friendlyError(error)); signInButton.disabled = true; }
}
