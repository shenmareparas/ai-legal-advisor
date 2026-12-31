# AI Legal Advisor agent guide

Read [project context](project%20context.md) before changing hosting. Production resumed at the user's request. Cloud Run, Firebase Authentication and Firestore access are independent.

## Development

- Inspect `git status --short` first. Preserve uncommitted and untracked work.
- Use Bun in frontend/, Java 21 and Maven 3.9 for Spring Boot, and .NET 10 for ingestion.
- Build with `cd frontend && bun install --frozen-lockfile && bun --bun run build`.
- Run `mvn test` from the root for backend changes. Run `git diff --check` before delivery.
- For local development run `PORT=8090 mvn spring-boot:run` and separately `cd frontend && bun --bun run dev`. Vite proxies API calls to port 8090.
- Local Firebase configuration points to the hosted project. Use a test project for isolated auth and storage work. Use fictional data and clean up temporary accounts and files.

## Product conventions

- Match the cream, sage and forest-green palette in light and dark modes. Avoid underlines, decorative horizontal dividers and selected-topic dots. Preserve keyboard focus indicators.
- Keep the homepage header stable during authentication and the profile button anchored while history loads. Test narrow screens, visible scrollbars and reduced motion.
- Guest chats stay ephemeral. Restrict stored chats and files to the authenticated UID. Verify cross-account denial after access changes.
- Never log chat text, file contents or tokens. Keep secrets, private keys, uploads and snapshots outside version control.
- Treat bundled legal sources as draft references. Preserve jurisdiction checks, citations and review status.

## Operations

Pass project and region explicitly to gcloud. Pushes to main deploy Firebase Hosting and the Cloud Run API independently. Firebase permissions are managed separately. Preserve unrelated DNS records and projects. Verify the live state after any operational change.
