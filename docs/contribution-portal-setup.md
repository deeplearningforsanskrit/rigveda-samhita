# Contribution portal: Firestore setup

The contribution portal uses Firebase Authentication (Google) and Cloud Firestore. GitHub Pages remains the static frontend; no application server or Firebase Storage is required.

## 1. Enable Firestore

1. Open the Firebase project `rigveda-samhita-contributions`.
2. Open **Firestore Database** and create a database. Choose a region close to the primary contributors.
3. Open the **Rules** tab and publish the contents of the repository's `firestore.rules` file.
4. Keep the project on the Spark/no-cost plan while using Firestore within its free quotas. Do not enable Storage or upgrade to Blaze for this workflow.

## 2. Make your Google account an administrator

1. Sign in once at `/contribute/` using the Google account that will administer contributions.
2. In Firebase Console → Authentication → Users, find that account and copy its **User UID**.
3. In Firestore Data, create a collection named `admins`.
4. Create a document whose **document ID is exactly that User UID**. Add a field `role` (string) with value `admin`.
5. Sign out and sign in again on the contribution page. The admin dashboard should now appear.

Admin membership is deliberately not self-service. Firestore Rules allow a user to read their own admin record but prevent all client-side writes to the `admins` collection. Add/remove administrators only through the Firebase Console.

## 3. Workflow and collections

- `suktaSuggestions/{autoId}`: contributor suggestions, initially `pending`; an admin approves or rejects them.
- `suktas/{suggestionId}`: the approved Sukta work item. Its status is `available`, `submitted`, or `published`.
- `suktaSubmissions/{autoId}`: submitted content, visible to signed-in contributors while awaiting review. The Sukta is atomically moved from `available` to `submitted`, preventing a second submission from winning the same task.
- `admins/{uid}`: manually provisioned administrator membership.

A rejected content submission remains in the history with status `rejected`, and its Sukta returns to `available`. Approval publishes the admin-reviewed final text into the Sukta document's `publishedContent` field and marks the submission `approved`.

## 4. Publication into the reader

This milestone stores the approved final text in Firestore; it does **not** automatically rewrite the static reader JSON files. After reviewing the workflow, a separate publishing/export step can map approved records to the reader's existing mantra JSON schema and create a reviewed GitHub change. Do not paste raw contributor submissions directly into the production JSON.

## 5. Testing checklist

- Sign in as an ordinary contributor; submit a Sukta suggestion.
- Sign in as the administrator; approve it and confirm it appears in the available list.
- Sign in as a contributor; submit content and confirm the Sukta changes to **Submitted · approval pending**.
- Sign in as a second contributor; confirm the submitted content is viewable and the Sukta cannot be submitted again.
- As admin, approve with an edit and confirm the Sukta is marked **Published**.
- Test rejection and confirm the Sukta returns to **Available**.
- Verify that a non-admin cannot write to the admin queue or change review statuses.

If a page reports `permission-denied`, check that the published Firestore Rules match `firestore.rules`, and that the administrator UID document was created exactly as described.
