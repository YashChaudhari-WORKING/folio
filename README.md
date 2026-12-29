# Folio

A lightweight team document editor built with Next.js, TypeScript, TipTap, and Postgres.

[Open the live app](https://folio-6t0t.onrender.com)

## Run locally

Requires Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:3000. The development command applies migrations automatically. Local data is stored in `.data/postgres` using PGlite and survives restarts. Stop the app before running migrations against that local directory.

For a production build locally:

```sh
npm run build
npm start
```

## Review the app

1. Create a document, rename it, and try the formatting toolbar.
2. Wait for **All changes saved**, then refresh to check persistence.
3. Share the document with Nina as **Can view**.
4. Switch to Nina from the sidebar and open **Shared with me**. Editing is disabled.
5. Switch back to Maya and change Nina's role to **Can edit**. Switch to Nina again and edit the document.
6. Import `examples/project-notes.md`, then export a formatted HTML copy.

### Seeded accounts

| Account    | Starting access                                            |
| ---------- | ---------------------------------------------------------- |
| Maya Chen  | Owns three documents and can edit Leo's design principles  |
| Leo Martin | Owns design principles and can edit Maya's launch playbook |
| Nina Patel | Starts without documents                                   |

No passwords are required. Identities are simulated for this assessment. Each browser receives its own workspace; tabs share the workspace and can select different accounts. Sharing grants access within that workspace. A copied URL does not grant access in another browser.

## Features and limits

- Create, rename, autosave, and reopen documents.
- Bold, italic, underline, headings, lists, blockquotes, undo/redo, and clear formatting.
- Owner-managed editor/viewer access, role changes, and revocation.
- Import UTF-8 `.txt` and `.md` files up to **256 KB**. Markdown supports headings, flat lists, bold, italic, and inline code; unsupported syntax stays literal.
- Search, owned/shared filters, sorting, responsive layouts, document outline, and focus mode.
- Formatted HTML export, recovery drafts, and revision checks to prevent silent overwrites.

Real-time merging, comments, DOCX, images, email invitations, and production authentication are outside scope. Do not use the seeded accounts for private information.

## Deployment

The app runs on Render from a prebuilt Docker image, with Render Postgres for persistent data.

```sh
docker build --platform linux/amd64 -t YOUR_DOCKERHUB_USER/folio:latest .
docker login
docker push YOUR_DOCKERHUB_USER/folio:latest
```

Create a Render Postgres database and an **Existing Image** web service in the same region. Set the service's server-side `DATABASE_URL` to the database's internal connection URL and the health check path to `/api/health`. For a private image, add a registry credential in Render.

The container applies migrations before starting the app. It listens on `0.0.0.0` and Render's `PORT`. Hosted deployments require Postgres; local PGlite is for development. Check `/api/health` and the sharing flow after deployment.

The free web service can take a moment to wake after inactivity. The current free database expires **28 January 2027**; extend or move it before that date if review is later. See [Render's free plan limits](https://render.com/docs/free).

## Checks

```sh
npm run typecheck
npm test
npm run format:check
```

For browser tests, start the app separately and use installed Google Chrome:

```sh
npx playwright install ffmpeg
npm run test:e2e
```

Set `PLAYWRIGHT_BASE_URL` to test another URL. Browser failures retain traces, screenshots, and video.

## Project structure

```text
app/                    Pages and API route entry point
components/             Library, editor, sharing, and workspace UI
server/api.ts           Request validation and routing
server/documents/       Queries, permissions, and seed data
server/db/              Database adapters and SQL migrations
shared/                 Content schema, imports, and types
tests/                  API, content, and browser tests
```

See [architecture](docs/architecture.md), [AI workflow](docs/ai-workflow.md), and [submission details](SUBMISSION.md).
