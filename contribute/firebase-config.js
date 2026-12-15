// Firebase web-app configuration.
// This configuration is not a password or private key. It identifies your Firebase project.
// Replace the placeholder values after creating the Firebase project and registering a Web app.
export const firebaseConfig = {
  apiKey: "REPLACE_WITH_FIREBASE_API_KEY",
  authDomain: "REPLACE_WITH_PROJECT_ID.firebaseapp.com",
  projectId: "REPLACE_WITH_PROJECT_ID",
  appId: "REPLACE_WITH_FIREBASE_APP_ID"
};

export const firebaseConfigured = Object.values(firebaseConfig).every(
  (value) => typeof value === "string" &&
    value.length > 0 &&
    !value.startsWith("REPLACE_WITH")
);
