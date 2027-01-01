// Expiry Claw page logic: deterministic expiry triage for AI credits.
// Pure logic + guarded DOM wiring, so bridge/actions can import it without a page.
// It never spends, charges, or holds credentials. value_usd is a visitor estimate.

function isoDaysFromToday(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function demoWallet() {
  return [
    { name: "Inference API credits (mock)", balance: "$8.62", expires: isoDaysFromToday(2), value_usd: 8.62, use_hint: "batch inference this week" },
    { name: "Sandbox cloud (mock)", balance: "$100", expires: isoDaysFromToday(10), value_usd: 100, use_hint: "run agent-harness sandbox jobs" },
    { name: "VideoGen credits (mock)", balance: "50,000 credits", expires: isoDaysFromToday(30), value_usd: 50, use_hint: "final-render the festival cut" },
    { name: "Old contest credits (mock)", balance: "12,000 credits", expires: isoDaysFromToday(-5), value_usd: 120, use_hint: "gone" },
    { name: "Dataset credits (mock)", balance: "3,212 credits", expires: null, value_usd: 3212, use_hint: "strategic reserve" },
  ];
}

export function bandFor(days) {
  if (days === null) return { band: "no_expiry", action: "HOLD" };
  if (days < 0) return { band: "expired", action: "WRITE OFF" };
  if (days <= 3) return { band: "critical", action: "USE NOW" };
  if (days <= 14) return { band: "soon", action: "USE THIS WEEK" };
  if (days <= 45) return { band: "plan", action: "SCHEDULE" };
  return { band: "later", action: "HOLD" };
}

export function triage(entries, today = new Date()) {
  const ranked = [];
  const errors = [];
  const dayMs = 86400000;
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry || typeof entry.name !== "string" || !entry.name.trim()) {
      errors.push({ entry, reason: "missing name" });
      continue;
    }
    let days = null;
    if (entry.expires !== null && entry.expires !== undefined && entry.expires !== "") {
      const t = Date.parse(entry.expires);
      if (Number.isNaN(t)) {
        errors.push({ entry, reason: "unparseable expires date" });
        continue;
      }
      days = Math.round((t - todayUtc) / dayMs);
    }
    const value = typeof entry.value_usd === "number" && Number.isFinite(entry.value_usd) ? entry.value_usd : 0;
    ranked.push({
      name: entry.name,
      balance: entry.balance ?? null,
      expires: entry.expires ?? null,
      days_to_expiry: days,
      value_usd_estimate: value,
      use_hint: entry.use_hint ?? null,
      ...bandFor(days),
    });
  }
  ranked.sort((a, b) => (a.days_to_expiry ?? Infinity) - (b.days_to_expiry ?? Infinity));
  const atRisk = ranked
    .filter((r) => r.days_to_expiry !== null && r.days_to_expiry >= 0 && r.days_to_expiry <= 45)
    .reduce((sum, r) => sum + r.value_usd_estimate, 0);
  return {
    ranked,
    errors,
    value_at_risk_45d_usd_estimate: Math.round(atRisk * 100) / 100,
    note: "Deterministic triage only. Nothing is spent or charged; value_usd is the visitor's estimate, not a vendor quote. Paid or public steps need human approval, then a vendor-balance re-read to prove completion.",
  };
}

class Page {
  constructor() {
    this.entries = demoWallet();
    this.version = 0;
    this.source = "demo wallet (mock data)";
  }
  getState() {
    return { source: this.source, version: this.version, entries: this.entries, triage: triage(this.entries) };
  }
  setWallet(entries) {
    if (!Array.isArray(entries) || entries.length === 0) {
      return { ok: false, reason: "entries must be a non-empty list of wallet entries" };
    }
    if (entries.length > 100) return { ok: false, reason: "at most 100 entries" };
    this.entries = entries;
    this.source = "visitor-supplied wallet";
    this.version += 1;
    this.render();
    return { ok: true, ...this.getState() };
  }
  rankExpiring(withinDays) {
    const t = triage(this.entries);
    const limit = typeof withinDays === "number" ? withinDays : 45;
    return {
      within_days: limit,
      ranked: t.ranked.filter((r) => r.days_to_expiry !== null && r.days_to_expiry <= limit),
      errors: t.errors,
      note: t.note,
    };
  }
  spendPlan() {
    const t = triage(this.entries);
    return {
      plan: t.ranked
        .filter((r) => ["critical", "soon", "plan"].includes(r.band))
        .map((r) => ({
          action: r.action,
          name: r.name,
          expires: r.expires,
          days_to_expiry: r.days_to_expiry,
          use_hint: r.use_hint,
          approval: "human approval required before any paid or public step; re-read the vendor balance afterwards",
        })),
      written_off: t.ranked.filter((r) => r.band === "expired").map((r) => r.name),
      value_at_risk_45d_usd_estimate: t.value_at_risk_45d_usd_estimate,
      note: t.note,
    };
  }
  valueAtRisk() {
    const t = triage(this.entries);
    return { value_at_risk_45d_usd_estimate: t.value_at_risk_45d_usd_estimate, note: t.note };
  }
  render() {
    if (typeof document === "undefined") return;
    const el = document.querySelector("#triage-result");
    if (!el) return;
    const t = triage(this.entries);
    const rows = t.ranked.map((r) =>
      `<tr><td>${escapeHtml(r.action)}</td><td>${escapeHtml(r.name)}</td><td>${escapeHtml(r.balance ?? "")}</td>` +
      `<td>${escapeHtml(r.expires ?? "no expiry")}</td><td>${r.days_to_expiry ?? "—"}</td>` +
      `<td>$${r.value_usd_estimate.toFixed(2)} (estimate)</td></tr>`).join("");
    el.innerHTML =
      `<p>Value at risk in the next 45 days: <strong>$${t.value_at_risk_45d_usd_estimate.toFixed(2)}</strong> (visitor estimate, not a vendor quote).</p>` +
      `<table><thead><tr><th>Action</th><th>Credit</th><th>Balance</th><th>Expires</th><th>Days</th><th>Value</th></tr></thead><tbody>${rows}</tbody></table>` +
      (t.errors.length ? `<p>${t.errors.length} malformed entr${t.errors.length === 1 ? "y" : "ies"} skipped.</p>` : "");
    const box = document.querySelector("#wallet-json");
    if (box && document.activeElement !== box) box.value = JSON.stringify(this.entries, null, 2);
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export class App {
  static page = new Page();
}

if (typeof document !== "undefined") {
  const wire = () => {
    App.page.render();
    document.querySelector("#triage-button")?.addEventListener("click", () => {
      const box = document.querySelector("#wallet-json");
      const status = document.querySelector("#wallet-status");
      try {
        const parsed = JSON.parse(box.value);
        const result = App.page.setWallet(parsed);
        if (status) status.textContent = result.ok ? "Wallet updated. Triage below." : `Refused: ${result.reason}`;
      } catch (error) {
        if (status) status.textContent = `Invalid JSON: ${error.message}`;
      }
    });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
  else wire();
}
