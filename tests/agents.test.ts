import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AGENT_TERMS_VERSION,
  agentPercentInput,
  agentRate,
  agentState,
} from "../src/lib/agents";
import {
  bookingWindowIssue,
  NO_OPTIONS,
  priceRental,
  STAFF_NOTICE_HOURS,
  staffNoticeHours,
} from "../src/lib/pricing";
import { DEFAULT_FEES } from "../src/lib/fees";
import { amountPaid, manualPaymentInput } from "../src/lib/manual-payments";
import { message } from "../src/lib/notify/templates";
import { can } from "../src/lib/permissions";

const car = {
  dailyRate: 80000,
  deposit: 150000,
  driverOption: "SELF_DRIVE",
  withDriverRate: null,
};
const day = 86400000;
const pickup = new Date("2027-01-10T09:00:00Z");

test("an agent must accept the current terms before booking", () => {
  const none = {
    agentPercent: null,
    agentTermsVersion: null,
    agentTermsAcceptedAt: null,
  };
  assert.equal(agentState(none), "NONE");
  assert.equal(agentState({ ...none, agentPercent: 20 }), "TERMS");
  assert.equal(
    agentState({
      agentPercent: 20,
      agentTermsVersion: "old",
      agentTermsAcceptedAt: new Date(),
    }),
    "TERMS",
  );
  assert.equal(
    agentState({
      agentPercent: 20,
      agentTermsVersion: AGENT_TERMS_VERSION,
      agentTermsAcceptedAt: new Date(),
    }),
    "ACTIVE",
  );
});

test("the agent rate lowers the daily rate and replaces the long-rental discount", () => {
  const week = new Date(pickup.getTime() + 7 * day);
  const publicPrice = priceRental(pickup, week, car, NO_OPTIONS, DEFAULT_FEES);
  const agent = priceRental(pickup, week, car, NO_OPTIONS, DEFAULT_FEES, 25);
  assert.equal(agent.dailyRate, agentRate(80000, 25));
  assert.equal(agent.dailyRate, 60000);
  assert.equal(agent.durationDiscount, 0);
  assert.equal(
    agent.deposit,
    7 * 112500,
    "the per-day deposit drops by the agent share",
  );
  assert.equal(agent.total, 7 * 60000 + 7 * 112500);
  assert.ok(agent.total < publicPrice.total);
  assert.match(agent.items[0].label, /agent rate/);
});

test("agent discounts stay between 1% and 90%", () => {
  assert.ok(agentPercentInput.safeParse(20).success);
  assert.ok(!agentPercentInput.safeParse(0).success);
  assert.ok(!agentPercentInput.safeParse(95).success);
  assert.ok(!agentPercentInput.safeParse(12.5).success);
});

test("staff can record a booking starting now, but not one in the past", () => {
  const now = new Date("2027-01-10T08:30:00Z");
  const tomorrow = new Date(pickup.getTime() + day);
  assert.match(bookingWindowIssue(pickup, tomorrow, now) ?? "", /2 hours/);
  assert.equal(
    bookingWindowIssue(pickup, tomorrow, now, STAFF_NOTICE_HOURS),
    null,
  );
  const lastWeek = new Date("2027-01-03T09:00:00Z");
  assert.match(
    bookingWindowIssue(
      lastWeek,
      new Date(lastWeek.getTime() + day),
      now,
      STAFF_NOTICE_HOURS,
    ) ?? "",
    /already passed/,
  );
});

test("money paid counts verified payments less refunds", () => {
  assert.equal(
    amountPaid([
      {
        status: "SUCCESS",
        amount: 50000,
        refunds: [
          { amount: 10000, status: "PROCESSED" },
          { amount: 5000, status: "FAILED" },
        ],
      },
      { status: "PENDING", amount: 90000 },
      { status: "SUCCESS_REVIEW", amount: 20000 },
    ]),
    60000,
  );
});

test("a recorded payment needs a known method and a positive amount", () => {
  assert.ok(
    manualPaymentInput.safeParse({ method: "CASH", amount: 50000 }).success,
  );
  assert.ok(
    !manualPaymentInput.safeParse({ method: "CHEQUE", amount: 50000 }).success,
  );
  assert.ok(
    !manualPaymentInput.safeParse({ method: "CASH", amount: 0 }).success,
  );
});

test("the confirmation tells the customer what is still to pay", () => {
  const b = {
    reference: "AN-1",
    customerName: "Kofi Owusu",
    pickup,
    returnAt: new Date(pickup.getTime() + 2 * day),
    location: "Accra · City pickup",
    total: 310000,
    vehicle: { name: "BMW X1" },
  };
  const part = message("BOOKING_CONFIRMED", "customer", {
    ...b,
    paid: 160000,
  })!;
  assert.match(part.text, /Paid so far: GH₵1,600/);
  assert.match(part.text, /Still to pay: GH₵1,500/);
  const full = message("BOOKING_CONFIRMED", "customer", {
    ...b,
    paid: 310000,
  })!;
  assert.match(full.text, /Total paid: GH₵3,100/);
});

test("only administrators and managers record bookings or set agent rates", () => {
  for (const p of ["booking.record", "customer.agent"] as const) {
    assert.ok(can("ADMIN", p));
    assert.ok(can("MANAGER", p));
    assert.ok(!can("AGENT", p));
    assert.ok(!can("FINANCE", p));
    assert.ok(!can("CUSTOMER", p));
  }
});

test("the one-off backdating exception ends after 25 December 2026", () => {
  assert.equal(staffNoticeHours(new Date("2026-12-24T12:00:00Z")), -72);
  assert.equal(staffNoticeHours(new Date("2026-12-25T23:59:00Z")), -72);
  assert.equal(
    staffNoticeHours(new Date("2026-12-26T00:00:00Z")),
    STAFF_NOTICE_HOURS,
  );
});
