# Architecture

## Main decisions

One Next.js application serves the UI and API. TipTap handles rich text, selections, and undo. Postgres stores documents and sharing; local development uses PGlite with the same SQL schema.

The main workflow is create, edit, save, share, and reopen under another account. Reliable persistence and clear access rules took priority over real-time collaboration.

## Request flow

```text
React + TipTap
    -> Next.js route handler
    -> request validation
    -> document repository
    -> Postgres
```

The route handler adapts standard Request/Response handlers. The repository owns parameterized SQL and access checks. API tests exercise those handlers against a real embedded database.

## Data and access

Documents store ownership, JSONB content, title, preview, word count, revision, and timestamps. Sharing records connect a document to a seeded account with an editor or viewer role. SQL migrations define foreign keys, constraints, and indexes.

An HTTP-only workspace cookie separates browser workspaces. The selected persona is sent in `X-Demo-User`. Queries check both workspace membership and document access. Viewers cannot write, and only owners can change sharing. This is simulated identity; production authentication would require verified sessions.

## Saving and conflicts

The editor debounces saves for 800 ms and serializes requests. Navigation waits for pending saves. Failed saves offer retry or draft download, and session storage provides recovery within the same tab.

Each update atomically checks and increments a revision number. A stale save returns HTTP 409 and preserves the draft so the user can export it before loading the current version. Concurrent edits are not merged automatically.

## File handling

Text and Markdown imports become validated editor JSON. Both client and API enforce the 256 KB limit and supported extensions. Raw HTML is not stored. Export produces a self-contained HTML document without requiring file storage.

## Deployment and next steps

Render runs the standalone Next.js server from a prebuilt container, with a separate Postgres database for persistent data. The SQL client maintains a small connection pool. The container applies migrations before starting the server.

Workspaces are capped at 100 documents, with search and sorting in the browser. Larger workspaces would need pagination and database search.

With another 2-4 hours, priorities are verified authentication, deployment monitoring, workspace expiry and creation limits, and refreshing permissions in already-open editors. Comments, version history, and real-time merging can follow demonstrated product needs.
