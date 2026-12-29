# Folio - submission

## Review links

- **Live product:** https://folio-6t0t.onrender.com
- **Local app:** http://127.0.0.1:3000 after `npm ci` and `npm run dev`.
- **Walkthrough:** `delivery/folio-natural-walkthrough.mp4` (2:54, no narration).

## Included

- Application source, dependency lockfile, configuration, and SQL migrations.
- `Dockerfile` and `.dockerignore` for the Render container deployment.
- API, content, and browser tests.
- `README.md`: local setup, review flow, seeded accounts, and supported formats.
- `docs/architecture.md`: data flow, technical decisions, limits, and next steps.
- `docs/ai-workflow.md`: AI usage, revisions, and verification.
- `examples/project-notes.md`: sample Markdown import.
- `delivery/folio-natural-walkthrough.mp4`: walkthrough of the local production app.
- `WALKTHROUGH_URL.txt`: recording location.

## Accounts

Use Maya Chen, Leo Martin, and Nina Patel from the sidebar. No passwords are required. Each browser has a separate workspace; switch accounts within the same browser to review sharing.

## Working functionality

Document creation, renaming, rich text, autosave/reopen, text/Markdown import, editor/viewer sharing, role changes, revocation, owned/shared views, and persistent storage. Additional features include HTML export, focus mode, document outline, recovery drafts, and revision-conflict handling.

## Verification

The production build and strict TypeScript check passed. API/content tests passed **23 cases**, and local browser tests passed **7 workflows**.

On the Render deployment, **3 browser workflows passed**: create/format/save/reopen/export/search; viewer/editor sharing and revocation; and Markdown import with formatting preserved after refresh. The live database health check also passed. Hosted checks exposed a JSONB encoding issue, which was corrected and repaired before the successful run.

## Remaining work

The current recording demonstrates the app flow; the assessment's requested explanation of tradeoffs, implementation decisions, and AI usage still needs narration or an accompanying presentation. The requested shared submission-folder and video URLs are also pending.

The current free Render database expires on **28 January 2027**. It must be extended or migrated if the review happens later.

Real-time merging, comments, DOCX/images, email invitations, and production authentication are outside scope. The next priorities are verified sessions, deployment monitoring, workspace limits and expiry, and permission refresh for open editors.
