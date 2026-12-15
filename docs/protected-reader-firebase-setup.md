# Protected reader: Firebase setup

The reader now waits for Firebase Authentication and an explicit per-account access record before requesting mantra data. The four reader datasets are loaded from Firebase Storage with the authenticated Firebase Storage SDK; the browser does not use public download URLs.

## Firebase project

Use the existing project configured in `contribute/firebase-config.js`:
`rigveda-samhita-contributions`.

Enable these products in the Firebase console:
- Authentication: Google provider.
- Cloud Firestore: create the default database.
- Storage: create the default bucket.

The web app configuration is shared with the contribution portal. Do not add service-account keys or other private credentials to this repository.

## Deploy the security rules

Install the Firebase CLI locally, authenticate with an account that administers this Firebase project, then run from the repository root:

```sh
firebase use rigveda-samhita-contributions
firebase deploy --only firestore:rules,storage
```

The checked-in `firestore.rules` and `storage.rules` are intentionally restrictive:
- A user can read only their own `readerAccess/{uid}` document.
- Only a document with `enabled: true` grants reader access.
- Only the four named JSON files under `reader/` can be read by an approved account.
- Browser clients cannot write reader content or access any other Storage object.

## Upload the reader datasets

In Firebase Console → Storage, create the `reader` folder and upload these files using the exact names:

- `reader/rigveda.json`
- `reader/rigveda_kannada.json`
- `reader/rigveda_telugu.json`
- `reader/suktas.json`

Use the corresponding files from the repository checkout. Do not make these objects public and do not create public download links. The app uses authenticated SDK reads, so Firebase Storage Rules are evaluated on each request.

## Approve a reader account

1. In Firebase Authentication → Users, locate the person after their first Google sign-in and copy their Firebase UID.
2. In Firestore, create a collection named `readerAccess`.
3. Create a document whose document ID is exactly that UID.
4. Add the boolean field `enabled` with value `true`.

To revoke access, change `enabled` to `false` or delete that user's access document. The user must sign in again / reload for the change to be reflected in the reader UI; Storage Rules deny subsequent data reads once access is revoked.

## Important: do not merge the gate until the migration is complete

The current public GitHub branch still contains the original root-level JSON datasets. Removing the app's references to those files does **not** make those copies private. Before merging this protected-reader change:

1. Upload all four datasets to Firebase Storage.
2. Verify that an approved account can read the reader and an unapproved account cannot.
3. Remove the root-level JSON copies from the public repository and ensure they are no longer present in the deployed site or service-worker cache.
4. Review the repository's public Git history. These datasets were committed previously, so deleting the current files alone does not erase historical copies; if historical confidentiality is required, the repository history must also be rewritten and old caches/artifacts invalidated.

Until these steps are complete, treat the data as public. GitHub Pages remains the static frontend; Firebase provides identity, authorization, and protected data delivery. No dedicated application server is introduced.
