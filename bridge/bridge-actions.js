// Reads shared with other agent sites through the action bridge.
// They run on the public demo wallet only: no visitor page state, no credentials.
import { demoWallet, triage } from "../app.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    const read = (name, description, execute) => actions.register({
      name,
      description,
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute,
    });
    read(
      "get_wallet_state",
      "Read Expiry Claw's public demo wallet (mock data) with its expiry triage. Changes nothing.",
      () => ({ source: "demo wallet (mock data)", entries: demoWallet(), triage: triage(demoWallet()) }),
    );
    read(
      "rank_expiring",
      "Rank Expiry Claw's public demo wallet by expiry urgency. Changes nothing.",
      () => {
        const t = triage(demoWallet());
        return { within_days: 45, ranked: t.ranked.filter((r) => r.days_to_expiry !== null && r.days_to_expiry <= 45), errors: t.errors, note: t.note };
      },
    );
    read(
      "spend_plan",
      "Emit the spend-before-expiry plan for Expiry Claw's public demo wallet. Nothing is executed. Changes nothing.",
      () => {
        const t = triage(demoWallet());
        return {
          plan: t.ranked.filter((r) => ["critical", "soon", "plan"].includes(r.band)),
          value_at_risk_45d_usd_estimate: t.value_at_risk_45d_usd_estimate,
          note: t.note,
        };
      },
    );
    read(
      "value_at_risk",
      "Sum the estimated USD value expiring in 45 days in Expiry Claw's public demo wallet. Changes nothing.",
      () => {
        const t = triage(demoWallet());
        return { value_at_risk_45d_usd_estimate: t.value_at_risk_45d_usd_estimate, note: t.note };
      },
    );
  }
}

export const registerActions = BridgeActions.registerActions;
