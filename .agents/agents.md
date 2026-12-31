# AI Legal Advisor agent guide

Read [project context](project%20context.md) before changing hosting. Production resumed at the user's request. Cloud Run, Firebase Authentication and Firestore access are independent.

## Development

- Inspect `git status --short` first. Preserve uncommitted and untracked work.
- Use Bun in frontend/, Java 21 and Maven 3.9 for Spring Boot, and .NET 10 for ingestion.
- In `frontend/`, run `bun install --frozen-lockfile`, `bun --bun run build` and `bun test build.test.ts` in order. Tests read the generated assets.
- Run `mvn test` from the root for backend changes. Run `git diff --check` before delivery.
- Follow the [local startup instructions](../README.md#run-locally) for PowerShell or Bash. Vite proxies API calls to port 8090.
- Local Firebase configuration points to the hosted project. Use a test project for isolated auth and storage work. Use fictional data and clean up temporary accounts and files.

## Product conventions

- Match the cream, sage and forest-green palette in light and dark modes. Avoid underlines, decorative horizontal dividers and selected-topic dots. Preserve keyboard focus indicators.
- Keep the homepage header stable during authentication and the profile button anchored while history loads. Test narrow screens, visible scrollbars and reduced motion.
- Guest chats stay ephemeral. Restrict stored chats and files to the authenticated UID. Verify cross-account denial after access changes.
- Never log chat text, file contents or tokens. Keep secrets, private keys, uploads and snapshots outside version control.
- Treat bundled legal sources as draft references. Preserve jurisdiction checks, citations and review status.

## Operations

- Use project `shenmareparas-legal-advisor` and region `asia-south1` explicitly for regional gcloud commands. Preserve unrelated DNS records and projects.
- Check the [deployment path filters](../.github/workflows/deploy.yml) before pushing to `main`. Frontend and API changes deploy separately. Changes to both deploy Hosting first. Keep the API compatible with the frontend during rollout and rollback.
- Documentation-only changes skip both deploy jobs. Workflow-only changes also skip deployment. Firestore rules, IAM and ingestion are managed separately.
- After an operational change, check the affected job, live routes and serving revision. Use the [operations guide](project%20context.md#deployment-and-recovery) for rollback and Firebase troubleshooting. Test rollback with mocks to avoid interrupting live traffic.
