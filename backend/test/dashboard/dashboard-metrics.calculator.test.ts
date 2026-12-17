import assert from "node:assert/strict";
import test from "node:test";
import {
  DashboardPendingDueState,
  buildCompetenceWindow,
  calculatePercentageChange,
  classifyPendingDueState,
  resolveDashboardCompetence,
  roundMoney,
} from "../../src/modules/dashboard/index.js";

test("resolveDashboardCompetence usa data atual em UTC e trata virada de ano", () => {
  const janNow = new Date("2026-01-15T23:59:59.000Z");
  const resolvedDefault = resolveDashboardCompetence(undefined, janNow);

  assert.deepEqual(resolvedDefault, {
    year: 2026,
    month: 1,
    competence: "2026-01",
    previousYear: 2025,
    previousMonth: 12,
    previousCompetence: "2025-12",
  });

  const explicit = resolveDashboardCompetence("2026-11");
  assert.deepEqual(explicit, {
    year: 2026,
    month: 11,
    competence: "2026-11",
    previousYear: 2026,
    previousMonth: 10,
    previousCompetence: "2026-10",
  });
});

test("resolveDashboardCompetence rejeita competência inválida", () => {
  assert.throws(() => resolveDashboardCompetence("2026-13"), RangeError);
  assert.throws(() => resolveDashboardCompetence("2026-00"), RangeError);
  assert.throws(() => resolveDashboardCompetence("1999-12"), RangeError);
  assert.throws(() => resolveDashboardCompetence("abc"), RangeError);
});

test("buildCompetenceWindow gera janelas de 3, 6 e 12 meses cruzando virada de ano", () => {
  const window6 = buildCompetenceWindow(2026, 2, 6);
  assert.deepEqual(
    window6.slots.map((slot) => slot.competence),
    ["2025-09", "2025-10", "2025-11", "2025-12", "2026-01", "2026-02"],
  );
  assert.equal(window6.rangeStart.toISOString(), "2025-09-01T00:00:00.000Z");
  assert.equal(window6.rangeEndExclusive.toISOString(), "2026-03-01T00:00:00.000Z");

  const window3 = buildCompetenceWindow(2026, 1, 3);
  assert.deepEqual(
    window3.slots.map((slot) => slot.competence),
    ["2025-11", "2025-12", "2026-01"],
  );

  const window12 = buildCompetenceWindow(2026, 12, 12);
  assert.equal(window12.slots.length, 12);
  assert.equal(window12.slots[0]?.competence, "2026-01");
  assert.equal(window12.slots[11]?.competence, "2026-12");

  assert.throws(() => buildCompetenceWindow(2026, 12, 2), RangeError);
  assert.throws(() => buildCompetenceWindow(2026, 12, 13), RangeError);
});

test("calculatePercentageChange trata variação positiva, negativa, zerada e base zero", () => {
  assert.equal(calculatePercentageChange(1250, 1000), 25);
  assert.equal(calculatePercentageChange(800, 1000), -20);
  assert.equal(calculatePercentageChange(1000, 1000), 0);
  assert.equal(calculatePercentageChange(0, 1000), -100);
  assert.equal(calculatePercentageChange(1000, 0), null);
  assert.equal(calculatePercentageChange(0, 0), null);
  assert.equal(calculatePercentageChange(100, -50), null);
  assert.equal(calculatePercentageChange(103.33, 100), 3.3);
});

test("classifyPendingDueState classifica OVERDUE, TODAY e UPCOMING corretamente", () => {
  assert.equal(
    classifyPendingDueState("2026-12-05", "2026-12-06"),
    DashboardPendingDueState.OVERDUE,
  );
  assert.equal(
    classifyPendingDueState("2026-12-06", "2026-12-06"),
    DashboardPendingDueState.TODAY,
  );
  assert.equal(
    classifyPendingDueState("2026-12-07", "2026-12-06"),
    DashboardPendingDueState.UPCOMING,
  );
});

test("roundMoney evita ruído binário e -0", () => {
  assert.equal(roundMoney(0.1 + 0.2), 0.3);
  assert.equal(Object.is(roundMoney(-0.001), -0), false);
  assert.equal(roundMoney(-0.001), 0);
});
