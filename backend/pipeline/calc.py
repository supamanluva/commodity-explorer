"""The statistics defined in CONTRACT.md."""
import math

import numpy as np
import pandas as pd
from scipy import stats

from .config import (HORIZONS, LAGS, MAX_GAP_DAYS, MIN_EVENTS, MIN_OVERLAP,
                     MIN_WINDOW_SHARE, PATH_FROM, PATH_TO, WINDOWS)


def r4(x):
    if x is None or not math.isfinite(x):
        return None
    return round(float(x), 4) + 0.0  # + 0.0 turns -0.0 into 0.0


def day(ts) -> str:
    return pd.Timestamp(ts).strftime("%Y-%m-%d")


def gap_steps(index: pd.DatetimeIndex) -> np.ndarray:
    """True where the step from the previous close spans more than MAX_GAP_DAYS."""
    return (index.to_series().diff().dt.days > MAX_GAP_DAYS).to_numpy()


def daily_returns(close: pd.Series, return_type: str) -> pd.Series:
    r = close.diff() if return_type == "diff" else (close / close.shift(1) - 1) * 100
    return r.mask(gap_steps(close.index))


def return_frame(closes: dict[str, pd.Series], rtypes: dict[str, str]) -> pd.DataFrame:
    """Returns on one shared calendar: every day on which any asset has a return."""
    return pd.concat({s: daily_returns(c, rtypes[s]) for s, c in closes.items()}, axis=1).sort_index().dropna(how="all")


def corr_matrix(ret: pd.DataFrame) -> list[list[float | None]]:
    m = ret.corr(min_periods=MIN_OVERLAP).to_numpy().copy()
    m = np.clip(m, -1, 1)
    np.fill_diagonal(m, 1.0)
    return [[r4(v) for v in row] for row in m]


def correlations(ret: pd.DataFrame) -> dict:
    # "full" starts at the first day two assets can be compared.
    start = ret.index[(ret.notna().sum(axis=1) >= 2).to_numpy()][0]
    out = {"full": {"start": day(start), "end": day(ret.index[-1]), "values": corr_matrix(ret)}}
    for w in WINDOWS:
        t = ret.tail(w)
        out[str(w)] = {"start": day(t.index[0]), "end": day(t.index[-1]), "values": corr_matrix(t)}
    return {"symbols": list(ret.columns), "matrices": out}


def rolling_pair(ret: pd.DataFrame, a: str, b: str) -> dict:
    df = ret[[a, b]]
    both = df.dropna().index
    df = df.loc[both[0]:both[-1]]
    iso = df.index.isocalendar()
    weekly = df.index.to_series().groupby([iso.year.to_numpy(), iso.week.to_numpy()]).last().sort_values()
    windows = {}
    for w in WINDOWS:
        c = df[a].rolling(w, min_periods=math.ceil(w * MIN_WINDOW_SHARE)).corr(df[b]).clip(-1, 1)
        c.iloc[: w - 1] = np.nan  # window not yet full
        windows[str(w)] = [r4(v) for v in c.loc[weekly.to_numpy()]]
    return {"a": a, "b": b, "dates": [day(d) for d in weekly], "windows": windows}


def leadlag(ret: pd.DataFrame) -> dict:
    pairs = []
    arr = {s: ret[s].to_numpy() for s in ret.columns}
    for a in ret.columns:
        for b in ret.columns:
            if a == b:
                continue
            by = {}
            for lag in LAGS:
                x, y = arr[a][:-lag], arr[b][lag:]
                ok = ~(np.isnan(x) | np.isnan(y))
                n = int(ok.sum())
                c, p = stats.pearsonr(x[ok], y[ok]) if n >= MIN_OVERLAP else (None, None)
                by[str(lag)] = {"corr": r4(c), "p_value": r4(p), "n": n}
            pairs.append({"leader": a, "follower": b, "by_lag": by})
    return {"lags": LAGS, "pairs": pairs}


class Mover:
    """Moves between closes of one asset, by position in its own trading calendar."""

    def __init__(self, close: pd.Series, return_type: str):
        self.index = close.index
        self.v = close.to_numpy(dtype=float)
        self.diff = return_type == "diff"
        self.gaps = np.cumsum(gap_steps(close.index))

    def event_pos(self, date: str) -> int | None:
        """Position of offset 0: the last close strictly before the event date."""
        i = int(self.index.searchsorted(pd.Timestamp(date), side="left")) - 1
        if i < 0 or i + 1 >= len(self.v):
            return None
        return i

    def move(self, i: int, offset: int) -> float:
        """Move from position i to i + offset; NaN off the ends or across a data gap."""
        j = i + offset
        if not (0 <= i < len(self.v) and 0 <= j < len(self.v)) or self.gaps[i] != self.gaps[j]:
            return math.nan
        a, b = self.v[i], self.v[j]
        return b - a if self.diff else (b / a - 1) * 100

    def baseline(self, h: int) -> float:
        a, b = self.v[:-h], self.v[h:]
        m = b - a if self.diff else (b / a - 1) * 100
        return float(m[self.gaps[:-h] == self.gaps[h:]].mean())


def event_study(movers: dict[str, Mover], dates: list[str]) -> dict:
    offsets = list(range(PATH_FROM, PATH_TO + 1))
    assets = {}
    for s, mv in movers.items():
        pos = [p for d in dates if (p := mv.event_pos(d)) is not None and not math.isnan(mv.move(p, 1))]
        if len(pos) < MIN_EVENTS:
            continue
        hz = {}
        for h in HORIZONS:
            m = np.array([mv.move(p, h) for p in pos])
            m = m[~np.isnan(m)]
            hz[str(h)] = {
                "mean": r4(m.mean()) if len(m) else None,
                "median": r4(np.median(m)) if len(m) else None,
                "share_up": r4((m > 0).mean()) if len(m) else None,
                "n": int(len(m)),
                "baseline_mean": r4(mv.baseline(h)),
            }
        path = []
        for o in offsets:
            m = np.array([mv.move(p, o) for p in pos])
            m = m[~np.isnan(m)]
            path.append(r4(m.mean()) if len(m) else None)
        assets[s] = {"horizons": hz, "path": {"offsets": offsets, "mean": path}}
    return {"n_events": len(dates), "assets": assets}
