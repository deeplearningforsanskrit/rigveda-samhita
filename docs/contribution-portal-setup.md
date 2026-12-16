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
- `suktaSubmissions/{autoId}`: submitted lists of existing mantra IDs (for example `01.003.02`), visible to signed-in contributors while awaiting review. The Sukta is atomically moved from `available` to `submitted`, preventing duplicate submissions.
- `publishedSuktas/{suktaId}`: admin-approved Suktani collection definitions, publicly readable by the reader. Each document contains `sections` grouped by Mandala and Sukta, with mantra numbers.
- `admins/{uid}`: manually provisioned administrator membership.

A rejected submission remains in history and returns its Sukta to `available`. On approval, the admin can edit the mantra-ID list. The portal converts it into the reader's existing Suktani `sections` format and writes a `publishedSuktas` record. The reader merges approved records into its Suktani list; mantra text continues to come from the existing Rigveda datasets.

## 4. Publication into the reader

The reader loads only `publishedSuktas` records with status `published` from Firestore and merges them into its existing Suktani navigation. Approved collections point to existing mantra IDs, so mantra text remains sourced from the site's current script-specific Rigveda JSON datasets. The JSON datasets are not rewritten.

## 5. Testing checklist

- Sign in as an ordinary contributor; submit a Sukta suggestion.
- Sign in as the administrator; approve it and confirm it appears in the available list.
- Sign in as a contributor; submit content and confirm the Sukta changes to **Submitted · approval pending**.
- Sign in as a second contributor; confirm the submitted content is viewable and the Sukta cannot be submitted again.
- As admin, approve with an edit and confirm the Sukta is marked **Published**.
- Test rejection and confirm the Sukta returns to **Available**.
- Verify that a non-admin cannot write to the admin queue or change review statuses.

If a page reports `permission-denied`, check that the published Firestore Rules match `firestore.rules`, and that the administrator UID document was created exactly as described.
