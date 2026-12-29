# AI Legal Advisor

Product requirements and technical design for India and the United States.

## Product goals

Help renters understand their options, small businesses understand contract language, and legal professionals find and verify primary sources. The product provides cited legal information and research support. Users can see which jurisdiction, date, and sources the answer depends on.

| Audience | First release | Later releases |
|---|---|---|
| Renters | Guided deposit and repair questions, evidence checklist, official help directory | Notice explanations, local coverage, multilingual intake |
| Small businesses | Paste a short, redacted clause and explain its purpose, questions, and risks | Private PDF review, clause comparison, team workspaces |
| Lawyers and researchers | Search a curated corpus, filter by jurisdiction and date, copy citations with passages | Case treatment, saved research, review workflows, citation exports |

## Jurisdiction and launch scope

Start with one pilot state in each country. **California and Maharashtra are proposed defaults** pending source and reviewer availability. For renters, ask where the property is. For contracts, ask for governing law and flag uncertain or cross-border cases. For research, expose country, jurisdiction, authority type, and effective-date filters. Federal or central material is included only where relevant to the supported topic and mapped explicitly to the pilot state. English is the initial language.

Seed US coverage from California Legislative Information and California Courts, with Congress.gov and GovInfo when federal sources apply. Seed India coverage from India Code, the Gazette of India, Maharashtra government publications, and official court portals. Track amendments and commencement dates separately. Treat local rules, specialized tenancies, and conflicting authorities as reasons to request clarification or refer to qualified help. Publish a coverage matrix in the app.

## User flows and requirements

1. Choose renter help, contract explanation, or legal research.
2. Confirm jurisdiction and relevant date. Ask targeted follow-ups if facts or governing law are missing.
3. Search reviewed material. Display official passages, publisher, effective date where known, source link, and last review date.
4. Present a summary, supported claims with inline citations, uncertainties, and next steps. Research mode also offers direct search results and citation copying. Contract mode distinguishes what the submitted clause says from what published law supports.
5. For urgent notices or hearings, show official self-help or legal aid immediately. Refer users to resources such as NALSA or a state legal services authority in India, and court self-help or legal aid in the US.
6. Allow users to report an outdated or incorrect citation without sending their question text by default.

Use anonymous access for the approved pilot cohort through a controlled gateway where practical. Require authentication and reviewer roles for source administration. Defer personal case history, filing automation, deadline calculations, predictions, and unrestricted uploads.

## AI legal chat and official citations

Make chat the main entry point for renters, small businesses, and legal researchers. Users ask questions in their own words, get plain-language explanations, and can follow up within the same conversation. Keep the confirmed jurisdiction and relevant date visible. If a new message changes either, ask the user to confirm before applying a different law.

- Put a clickable citation next to every substantive legal claim. Each citation opens the exact supporting passage and links to the official publication. Show the law or decision title, section or paragraph, jurisdiction, issuing body, and applicable version or effective date where known.
- Label the authority type, such as **Statute**, **Regulation**, **Court decision**, or **Official guidance**. For example, a California answer might display **California Civil Code § 1950.5(h)(1) · California Legislature · Statute**. Link to the official section and highlight the subdivision in the source panel when the official site only links to the section.
- Distinguish the AI explanation from quoted law. When reviewed sources cannot support a claim, omit it and ask for clarification, explain the coverage gap, or offer an official help link.
- Keep the pilot transcript in browser memory. Send a bounded set of recent turns with each request and validate jurisdiction and citations again for every answer. A **New chat** action clears the visible transcript and context. Reloading ends the conversation.

## Architecture

| Component | Technology and responsibility |
|---|---|
| Web | React, TypeScript, Vite, and Bun. Jurisdiction intake, results, research search, source cards, and accessible status messages. |
| Public API | Java 21 and Spring Boot on Cloud Run. Owns the user API, jurisdiction policy, retrieval, model requests, response validation, and quotas. Serves the React build for same-origin requests. |
| Ingestion | C# and supported .NET LTS in a Cloud Run Job. Fetches allowlisted official sources, extracts text, detects changes, and stages versions for human review. Cloud Scheduler triggers recurring refreshes. |
| Storage | Cloud SQL PostgreSQL for approved content, version metadata, and full-text indexes. Cloud Storage keeps versioned official snapshots with private access. |
| AI | Gemini through Vertex AI. Generate structured responses from retrieved material with token bounds and deadlines. Keep search usable if generation fails. |
| Operations | Artifact Registry, Cloud Build, Secret Manager, Cloud Logging and Monitoring. Separate staging and pilot projects or isolated environments. Manage infrastructure with Terraform. |

