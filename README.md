# AI Legal Advisor

An early-stage project to help people understand legal questions and prepare for conversations with a qualified lawyer.

## Proposed first milestone

- Ask which jurisdiction applies and what the user wants to understand.
- Explain relevant legal concepts in plain language with links to official sources.
- Flag missing facts and suggest questions to bring to a lawyer.

## Development status

Project initialized. The platform, AI provider, and supported jurisdictions are open decisions. Use fictional examples for development and keep personal legal documents out of version control.

## Current build

React and Bun provide the chat interface. The Spring Boot API handles follow-ups,
routes by topic and jurisdiction, and returns citation cards. The bundled catalog
is an unreviewed development fixture. California includes housing and contract
entries, and Maharashtra currently includes an India Code contract entry.
Unsupported combinations return a coverage message.

### Run locally

Use Java 21, Maven 3.9, and Bun 1.5.0. In one terminal run
`PORT=8090 mvn spring-boot:run`. In another, run
`cd frontend && bun install --frozen-lockfile && bun --bun run dev`.
The Vite development server proxies API calls to the backend.

### Prepare the catalog and AI

The .NET 10 job stages immutable snapshots of allowlisted official sources.
Run `dotnet run --project ingestion -- src/main/resources/sources.json snapshots`
and inspect the snapshots before approving entries. The snapshot directory is
local working data and should stay outside version control.

After legal review, use a reviewed JSON catalog with `SOURCE_CATALOG`.
To load it into PostgreSQL, run the Java application once with `DATABASE_URL`,
`DB_USER`, `DB_PASSWORD`, and `IMPORT_CATALOG=true`, then restart with import
disabled. Set `GOOGLE_CLOUD_PROJECT`, `VERTEX_REGION`, and `VERTEX_MODEL` and
supply Application Default Credentials to enable generated explanations for
reviewed sources. With no model configuration or with draft entries, the chat
shows catalog references.

### Production deployment

Push to main to deploy https://legal.shenmareparas.tech via GitHub Actions.
Changes in frontend/ or firebase.json publish frontend/dist to Firebase Hosting.
Hosting forwards /api/** to Cloud Run in asia-south1 and serves index.html for
client routes. Changes in src/, pom.xml, Dockerfile or .dockerignore rebuild
only the API container. When both change, Hosting deploys first. Other files
skip both jobs. Firestore rules and ingestion remain separate.

Changes to .github/scripts/deploy-web.sh or deploy-api.sh also run the
corresponding job. Queued jobs skip work superseded by newer component changes.
The frontend checks the build and routing before publishing. The API runs
Maven tests inside Docker. Failed post-release checks restore the previous
Hosting version or route traffic to the previous Cloud Run revision.
Check the Deploy
production workflow for results. Revert the affected files on main to roll back.
Google authentication uses workload identity federation restricted to this
repository, workflow path and main push events. No service account key is needed.

### Accounts and chat history

Open `/login` to sign up, log in, or request a password reset through
Firebase Authentication. Guest conversations stay in the current page.
Signing in starts a fresh session and discards guest messages. Use the left sidebar to search, resume, or delete conversations. On small
screens, open the sidebar with the menu button. Select **View profile** to
edit your display name or log out. History loads 25 chats at a time. Searching
reads all chats for the signed-in account and matches questions and replies. Each chat holds up to 100
question and answer pairs, including source cards, subject to Firestore's
document size limit. The app has no automatic chat expiration.

The Firebase web configuration in `frontend/firebase-config.json` identifies
the deployed project. Local development uses the same services by default.
Use fictional test data or substitute a development project's web config.
Never put service account credentials in the frontend.

Cloud Firestore stores one document per conversation under
`users/{uid}/chats/{chatId}`. The deployed `firestore.rules` restrict access to
the signed-in owner and require a revision increment on updates. Publish rule
changes separately in Firebase Console → Firestore Database → Rules.
Cloud Run deployments only update the application. The questions endpoint
still accepts guest requests and does not retrieve saved conversations.

### Chat documents

Signed-in users can drag files into chat or use **Attach**. Sending accepts
up to three redacted PDFs, DOCX files or UTF-8 TXT files totaling 4 MiB.
The browser reads the first 50 PDF pages at most. It sends up to 12,000
characters shared across attachments with that message for topic and
source matching. Images and scanned pages have no OCR. The catalog-only
deployment does not generate document summaries.

**Files** shows the active chat's documents. **View profile → All documents**
lists every upload for the account. Deletion removes the original and its
metadata from both views, retaining the conversation. Deleting a conversation
also deletes its uploads. Firestore keeps metadata under
`users/{uid}/files/{fileId}` with private 768 KiB binary chunks in `parts`.
Upload writes commit together with the chat revision. The original file can
be downloaded through the authenticated client without a public URL.
