import json
import math
import shutil

import numpy as np
import pandas as pd
import pytest

from pipeline import calc
from pipeline.config import ROOT, Asset
from pipeline.prices import clean
from pipeline.validate import validate

EXAMPLES = ROOT / "contract" / "examples"


def series(values, start="2024-01-01"):
    return pd.Series(values, index=pd.bdate_range(start, periods=len(values)), dtype=float)


def test_returns_pct_and_diff():
    s = series([100, 110, 99])
    assert calc.daily_returns(s, "pct").tolist()[1:] == pytest.approx([10, -10])
    assert calc.daily_returns(s, "diff").tolist()[1:] == [10, -11]


def test_return_across_gap_is_missing():
    s = pd.Series([100.0, 150.0, 153.0], index=pd.to_datetime(["2024-01-01", "2024-02-01", "2024-02-02"]))
    r = calc.daily_returns(s, "pct")
    assert math.isnan(r.iloc[1]) and r.iloc[2] == pytest.approx(2)
    mv = calc.Mover(s, "pct")
    assert math.isnan(mv.move(0, 1)) and mv.move(1, 1) == pytest.approx(2)
    assert mv.baseline(1) == pytest.approx(2)


def test_event_offset_zero_is_last_close_before_event():
    mv = calc.Mover(series([100, 101, 110, 121]), "pct")  # Mon 1 Jan .. Thu 4 Jan 2024
    p = mv.event_pos("2024-01-03")
    assert p == 1
    assert mv.move(p, 1) == pytest.approx((110 / 101 - 1) * 100)


def test_weekend_event_uses_friday_and_monday():
    mv = calc.Mover(series([1, 2, 3, 4, 5, 10]), "diff")  # Fri 5 Jan = 5, Mon 8 Jan = 10
    p = mv.event_pos("2024-01-06")
    assert mv.v[p] == 5 and mv.move(p, 1) == 5


def test_event_outside_history():
    mv = calc.Mover(series([1, 2, 3]), "diff")
    assert mv.event_pos("2024-01-01") is None   # nothing before it
    assert mv.event_pos("2024-01-04") is None   # nothing on or after it


def test_event_study_summary():
    mv = calc.Mover(series(np.arange(1, 101)), "diff")  # rises by 1 every day
    dates = [calc.day(mv.index[i]) for i in (20, 30, 40, 50, 60)]
    st = calc.event_study({"X": mv}, dates)["assets"]["X"]
    assert st["horizons"]["5"] == {"mean": 5, "median": 5, "share_up": 1, "n": 5, "baseline_mean": 5}
    assert st["path"]["mean"] == st["path"]["offsets"]
    assert calc.event_study({"X": mv}, dates[:4])["assets"] == {}


def test_leadlag_direction():
    rng = np.random.default_rng(0)
    a = rng.standard_normal(500)
    idx = pd.bdate_range("2020-01-01", periods=500)
    ret = pd.DataFrame({"A": a, "B": np.roll(a, 1)}, index=idx)  # B repeats A one day later
    ret.iloc[0, 1] = np.nan
    res = {(p["leader"], p["follower"]): p["by_lag"]["1"] for p in calc.leadlag(ret)["pairs"]}
    assert res["A", "B"]["corr"] == 1 and res["A", "B"]["n"] == 499
    assert abs(res["B", "A"]["corr"]) < 0.2


def test_rolling_matches_direct_calculation():
    rng = np.random.default_rng(1)
    ret = pd.DataFrame(rng.standard_normal((300, 2)), columns=["A", "B"], index=pd.bdate_range("2020-01-01", periods=300))
    r = calc.rolling_pair(ret, "A", "B")
    assert r["windows"]["90"][-1] == pytest.approx(ret.tail(90).corr().iloc[0, 1], abs=1e-4)
    full_from = calc.day(ret.index[89])
    for d, v in zip(r["dates"], r["windows"]["90"]):
        assert (v is None) == (d < full_from)
    assert set(r["windows"]["750"]) == {None}


def test_matrix_null_below_min_overlap():
    idx = pd.bdate_range("2020-01-01", periods=60)
    ret = pd.DataFrame({"A": np.arange(60.0), "B": np.arange(60.0)}, index=idx)
    ret.loc[idx[29]:, "B"] = np.nan
    assert calc.corr_matrix(ret) == [[1, None], [None, 1]]


def test_clean_rejects_unreviewed_negative_price():
    a = Asset("X", "X", "energy", "u", "X=F")
    s = series([5, -1, 6])
    with pytest.raises(ValueError):
        clean(a, s)
    assert clean(a, s, [s.index[1]]).tolist() == [5, 6]


def test_validator_accepts_contract_examples():
    assert validate(EXAMPLES) == []


@pytest.mark.parametrize("rel,change", [
    ("correlations.json", lambda d: d["matrices"]["full"]["values"][0].__setitem__(1, 0.123)),
    ("prices/GOLD.json", lambda d: d["close"].pop()),
    ("rolling/GOLD__SILVER.json", lambda d: d["windows"].pop("90")),
    ("leadlag.json", lambda d: d["pairs"].pop()),
    ("events.json", lambda d: d["events"].reverse()),
    ("event_studies.json", lambda d: d["types"]["fed_hike"]["assets"]["GOLD"]["path"]["offsets"].pop()),
])
def test_validator_catches_errors(tmp_path, rel, change):
    root = tmp_path / "d"
    shutil.copytree(EXAMPLES, root)
    d = json.loads((root / rel).read_text())
    change(d)
    (root / rel).write_text(json.dumps(d))
    assert validate(root)
