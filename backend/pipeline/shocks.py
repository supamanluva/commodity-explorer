"""When one asset makes a big daily move, what do the others do that day and afterwards?"""
import numpy as np
import pandas as pd

from .calc import Mover, day, r4
from .config import HORIZONS

FIXED_LEVELS = [3.0, 5.0]     # percent, only for assets measured in percent
RARE_SHARE = 0.01             # "rare": the largest 1% of days in that direction
MIN_SHOCKS = 10
MIN_PERIOD = 5
PERIODS = [("2000-2008", "1900-01-01", "2008-12-31"),
           ("2009-2017", "2009-01-01", "2017-12-31"),
           ("2018-now", "2018-01-01", "2999-12-31")]


def shift_p_value(hit: np.ndarray, y: np.ndarray) -> float | None:
    """Two-sided p-value against sliding the shock days along the calendar.

    Every possible shift is tried, wrapping at the end. Big moves come in clusters (2008,
    2020); sliding keeps the clusters whole, so they do not count as independent evidence.
    """
    ok = ~np.isnan(y)
    span = np.flatnonzero(ok)
    if not len(span):
        return None
    hit, y, ok = (v[span[0]:span[-1] + 1] for v in (hit, y, ok))
    n = len(y)
    centred = np.where(ok, y - y[ok].mean(), 0.0)
    f = np.conj(np.fft.rfft(hit.astype(float)))
    total = np.fft.irfft(f * np.fft.rfft(centred), n)
    count = np.rint(np.fft.irfft(f * np.fft.rfft(ok.astype(float)), n))
    if count[0] < 1:
        return None
    means = np.divide(total, count, out=np.zeros(n), where=count > 0)
    return float((np.abs(means) >= abs(means[0]) - 1e-12).mean())


def summary(hit: np.ndarray, y: np.ndarray) -> dict:
    x, base = y[hit & ~np.isnan(y)], y[~np.isnan(y)]
    if not len(x):
        return {"mean": None, "median": None, "share_up": None, "n": 0, "p_value": None,
                "baseline_mean": r4(base.mean()), "baseline_share_up": r4((base > 0).mean())}
    return {"mean": r4(x.mean()), "median": r4(np.median(x)), "share_up": r4((x > 0).mean()), "n": int(len(x)),
            "p_value": r4(shift_p_value(hit, y)),
            "baseline_mean": r4(base.mean()), "baseline_share_up": r4((base > 0).mean())}


def forward_moves(mover: Mover, index: pd.DatetimeIndex) -> dict[int, np.ndarray]:
    """For each shared-calendar day: the move from that day's close to h trading days later."""
    out = {}
    for h in HORIZONS:
        own = pd.Series([mover.move(i, h) for i in range(len(mover.v))], index=mover.index)
        # On a day this asset did not trade, start from its previous close.
        pos = mover.index.searchsorted(index, side="right") - 1
        age = (index - mover.index[np.maximum(pos, 0)]).days
        out[h] = np.where((pos >= 0) & (age <= 5), own.to_numpy()[np.maximum(pos, 0)], np.nan)
    return out


def shock_file(symbol: str, ret: pd.DataFrame, forward: dict[str, dict[int, np.ndarray]], return_type: str) -> dict:
    x = ret[symbol].to_numpy()
    known = x[~np.isnan(x)]
    levels = [(f"{v:g}", v, v) for v in FIXED_LEVELS] if return_type == "pct" else []
    levels.append(("rare", float(np.quantile(known, 1 - RARE_SHARE)), float(-np.quantile(known, RARE_SHARE))))
    in_period = [(ret.index >= a) & (ret.index <= b) for _, a, b in PERIODS]
    out = []
    for name, up, down in levels:
        entry = {"id": name}
        for direction, size in (("up", up), ("down", down)):
            with np.errstate(invalid="ignore"):
                hit = x >= size if direction == "up" else x <= -size
            if hit.sum() < MIN_SHOCKS:
                entry[direction] = None
                continue
            responses = {}
            for other in ret.columns:
                if other == symbol:
                    continue
                y = ret[other].to_numpy()
                if (hit & ~np.isnan(y)).sum() < MIN_SHOCKS:
                    continue
                periods = []
                for mask in in_period:
                    v = y[hit & mask & ~np.isnan(y)]
                    periods.append({"mean": r4(v.mean()), "share_up": r4((v > 0).mean()), "n": int(len(v))}
                                   if len(v) >= MIN_PERIOD else None)
                responses[other] = {"same_day": summary(hit, y), "by_period": periods,
                                    "after": {str(h): summary(hit, forward[other][h]) for h in HORIZONS}}
            entry[direction] = {"threshold": r4(size), "n": int(hit.sum()),
                                "dates": [day(d) for d in ret.index[hit]], "responses": responses}
        out.append(entry)
    return {"symbol": symbol, "periods": [p[0] for p in PERIODS], "levels": out}


def all_files(ret: pd.DataFrame, movers: dict[str, Mover], rtypes: dict[str, str]) -> dict[str, dict]:
    forward = {s: forward_moves(movers[s], ret.index) for s in ret.columns}
    return {s: shock_file(s, ret, forward, rtypes[s]) for s in ret.columns}
