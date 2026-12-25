"""Check a data directory against CONTRACT.md. Returns a list of problems."""
import json
import re
from itertools import combinations
from pathlib import Path

DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _no_nan(_):
    raise ValueError("NaN/Infinity in JSON")


def validate(root: Path) -> list[str]:
    errs: list[str] = []
    root = Path(root)

    def load(rel):
        try:
            return json.loads((root / rel).read_text(encoding="utf-8"), parse_constant=_no_nan)
        except (OSError, ValueError) as e:
            errs.append(f"{rel}: {e}")

    def need(cond, msg):
        if not cond:
            errs.append(msg)
        return bool(cond)

    def keys(obj, want, where):
        missing = set(want) - set(obj)
        extra = set(obj) - set(want)
        return need(not missing and not extra, f"{where}: missing {sorted(missing)}, unexpected {sorted(extra)}")

    def dates_ok(ds, where):
        need(all(isinstance(d, str) and DATE.match(d) for d in ds), f"{where}: bad date format")
        need(all(a < b for a, b in zip(ds, ds[1:])), f"{where}: dates not strictly increasing")

    def unit(v):
        return v is None or (isinstance(v, (int, float)) and -1 <= v <= 1)

    meta = load("meta.json")
    if meta is None:
        return errs
    if not keys(meta, ["schema_version", "generated_at", "synthetic", "assets", "categories", "windows", "lags",
                       "horizons", "path_offsets", "event_types"], "meta.json"):
        return errs
    need(meta["schema_version"] == 1, "meta.json: schema_version is not 1")
    need(isinstance(meta["synthetic"], bool), "meta.json: synthetic is not a boolean")
    cats = {c["id"] for c in meta["categories"]}
    syms = [a["symbol"] for a in meta["assets"]]
    need(len(set(syms)) == len(syms), "meta.json: duplicate symbols")
    windows = [str(w) for w in meta["windows"]]
    lags = [str(x) for x in meta["lags"]]
    horizons = [str(h) for h in meta["horizons"]]
    types = [t["id"] for t in meta["event_types"]]
    offsets = list(range(meta["path_offsets"]["from"], meta["path_offsets"]["to"] + 1))

    for a in meta["assets"]:
        s = a["symbol"]
        keys(a, ["symbol", "name", "category", "unit", "return_type", "source", "first_date", "last_date"], f"asset {s}")
        need(a["category"] in cats, f"asset {s}: unknown category")
        need(a["return_type"] in ("pct", "diff"), f"asset {s}: bad return_type")
        p = load(f"prices/{s}.json")
        if p and keys(p, ["symbol", "dates", "close"], f"prices/{s}"):
            need(p["symbol"] == s, f"prices/{s}: wrong symbol")
            need(len(p["dates"]) == len(p["close"]) > 0, f"prices/{s}: array lengths differ or empty")
            need(all(isinstance(v, (int, float)) for v in p["close"]), f"prices/{s}: null or non-number in close")
            dates_ok(p["dates"], f"prices/{s}")
            need(p["dates"] and (p["dates"][0], p["dates"][-1]) == (a["first_date"], a["last_date"]),
                 f"prices/{s}: date range differs from meta.json")
    need({f.stem for f in (root / "prices").glob("*.json")} == set(syms), "prices/: files do not match the asset list")

    c = load("correlations.json")
    if c and keys(c, ["symbols", "matrices"], "correlations.json"):
        need(c["symbols"] == syms, "correlations.json: symbols not in canonical order")
        need(set(c["matrices"]) == {"full", *windows}, "correlations.json: wrong matrix keys")
        for k, m in c["matrices"].items():
            v, w = m["values"], f"correlations.json[{k}]"
            keys(m, ["start", "end", "values"], w)
            if need(len(v) == len(syms) and all(len(r) == len(syms) for r in v), f"{w}: wrong shape"):
                need(all(v[i][i] == 1 for i in range(len(v))), f"{w}: diagonal is not 1")
                need(all(v[i][j] == v[j][i] for i in range(len(v)) for j in range(i)), f"{w}: not symmetric")
                need(all(unit(x) for r in v for x in r), f"{w}: value outside [-1, 1]")

    want = {f"{a}__{b}" for a, b in combinations(syms, 2)}
    have = {f.stem for f in (root / "rolling").glob("*.json")}
    need(want == have, f"rolling/: missing {sorted(want - have)[:3]}, unexpected {sorted(have - want)[:3]}")
    for name in sorted(want & have):
        r = load(f"rolling/{name}.json")
        if r and keys(r, ["a", "b", "dates", "windows"], f"rolling/{name}"):
            need(f"{r['a']}__{r['b']}" == name, f"rolling/{name}: a/b do not match the file name")
            need(set(r["windows"]) == set(windows), f"rolling/{name}: wrong windows")
            dates_ok(r["dates"], f"rolling/{name}")
            for w, v in r["windows"].items():
                need(len(v) == len(r["dates"]), f"rolling/{name}[{w}]: length differs from dates")
                need(all(unit(x) for x in v), f"rolling/{name}[{w}]: value outside [-1, 1]")

    ll = load("leadlag.json")
    if ll and keys(ll, ["lags", "pairs"], "leadlag.json"):
        need([str(x) for x in ll["lags"]] == lags, "leadlag.json: lags differ from meta.json")
        got = [(p["leader"], p["follower"]) for p in ll["pairs"]]
        need(len(got) == len(set(got)) and set(got) == {(a, b) for a in syms for b in syms if a != b},
             "leadlag.json: pairs are not exactly every ordered pair")
        for p in ll["pairs"]:
            w = f"leadlag {p['leader']}->{p['follower']}"
            need(set(p["by_lag"]) == set(lags), f"{w}: wrong lags")
            for x in p["by_lag"].values():
                if keys(x, ["corr", "p_value", "n"], w):
                    need(unit(x["corr"]) and (x["p_value"] is None or 0 <= x["p_value"] <= 1), f"{w}: value out of range")

    ev = load("events.json")
    count = dict.fromkeys(types, 0)
    if ev and keys(ev, ["events"], "events.json"):
        es = ev["events"]
        for e in es:
            keys(e, ["id", "type", "date", "label", "source"], "events.json")
            if need(e["type"] in count, f"events.json: unknown type {e['type']}"):
                count[e["type"]] += 1
            need(DATE.match(e["date"]), "events.json: bad date")
        need([e["date"] for e in es] == sorted(e["date"] for e in es), "events.json: not sorted by date")
        need(len({e["id"] for e in es}) == len(es), "events.json: duplicate id")

    st = load("event_studies.json")
    if st and keys(st, ["types"], "event_studies.json"):
        need(set(st["types"]) == set(types), "event_studies.json: types differ from meta.json")
        for t, d in st["types"].items():
            need(d["n_events"] == count.get(t), f"event_studies[{t}]: n_events differs from events.json")
            for s, a in d["assets"].items():
                w = f"event_studies[{t}][{s}]"
                need(s in syms, f"{w}: unknown asset")
                need(set(a["horizons"]) == set(horizons), f"{w}: wrong horizons")
                for h in a["horizons"].values():
                    if keys(h, ["mean", "median", "share_up", "n", "baseline_mean"], w):
                        need(h["share_up"] is None or 0 <= h["share_up"] <= 1, f"{w}: share_up out of range")
                        need(0 <= h["n"] <= d["n_events"], f"{w}: n out of range")
                need(a["path"]["offsets"] == offsets, f"{w}: wrong offsets")
                if need(len(a["path"]["mean"]) == len(offsets), f"{w}: path length differs"):
                    need(a["path"]["mean"][offsets.index(0)] == 0, f"{w}: path is not 0 at offset 0")

    need({f.stem for f in (root / "shocks").glob("*.json")} == set(syms), "shocks/: files do not match the asset list")
    stat = ["mean", "median", "share_up", "n", "p_value", "baseline_mean", "baseline_share_up"]
    for s in syms:
        f = load(f"shocks/{s}.json")
        if not (f and keys(f, ["symbol", "periods", "levels"], f"shocks/{s}")):
            continue
        need(f["symbol"] == s, f"shocks/{s}: wrong symbol")
        for lv in f["levels"]:
            keys(lv, ["id", "up", "down"], f"shocks/{s}")
            for side in ("up", "down"):
                d, w = lv[side], f"shocks/{s}[{lv['id']}][{side}]"
                if d is None or not keys(d, ["threshold", "n", "dates", "responses"], w):
                    continue
                need(d["n"] == len(d["dates"]), f"{w}: n differs from dates")
                dates_ok(d["dates"], w)
                need(set(d["responses"]) <= set(syms) - {s}, f"{w}: unknown asset")
                for o, r in d["responses"].items():
                    if not keys(r, ["same_day", "by_period", "after"], f"{w}[{o}]"):
                        continue
                    need(set(r["after"]) == set(horizons), f"{w}[{o}]: wrong horizons")
                    need(len(r["by_period"]) == len(f["periods"]), f"{w}[{o}]: by_period length differs")
                    for x in (r["same_day"], *r["after"].values()):
                        if keys(x, stat, f"{w}[{o}]"):
                            need(0 <= x["n"] <= d["n"], f"{w}[{o}]: n out of range")
                            need(all(x[k] is None or 0 <= x[k] <= 1 for k in ("share_up", "p_value", "baseline_share_up")),
                                 f"{w}[{o}]: share or p_value out of range")
    return errs
