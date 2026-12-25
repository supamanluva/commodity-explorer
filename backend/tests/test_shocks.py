import numpy as np
import pandas as pd

from pipeline.calc import Mover, daily_returns, return_frame
from pipeline.shocks import all_files, shift_p_value


def build(n=1500):
    rng = np.random.default_rng(3)
    idx = pd.bdate_range("2015-01-01", periods=n)
    a = rng.normal(0, 2, n)
    b = 0.5 * a + rng.normal(0, 1, n)            # moves with A the same day
    c = np.r_[0, 0.5 * a[:-1]] + rng.normal(0, 1, n)  # follows A one day later
    closes = {k: pd.Series(100 * np.cumprod(1 + v / 100), index=idx) for k, v in zip("ABC", (a, b, c))}
    rt = dict.fromkeys("ABC", "pct")
    ret = return_frame({s: daily_returns(v, "pct") for s, v in closes.items()})
    return all_files(ret, {s: Mover(v, "pct") for s, v in closes.items()}, rt), closes


def test_same_day_and_next_day_are_told_apart():
    files, closes = build()
    up = files["A"]["levels"][0]["up"]
    b, c = up["responses"]["B"], up["responses"]["C"]
    assert b["same_day"]["mean"] > 1.5 and b["same_day"]["p_value"] < 0.01
    assert abs(b["after"]["1"]["mean"]) < 0.4
    assert abs(c["same_day"]["mean"]) < 0.4
    assert c["after"]["1"]["mean"] > 1.5 and c["after"]["1"]["p_value"] < 0.01


def test_values_match_a_direct_calculation():
    files, closes = build()
    ra, cb = closes["A"].pct_change() * 100, closes["B"]
    hit = ra >= 3
    up = files["A"]["levels"][0]["up"]
    assert up["n"] == hit.sum()
    fwd = (cb.shift(-5) / cb - 1) * 100
    assert up["responses"]["B"]["after"]["5"]["mean"] == round(fwd[hit].mean(), 4)


def test_p_value_is_not_small_for_noise():
    rng = np.random.default_rng(5)
    ps = [shift_p_value(rng.random(800) < 0.05, rng.normal(size=800)) for _ in range(200)]
    assert 0.01 <= np.mean(np.array(ps) < 0.05) <= 0.10


def test_too_few_shocks_gives_null():
    files, _ = build(200)
    assert files["B"]["levels"][1]["up"] is None  # B almost never moves 5%
