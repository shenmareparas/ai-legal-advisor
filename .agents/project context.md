# AI Legal Advisor project context

Administration is opt-in via backend `ADVISOR_FIREBASE_PROJECT` and Application
Default Credentials. Keep `advisorOps`, `advisorUsage`, `advisorSources` and
`advisorReports` inaccessible to browser Firestore clients. The dashboard reads
chat timestamps and aggregates, never message bodies. Keep draft edits separate
from published catalog entries. Cloud spend is manual and budgeting does not
change Google Cloud settings. See README for claim provisioning and revocation.

Production uses `ADVISOR_FIREBASE_PROJECT=shenmareparas-legal-advisor`. The
`advisorDashboardRuntime` project role lets `advisor-runtime` read Firebase
Auth users and read, create and update Firestore records. Dashboard access
requires a refreshed ID token with the boolean `admin` claim.

If the dashboard returns HTTP 500, check Cloud Run exception summaries for
`FAILED_PRECONDITION`. The storage aggregate requires an ascending single-field
index on `size` in the `files` collection group. Production has this index.
Preserve collection-scope indexes. After Firestore reports READY, retry the
combined count and sum to verify propagation. Hosting deployments do not
manage indexes, claims or runtime IAM.

## Feature availability

Catalog search is the default. The backend supports local Ollama discovery and optional Gemini streaming. The chat interface supports temporary conversations, question editing, copying and exports. Production Firebase Auth supports Google and password sign-in. Profile linking and unlinking preserve the UID used for saved data. Unlinking requires the app password and is unavailable to Google-only accounts.

