"""Write the event lists that follow a fixed rule: crash.csv, inflation.csv, china.csv.

Run with `python -m pipeline events`. Nothing here is picked by hand except CHINA_FIXES.
"""
import csv
import json
import urllib.request
from datetime import date, timedelta

import pandas as pd

from .config import EVENTS

FIRST = "2000-01-01"
CRASH_DROP = -4.0        # percent, S&P 500 close to close
CRASH_QUIET_DAYS = 30    # trading days without such a fall before a new one counts
SURPRISE = 0.1           # percentage points, monthly CPI versus the nowcast
MERGE_DAYS = 7           # China: moves this close to the previous one are the same step

SPX_SOURCE = "https://finance.yahoo.com/quote/%5EGSPC/history/"
CPI_DATA = "https://www.clevelandfed.org/-/media/files/webcharts/inflationnowcasting/nowcast_month.json"
CPI_SOURCE = "https://www.clevelandfed.org/indicators-and-data/inflation-nowcasting"
EM_API = ("https://datacenter-web.eastmoney.com/api/data/v1/get?reportName={}&columns=ALL"
          "&pageNumber=1&pageSize=500&sortColumns=PUBLISH_DATE&sortTypes=-1")
RRR_SOURCE = "https://data.eastmoney.com/cjsj/ckzbj.html"
RATE_SOURCE = "https://data.eastmoney.com/cjsj/yhll.html"
# The table gives the effective date; the cut was announced three days earlier.
CHINA_FIXES = {"2024-09-27": ("2024-09-24", "https://en.people.cn/n3/2024/0924/c90000-20222465.html")}


def get_json(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def crashes(close: pd.Series) -> list[tuple]:
    out, last = [], -10**6
    ret = (close / close.shift(1) - 1) * 100
    for i, (d, r) in enumerate(ret.items()):
        if r <= CRASH_DROP:
            day = d.strftime("%Y-%m-%d")
            if i - last > CRASH_QUIET_DAYS and day >= FIRST:
                out.append(("crash", day, f"S&P 500 falls {-r:.1f}% in a day", SPX_SOURCE))
            last = i
    return out


def cpi_surprises(charts: list[dict]) -> list[tuple]:
    """Compare each first published CPI figure with the last nowcast before it."""
    out, previous_missing = [], False
    for c in charts:
        year, month = map(int, c["chart"]["subcaption"].split("-"))
        days = [x["label"] for x in c["categories"][0]["category"] if x.get("vline") != "true"]
        series = {d["seriesname"]: [x.get("value", "") for x in d["data"] if x.get("vline") != "true"]
                  for d in c["dataset"]}
        actual, nowcast = series["Actual CPI Inflation"], series["CPI Inflation"]
        k = next((i for i, v in enumerate(actual) if v != ""), None)
        skip, previous_missing = previous_missing, k is None
        # After a month that was never published the "monthly" change spans two months.
        before = [v for v in nowcast[:k] if v != ""] if k is not None else []
        if skip or not before:
            continue
        diff = float(actual[k]) - float(before[-1])
        if abs(diff) < SURPRISE:
            continue
        mm, dd = map(int, days[k].split("/"))
        released = date(year + (mm < month), mm, dd).isoformat()
        kind, word = ("cpi_hot", "above") if diff > 0 else ("cpi_cool", "below")
        out.append((kind, released, f"US inflation for {year}-{month:02d} is {abs(diff):.2f} points {word} the nowcast",
                    CPI_SOURCE))
    return out


def china_moves(rrr: list[dict], rates: list[dict]) -> list[tuple]:
    days: dict[str, dict] = {}
    for r in rrr:
        change = min(r["CHANGE_RATE_B"], r["CHANGE_RATE_S"], key=lambda v: -abs(v))
        days.setdefault(r["REPORT_DATE"][:10], {})["reserve ratio"] = (change, RRR_SOURCE)
    for r in rates:
        change = r["LOAN_RATE_S"] or r["DEPOSIT_RATE_B"]
        days.setdefault(r["PUBLISH_DATE"][:10], {})["benchmark rates"] = (change, RATE_SOURCE)
    out, last = [], {}
    for d in sorted(days):
        if d < FIRST:
            continue
        signs = {v[0] < 0 for v in days[d].values() if v[0]}
        if len(signs) != 1:
            continue  # no change, or easing and tightening on one day
        easing = signs.pop()
        kind = "china_easing" if easing else "china_tightening"
        when = date.fromisoformat(d)
        if kind in last and when - last[kind] <= timedelta(MERGE_DAYS):
            continue
        last[kind] = when
        what = " and ".join(sorted(days[d]))
        src = next(iter(days[d].values()))[1]
        day = d
        if d in CHINA_FIXES:
            day, src = CHINA_FIXES[d]
        out.append((kind, day, f"China {'cuts' if easing else 'raises'} {what}", src))
    return out


def write(name: str, rows: list[tuple]) -> None:
    if not rows:
        raise RuntimeError(f"{name}: no events found, the source may have changed; file left as it was")
    with (EVENTS / name).open("w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["type", "date", "label", "source"])
        w.writerows(rows)
    print(f"{name}: {len(rows)} events, {rows[0][1]} to {rows[-1][1]}")


def refresh() -> None:
    import yfinance as yf

    spx = yf.Ticker("^GSPC").history(start="1999-06-01", auto_adjust=False)["Close"].dropna()
    spx.index = pd.DatetimeIndex([pd.Timestamp(t.date()) for t in spx.index])
    write("crash.csv", crashes(spx[spx.index < pd.Timestamp(date.today())]))
    write("inflation.csv", cpi_surprises(get_json(CPI_DATA)))
    write("china.csv", china_moves(get_json(EM_API.format("RPT_ECONOMY_DEPOSIT_RESERVE"))["result"]["data"],
                                   get_json(EM_API.format("RPT_ECONOMY_DEPOSIT_RATE"))["result"]["data"]))
