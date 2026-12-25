# Data contract (schema version 1)

This file is the only interface between the two halves of the project.

- The **backend** (`backend/`) produces the JSON files described here into `data/`.
- The **frontend** (`frontend/`) reads them and nothing else. It makes no other network calls.

Neither agent edits this file or `contract/examples/`. If the contract needs to change,
write the proposal in your own folder (`backend/CONTRACT_NOTES.md` or
`frontend/CONTRACT_NOTES.md`) and tell the user. The user decides and updates this file.

`contract/examples/` holds a complete set of files in exactly this format, filled with
**synthetic** numbers. They exist so the frontend can be built before real data exists and
so the backend has a reference for shape. They say nothing about real markets.

## General rules

- All files are UTF-8 JSON. Dates are `YYYY-MM-DD` strings. Trading days only.
- Missing values are `null`, never `NaN`, never omitted from an array.
- Arrays that run in parallel (`dates` and `close`, for example) always have equal length.
- Correlations are Pearson correlations of **daily returns**, never of price levels.
- Numbers are rounded: prices to 4 decimals, correlations and p-values to 4 decimals,
  returns to 4 decimals.
- Asset symbols are the upper-case ids from `meta.json` (`GOLD`, `WTI`, ...). The frontend
  must take the asset list, window list, horizon list and event types from `meta.json`
  and not hard-code them.

### Returns

Each asset has a `return_type` in `meta.json`:

- `"pct"`: return is percent change, `(close_t / close_{t-1} - 1) * 100`. Unit: percent.
- `"diff"`: return is the simple difference, `close_t - close_{t-1}`. Used for series that
  are already rates (the 10-year yield). Unit: percentage points.

Every "return" or "move" below uses the asset's own `return_type`. Multi-day moves are
`(close_end / close_start - 1) * 100` for `pct` and `close_end - close_start` for `diff`.

**Contract switches.** A futures price series follows the nearest contract and jumps when it
changes to the next one. For energy and agriculture futures, the step into the first close of
a new contract is left out of daily returns, and multi-day moves compound only the remaining
steps. This applies to every statistic: correlations, rolling correlations, lead-lag and event
studies, including `baseline_mean` and `path`. Switch days are inferred from expiry rules.
Metals are not adjusted, because their switches do not stand out in the data.
`prices/` stays as quoted, so a move read off a price chart can differ from the statistics.

## Files

### `meta.json`

```json
{
  "schema_version": 1,
  "generated_at": "2026-12-25T10:00:00Z",
  "synthetic": false,
  "assets": [
    {
      "symbol": "GOLD",
      "name": "Gold",
      "category": "precious_metals",
      "unit": "USD/oz",
      "return_type": "pct",
      "source": "free text naming the data source",
      "first_date": "2000-08-30",
      "last_date": "2026-12-24"
    }
  ],
  "categories": [{ "id": "precious_metals", "label": "Precious metals" }],
  "windows": [90, 250, 750],
  "lags": [1, 2, 3, 5, 10],
  "horizons": [1, 5, 30],
  "path_offsets": { "from": -10, "to": 30 },
  "event_types": [
    { "id": "fed_hike", "label": "Fed rate rise", "description": "..." }
  ]
}
```

- `synthetic` is `true` only in `contract/examples/`. The frontend shows a visible
  "sample data" notice when it is `true`.
- The order of `assets` is the canonical asset order used everywhere else.
- `windows` are rolling-window lengths in trading days. `lags` and `horizons` are in
  trading days.

Planned assets (the backend may drop one if no reliable free source exists, and must say
so in `backend/CONTRACT_NOTES.md`): `GOLD`, `SILVER`, `PLATINUM`, `PALLADIUM`, `COPPER`,
`WTI`, `BRENT`, `NATGAS`, `GASOLINE`, `HEATOIL`, `CORN`, `SOYBEAN`, `WHEAT`, `SUGAR`,
`COFFEE`, `DXY` (US dollar index), `US10Y` (10-year Treasury yield, `return_type: "diff"`).

Categories: `precious_metals`, `industrial_metals`, `energy`, `agriculture`, `macro`.

Event types: `fed_hike`, `fed_cut`, `conflict`, `opec_cut`, `crash`, `cpi_hot`, `cpi_cool`,
`china_easing`, `china_tightening`. More may be added; always read the list from `meta.json`.

### `prices/{SYMBOL}.json`

```json
{ "symbol": "GOLD", "dates": ["2000-08-30", "..."], "close": [273.9, 0.0] }
```

Daily closes for the asset's full history. No nulls in `close`; days without a price are
left out.

### `correlations.json`

```json
{
  "symbols": ["GOLD", "SILVER", "..."],
  "matrices": {
    "full": { "start": "2000-08-30", "end": "2026-12-24", "values": [[1.0, 0.78], [0.78, 1.0]] },
    "90":   { "start": "...", "end": "...", "values": [[1.0, 0.81], [0.81, 1.0]] },
    "250":  { "start": "...", "end": "...", "values": [] },
    "750":  { "start": "...", "end": "...", "values": [] }
  }
}
```

- `symbols` is in canonical order. `values[i][j]` is the correlation between
  `symbols[i]` and `symbols[j]`. Symmetric, diagonal is `1.0`.
