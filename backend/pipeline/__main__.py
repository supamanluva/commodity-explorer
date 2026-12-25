"""python -m pipeline build [--refresh] [--out DIR] | events | validate DIR"""
import argparse
import json
import shutil
import sys
import tempfile
from datetime import datetime, timezone
from itertools import combinations
from pathlib import Path

from . import calc, event_rules, events, prices, rolls, shocks
from .config import (ASSETS, CATEGORIES, DATA, EVENT_TYPES, HORIZONS, LAGS, PATH_FROM, PATH_TO, WINDOWS)
from .validate import validate


def dump(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, separators=(",", ":"), allow_nan=False, ensure_ascii=False), encoding="utf-8")


def build(refresh: bool, out: Path = DATA) -> int:
    # Publishing deletes stale .json files, so only write to a new folder or a previous build.
    if out.exists() and any(f.name != ".gitkeep" for f in out.iterdir()) and not (out / "meta.json").exists():
        print(f"{out} has other files in it; choose an empty folder", file=sys.stderr)
        return 1
    excl = prices.load_exclusions()
    closes = {a.symbol: prices.clean(a, prices.fetch(a, refresh), excl.get(a.symbol, ())) for a in ASSETS}
    prices.check_history(closes, out)
    rtypes = {a.symbol: a.return_type for a in ASSETS}
    evs = events.load()
    # Published prices stay as quoted; only the statistics use the adjusted series.
    basis = {s: rolls.adjust(c, s) if s in rolls.RULES else c for s, c in closes.items()}
    ret = calc.return_frame({s: calc.daily_returns(c, rtypes[s]).mask(rolls.roll_mask(s, c.index))
                             for s, c in basis.items()})

    # Built beside data/ and moved in once valid, so readers never see a partial set.
    tmp = Path(tempfile.mkdtemp(prefix=".build-", dir=DATA.parent / "backend"))
    try:
        for a in ASSETS:
            c = closes[a.symbol]
            dump(tmp / "prices" / f"{a.symbol}.json",
                 {"symbol": a.symbol, "dates": [calc.day(d) for d in c.index], "close": [calc.r4(v) for v in c]})
        dump(tmp / "correlations.json", calc.correlations(ret))
        for a, b in combinations(ret.columns, 2):
            dump(tmp / "rolling" / f"{a}__{b}.json", calc.rolling_pair(ret, a, b))
        dump(tmp / "leadlag.json", calc.leadlag(ret))
        dump(tmp / "events.json", {"events": evs})
        movers = {s: calc.Mover(c, rtypes[s]) for s, c in basis.items()}
        dump(tmp / "event_studies.json", {"types": {
            t: calc.event_study(movers, [e["date"] for e in evs if e["type"] == t]) for t, _, _ in EVENT_TYPES}})
        for s, obj in shocks.all_files(ret, movers, rtypes).items():
            dump(tmp / "shocks" / f"{s}.json", obj)
        dump(tmp / "meta.json", {
            "schema_version": 1,
            "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "synthetic": False,
            "assets": [{"symbol": a.symbol, "name": a.name, "category": a.category, "unit": a.unit,
                        "return_type": a.return_type, "source": source(a),
                        "first_date": calc.day(closes[a.symbol].index[0]),
                        "last_date": calc.day(closes[a.symbol].index[-1])} for a in ASSETS],
            "categories": [{"id": i, "label": n} for i, n in CATEGORIES],
            "windows": WINDOWS, "lags": LAGS, "horizons": HORIZONS,
            "path_offsets": {"from": PATH_FROM, "to": PATH_TO},
            "event_types": [{"id": i, "label": n, "description": d} for i, n, d in EVENT_TYPES],
        })
        problems = validate(tmp)
        if problems:
            print("Build is invalid; data/ was not changed:", *problems[:30], sep="\n  ", file=sys.stderr)
            return 1
        publish(tmp, out)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    for a in ASSETS:
        c = closes[a.symbol]
        print(f"{a.symbol:10} {calc.day(c.index[0])} to {calc.day(c.index[-1])}  {len(c)} closes")
    for t, _, _ in EVENT_TYPES:
        print(f"{t:10} {sum(e['type'] == t for e in evs)} events")
    return 0


def source(a) -> str:
    if a.symbol in rolls.RULES:
        kind = "front-month futures; prices as quoted, contract switches left out of statistics"
    elif a.ticker.endswith("=F"):
        kind = "front-month futures, not adjusted for contract switches"
    else:
        kind = "index level"
    return f"Yahoo Finance {a.ticker} ({kind})"


def publish(tmp: Path, dest: Path) -> None:
    """Move files in one by one (each move is atomic), meta.json last; then drop stale files."""
    files = sorted((f.relative_to(tmp) for f in tmp.rglob("*.json")), key=lambda f: f.name == "meta.json")
    for f in files:
        (dest / f).parent.mkdir(parents=True, exist_ok=True)
        (tmp / f).replace(dest / f)
    for old in dest.rglob("*.json"):
        if old.relative_to(dest) not in files:
            old.unlink()


def main() -> int:
    p = argparse.ArgumentParser(prog="pipeline")
    sub = p.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build", help="compute everything and write ../data")
    b.add_argument("--refresh", action="store_true", help="download prices again instead of using the cache")
    b.add_argument("--out", type=Path, default=DATA, help="write somewhere other than ../data")
    sub.add_parser("events", help="download the rule-based event lists again")
    v = sub.add_parser("validate", help="check a directory against CONTRACT.md")
    v.add_argument("dir", type=Path)
    args = p.parse_args()
    if args.cmd == "build":
        return build(args.refresh, args.out)
    if args.cmd == "events":
        event_rules.refresh()
        return 0
    problems = validate(args.dir)
    print(*(problems or ["valid"]), sep="\n")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
