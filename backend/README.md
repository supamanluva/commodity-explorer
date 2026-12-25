# Backend: data pipeline

Downloads daily prices, computes the statistics in `../CONTRACT.md`, writes `../data/`.

```bash
cd backend
uv run python -m pipeline build             # uses cached downloads if present
uv run python -m pipeline build --refresh   # downloads prices again
uv run python -m pipeline events            # updates the crash, inflation and China lists
uv run python -m pipeline validate ../data  # check a directory against the contract
uv run pytest
```

A build is assembled in a temporary folder and only moved into `data/` if it validates.

## Data

- **Prices:** Yahoo Finance daily closes, no API key. Raw downloads are cached in `cache/`.
- **Exclusions:** single bad quotes are listed with reasons in `price_exclusions.csv`. A new
  zero or negative price stops the build until someone has looked at it.
- **Platinum and palladium** start in 2010; Yahoo's earlier data has holes of up to 11 weeks.
- **Events:** `events/*.csv`, each row with the page its date was checked against. Fed dates
  are announcement days: changes in the FRED target-rate series (DFEDTAR, DFEDTARU) matched
  to the Federal Reserve's own statement of the same or previous day.

## How the numbers are computed

- All assets share one calendar: every day on which any asset has a return.
- A step between closes more than 7 calendar days apart is a data gap, not a daily move. It
  is left out of returns, and event windows that cross one are left out too.
- Event windows count trading days in each asset's own calendar.

## Known limits

- **Contract rolls.** The futures series follow the front contract and jump when it changes.
  `pipeline/rolls.py` works out the switch days from expiry rules, and those steps are left out
  of all statistics for energy and agriculture. The days are inferred, not supplied by the data
  source; Brent's are the least certain. Metals are not adjusted. `prices/` stays as quoted.
- **Closing times differ.** Markets settle at different hours, so part of a same-day reaction
  can appear as a one-day lead of one asset over another.
- **Events overlap.** Several Fed changes, conflicts and OPEC cuts fall within 30 trading days
  of each other, so their windows are not independent.
- **Weekend and after-hours news** is measured at the next close.

## Event selection

Conflict and OPEC dates are a judgement call on what counts as major. Conflict events within
five trading days of an earlier step in the same war are left out, so one price move is not
counted twice. Of the 2026 Iran war this removed the Ras Laffan strikes (2 March), the Hormuz
shipping halt (3 March) and the naval blockades (13 April, 14 July). The US strike on Kharg
Island (7 April) is left out because a ceasefire was announced the same day. The 2026 dates rest on one
Wikipedia article about a recent war and may be revised. OPEC extensions of existing cuts and
the 100 kb/d cut of September 2022 are not included.

Crash, inflation and China events follow fixed rules in `pipeline/event_rules.py`:

- **Crash:** the S&P 500 falls 4% or more in a day, first such fall in over 30 trading days.
- **US inflation:** the published monthly CPI change differs by 0.1 points or more from the
  Cleveland Fed's last nowcast before it. This is a model forecast, not the market consensus, and
  exists only since 2013. The report after the unpublished October 2025 figure is skipped.
- **China:** the central bank announces a change in reserve requirements or benchmark rates; steps
  within 7 days are merged. Dates come from Eastmoney's table. September 2024 is moved to the 24th,
  when it was announced. Fiscal packages, such as November 2008, and other tools are not included.

## Big moves

`pipeline/shocks.py` takes every day an asset moved 3%, 5% or by its own rarest 1%, and measures
the other assets that day and afterwards. P-values slide the shock days along the calendar, which
keeps clusters such as 2008 and 2020 together. Only daily closes are used, so overnight moves are
not separated out.

## Publishing

`./publish.sh` builds the last commit and replaces the `gh-pages` branch, which GitHub Pages serves
at https://supamanluva.github.io/commodity-explorer/.

`.github/workflows/update-site.yml` does this automatically early in the morning (UTC) after each
trading day: it downloads new prices and the rule-based events, rebuilds, validates, tests and
publishes. If any step fails, the site keeps its previous version. The new data is not committed
to `main`, because about 10 MB would change every day; `data/` there is a snapshot.

Fed, conflict and OPEC events are not updated automatically. Edit `events/fed.csv`,
`events/conflict.csv` or `events/opec.csv` and push; the next run includes them.