The [README](../README.md#release-status) lists verification steps. Automated tests simulate model responses. Verify live inference, Google popup sign-in and browser exports separately. A successful deployment does not enable paid services or change Firebase provider settings.

## Production

Production resumed on 2026-12-31. The [README](../README.md) describes the current release process. [PROJECT.md](../PROJECT.md) contains design proposals. Check the [latest deployment](https://github.com/shenmareparas/ai-legal-advisor/actions/workflows/deploy.yml) before assuming a particular revision is serving traffic.

| Resource | Value |
| --- | --- |
| GitHub | shenmareparas/ai-legal-advisor |
| Organization | shenmareparas-org |
| Google Cloud project | shenmareparas-legal-advisor (367300979024) |
| Cloud Run | legal-advisor in asia-south1 (Mumbai) |
| Custom domain | https://legal.shenmareparas.tech |
| Firebase Hosting | shenmareparas-legal-advisor.web.app, static assets and SPA fallback, only /api/** routes to Cloud Run |
| DNS | Vercel DNS, legal CNAME to Firebase Hosting. No Vercel app deployment. |
| Firestore | (default) in asia-south1 |

## Code map

| Path | Responsibility |
| --- | --- |
| [Questions.java](../src/main/java/legal/Questions.java) | Validate inputs, route by jurisdiction and topic, and serve catalog or streaming requests |
| [Catalog.java](../src/main/java/legal/Catalog.java) | Rank up to four matching entries from the bundled JSON or PostgreSQL |
| [Models.java](../src/main/java/legal/Models.java) | Discover local Ollama models and parse Ollama or Vertex AI responses. Replaces the former Vertex-only class |
| [Evidence.java](../src/main/java/legal/Evidence.java) | Restrict draft results to catalog titles and check reviewed source IDs and quoted passages before publishing claims |
| [connection.tsx](../frontend/connection.tsx) and [stream.ts](../frontend/stream.ts) | Select a provider, handle progress and return completed answers |
| [conversation.ts](../frontend/conversation.ts) and [chat-tools.tsx](../frontend/chat-tools.tsx) | Decide when to save, select earlier turns for edits, and format copies, downloads and print output |
| [review-dialog.tsx](../frontend/review-dialog.tsx) and [review.ts](../frontend/review.ts) | Local extractive summaries, clause questions, text comparison and downloads |
| [extract.ts](../frontend/extract.ts) and [ocr.ts](../frontend/ocr.ts) | Shared PDF, DOCX, TXT and image extraction with on-demand English OCR |
| [cases.tsx](../frontend/cases.tsx) and [case-data.ts](../frontend/case-data.ts) | Signed-in case workspace, revision checks, record selection, chronological entries, calendar export and lawyer briefs |

### Request and storage boundaries

- [My cases](../README.md#my-cases) stores private records at `users/{uid}/cases/{caseId}`. The case holds notes, questions, timeline events, tasks and references to chats and files. Changing jurisdiction clears linked IDs. An owner-scoped snapshot supplies in-app reminders. The Records and Lawyer brief tabs read saved chats on demand. Case writes use transactions with revision checks.
- Before releasing case management, publish the owner-only case match in [firestore.rules](../firestore.rules) separately from Hosting. The historical recovery ruleset predates cases. Never use it to overwrite newer rules.

- Catalog search uses `POST /api/v1/questions`. Provider discovery uses `GET /api/v1/models`. Model requests use `POST /api/v1/questions/stream` and receive newline-delimited JSON with progress frames followed by a result. Incomplete streams should never be persisted as finished answers.
- The [local Spring profile](../src/main/resources/application-local.properties) binds the API to loopback. Ollama runs on the backend computer at `127.0.0.1:11434`. Cloud Run disables the connector. A deployed browser session cannot connect to a visitor's Ollama installation through this API.
- Gemini uses backend credentials. A configured model name does not prove access. The API can send the current question, up to four prior questions, extracted document text and the retrieved entries to the chosen model. Draft references can still incur model usage for ranking.
- Temporary mode controls Firestore writes. Authentication, history reads and provider requests can still use the network. Opening a saved chat restores catalog mode and enables saving. Exported copies remain outside the app's deletion controls.
- Saved edits create a new conversation with the earlier turns. Original attachments stay with the original chat. Guest and temporary edits replace the edited exchange and later turns after confirmation and a completed response.

## Deployed architecture

- Firebase Hosting serves the React/Vite build. [firebase.json](../firebase.json) applies the API rewrite before the SPA fallback. The root Dockerfile packages only Spring Boot. The public API exposes `GET /api/v1/health` and `POST /api/v1/questions`.
- frontend/src.tsx handles chat and routing. account.tsx manages Firebase Auth and profiles. history.tsx manages saved conversations. documents.tsx, files.ts and extract.ts handle uploads.
- Firestore stores users/{uid}/chats/{chatId} and users/{uid}/files/{fileId} with binary chunks under parts. The normal rules are in firestore.rules. Chat writes require a server timestamp and an incrementing revision.
- Signed-in chat accepts three files totaling 4 MiB and sends up to 12,000 extracted characters per message. Standalone review handles one or two files up to 4 MiB each, with a separate limit of 80,000 characters and 50 PDF pages per file. See [document review](../README.md#document-review) for OCR and storage boundaries.
- The catalog contains unreviewed California and Maharashtra entries. PostgreSQL, Vertex AI explanations and scheduled ingestion are not configured in the deployed service. PROJECT.md includes proposals. See README.md for development details.

## Deployment and recovery

- The [workflow](../.github/workflows/deploy.yml) uses GitHub OIDC through the `advisor-actions` pool and `github` provider. The `advisor-deploy` account deploys the service. `advisor-runtime` runs it. Federation is restricted to this repository, workflow path and pushes to `main`. Coordinate changes to those identifiers with the provider configuration.
- [Hosting deployment](../.github/scripts/deploy-web.sh) records the previous version and republishes it if the three HTML checks exhaust their retries. [API deployment](../.github/scripts/deploy-api.sh) records the serving revision and routes traffic back to it if health or clarification checks repeatedly fail. A backend rollback leaves a successful frontend release in place.
- After a failure, inspect the job logs and confirm the actual Hosting release and Cloud Run traffic. A failed command can exit before rollback. Fix or revert the affected component on `main`. The next API rollout routes traffic to the latest revision.
- Check traffic with `gcloud run services describe legal-advisor --project=shenmareparas-legal-advisor --region=asia-south1 --format="yaml(status.traffic)"`. Verify the public domain after changes. Expect `UP` from health and `needs_clarification` from an empty JSON question.
- For Firebase 403 errors, check both Authentication authorized domains and browser-key referrers, including `https://legal.shenmareparas.tech/*`. Preserve API restrictions. Verify login, owner access and cross-account denial separately.

## Monitoring and retention

- [Uptime dashboard](https://console.cloud.google.com/monitoring/uptime?project=shenmareparas-legal-advisor) checks HTTPS and the response text `UP` every 10 minutes from Asia Pacific, Europe and South America. The alert policy **Legal Advisor unavailable** emails the **Advisor uptime** channel when at least two locations fail. This check does not exercise login or saved chats.
- The monthly project budget **Legal Advisor monthly INR 1000** alerts at 50%, 90% and 100% of actual spend. It does not enforce a spending cap.
- Automatic scaling allows zero instances. The service maximum is three and the revision maximum is two. The Mumbai Artifact Registry repository `cloud-run-source-deploy` retains the newest three versions per package matching the `legal-advisor` prefix. Older tagged and untagged versions are eligible for deletion.

## Historical pause and resume

The earlier pause used manual scaling at zero, disabled email sign-in and applied deny-all Firestore rules. Static Hosting now operates independently. Setting Cloud Run to zero leaves the frontend online. Check deployment automation and monitoring when planning downtime.

### Resume only when requested

Run from the repository root with an authorized gcloud account, curl and jq. Use only for the recorded pause ruleset below. Confirm the saved normal rules still match the intended access policy. If the live rules or local file differ, review the changes before restoring. The script stops on a mismatch.

```sh
set -e
project=shenmareparas-legal-advisor
rules=https://firebaserules.googleapis.com/v1/projects/$project
auth=https://identitytoolkit.googleapis.com/admin/v2/projects/$project/config
normal=projects/$project/rulesets/182d873d-fc88-4541-8e84-ea66c8449df8
paused=projects/$project/rulesets/f08ca7f4-3ee4-4dbc-9089-4013e6352e7a
advisor_api() {
  curl -fsS -H "Authorization: Bearer $(gcloud auth print-access-token)" \
    -H "x-goog-user-project: $project" -H "Content-Type: application/json" "$@"
}
gcloud run services describe legal-advisor --project="$project" --region=asia-south1
test "$(advisor_api "$rules/releases/cloud.firestore" | jq -er .rulesetName)" = "$paused"
advisor_api "https://firebaserules.googleapis.com/v1/$normal" | jq -rj '.source.files[0].content' | cmp - firestore.rules
payload=$(jq -n --arg n "projects/$project/releases/cloud.firestore" --arg r "$normal" '{release:{name:$n,rulesetName:$r}}')
advisor_api -X PATCH -d "$payload" "$rules/releases/cloud.firestore" | jq -e --arg r "$normal" '.rulesetName == $r'
advisor_api -X PATCH -d '{"signIn":{"email":{"enabled":true,"passwordRequired":true}}}' "$auth?updateMask=signIn.email" | jq -e '.signIn.email.enabled'
gcloud run services update legal-advisor --project="$project" --region=asia-south1 --scaling=auto --quiet
```

Verify the homepage, /chat, login and saved history. POST an empty JSON object to /api/v1/questions and expect a clarification response. Keep the Cloud Run URLs enabled for Firebase routing. No rebuild or DNS change is needed to resume.
