"""Load the curated event lists in backend/events/."""
import csv
from datetime import date

from .config import EVENT_TYPES, EVENTS


def load() -> list[dict]:
    known = {t[0] for t in EVENT_TYPES}
    out = []
    for path in sorted(EVENTS.glob("*.csv")):
        with path.open(newline="") as f:
            for row in csv.DictReader(f):
                date.fromisoformat(row["date"])
                if row["type"] not in known:
                    raise ValueError(f"{path.name}: unknown type {row['type']}")
                if not row["source"].strip():
                    raise ValueError(f"{path.name}: {row['date']} has no source")
                out.append({"id": f"{row['type']}-{row['date']}", "type": row["type"], "date": row["date"],
                            "label": row["label"], "source": row["source"]})
    ids = [e["id"] for e in out]
    if len(set(ids)) != len(ids):
        raise ValueError("duplicate events")
    return sorted(out, key=lambda e: (e["date"], e["type"]))
