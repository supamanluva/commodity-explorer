# Notes on the contract

No change is needed for the site to work. Points for the user to decide or the frontend to know:

1. **Assets:** all 17 planned assets are included, with different start dates (see `meta.json`).
2. **Full-history matrix:** its `start` is the first day any two assets overlap (1971, the
   dollar index and the 10-year yield). Most pairs start in 2000, platinum and palladium in
   2010. Suggested wording: "all available history" and not the date range.
3. **Suggested addition:** a `"notes"` array in `meta.json` so the site can show known data
   limits, above all that futures prices are not adjusted for contract rolls. Until then, the
   About page could state it directly. See "Known limits" in `backend/README.md`.
