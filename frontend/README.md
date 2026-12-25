# Commodity relationships frontend

A static React + TypeScript website for the JSON contract in `../CONTRACT.md`. It uses Vite, React Router, and Apache ECharts.

## Run locally

From this directory:

```bash
npm install
npm run dev
```

Open http://localhost:5173. The development server uses port 5173 and stops if that port is already occupied.

The server reads `../data` when `../data/meta.json` exists. Otherwise, it serves the synthetic examples from `../contract/examples`. Both directories are read-only to the frontend. A “Sample data” notice appears when `meta.json` contains `"synthetic": true`.

## Build and preview

```bash
npm run build
npm run preview
```

The build runs TypeScript checking, writes the static site to `dist/`, and copies the selected dataset to `dist/data`. The preview also runs on port 5173.

Deploy the complete contents of `dist/` to a static host. Configure the host to serve `index.html` for application routes such as `/pair/GOLD/SILVER`, `/lead-lag`, `/events`, `/big-moves/GOLD`, and `/about`.

## Data request base

Data requests default to `/data`. Set `VITE_DATA_BASE` at build time to use another same-site or static-data base:

```bash
VITE_DATA_BASE=/explorer/data npm run build
```

A non-`/data` base expects the data files to be hosted at that path by an external static server; the Vite dev and preview data middleware serves `/data` only. The development/build-time directory selection remains `../data` or `../contract/examples` as described above. The interface derives assets, categories, windows, lags, horizons, and event types from `meta.json`; rolling-pair and price files load only when their pair is opened, and each shock file loads only when its asset is selected.