Google Cloud fits both runtimes and avoids managing servers. Keeping .NET in a batch job gives it a distinct responsibility and keeps it outside the interactive request path. Use PostgreSQL full-text search and exact section lookup first. Add semantic search only if benchmark results show a clear retrieval gap.

Pin the Bun version for local development and CI. Commit `bun.lock` and use `bun install --frozen-lockfile` in CI. Run Vite through Bun with `bun --bun run dev` locally and `bun --bun run build` for deployment. Package the generated static assets with Spring Boot.

### Interfaces

- `POST /api/v1/questions` accepts mode, country, jurisdiction, relevant date if known, the latest user message, and optional recent conversation turns. Returns a status of answered, needs clarification, unsupported, or temporarily unavailable. An answer includes claims with citation IDs, next steps, and any help links.
- `GET /api/v1/sources` accepts public search terms and filters. The interface should use a POST search endpoint instead for terms that could contain case details, so they stay out of URL logs.
- `GET /api/v1/sources/{versionId}` returns the approved source version and official link.
- The ingestion job writes source versions to a staging schema. Only approved versions are searchable by the Java service. Give the API read-only corpus access and separate ingestion and reviewer identities.

### Source and answer lifecycle

Store source identity, publisher, authority type, geographic applicability, provision or paragraph, effective interval, canonical URL, content hash, fetch date, and review metadata. Reingesting identical content is idempotent. New versions stay staged until a reviewer approves them. Keep prior versions for date-specific research and flag gaps when dates are unknown.

Filter approved sources by jurisdiction, date, and topic before generation. Treat user and source text as untrusted content. Require citation IDs from the retrieved set, resolve links server-side, and withhold claims with missing or unknown citations. Valid IDs establish provenance. Human evaluation checks whether the cited text actually supports the claim. No usable source means clarification, referral, or search results.

## Privacy, accessibility, and operations

- Keep question and clause text out of application logs, analytics, and storage for the pilot. Limit payload size and tell users to remove identifying details before submission.
- Use service identities, least-privilege database roles, TLS, encrypted storage, and private source snapshots. Review model processing regions, retention, and cross-border data flows before launch. Seek jurisdiction-specific review of applicable privacy and legal-service obligations.
- Ensure keyboard navigation, visible focus, labeled inputs, mobile layouts, and screen-reader announcements for results and errors. Target WCAG 2.2 AA.
- Track latency, errors, unsupported requests, retrieval quality, stale sources, token use, and spend without storing question text. Bound Cloud Run instances and model usage. Budget alerts notify operators and do not cap spend.
- Roll back Cloud Run revisions independently. Back up PostgreSQL and test restoration. Withdraw erroneous sources from search and re-review amended versions.

## Delivery and acceptance

| Milestone | Deliverable | Acceptance |
|---|---|---|
| 1. Coverage | Topic matrix, official seed corpus, six audience-by-country benchmark groups | A reviewer familiar with each jurisdiction approves the corpus and expected behaviors. |
| 2. End-to-end slice | React intake, Java API, .NET ingestion, approved catalog search | Each audience can complete its core flow and ask a follow-up in both countries using fictional fixtures. Verify that switching jurisdiction triggers confirmation and that every citation opens its supporting official passage. |
| 3. Staging | Vertex AI integration, citation validation, observability, access controls | Test wrong-jurisdiction retrieval, stale and conflicting sources, fabricated citations, model outages, duplicate ingestion, and keyboard access. |
| 4. Private pilot | Limited access and feedback triage | Every benchmark answer has working sources, reviewers approve claim support, and unsupported benchmark cases get an appropriate fallback. Verify logs contain no submitted text. |

Track recurring costs by PostgreSQL, model usage, Cloud Run requests and job runs, storage, logs, and network traffic. Estimate spend from pilot traffic and measured tokens before expanding. Assign ownership for source review in each country, operations, and privacy before pilot access. Consider multilingual support and new jurisdictions after measuring unsupported requests and collecting reviewer feedback.

## Current project state

The repository contains an early Java scaffold and a draft California source catalog. This document supersedes the earlier California-only scope. The proposed Maharashtra pilot, English-first rollout, and hosting topology are recommendations. Implementation and deployment are paused.
