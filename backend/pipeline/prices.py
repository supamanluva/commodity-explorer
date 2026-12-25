"""Download, cache and clean daily closes."""
import csv
import json
from datetime import datetime, timezone

import pandas as pd

from .config import CACHE, EXCLUSIONS, Asset


def fetch(asset: Asset, refresh: bool = False) -> pd.Series:
    CACHE.mkdir(exist_ok=True)
    path = CACHE / f"{asset.symbol}.csv"
    if refresh or not path.exists():
        import yfinance as yf

        raw = yf.Ticker(asset.ticker).history(period="max", auto_adjust=False)["Close"].dropna()
        if raw.empty:
            raise RuntimeError(f"No data returned for {asset.symbol} ({asset.ticker})")
        raw.index = pd.DatetimeIndex([pd.Timestamp(t.date()) for t in raw.index], name="date")
        # Today's bar may still be moving.
        raw = raw[raw.index < pd.Timestamp(datetime.now(timezone.utc).date())]
        raw.rename("close").to_csv(path)
    return pd.read_csv(path, index_col="date", parse_dates=True)["close"]


def load_exclusions() -> dict[str, list[pd.Timestamp]]:
    out: dict[str, list[pd.Timestamp]] = {}
    with EXCLUSIONS.open(newline="") as f:
        for row in csv.DictReader(f):
            out.setdefault(row["symbol"], []).append(pd.Timestamp(row["date"]))
    return out


def clean(asset: Asset, raw: pd.Series, excluded=()) -> pd.Series:
    s = raw.dropna().sort_index()
    s = s[~s.index.duplicated(keep="last")]
    s = s[s.index.day_of_week < 5]
    if asset.start:
        s = s[s.index >= pd.Timestamp(asset.start)]
    s = s[~s.index.isin(list(excluded))]
    bad = s[s <= 0]
    if len(bad):
        # Never drop silently: a new one must be looked at and added to the exclusions file.
        raise ValueError(f"{asset.symbol}: non-positive closes on {[str(d.date()) for d in bad.index]}")
    return s.rename(asset.symbol)


def check_history(closes: dict[str, pd.Series], published) -> None:
    """Stop if a download lost history compared with the data already in place."""
    for symbol, new in closes.items():
        path = published / "prices" / f"{symbol}.json"
        if not path.exists():
            continue
        old = json.loads(path.read_text())["dates"]
        first, last = new.index[0].strftime("%Y-%m-%d"), new.index[-1].strftime("%Y-%m-%d")
        if first > old[0] or last < old[-1] or len(new) < 0.995 * len(old):
            raise RuntimeError(f"{symbol}: got {len(new)} closes, {first} to {last}, but already have "
                               f"{len(old)}, {old[0]} to {old[-1]}. Nothing was changed.")
