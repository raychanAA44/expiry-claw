import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from datetime import date
from expiry_claw import plan, urgency, render_text

TODAY = date(2026, 12, 22)
W = [
    {"name": "A", "balance": "10", "value_usd": 10, "expires": "2026-12-24", "use_hint": "use"},
    {"name": "B", "balance": "99", "value_usd": 99, "expires": None, "use_hint": "hold"},
    {"name": "C", "balance": "5", "value_usd": 5, "expires": "2026-12-01", "use_hint": "gone"},
    {"name": "D", "balance": "50", "value_usd": 50, "expires": "2027-01-20", "use_hint": "schedule"},
    {"name": "E", "balance": "7", "value_usd": 7, "expires": "2027-01-05", "use_hint": "soon"},
]
p = plan(W, today=TODAY)
assert [r["name"] for r in p["assets"]] == ["C", "A", "E", "D", "B"], p["assets"]
assert p["assets"][1]["urgency"] == "critical" and p["assets"][1]["days_left"] == 2
assert any(a.startswith("USE NOW: A") for a in p["actions"])
assert any(a.startswith("USE THIS WEEK: E") for a in p["actions"])
assert any(a.startswith("SCHEDULE: D") for a in p["actions"])
assert any(a.startswith("WRITE OFF: C") for a in p["actions"])
assert p["value_at_risk_usd"] == 67  # 10+7+50; expired/no-expiry excluded
assert p["errors"] == []
assert [urgency(d) for d in (-1, 0, 3, 4, 14, 15, 45, 46, None)] == \
    ["expired", "critical", "critical", "soon", "soon", "plan", "plan", "safe", "no-expiry"]
assert plan([], today=TODAY)["value_at_risk_usd"] == 0
bad = plan([{"name": "ok", "balance": "1", "value_usd": 1, "expires": "2026-12-23"},
            {"name": "bad-date", "value_usd": 5, "expires": "12/31/2026"},
            {"name": "bad-value", "value_usd": "100", "expires": "2026-12-23"},
            {"value_usd": 5}, "not-a-row", {"name": "neg", "value_usd": -1}], today=TODAY)
assert [r["name"] for r in bad["assets"]] == ["ok"] and len(bad["errors"]) == 5, bad
assert plan({"not": "a list"}, today=TODAY)["errors"]
assert plan([{"name": "f", "value_usd": 0.1, "expires": "2026-12-23"},
             {"name": "g", "value_usd": 0.2, "expires": "2026-12-23"}],
            today=TODAY)["value_at_risk_usd"] == 0.3
assert "USE NOW: A" in render_text(p)
import math
bad2 = plan([{"name": "nan", "value_usd": math.nan, "expires": "2026-12-23"},
             {"name": "inf", "value_usd": math.inf, "expires": "2026-12-23"},
             {"name": "no-value", "expires": "2026-12-23"},
             {"name": "no-expires", "value_usd": 5},
             {"name": "ok2", "value_usd": 5, "expires": None}], today=TODAY)
assert [r["name"] for r in bad2["assets"]] == ["ok2"] and len(bad2["errors"]) == 4, bad2
print("all assertions PASS")
