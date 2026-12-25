# Notes on the contract

No change is needed for the site to work. Points for the user to decide or the frontend to know:

1. **Assets:** all 17 planned assets are included, with different start dates (see `meta.json`).
2. **Full-history matrix:** its `start` is the first day any two assets overlap (1971, the
   dollar index and the 10-year yield). Most pairs start in 2000, platinum and palladium in
   2010. Suggested wording: "all available history" and not the date range.
3. **Suggested addition:** a `"notes"` array in `meta.json` so the site can show known data
   limits, above all how futures contract switches are treated. Until then, the
   About page could state it directly. See "Known limits" in `backend/README.md`.
4. **Decided 2026-12-25: contract switches are left out of the statistics.** The user approved this
   and `CONTRACT.md` now says so. Before, the jump between contracts counted as a move.
   On those days the typical move is 1.3 to 3 times normal, and in natural gas 12 of the 20
   largest "moves" are switches. Effect of removing them:

   | | as quoted | switches removed |
   |---|---|---|
   | Any full-history correlation | | changes by at most 0.07 |
   | Natural gas, ordinary 30-day move | +1.6% | -0.6% |
   | WTI, 30 days after a conflict | -0.8% | +2.3% |
   | WTI, 30 days after an OPEC cut | +1.0% | -3.7% |

   No field changed. The About page should mention it.
   Caveats: switch days are inferred from expiry rules, not supplied by the data source. The
   Brent rule is the least certain (the day after also shows large moves). The WTI figures lean
   on April 2020, when the expiring contract collapsed. Metals are not adjusted.
5. **Big moves (`shocks/`), added at the user's request 2026-12-25.** Main finding, worth stating on
   the page: links are strong on the same day and vanish afterwards. One-off check: take the
   largest 2% of days per asset and direction, measure every other asset in 2000-2013, and see
   whether the direction (relative to average) was the same from 2014 on.

   | | Same direction later | Of those with p < 0.05 early |
   |---|---|---|
   | Same day | 400 of 456 (88%) | 352 of 392 (90%) |
   | 1 day after | 238 of 469 (51%) | 23 of 46 (50%) |
   | 5 days after | 226 of 469 (48%) | 10 of 31 (32%) |
   | 30 days after | 222 of 468 (47%) | 13 of 44 (30%) |

   50% is a coin flip. The site must not present `after` as something to trade on.
