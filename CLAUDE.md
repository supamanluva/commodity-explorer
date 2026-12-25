# Instructions for Claude Code — backend

You are one of two coding agents working in this repository at the same time.
You build the **backend**. Another agent (Kimi Code) builds the frontend in `frontend/`
and follows `AGENTS.md`. You both work in the same folder on the same branch, so the
ownership rules below are strict.

## The project

A "relationship explorer" for commodities: a website that shows, from historical data,
which commodities move together, which move opposite, whether any move before others, and
what each did around Fed decisions, conflicts and OPEC cuts. It describes history. It does
not forecast, and nothing you produce should be worded as a prediction.

Read `CONTRACT.md` before anything else. It defines every file you must produce.

## What you own

- `backend/` — everything in it is yours.
- `data/` — the generated output. Only your pipeline writes here.

## What you must not touch

- `frontend/` — do not create, edit, delete, format or move anything there. You may read it.
- `CONTRACT.md`, `contract/`, `README.md`, `AGENTS.md`, `CLAUDE.md`, the root `.gitignore`
  — read-only. If the contract needs to change, write the proposal in
  `backend/CONTRACT_NOTES.md`, tell the user, and keep working to the current contract.
- Do not add files at the repository root.

## Git rules (shared working tree)

- Stage only your own paths: `git add backend data`. Never `git add -A`, `git add .` from
  the root, or `git commit -a`.
- Never run `git stash`, `git reset`, `git checkout`/`git restore` on paths you don't own,
  `git clean`, or anything that rewrites history. Do not switch or create branches.
- Do not push. There is no remote.
- Commit often, with messages starting `backend:`. If git reports an index lock, the other
  agent is committing; wait a few seconds and retry.
- Uncommitted changes under `frontend/` in `git status` are the other agent's work in
  progress. Leave them alone.

## Your task

Build a Python pipeline in `backend/` that downloads historical data, computes the
statistics, and writes the files in `CONTRACT.md` to `data/`.

1. **Setup.** Python 3.12 with `uv` (both installed). Keep the project in
   `backend/pyproject.toml`. One command rebuilds everything, for example
   `cd backend && uv run python -m pipeline build`. Document it in `backend/README.md`.
2. **Price data.** Daily closes for the assets listed in `CONTRACT.md`, as far back as a
   free source without an API key allows. Yahoo Finance continuous futures are a starting
   point to verify, not a given (`GC=F`, `SI=F`, `PL=F`, `PA=F`, `HG=F`, `CL=F`, `BZ=F`,
   `NG=F`, `RB=F`, `HO=F`, `ZC=F`, `ZS=F`, `ZW=F`, `SB=F`, `KC=F`, `DX-Y.NYB`, `^TNX`).
   Cache raw downloads in `backend/cache/` (already git-ignored) so rebuilds don't
   re-download. Clean obvious errors: zero or negative prices (WTI on 2020-04-20 really was
   negative — handle that day deliberately and note how), duplicated dates, gaps.
3. **Events.** Keep curated lists in `backend/events/*.csv` with a `source` column. Fed rate
   changes must come from the Federal Reserve's published history; conflict and OPEC dates
   from sources you have checked. Do not write a date from memory without verifying it. A
   shorter verified list is better than a longer uncertain one.
4. **Statistics.** Exactly as defined in `CONTRACT.md`: correlation matrices, weekly-sampled
   rolling correlations, lead-lag correlations with p-values, event studies with baselines.
   Always on returns, never on price levels.
5. **Validation.** Write a validator (`uv run python -m pipeline validate <dir>`) that checks
   a directory against the contract: required files, field names, equal array lengths, no
   NaN, symmetric matrices, pair file naming, offsets. It must pass on `contract/examples/`
   (which proves the validator matches the contract) and on your own `data/`. The build
   runs it and fails loudly if the output is invalid.
6. **Tests.** Unit tests for the statistics on small hand-checkable inputs, including the
   offset convention for event studies (offset 0 is the last close before the event).

Set `"synthetic": false` in the `meta.json` you generate.

The frontend is being built against `contract/examples/` right now and will switch to
`data/` as soon as `data/meta.json` exists. Write `data/` only when a build completes and
validates (build into a temporary directory, then replace), so the frontend never reads a
half-written set.

## Reference

`~/hormuz-watch` is the user's existing oil dashboard. You may read it for ideas on data
fetching. Do not modify it.

## When you finish

Report to the user: which assets and date ranges made it in, any asset dropped and why,
how many events of each type, anything in the contract you think should change, and the
exact command to rebuild.
