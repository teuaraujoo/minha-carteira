import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateCivilDaysRemaining,
  formatUtcDateKey,
  resolveDeadlineTier,
} from "../../src/modules/notifications/domain/services/deadline-tier.calculator.js";

test("calculateCivilDaysRemaining calcula dias civis em UTC ignorando horas", () => {
  const nowLateNight = new Date("2026-12-24T23:59:59.000Z");
  const targetEarlyMorning = new Date("2026-12-25T00:00:01.000Z");
  assert.equal(calculateCivilDaysRemaining(targetEarlyMorning, nowLateNight), 1);

  const sameDayStart = new Date("2026-12-24T00:00:00.000Z");
  assert.equal(calculateCivilDaysRemaining(sameDayStart, nowLateNight), 0);
});

test("resolveDeadlineTier classifica faixas overdue, today, 7d, 15d, 30d e null", () => {
  const now = new Date("2026-12-24T15:30:00.000Z");

  assert.equal(resolveDeadlineTier(new Date("2026-12-20T00:00:00.000Z"), now), "overdue");
  assert.equal(resolveDeadlineTier(new Date("2026-12-24T00:00:00.000Z"), now), "today");
  assert.equal(resolveDeadlineTier(new Date("2026-12-25T00:00:00.000Z"), now), "7d");
  assert.equal(resolveDeadlineTier(new Date("2026-12-31T00:00:00.000Z"), now), "7d");
  assert.equal(resolveDeadlineTier(new Date("2027-01-01T00:00:00.000Z"), now), "15d");
  assert.equal(resolveDeadlineTier(new Date("2027-01-08T00:00:00.000Z"), now), "15d");
  assert.equal(resolveDeadlineTier(new Date("2027-01-09T00:00:00.000Z"), now), "30d");
  assert.equal(resolveDeadlineTier(new Date("2027-01-23T00:00:00.000Z"), now), "30d");
  assert.equal(resolveDeadlineTier(new Date("2027-01-24T00:00:00.000Z"), now), null);
});

test("formatUtcDateKey formata data em YYYY-MM-DD", () => {
  assert.equal(formatUtcDateKey(new Date("2026-03-05T23:50:00.000Z")), "2026-03-05");
});
