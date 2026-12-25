# Instructions for Kimi Code — frontend

You are one of two coding agents working in this repository at the same time.
You build the **frontend**. Another agent (Claude Code) builds the backend in `backend/`
and follows `CLAUDE.md`. You both work in the same folder on the same branch, so the
ownership rules below are strict.

## The project

A "relationship explorer" for commodities: a website that shows, from historical data,
which commodities move together, which move opposite, whether any move before others, and
what each did around Fed decisions, conflicts and OPEC cuts. It describes history. It does
not forecast, and no text in the interface may be worded as a prediction or as advice.

Read `CONTRACT.md` before anything else. It defines every data file you read.

## What you own

- `frontend/` — everything in it is yours.

## What you must not touch

- `backend/` and `data/` — do not create, edit, delete, format or move anything there.
  You may read them.
- `CONTRACT.md`, `contract/`, `README.md`, `AGENTS.md`, `CLAUDE.md`, the root `.gitignore`
  — read-only. If you need a field or file the contract doesn't have, write the request in
  `frontend/CONTRACT_NOTES.md`, tell the user, and keep working with the current contract.
  Do not compute missing statistics in the browser as a workaround without saying so.
- Do not add files at the repository root.

## Git rules (shared working tree)

- Stage only your own path: `git add frontend`. Never `git add -A`, `git add .` from the
  root, or `git commit -a`.
- Never run `git stash`, `git reset`, `git checkout`/`git restore` on paths you don't own,
  `git clean`, or anything that rewrites history. Do not switch or create branches.
- Do not push. There is no remote.
- Commit often, with messages starting `frontend:`. If git reports an index lock, the other
  agent is committing; wait a few seconds and retry.
- Uncommitted changes under `backend/` or `data/` in `git status` are the other agent's
  work in progress. Leave them alone.

## Your task

Build a static website in `frontend/` that reads the JSON files described in `CONTRACT.md`.

### Technical requirements

- Vite + TypeScript (Node 24 and npm are installed). Framework and charting library are
  your choice; the charts need a heatmap, line charts with zoom, and bar charts.
- The site is fully static. The only network requests are for the data files, loaded from
  a base path that defaults to `/data` and can be overridden with `VITE_DATA_BASE`.
- **Data source in development and build**, all configured inside `frontend/` (for example
  a small plugin in `vite.config.ts`): serve `/data` from `../data` when `../data/meta.json`
  exists, otherwise from `../contract/examples`. On build, copy the same directory into
  `dist/data`. Read those directories; never write to them.
- `contract/examples/` contains **synthetic** numbers. When `meta.json` has
  `"synthetic": true`, show a clear "sample data" notice on every page.
- Take the asset list, categories, windows, lags, horizons and event types from
  `meta.json`. Do not hard-code them: the backend may deliver fewer assets than planned.
- Load data lazily. `rolling/` has one file per pair; fetch a pair only when it is opened.
- Handle `null` values (gaps in lines, empty heatmap cells) and assets missing from an
  event type without errors.
- Dev server on port 5173. Document the commands in `frontend/README.md`.
- Works on desktop and phone widths, with light and dark themes.

### Pages

1. **Overview — correlation heatmap.** All assets against all assets, grouped by category,
   with a switch between `full`, `90`, `250` and `750` days. Diverging colour scale centred
   on zero. Clicking a cell opens that pair.
2. **Pair view.** For two chosen assets: rolling correlation over time (window switch), both
   price series on a shared time axis (indexed to 100 so different units compare), and the
   lead-lag numbers for the pair in both directions. Mark events from `events.json` on the
   time axis, with a filter per event type.
3. **Lead-lag.** A table of ordered pairs sorted by strength, with lag switch, showing
   `corr`, `p_value` and `n`. State plainly on the page that these effects are small and
   that with this many pairs some will look significant by chance.
4. **Event studies.** Choose an event type: show each asset's average move at each horizon
   next to its `baseline_mean`, with `share_up` and `n`, and the average path from
   `path.offsets`. Always show `n`; visibly flag results where `n` is small (under 10).
5. **About.** What correlation of returns means, the units (`pct` versus `diff` assets),
   the limits of the data, and that this is history, not a forecast. Show each asset's
   `source` and date range and `generated_at`.

### Checks before you report done

- `npm run build` succeeds with no TypeScript errors.
- Every page works against `contract/examples/`.
- You opened the site in a browser, or ran an automated check, and saw the charts render.

## When you finish

Report to the user: the commands to run and build the site, what you verified and how,
anything you could not finish, and any contract change you think is needed.
