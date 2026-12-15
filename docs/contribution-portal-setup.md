# Contribution portal setup

The first contribution-portal milestone adds Google sign-in without changing the reader or its data-loading/cache behavior.

## 1. Create the Firebase project

1. Open https://console.firebase.google.com/ and create a project.
2. Add a Web app to the project.
3. Copy its Firebase web configuration into `contribute/firebase-config.js`.
4. In **Authentication → Sign-in method**, enable **Google**.
5. In **Authentication → Settings → Authorized domains**, add the production GitHub Pages host:
   - `deeplearningforsanskrit.github.io`
   - Add any custom domain used by the site, if applicable.
6. Keep the Firebase project on the no-cost plan while evaluating the initial portal.

## 2. Test the sign-in page

Open `/contribute/` on the deployed site. Sign in should return to the contribution page and show the Google account name and email. Sign out should return to the sign-in panel.

For PR previews, the preview host is still under `github.io`; verify the actual hostname in the browser and add it to Authorized domains if Firebase requires it.

## 3. Security and next milestone

This first milestone only authenticates the visitor. It does not yet create contributor profiles, expose tasks, or accept submissions. Do not treat a successful Google sign-in as authorization to claim tasks.

Before enabling the task board, add Firestore and Security Rules so:
- signed-in users can read the public task register;
- only the task owner can submit their work;
- a task can only be claimed once through a transaction;
- only administrators can create tasks, change ownership, or approve submissions;
- administrator privileges are assigned explicitly and never inferred from a client-side email check.

The initial Firestore schema and rules will be added in the task-allocation milestone.