- `"full"` uses all days where both assets have a return. A numeric key uses the most
  recent N trading days.
- A cell is `null` when fewer than 30 overlapping observations exist.

### `rolling/{A}__{B}.json`

One file per unordered pair. `A` comes before `B` in canonical order; the separator is two
underscores. There is no file for the reverse order.

```json
{
  "a": "GOLD",
  "b": "SILVER",
  "dates": ["2001-09-07", "2001-09-14"],
  "windows": { "90": [null, 0.71], "250": [null, null], "750": [null, null] }
}
```

- Sampled weekly: one point for the last trading day of each calendar week.
- `windows[w][k]` is the correlation over the `w` trading days ending on `dates[k]`.
- `null` when the window is not yet full, or has fewer than 80% of its days overlapping.

### `leadlag.json`

Does a move in one asset come before a move in another?

```json
{
  "lags": [1, 2, 3, 5, 10],
  "pairs": [
    {
      "leader": "WTI",
      "follower": "GASOLINE",
      "by_lag": {
        "1": { "corr": 0.04, "p_value": 0.012, "n": 6400 }
      }
    }
  ]
}
```

- One entry for every **ordered** pair with `leader != follower`.
- `by_lag[L].corr` is the correlation between the leader's return on day `t` and the
  follower's return on day `t + L`, over the full history. `p_value` is two-sided.
- These values are expected to be small. The frontend presents them as such.

### `events.json`

```json
{
  "events": [
    {
      "id": "fed_hike-2022-03-16",
      "type": "fed_hike",
      "date": "2022-03-16",
      "label": "Fed raises rates by 0.25 points",
      "source": "where the date was verified"
    }
  ]
}
```

Sorted by date. `type` is one of `meta.event_types[].id`. `id` is unique.

### `event_studies.json`

What each asset did on average around each type of event.

```json
{
  "types": {
    "fed_hike": {
      "n_events": 42,
      "assets": {
        "GOLD": {
          "horizons": {
            "1":  { "mean": -0.12, "median": -0.08, "share_up": 0.45, "n": 42, "baseline_mean": 0.03 },
            "5":  { "mean": 0.0, "median": 0.0, "share_up": 0.5, "n": 42, "baseline_mean": 0.15 },
            "30": { "mean": 0.0, "median": 0.0, "share_up": 0.5, "n": 41, "baseline_mean": 0.9 }
          },
          "path": { "offsets": [-10, -9, 0, 1, 30], "mean": [-0.4, -0.3, 0.0, -0.12, 0.6] }
        }
      }
    }
  }
}
```

- Offset `0` is the last close **before** the event date. Offset `1` is the close on the
  event date (or the next trading day if the event fell on a non-trading day).
- `horizons[h]` describes the move from offset `0` to offset `h`.
  - `mean`, `median`: average and median move across events.
  - `share_up`: fraction of events (0 to 1) where the move was positive.
  - `n`: number of events with data for that asset and horizon.
  - `baseline_mean`: the average `h`-day move of that asset over its whole history, for
    comparison ("what happens on any ordinary day").
- `path.offsets` lists every integer from `meta.path_offsets.from` to `.to`. `path.mean[k]`
  is the average move from offset `0` to `offsets[k]`, so it is `0.0` at offset `0`.
- An asset is left out of a type when it has data for fewer than 5 events.

### `shocks/{SYMBOL}.json`

"When this asset makes a big daily move, what do the others do?" One file per asset; load it
only when that asset is chosen.

```json
{
  "symbol": "WTI",
  "periods": ["2000-2008", "2009-2017", "2018-now"],
  "levels": [
    {
      "id": "3",
      "up": {
        "threshold": 3.0,
        "n": 640,
        "dates": ["2000-09-05", "..."],
        "responses": {
          "GOLD": {
            "same_day": { "mean": 0.2, "median": 0.1, "share_up": 0.56, "n": 638, "p_value": 0.01,
                          "baseline_mean": 0.05, "baseline_share_up": 0.52 },
            "by_period": [{ "mean": 0.2, "share_up": 0.55, "n": 210 }, null, null],
            "after": { "1": {}, "5": {}, "30": {} }
          }
        }
      },
      "down": null
    }
  ]
}
```

- `levels[].id`: `"3"` and `"5"` are moves of at least 3% and 5%. `"rare"` is the largest 1% of
  the asset's own days in that direction; its size is in `threshold`. Assets with
  `return_type: "diff"` only have `"rare"`.
- `threshold` is a positive size, also for `down`. `up` or `down` is `null` when there were fewer
  than 10 such days. An asset is left out of `responses` when it has fewer than 10 of them.
- `same_day`: the other asset's move on the shock day itself. This shows moving together; it
  can not be used to predict.
- `after[h]`: the move from the **close of the shock day** to `h` trading days later (`h` from
  `meta.horizons`), with the same fields as `same_day`.
- `by_period`: the same-day result split by `periods`, in order; `null` when a period has fewer
  than 5 cases. Shows whether a link is stable.
- `p_value`: how often sliding the shock days along the calendar gives a result at least this
  far from average. There are thousands of combinations, so about 5% fall below 0.05 by chance.
- Moves are close to close, so an overnight move is part of the next day's figure.
- Any field in these statistics can be `null` when `n` is 0.
