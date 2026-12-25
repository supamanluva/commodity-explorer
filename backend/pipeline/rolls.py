"""Days on which a front-month futures series switches to the next contract.

The rules follow each contract's last trading day. The returned day is the first close of
the new contract, so the step into it compares two different contracts.
Metals are left out: their neighbouring contracts trade close together and the switch
does not stand out in the data.
"""
import numpy as np
import pandas as pd

GRAINS = (3, 5, 7, 9, 12)
RULES = {
    "WTI": ("wti", range(1, 13)),
    "BRENT": ("month_start", range(1, 13)),
    "NATGAS": ("from_end", range(1, 13), 2),
    "GASOLINE": ("month_start", range(1, 13)),
    "HEATOIL": ("month_start", range(1, 13)),
    "CORN": ("mid_month", GRAINS),
    "WHEAT": ("mid_month", GRAINS),
    "SOYBEAN": ("mid_month", (1, 3, 5, 7, 8, 9, 11)),
    "SUGAR": ("month_start", (3, 5, 7, 10)),
    "COFFEE": ("from_end", GRAINS, 8),
}


def roll_days(symbol: str, index: pd.DatetimeIndex) -> pd.DatetimeIndex:
    if symbol not in RULES:
        return index[:0]
    kind, months, *arg = RULES[symbol]
    out = []
    for (_, month), days in index.to_series().groupby([index.year, index.month]):
        if month not in months:
            continue
        d = days.index
        if kind == "month_start":
            # A series that starts mid-month has no switch on its first day.
            pick = d[:1] if d[0].day <= 5 else d[:0]
        elif kind == "mid_month":
            pick = d[d.day >= 15][:1]
        elif kind == "from_end":
            pick = d[-arg[0]:][:1] if d[-1].day >= 26 and len(d) >= arg[0] else d[:0]
        else:  # wti: last trade is 3 business days before the 25th (or the business day before it)
            before = d[d.day <= 25]
            if len(before) < 5 or d[-1].day < 25:
                continue
            anchor = len(before) - 1
            pick = d[anchor - 2:anchor - 1]
        out.extend(pick)
    return pd.DatetimeIndex(out)


def roll_mask(symbol: str, index: pd.DatetimeIndex) -> np.ndarray:
    return index.isin(roll_days(symbol, index))


def adjust(close: pd.Series, symbol: str) -> pd.Series:
    """Series with the switch steps taken out: it moves only when one contract moves."""
    step = (close / close.shift(1)).mask(roll_mask(symbol, close.index), 1.0)
    step.iloc[0] = 1.0
    return step.cumprod() * close.iloc[0]
