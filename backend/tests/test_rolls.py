import pandas as pd

from pipeline.rolls import roll_days

IDX = pd.bdate_range("2023-01-02", "2023-12-29")


def days(symbol):
    return [d.strftime("%m-%d") for d in roll_days(symbol, IDX)]


def test_grains_switch_on_or_after_the_15th():
    assert days("CORN") == ["03-15", "05-15", "07-17", "09-15", "12-15"]


def test_sugar_switches_at_month_start():
    assert days("SUGAR") == ["03-01", "05-01", "07-03", "10-02"]


def test_natgas_switches_two_days_before_month_end():
    assert days("NATGAS")[0] == "01-30" and len(days("NATGAS")) == 12


def test_wti_switches_the_day_after_the_known_april_2020_expiry():
    idx = pd.bdate_range("2020-04-01", "2020-04-30").drop(pd.Timestamp("2020-04-10"))
    assert [str(d.date()) for d in roll_days("WTI", idx)] == ["2020-04-22"]


def test_metals_have_none():
    assert days("GOLD") == []


def test_adjust_removes_only_the_switch_step():
    from pipeline.rolls import adjust

    idx = pd.to_datetime(["2023-03-13", "2023-03-14", "2023-03-15", "2023-03-16"])
    c = pd.Series([100.0, 110.0, 55.0, 60.5], index=idx)  # halves on the switch day
    assert adjust(c, "CORN").round(6).tolist() == [100, 110, 110, 121]
    assert adjust(c, "GOLD").round(6).tolist() == c.tolist()
