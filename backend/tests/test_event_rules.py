import pandas as pd

from pipeline.event_rules import china_moves, cpi_surprises, crashes


def test_crash_counts_only_the_first_fall_of_a_cluster():
    v = [100.0] * 5 + [95, 90] + [90] * 31 + [85]
    s = pd.Series(v, index=pd.bdate_range("2020-01-01", periods=len(v)), dtype=float)
    got = [r[1] for r in crashes(s)]
    assert got == [s.index[5].strftime("%Y-%m-%d"), s.index[-1].strftime("%Y-%m-%d")]


def chart(month, days, nowcast, actual):
    pts = lambda vs: [{"value": v} for v in vs]
    return {"chart": {"subcaption": month}, "categories": [{"category": [{"label": d} for d in days]}],
            "dataset": [{"seriesname": "CPI Inflation", "data": pts(nowcast)},
                        {"seriesname": "Actual CPI Inflation", "data": pts(actual)}]}


def test_cpi_uses_last_nowcast_and_rolls_the_year_over():
    c = chart("2021-12", ["01/11", "01/12"], ["0.2", ""], ["", "0.5"])
    assert [r[:2] for r in cpi_surprises([c])] == [("cpi_hot", "2022-01-12")]


def test_cpi_skips_small_surprises_and_the_month_after_a_missing_one():
    small = chart("2021-02", ["03/09", "03/10"], ["0.2", ""], ["", "0.25"])
    missing = chart("2025-10", ["11/12"], ["0.2"], [""])
    after = chart("2025-11", ["12/17", "12/18"], ["0.3", ""], ["", "0.0"])
    assert cpi_surprises([small, missing, after]) == []


def rrr(d, big, small):
    return {"REPORT_DATE": d + " 00:00:00", "CHANGE_RATE_B": big, "CHANGE_RATE_S": small}


def test_china_merges_directions_and_nearby_steps():
    rates = [{"PUBLISH_DATE": "2015-08-25 00:00:00", "LOAN_RATE_S": -0.25, "DEPOSIT_RATE_B": -0.25}]
    got = china_moves([rrr("2015-08-25", -0.5, -0.5), rrr("2015-08-30", -0.5, -0.5), rrr("2011-06-14", 0.5, 0.5),
                       rrr("2020-04-03", 0, -0.5), rrr("2024-09-27", -0.5, -0.5)], rates)
    assert [r[:2] for r in got] == [("china_tightening", "2011-06-14"), ("china_easing", "2015-08-25"),
                                    ("china_easing", "2020-04-03"), ("china_easing", "2024-09-24")]
    assert got[1][2] == "China cuts benchmark rates and reserve ratio"
