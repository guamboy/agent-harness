# Agent harness

A tiny guestbook used to exercise an issue-to-merge agent pipeline. All entries are made-up data.

- Run: `npm start`. Test: `npm test`. Node 22 or later, no dependencies: ask in the PR before adding one.
- New behaviour comes with a test that fails without it. Never delete, skip or weaken a test to get a pass.
- Do only what the issue asks.

## Data rules

- An email is collected so the owner can contact the author. It is stored and nothing else: never logged, never returned by the API.
- Anything leaving the store goes through `toPublic` in `src/store.mjs`.
- Never log request bodies, entries or error messages. Log error types only.
- Fixtures use `example.com` addresses.

## Pipeline files

`.github/`, `.claude/`, `CLAUDE.md` and `scripts/gate.mjs` define the merge gate. Agents do not change them; the repository owner does.
