from dataclasses import dataclass
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
ROOT = BACKEND.parent
DATA = ROOT / "data"
CACHE = BACKEND / "cache"
EVENTS = BACKEND / "events"
EXCLUSIONS = BACKEND / "price_exclusions.csv"

WINDOWS = [90, 250, 750]
LAGS = [1, 2, 3, 5, 10]
HORIZONS = [1, 5, 30]
PATH_FROM, PATH_TO = -10, 30
MIN_OVERLAP = 30          # matrix cells with fewer common observations are null
MIN_WINDOW_SHARE = 0.8    # rolling windows need this share of days present
MIN_EVENTS = 5
MAX_GAP_DAYS = 7          # a longer hole between closes is not a "daily" move


@dataclass(frozen=True)
class Asset:
    symbol: str
    name: str
    category: str
    unit: str
    ticker: str
    return_type: str = "pct"
    start: str | None = None  # ignore quotes before this date


ASSETS = [
    # Yahoo's platinum and palladium series have repeated holes of up to 11 weeks
    # between 2002 and early 2010, so they start after the last one.
    Asset("GOLD", "Gold", "precious_metals", "USD/oz", "GC=F"),
    Asset("SILVER", "Silver", "precious_metals", "USD/oz", "SI=F"),
    Asset("PLATINUM", "Platinum", "precious_metals", "USD/oz", "PL=F", start="2010-01-01"),
    Asset("PALLADIUM", "Palladium", "precious_metals", "USD/oz", "PA=F", start="2010-02-22"),
    Asset("COPPER", "Copper", "industrial_metals", "USD/lb", "HG=F"),
    Asset("WTI", "Crude oil (WTI)", "energy", "USD/bbl", "CL=F"),
    Asset("BRENT", "Crude oil (Brent)", "energy", "USD/bbl", "BZ=F"),
    Asset("NATGAS", "Natural gas", "energy", "USD/MMBtu", "NG=F"),
    Asset("GASOLINE", "Gasoline (RBOB)", "energy", "USD/gal", "RB=F"),
    Asset("HEATOIL", "Heating oil", "energy", "USD/gal", "HO=F"),
    Asset("CORN", "Corn", "agriculture", "USc/bu", "ZC=F"),
    Asset("SOYBEAN", "Soybeans", "agriculture", "USc/bu", "ZS=F"),
    Asset("WHEAT", "Wheat", "agriculture", "USc/bu", "ZW=F"),
    Asset("SUGAR", "Sugar", "agriculture", "USc/lb", "SB=F"),
    Asset("COFFEE", "Coffee", "agriculture", "USc/lb", "KC=F"),
    Asset("DXY", "US dollar index", "macro", "index", "DX-Y.NYB"),
    Asset("US10Y", "US 10-year Treasury yield", "macro", "%", "^TNX", return_type="diff"),
]

CATEGORIES = [
    ("precious_metals", "Precious metals"),
    ("industrial_metals", "Industrial metals"),
    ("energy", "Energy"),
    ("agriculture", "Agriculture"),
    ("macro", "Macro"),
]

EVENT_TYPES = [
    ("fed_hike", "Fed rate rise", "Days the US Federal Reserve announced a higher policy rate."),
    ("fed_cut", "Fed rate cut", "Days the US Federal Reserve announced a lower policy rate."),
    ("conflict", "Conflict escalation", "Days a major armed conflict began or sharply escalated."),
    ("opec_cut", "OPEC production cut", "Days OPEC or OPEC+ announced a production cut."),
    ("crash", "Stock market crash",
     "Days the S&P 500 fell 4% or more, the first such fall in over 30 trading days."),
    ("cpi_hot", "US inflation above forecast",
     "Days US consumer prices came in at least 0.1 points above the Cleveland Fed nowcast. Since 2013."),
    ("cpi_cool", "US inflation below forecast",
     "Days US consumer prices came in at least 0.1 points below the Cleveland Fed nowcast. Since 2013."),
    ("china_easing", "China eases policy",
     "Days China's central bank announced lower reserve requirements or benchmark rates."),
    ("china_tightening", "China tightens policy",
     "Days China's central bank announced higher reserve requirements or benchmark rates."),
]
