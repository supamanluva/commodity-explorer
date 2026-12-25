# Backend: data pipeline

Downloads daily prices, computes the statistics in `../CONTRACT.md`, writes `../data/`.

```bash
cd backend
uv run python -m pipeline build             # uses cached downloads if present
uv run python -m pipeline build --refresh   # downloads prices again
uv run python -m pipeline build --adjust-rolls --out /some/new/folder   # see "Contract rolls"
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

- **Contract rolls.** The futures series follow the front contract and are not adjusted when
  it changes. The switch shows up as a price move nobody earned, sometimes a very large one
  (natural gas on 2026-01-29, corn in mid-July of several years). It adds noise to every
  statistic and can bias average moves. `pipeline/rolls.py` works out the switch days from
  expiry rules, and `--adjust-rolls` leaves those steps out. It is off by default because the
  contract defines moves on the prices as quoted; `CONTRACT_NOTES.md` has the comparison.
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
