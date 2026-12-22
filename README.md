# Expiry Claw

An OpenClaw skill that stops AI credits expiring unused.

AI builders accumulate expiring credits across vendors — contest grants,
trial balances, promo codes — and lose them silently. A calendar reminder
*tells* you. Expiry Claw makes your agent *spend them* before the deadline:
it ranks every asset by expiry urgency, emits a spend-before-expiry action
plan, the agent executes the free steps itself, escalates only paid/public
ones, then re-reads the vendor console balance to prove the spend landed.

## Quick start
```bash
cp wallet.example.json wallet.json   # edit with your real assets (example is mock data)
python3 expiry_claw.py wallet.json --text
```
Demo with a pinned date (reproducible any day):
```bash
python3 expiry_claw.py wallet.example.json --today 2026-12-22 --text
# Expiry Claw — as of 2026-12-22
# Value at risk (0-45d): $158.62 (estimated USD)
# WRITE OFF: Old contest credits (mock) expired 2026-12-01; ...
# USE NOW: Inference API (mock) $8.62 expires 2026-12-24 (2d) -> batch inference this week
# SCHEDULE: Sandbox cloud (mock) $100 expires 2027-01-11 (20d) -> ...
# SCHEDULE: VideoGen credits (mock) 50,000 credits expires 2027-01-14 (23d) -> ...
```
JSON output (default, no `--text`) is what the agent consumes. Tests:
`python3 tests/test_expiry_claw.py` — stdlib only, no network, no credentials.

## How it works
- Urgency bands: critical <=3d (USE NOW), soon <=14d (USE THIS WEEK),
  plan <=45d (SCHEDULE), expired (WRITE OFF), safe / no-expiry (silent).
- `value_usd` is your own USD estimate per asset (credits converted by you);
  `value_at_risk_usd` sums critical+soon+plan. It is an estimate for
  triage, not a vendor quote.
- Bad wallet rows land in `errors` and are skipped — one dirty row never
  kills the whole plan.
- The tool is deterministic triage; the spending is done by the OpenClaw
  agent following `SKILL.md` on a schedule, with console balance re-reads
  after every spend. That loop — not the sorting — is the point.

MIT license.
