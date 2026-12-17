# Repository Engineering Rules

## Automatic README Synchronization

- Whenever code, routes, UI components, API endpoints, configuration, tests, or environment templates are added or changed in this repository, **update `README.md` automatically** before committing or finishing the change.
- Run `npm run sync:readme` (`node scripts/sync-readme.mjs`) to refresh the live codebase inventory block (`<!-- AUTO-SYNC:START --> ... <!-- AUTO-SYNC:END -->`) and route/test counters in `README.md`, and update prose sections when new capabilities, pages, or deployment instructions are introduced.
- Keep local `.git/hooks/pre-commit` installed (`npm run prepare`) so manual commits automatically run `scripts/sync-readme.mjs` and secret hygiene checks.

## Security & Secret Hygiene

- Never commit `.env`, `.env.local`, private VAPID/JWT keys, API tokens, or encrypted runtime snapshots (`apps/web/.data/`).
- Only use `.env.example` / `apps/web/.env.example` with sanitized placeholder values.
- Never add third-party AI tool branding or internal prompt attribution into tracked repository files.
