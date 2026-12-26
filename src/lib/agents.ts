import { z } from "zod";

// Agent partners rent at a private discount on every car's daily rate and
// may let other people drive, staying responsible for the car. Only staff
// can make a customer an agent; nothing about agents is shown publicly.
// The agent rate replaces offers, coupons and long-rental discounts, so the
// rate staff set is the rate the agent pays. The per-day deposit is lowered
// by the same share.

// Draft wording for ANLIMA to review. Changing the terms means a new
// version: agents then accept them again before their next booking.
export const AGENT_TERMS_VERSION = "2026-12-draft-2";
export const AGENT_TERMS = [
  "You rent ANLIMA cars at your private agent rate and may let other people use them.",
  "You are responsible for each car from pickup until it is returned, whoever is driving. This covers damage, loss, theft, traffic and parking fines, tolls, fuel, cleaning, late return and every other charge under the ANLIMA rental terms.",
  "Anyone you let drive must hold a valid driving licence. Checking it is your responsibility.",
  "A refundable security deposit is charged per rental day on every booking, reduced by your agent discount. Charges can be taken from it, and you pay anything above it.",
  "ANLIMA tracks its cars by GPS and may end a rental or recover a car that is misused or taken outside the allowed area.",
  "Your agent rate is confidential. It replaces public offers and coupons, and ANLIMA may change or end it at any time. Bookings already made keep their price.",
];

export const agentPercentInput = z
  .number()
  .int("Use a whole number.")
  .min(1, "The agent discount must be at least 1%.")
  .max(90, "The agent discount can be at most 90%.");

type AgentFields = {
  agentPercent: number | null;
  agentTermsVersion: string | null;
  agentTermsAcceptedAt: Date | null;
};

// "NONE": a normal customer. "TERMS": an agent who must accept the current
// terms first. "ACTIVE": an agent who can book at their rate.
export function agentState(u: AgentFields) {
  if (u.agentPercent == null) return "NONE" as const;
  return u.agentTermsAcceptedAt && u.agentTermsVersion === AGENT_TERMS_VERSION
    ? ("ACTIVE" as const)
    : ("TERMS" as const);
}
export const AGENT_TERMS_NEEDED =
  "Accept the agent terms on your dashboard (My bookings) before booking.";

// Daily rate after the agent discount, in pesewas.
export const agentRate = (rate: number, percent: number) =>
  Math.round((rate * (100 - percent)) / 100);
