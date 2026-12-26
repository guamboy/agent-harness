# Agent harness

A sandbox for an issue-to-merge pipeline run by Claude, wrapped around a tiny guestbook API.

```
issue labelled "build" -> build agent -> PR
  -> tests | dependencies | review | security | privacy
  -> gate (scripts/gate.mjs) -> auto-merge to main
       \-> blocked: fix agent, at most 2 rounds -> needs-human
```

- **The gate is a script.** It passes only on explicit passes. Skipped, crashed or malformed counts as blocked.
- **Reviewers can only read files.** Their briefs are in `.claude/skills/gate-*` and come from the base branch.
- **Pipeline files wait for the owner,** through `CODEOWNERS`.
- **Off switch:** set the repository variable `PIPELINE_ENABLED` to anything but `true`.
- **Undo a merge:** revert its pull request.

## Run the app

```
npm start
npm test
```

`GET /entries` lists entries. `POST /entries` takes `name`, `email` and `message`. Use made-up data only, never real details.

## Status

The checks have not yet been tried against deliberately bad pull requests, so don't rely on them.
