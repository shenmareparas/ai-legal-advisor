# AI Legal Advisor

An early-stage project to help people understand legal questions and prepare for conversations with a qualified lawyer.

[Open the live app](https://legal.shenmareparas.tech) · [Deployment history](https://github.com/shenmareparas/ai-legal-advisor/actions/workflows/deploy.yml)

## Current coverage

React and Bun provide the chat interface. The Spring Boot API handles follow-ups,
routes by topic and jurisdiction, and returns citation cards. The bundled catalog
is an unreviewed development fixture. California includes housing and contract
entries, and Maharashtra currently includes an India Code contract entry.
Unsupported combinations return a coverage message.

### Run locally

Install Java 21, Maven 3.9 and Bun 1.5.0. Start the API from the repository root in PowerShell.

```powershell
$env:PORT = '8090'
mvn spring-boot:run
```

In Bash, use `PORT=8090 mvn spring-boot:run`. Start Vite in a second terminal from the repository root.

```sh
cd frontend
bun install --frozen-lockfile
bun --bun run dev
```

Open [localhost:5173](http://localhost:5173). Vite proxies `/api` to port 8090.
The [local health endpoint](http://localhost:8090/api/v1/health) should return `UP`.

**Local login and saved chats use production Firebase by default.** Use fictional data or a separate Firebase project for testing.

### Run tests

Run `mvn test` at the repository root. In `frontend/`, install dependencies as above,
then run `bun --bun run build` followed by `bun test build.test.ts`.
The frontend tests read the generated assets in `dist/` and check Firebase routing.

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

The [production workflow](.github/workflows/deploy.yml) checks each push to `main` in GitHub Actions.

| Changed paths | Deployment |
| --- | --- |
| `frontend/**`, `firebase.json`, `.github/scripts/deploy-web.sh` | Publish `frontend/dist` to Firebase Hosting |
| `src/**`, `pom.xml`, `Dockerfile`, `.dockerignore`, `.github/scripts/deploy-api.sh` | Build the API image and update Cloud Run in Mumbai |
| Both groups | Deploy the frontend first, then the API if the frontend succeeds |
| Other paths only | Skip both deployments, including for documentation-only pushes |

Firebase Hosting forwards `/api/**` to Cloud Run and serves `index.html` for client routes.
Firestore rules and ingestion have separate release processes. GitHub authenticates
through Workload Identity Federation without a stored service account key.

Each component has its own deployment queue. Jobs skip builds when a newer push
has changed that component. GitHub Actions caches Bun packages and Docker layers,
including Maven dependencies. Both jobs run their tests before publishing.

After publishing, the frontend checks `/`, `/chat` and `/login` against the built HTML.
The API checks health and the response to an empty question. If retries fail,
the affected job attempts to restore its previous release and reports failure.
Check the workflow logs and [live API health](https://legal.shenmareparas.tech/api/v1/health),
then fix or revert the affected files on `main`.

### Monitoring and costs

[Cloud Monitoring](https://console.cloud.google.com/monitoring/uptime?project=shenmareparas-legal-advisor)
checks the public API every 10 minutes from three regions. Two failed locations
trigger an email alert. The monthly project budget sends alerts at ₹500, ₹900
and ₹1,000. Spending can continue beyond the budget.

Cloud Run can scale to zero. The service limit is three instances and the
revision limit is two. Artifact Registry keeps the three newest matching image
versions and schedules older ones for deletion. See the [operations guide](.agents/project%20context.md)
for verification and recovery.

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
