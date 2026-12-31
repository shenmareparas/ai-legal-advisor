# AI Legal Advisor project context

## Production

Resumed on 2026-12-31. See README.md for split deployment from main.
The shutdown snapshot and recovery commands below are historical.

## Shutdown snapshot

Paused at the user's request. Cloud Run was set to manual scaling with zero instances. All tested app URLs returned HTTP 503. No Cloud Run jobs or ongoing regional builds were listed. Email authentication was disabled and a deny-all client ruleset was deployed to Firestore. Accounts, chats, files, images, DNS and deployment history are retained. Billing remains linked and storage can still incur charges.

| Resource | Value |
| --- | --- |
| GitHub | shenmareparas/ai-legal-advisor |
| Organization | shenmareparas-org |
| Google Cloud project | shenmareparas-legal-advisor (367300979024) |
| Cloud Run | legal-advisor in asia-south1 (Mumbai) |
| Last deployed revision | legal-advisor-00011-zhn |
| Custom domain | https://legal.shenmareparas.tech |
| Firebase Hosting | shenmareparas-legal-advisor.web.app, all paths rewritten to Cloud Run |
| DNS | Vercel DNS, legal CNAME to Firebase Hosting. No Vercel app deployment. |
| Firestore | (default) in asia-south1 |

## Architecture

- The root Dockerfile packages the React/Vite frontend inside Spring Boot. The server serves the SPA routes and POST /api/v1/questions. See src/main/java/legal/.
- frontend/src.tsx handles chat and routing. account.tsx manages Firebase Auth and profiles. history.tsx manages saved conversations. documents.tsx, files.ts and extract.ts handle uploads.
- Firestore stores users/{uid}/chats/{chatId} and users/{uid}/files/{fileId} with binary chunks under parts. The normal rules are in firestore.rules. The pause is a live override.
- Signed-in users can send up to three PDF, DOCX or TXT files totaling 4 MiB. Text extraction runs in the browser. Up to 12,000 characters per message are sent for source matching. No OCR.
- The catalog contains unreviewed California and Maharashtra entries. PostgreSQL, Vertex AI explanations and scheduled ingestion are not configured in the deployed service. PROJECT.md includes proposals. See README.md for development details.

## Resume only when requested

Run from the repository root with an authorized gcloud account, curl and jq. This restores the exact rules verified at shutdown. If the live rules or local file differ, review the changes before restoring. The script stops on a mismatch.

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
