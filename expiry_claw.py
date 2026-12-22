#!/usr/bin/env python3
"""Expiry Claw — OpenClaw skill tool: never let AI credits expire unused.

Reads a wallet JSON (assets with balance + value_usd + expiry + use_hint),
ranks by urgency, and emits a spend-before-expiry action plan. The OpenClaw
agent runs this on a schedule, executes green-zone steps itself (generate /
run jobs / prepare submissions), escalates only paid or public actions to
the owner, then re-reads the vendor console balance and updates the wallet.

Expiry semantics: `expires` is the last usable LOCAL date (YYYY-MM-DD);
null means no expiry. Vendor cutoffs in other timezones can differ by a day —
treat critical (<=3d) as act-today, not act-on-the-day.

Usage:
  python3 expiry_claw.py wallet.json [--today YYYY-MM-DD] [--text]
  cat wallet.json | python3 expiry_claw.py [--today YYYY-MM-DD] [--text]
"""
import argparse
import json
import math
import sys
from datetime import date

ORDER = {"expired": 0, "critical": 1, "soon": 2, "plan": 3, "safe": 4, "no-expiry": 5}


def urgency(days_left):
    if days_left is None:
        return "no-expiry"
    if days_left < 0:
        return "expired"
    if days_left <= 3:
        return "critical"
    if days_left <= 14:
        return "soon"
    if days_left <= 45:
        return "plan"
    return "safe"


def _validate(row, idx):
    """Return (clean_row, error_or_None). Bad rows never kill the plan."""
    if not isinstance(row, dict):
        return None, f"row {idx}: not an object"
    name = row.get("name")
    if not isinstance(name, str) or not name.strip():
        return None, f"row {idx}: missing name"
    if "value_usd" not in row and "value" not in row:
        return None, f"row {idx} ({name}): value_usd is required (your USD estimate)"
    value = row.get("value_usd", row.get("value"))
    if (isinstance(value, bool) or not isinstance(value, (int, float))
            or not math.isfinite(value) or value < 0):
        return None, f"row {idx} ({name}): value_usd must be a finite non-negative number"
    if "expires" not in row:
        return None, f"row {idx} ({name}): expires is required (YYYY-MM-DD last usable local date, or null)"
    exp = row.get("expires")
    if exp in ("", None):
        exp = None
    elif not isinstance(exp, str):
        return None, f"row {idx} ({name}): expires must be YYYY-MM-DD or null"
    else:
        try:
            date.fromisoformat(exp)
        except ValueError:
            return None, f"row {idx} ({name}): expires {exp!r} is not YYYY-MM-DD"
    clean = {
        "name": name,
        "balance": str(row.get("balance", "")),
        "value_usd": round(float(value), 2),
        "expires": exp,
        "use_hint": str(row.get("use_hint", "")),
    }
    return clean, None


def plan(wallet, today=None):
    today = today or date.today()
    if not isinstance(wallet, list):
        return {"today": str(today), "assets": [], "actions": [],
                "value_at_risk_usd": 0, "errors": ["wallet must be a JSON list"]}
    rows, errors = [], []
    for i, raw in enumerate(wallet):
        clean, err = _validate(raw, i)
        if err:
            errors.append(err)
            continue
        days = (date.fromisoformat(clean["expires"]) - today).days if clean["expires"] else None
        rows.append({**clean, "days_left": days, "urgency": urgency(days)})
    rows.sort(key=lambda r: (ORDER[r["urgency"]],
                             r["days_left"] if r["days_left"] is not None else 9999,
                             -r["value_usd"]))
    actions = []
    for r in rows:
        hint = r["use_hint"] or "spend or lose it"
        if r["urgency"] == "critical":
            actions.append(f"USE NOW: {r['name']} {r['balance']} expires {r['expires']} ({r['days_left']}d) -> {hint}")
        elif r["urgency"] == "soon":
            actions.append(f"USE THIS WEEK: {r['name']} {r['balance']} expires {r['expires']} ({r['days_left']}d) -> {hint}")
        elif r["urgency"] == "plan":
            actions.append(f"SCHEDULE: {r['name']} {r['balance']} expires {r['expires']} ({r['days_left']}d) -> {hint}")
        elif r["urgency"] == "expired":
            actions.append(f"WRITE OFF: {r['name']} expired {r['expires']}; record loss, add earlier alert")
    at_risk = round(sum(r["value_usd"] for r in rows
                        if r["urgency"] in ("critical", "soon", "plan")), 2)
    return {"today": str(today), "assets": rows, "actions": actions,
            "value_at_risk_usd": at_risk, "errors": errors}


def render_text(result):
    lines = [f"Expiry Claw — as of {result['today']}",
             f"Value at risk (0-45d): ${result['value_at_risk_usd']:.2f} (estimated USD)", ""]
    lines += result["actions"] or ["No action needed: nothing expires within 45 days."]
    if result["errors"]:
        lines += ["", "Skipped rows:"] + [f"  ! {e}" for e in result["errors"]]
    return "\n".join(lines)


def main(argv=None):
    ap = argparse.ArgumentParser(description="Expiry Claw: spend-before-expiry action plan")
    ap.add_argument("wallet", nargs="?", help="wallet JSON file (default: stdin)")
    ap.add_argument("--today", help="pin the date, YYYY-MM-DD (reproducible demos)")
    ap.add_argument("--text", action="store_true", help="human-readable output")
    args = ap.parse_args(argv)
    try:
        today = date.fromisoformat(args.today) if args.today else None
    except ValueError:
        print(f"error: --today {args.today!r} is not YYYY-MM-DD", file=sys.stderr)
        return 2
    try:
        raw = open(args.wallet, encoding="utf-8").read() if args.wallet else sys.stdin.read()
        wallet = json.loads(raw)
    except (OSError, json.JSONDecodeError) as exc:
        print(f"error: cannot read wallet: {exc}", file=sys.stderr)
        return 2
    result = plan(wallet, today=today)
    print(render_text(result) if args.text else json.dumps(result, indent=2, ensure_ascii=False, allow_nan=False))
    return 1 if result["errors"] else 0  # automation must notice skipped rows


if __name__ == "__main__":
    sys.exit(main())
