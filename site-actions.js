// Registers Expiry Claw's operations with the agent runtime.
// All reads plus one reversible write (replace the in-page wallet).
// Nothing spends, charges, or holds credentials.
import { App } from "./app.js";

const entrySchema = {
  type: "object",
  additionalProperties: false,
  required: ["name"],
  properties: {
    name: { type: "string", minLength: 1, maxLength: 120, description: "Credit name, e.g. Inference API credits." },
    balance: { type: "string", maxLength: 60, description: "Balance as shown by the vendor, e.g. $100 or 50,000 credits." },
    expires: { type: "string", format: "date", description: "Expiry date YYYY-MM-DD. Omit for no expiry." },
    value_usd: { type: "number", minimum: 0, description: "Visitor-estimated USD value. An estimate, not a vendor quote." },
    use_hint: { type: "string", maxLength: 200, description: "What the visitor plans to use it for." },
  },
};

class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_wallet_state",
      description: "Read the wallet currently on this page (demo mock data until the visitor replaces it) with its expiry triage. Call it before answering about the wallet, and again in each turn that needs it: the visitor can also use the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    });
    actions.register({
      name: "rank_expiring",
      description: "Rank the page wallet's credits by expiry urgency (expired WRITE OFF, <=3 days USE NOW, <=14 days USE THIS WEEK, <=45 days SCHEDULE). Optionally limit to credits expiring within a number of days. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          within_days: { type: "integer", minimum: 0, maximum: 3650, description: "Only credits expiring within this many days. Default 45." },
        },
      },
      execute: (args) => App.page.rankExpiring(args?.within_days),
    });
    actions.register({
      name: "spend_plan",
      description: "Emit the ordered spend-before-expiry action plan for the page wallet. Paid or public steps are flagged for human approval and are never executed here. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.spendPlan(),
    });
    actions.register({
      name: "value_at_risk",
      description: "Sum the visitor-estimated USD value expiring in the next 45 days on the page wallet. An estimate, not a vendor quote. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.valueAtRisk(),
    });
    actions.register({
      name: "set_wallet",
      description: "Replace the in-page wallet with entries the visitor supplied in this conversation, then return the new triage. Reversible: the visitor can edit or replace it again on the page. Never invent entries; only use what the visitor gave.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["entries"],
        properties: {
          entries: { type: "array", minItems: 1, maxItems: 100, items: entrySchema, description: "Wallet entries supplied by the visitor." },
        },
      },
      execute: (args) => App.page.setWallet(args.entries),
    });
  }
}

export const registerActions = SiteActions.registerActions;
