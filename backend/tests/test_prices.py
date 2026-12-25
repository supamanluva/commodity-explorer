import json

import pandas as pd
import pytest

from pipeline.prices import check_history


def test_lost_history_stops_the_build(tmp_path):
    idx = pd.bdate_range("2024-01-01", periods=400)
    s = pd.Series(1.0, index=idx)
    (tmp_path / "prices").mkdir()
    (tmp_path / "prices" / "X.json").write_text(json.dumps({"dates": [d.strftime("%Y-%m-%d") for d in idx[:-1]]}))
    check_history({"X": s, "NEW": s}, tmp_path)
    for bad in (s[5:], s[:-2], s.drop(idx[100:110])):
        with pytest.raises(RuntimeError):
            check_history({"X": bad}, tmp_path)
