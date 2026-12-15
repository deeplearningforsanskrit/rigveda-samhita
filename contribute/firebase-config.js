// Firebase web-app configuration.
// These values identify the Firebase project and are intended for browser use.
// Do not put service-account credentials or private keys in this file.
export const firebaseConfig = {
  apiKey: "AIzaSyBkUC1Irw9i3XNm_e9q4NxZUM1EiiWjNck",
  authDomain: "rigveda-samhita-contributions.firebaseapp.com",
  projectId: "rigveda-samhita-contributions",
  storageBucket: "rigveda-samhita-contributions.firebasestorage.app",
  messagingSenderId: "1088985940905",
  appId: "1:1088985940905:web:7703b942c89856ac413ab8",
  measurementId: "G-RXNYKSM2DL"
};

export const firebaseConfigured = Object.values(firebaseConfig).every(
  (value) => typeof value === "string" &&
    value.length > 0 &&
    !value.startsWith("REPLACE_WITH")
);
