# AI Legal Advisor agent guide

Keep admin authorization on the server. Require a verified, revocation-checked
Firebase ID token with boolean `admin: true` for every admin operation. Never
grant claims during tests. Run Maven tests with `FIRESTORE_EMULATOR_HOST` set
to a dedicated running loopback emulator (127.0.0.1 and port) to include
`AdminStoreTest`. Use synthetic records only.

Read [project context](project%20context.md) before changing hosting. Keep live inference, cloud configuration and deployment separate from local development unless the user requests them.

## Development

- Inspect `git status --short` first. Preserve uncommitted and untracked work.
- Use Bun in frontend/, Java 21 and Maven 3.9 for Spring Boot, and .NET 10 for ingestion.
- In `frontend/`, run `bun install --frozen-lockfile`, `bun --bun run build` and `bun test` in order. Tests read the generated assets.
- Use simulated model responses for tests. Preserve explicit provider selection, temporary Ollama chats and the reviewed-source requirement for explanations.
- Run `mvn test` from the root for backend changes. Run `git diff --check` before delivery.
- Follow the [local startup instructions](../README.md#run-locally) for PowerShell or Bash. Vite proxies API calls to port 8090.
- Local Firebase configuration points to the hosted project. Use a test project for isolated auth and storage work. Use fictional data and clean up temporary accounts and files.

## Feature verification

- **Cases.** Test create, edit, reopen, stale revisions, cross-account denial and deletion in an isolated Firestore emulator. Preserve the original chats and files. Check that briefs only use explicitly linked records from the selected jurisdiction. Keep case and task text out of calendar downloads and automatic model requests.

- **Model selection.** Keep catalog search usable without credentials or a running model. Check the [local API](../README.md#check-the-local-api) for discovery issues. Never silently switch from Ollama to Gemini.
- **Streaming.** Test fragmented UTF-8, unknown source IDs, mismatched quotes and incomplete replies. Only a completed result should enter history. Stopping a request should restore the draft.
- **Authentication.** Check email login alongside Google popup cancellation and failure. Use an authorized test domain for end-to-end Google sign-in. Record which paths were tested with mocks.
- **Profile connections.** Link Google to the signed-in UID. Test credential conflicts, cancellation, incorrect passwords and successful unlinking. Require password reauthentication and recheck both providers before unlinking. Never remove the only sign-in method.
- **Administration.** Verify anonymous rejection and test the dashboard with an authorized test account. Check the files collection-group count and size sum against Firestore when provisioning an environment. The emulator can pass without the production index. Keep admin identities and tokens out of documentation and logs.
- **Chat history.** Check that temporary turns and attachments skip writes. When editing a saved question, verify the original chat and files survive, the new chat has a fresh ID and later questions stay out of the edited context.
- **Exports.** Check that copied answers and downloaded transcripts preserve citations and review labels. Inspect the print preview for long answers, Unicode and page breaks. Exclude sidebar content, account details and original files.
- **Document review.** Keep OCR assets on the application origin. Test fictional scans, mixed PDFs and text revisions. Verify additions and removals in both directions and keep local review independent of chat submission and Firestore writes.

## Product conventions

- Match the cream, sage and forest-green palette in light and dark modes. Avoid underlines, decorative horizontal dividers and selected-topic dots. Preserve keyboard focus indicators.
- Keep the homepage header stable during authentication and the profile button anchored while history loads. Test narrow screens, visible scrollbars and reduced motion.
- Guest, temporary and Ollama chats must skip history and attachment writes. Saved edits create a separate chat. Restrict stored chats and files to the authenticated UID. Verify cross-account denial after access changes.
- Never log chat text, file contents or tokens. Keep secrets, private keys, uploads and snapshots outside version control.
- Treat bundled legal sources as draft references. Preserve jurisdiction checks, citations and review status.

## Operations

- Use project `shenmareparas-legal-advisor` and region `asia-south1` explicitly for regional gcloud commands. Preserve unrelated DNS records and projects.
- Check the [deployment path filters](../.github/workflows/deploy.yml) before pushing to `main`. Frontend and API changes deploy separately. Changes to both deploy Hosting first. Keep the API compatible with the frontend during rollout and rollback.
- Documentation-only changes skip both deploy jobs. Workflow-only changes also skip deployment. Firestore rules, IAM and ingestion are managed separately.
- After an operational change, check the affected job, live routes and serving revision. Use the [operations guide](project%20context.md#deployment-and-recovery) for rollback and Firebase troubleshooting. Test rollback with mocks to avoid interrupting live traffic.
