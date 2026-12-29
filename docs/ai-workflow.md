# AI workflow

## Tool and use

OpenAI Codex assisted implementation across the UI, API, database layer, tests, and documentation. It accelerated component scaffolding, validation cases, fixtures, and repetitive integration work. Framework documentation and compiler/browser feedback informed revisions.

## Revisions to generated output

- Replaced the initial scaffold when the project moved to Next.js.
- Used TipTap for editing rather than building a custom contenteditable engine.
- Added atomic revision checks and draft recovery to avoid silent overwrites.
- Changed migrations to reserve a transaction connection instead of issuing transaction statements through independent pooled calls.
- Corrected public-origin validation, account hydration, and toolbar focus after browser runs exposed failures.
- Fixed a JSONB encoding difference exposed by hosted Postgres checks, using explicit text-to-JSONB casts and a data repair migration.

## Verification

TypeScript checks, database-backed API tests, and Playwright browser workflows were used to verify behavior. Checks covered formatting persistence, permissions and revocation, import/export, save failures, conflicting tabs, and mobile layouts.

The included walkthrough uses automated browser interactions with a visible cursor. It demonstrates the local production build. Completed checks and deployment status are listed in [SUBMISSION.md](../SUBMISSION.md).
