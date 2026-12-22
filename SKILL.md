---
name: expiry-claw
description: Stop AI credits expiring unused. Reads a credit wallet, ranks assets by expiry urgency, emits a spend-before-expiry action plan; the agent executes green-zone steps and escalates only paid/public ones.
---

# Expiry Claw (OpenClaw skill)

Problem: AI builders accumulate expiring credits across vendors and lose
them silently. A calendar reminder tells you; Expiry Claw makes the agent
spend them before the deadline.

## Install
Copy this folder into your OpenClaw skills directory, then keep a
`wallet.json` next to it (copy `wallet.example.json` and edit; the example
is mock data). Schedule the agent to run the workflow daily (OpenClaw cron /
heartbeat): "Run the expiry-claw skill on wallet.json and act on the plan."

## Wallet schema
A JSON list of assets:
- `name` (string, required)
- `balance` (string, display only, e.g. "50,000 credits")
- `value_usd` (number, your estimated USD value — credits are converted by
  you, so `value_at_risk_usd` is an estimate, not a vendor quote)
- `expires` ("YYYY-MM-DD" or null for no expiry)
- `use_hint` (string, what to spend it on)

Bad rows are reported in `errors` and skipped; one dirty row never kills
the whole plan.

## Workflow the agent runs
1. `python3 expiry_claw.py wallet.json --text` -> urgency-ranked actions:
   USE NOW (critical <=3d), USE THIS WEEK (soon <=14d), SCHEDULE
   (plan <=45d), WRITE OFF (expired), plus estimated USD value at risk.
2. Agent executes green-zone steps itself (generate assets, run jobs,
   prepare submissions) and escalates only paid/public steps, with options.
3. After each spend, re-read the vendor console balance and update
   `wallet.json` — never trust a remembered balance.

## Honest boundary
The tool itself is deterministic date/value triage (stdlib only, no
network, no credentials). The "spend it for you" part is the OpenClaw agent
following this skill: the tool decides *what is about to be lost and in
what order*, the agent does the work and proves it by re-reading balances.

## Demo (reproducible)
`python3 expiry_claw.py wallet.example.json --today 2026-12-22 --text`
shows USE NOW / SCHEDULE / WRITE OFF ordered by deadline, not balance.
Tests: `python3 tests/test_expiry_claw.py`
