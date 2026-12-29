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

The root Dockerfile packages the web build with the API for Cloud Run. Build and
push it to Artifact Registry and deploy privately with a Cloud Run service
identity authorized for Vertex AI and the database connectivity in use. No live
cloud deployment is provisioned by this repository.
