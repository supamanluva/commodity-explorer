"""Download, cache and clean daily closes."""
import csv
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
