# AI Legal Advisor

An early-stage project to help people understand legal questions and prepare for conversations with a qualified lawyer.

[Open the live app](https://legal.shenmareparas.tech) · [Deployment history](https://github.com/shenmareparas/ai-legal-advisor/actions/workflows/deploy.yml)

## Release status

Catalog search works without a model or Google Cloud credentials. Ollama
requires a local backend. Production has Google sign-in and administration
enabled. Gemini requires separate configuration. See the [deployment history](https://github.com/shenmareparas/ai-legal-advisor/actions/workflows/deploy.yml)
for the latest production rollout.

| Area | Features | Verification before use |
| --- | --- | --- |
| [Answer sources](#choose-an-answer-source) | Catalog ranking, Ollama and Gemini connectors, streamed responses and citation checks | Test the selected model and confirm legal review of the source material |
| [Accounts](#accounts-and-chat-history) | Email and password, Google sign-in and profile linking or unlinking | Test both sign-in methods and password confirmation on an authorized test domain |
| [Administration](#administration) | Usage, source review, feedback and feature controls | Verify the admin claim, runtime access and file-size index |
| [Chat tools](#temporary-chats-edits-and-exports) | Temporary chats, question editing, copying, text downloads and browser PDF printing | Check print layout and test saved-chat edits against a test Firebase project |
| [Document review](#document-review) | Browser OCR, key passages, clause flags and text comparison | Verify extracted wording against the originals, especially amounts and dates |
| [My cases](#my-cases) | Linked chats and evidence, timelines, tasks, calendar reminders and lawyer briefs | Publish the case access rules separately before rolling out the frontend |

## Administration

The dashboard at `/admin` and member feedback require server configuration. With
`ADVISOR_FIREBASE_PROJECT` unset, admin data stays unavailable and the app skips
operations tracking. Test with a separate Firebase project first.

1. Set `ADVISOR_FIREBASE_PROJECT` to the Firebase project ID used by the browser.
   Use Application Default Credentials on the server with Firestore read/write
   access and permission to read Firebase Auth users for revocation checks.
   Keep service credentials out of the frontend.
2. From a trusted Firebase Admin SDK environment, read the intended user's
   existing custom claims and merge in the boolean `admin: true`. Setting
   custom claims replaces the entire map. The dashboard cannot grant access.
3. Sign in again to refresh the ID token and open `/admin`. To remove access,
   remove the claim and revoke the user's refresh tokens.

Before loading **Overview**, enable a single-field ascending index on
`files.size` with **Collection group** scope in Firestore. Preserve the existing
collection indexes. Wait for the group index to finish building before testing
the dashboard. The storage total needs this index even with no uploaded files.

**Overview** counts saved chats, cases and uploaded file metadata. Active owners
have a chat updated within 30 days. Refreshing the dashboard reads timestamps
across all saved chats and can incur Firestore charges. Question duration and
error counters start when tracking is enabled. API health is a current check.
Uptime history and billing links require separate Google Cloud access.

**AI & billing** estimates Gemini costs from reported tokens and INR rates per
million tokens. Incomplete responses can undercount usage. Enter cloud spend
manually each UTC month. The budget is informational. The Gemini request limit
counts reserved attempts, including failures, across server instances. Zero
means unlimited. Feature switches can take about 20 seconds to propagate.

**Sources** lets admins stage changes to the bundled catalog, approve the exact
saved draft after review, or retire a source. Published changes live in Firestore.
PostgreSQL catalogs are read-only here. **Feedback** shows the latest 100
reports with category, jurisdiction, topic and optional source ID. Reports
exclude chat text, attachments and reporter identity.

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
then run `bun --bun run build` followed by `bun test`.
The frontend tests check built assets, Firebase routing, stream handling,
save eligibility, edit context and exported text. Backend tests use simulated
Ollama and Gemini packets. Neither suite requires live model credentials.

### Check the local API

With the backend running, use these PowerShell checks without sending a prompt.

```powershell
Invoke-RestMethod http://127.0.0.1:8090/api/v1/health
Invoke-RestMethod http://127.0.0.1:8090/api/v1/models
```

Expect `UP` from health. In the model response, `localEnabled` indicates whether
the backend can check Ollama, `connected` reports discovery success and `models`
lists selectable local models. A nonempty `gemini` value identifies the configured
model. A successful generation is still needed to verify Vertex permissions.

### Choose an answer source

Open **Catalog** beside the attachment button in chat. Catalog search is the
default and never calls a model. Switching providers starts a new conversation.

- **Ollama** is optional. Run Ollama on the same computer as the backend, with
  a local model already installed. For offline use, start Ollama with
  `OLLAMA_NO_CLOUD=1`. Start the API from the repository root with the local profile
  using the PowerShell commands below. Start Vite as usual. Select **Refresh**,
  choose the installed model and select **Use local model**. The API binds to
  loopback and contacts only `127.0.0.1:11434` for Ollama. This mode is disabled
  on Cloud Run. Local model chats and attachments skip Firestore saves. Firebase
  authentication and existing account history can still use the network.
- **Gemini** becomes selectable when the backend has a project and Gemini model
  configured as described below. It needs Vertex access and can incur charges.
  Selecting it sends the question, up to four earlier questions, extracted text
  and retrieved sources to Vertex AI. Model errors never switch providers.

```powershell
$env:PORT = '8090'
mvn spring-boot:run "-Dspring-boot.run.profiles=local"
```

The API filters by jurisdiction and topic and ranks up to four catalog entries.
With draft entries only, models can suggest references but cannot publish
generated legal explanations. With reviewed entries, the API streams complete
statements after checking the source ID and matching a passage in the excerpt.
An exact match establishes where the passage came from. Read the source to
check whether it supports the generated statement.
**Stop** cancels the browser request and restores the draft. Inference may
continue until the backend detects the disconnect or times out.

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
reviewed sources. Protect the API with appropriate access and usage controls
before enabling a billable model on a public deployment.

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
Firebase Authentication. **Continue with Google** uses a Firebase popup on
both login and signup.

- **Link Google.** Log in with your password, open **View profile**, choose
  **Link Google account** and select a Google account you own. Check the
  connected email under **Google linked**. Separate accounts are never merged.
- **Unlink Google.** Open **View profile**, select **Unlink Google account**,
  enter your app password and select **Confirm unlink**. This option requires
  a working email and password sign-in so you can still access your account.

Both actions preserve your user ID, chats, cases and files.

For a new environment, enable Google in Authentication
under Sign-in method, choose the support email and authorize the application
domain. For local testing, verify that `localhost` is authorized in that Firebase
project. Email and password sign-in remain available.

Guest conversations stay in the current page.
Signing in starts a fresh session and discards guest messages. Use the left sidebar to search, resume, or delete conversations. On small
screens, open the sidebar with the menu button. Select **View profile** to
edit your display name or log out. History loads 25 chats at a time. Searching
reads all chats for the signed-in account and matches questions and replies. Each saved chat holds up to 100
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

### Temporary chats, edits and exports

- Signed-in users can toggle **Temporary chat** above the conversation to start
  a blank chat without saving turns or attachments to Firestore. Temporary
  mode persists across new chats until switched off, a saved chat is opened,
  or the page reloads. Requests still reach the API and selected provider.
- **Edit question** puts a previous question into the composer. Sending it
  starts a separate saved conversation with the earlier exchanges. The original
  chat and its files stay intact. Reattach files needed for the new question.
  In guest and temporary chats, confirming the edit replaces that exchange and
  later messages after a successful response.
- **Copy answer** includes the citations. **Export chat** downloads plain text
  or opens the browser print dialog for printing or saving a PDF. Exports
  include the questions, answers and source details. They exclude the original
  attachment files. Copies you save remain on your device after chat deletion.

### My cases

Sign in and open **My cases** in the chat sidebar. Choose **New case**, enter
a title and jurisdiction, and add background, goals and questions for counsel.
Choose **Save case** after making changes. Notes and linked records are never
automatically sent to a model.

- **Records** lets you link saved chats and files from the chosen jurisdiction
  independently. Selecting a chat does not include its uploads. Open a linked
  chat or review a document without copying its contents into the case.
- **Timeline** orders events by the dates you enter. **Tasks** shows open,
  overdue and completed items. The sidebar counts tasks due today or earlier
  using the device’s local date. Confirm dates yourself. The app does not
  calculate legal deadlines.
- **Add to calendar** downloads an all-day ICS event with a generic title
  and a reminder request one day before the date. Import it into a calendar
  that supports reminders. It contains no case name or task description.
  Changes and deletions do not sync to imported events.
- **Lawyer brief** previews the notes, timeline, evidence names, questions,
  tasks, first question from each linked chat and source links. Review it before
  downloading text or printing to PDF. Original files and chat replies are
  excluded. Exported copies remain on your device.

Deleting a case removes its notes, links, events and tasks. Original chats and
documents remain in the account. If an original is deleted, its unavailable
link can be removed from the case. Each case supports 100 items per category.

**Release prerequisite.** The [Firestore rules](firestore.rules) must allow
owner-only access to `users/{uid}/cases/{caseId}`. The Hosting workflow does
not publish rules. Test updates in an emulator or isolated Firebase project
before publishing the rules separately. Local development also needs a
Firebase project with those rules to save cases.

### Document review

Choose **Review or compare documents** on the homepage or **Review files**
above the chat. Select one document for review or two versions to compare.
Each file can be up to 4 MiB. Local review works without signing in. When
signed in, you can also select **Review** beside a saved file. This fetches
the existing copy from Firestore. Review runs in the browser and does not
save a new copy, send text to a model or submit a chat message.

- **Summary** selects passages about parties, dates, amounts, obligations
  and duration. PDF excerpts include page numbers.
- **Clause flags** highlights matching phrases and questions about renewal,
  cancellation, penalties, liability, unilateral changes, disputes, restrictions
  and ownership. The English keyword checks can miss relevant clauses or match
  exceptions. They do not determine whether terms are enforceable.
- **Text** displays the extracted text and lets you download it. English OCR
  runs on PNG and JPEG images and PDF pages with no embedded text. It can miss
  text inside images on pages that also contain selectable text.
- **Compare** marks deleted and inserted text, ignoring spacing and formatting.
  Choose **Swap versions** before comparing to reverse the order. Large changes
  may display as a complete replacement.

Review covers up to 50 PDF pages and 80,000 characters per file. Check the
original files for omitted text, scan errors and formatting changes. OCR
downloads its worker, engine and English language data from the application
when needed. The guardrails for reviewed legal sources still apply in chat.

### Chat documents

Signed-in users can drag files into chat or use **Attach**. Sending accepts
up to three redacted PDF, DOCX, UTF-8 TXT, PNG or JPEG files totaling 4 MiB.
The browser reads the first 50 PDF pages at most. It sends up to 12,000
characters shared across attachments with that message for source matching
and, when selected, model processing. This includes text recognized by OCR.
Use **Review files** to inspect a scan before sending it.

For saved chats, **Files** shows the active chat's documents. **View profile → All documents**
lists every upload for the account. Deletion removes the original and its
metadata from both views, retaining the conversation. Deleting a conversation
also deletes its uploads. Firestore keeps metadata under
`users/{uid}/files/{fileId}` with private 768 KiB binary chunks in `parts`.
Upload writes commit together with the chat revision. The original file can
be downloaded through the authenticated client without a public URL.
