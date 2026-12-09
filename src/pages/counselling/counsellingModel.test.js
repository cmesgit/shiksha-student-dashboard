// Run with `node --test src/pages/counselling/`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { countSteps, myCounsellors, pickNextSession, reportActions, reportWording } from "./counsellingModel.js";

const HOME = "https://dev.example";
const report = (over = {}) => ({
  counselor_name: "Asha", counselor_id: 2, learner: { id: "L1", display_name: "Tlangi" },
  next_steps: "1. Shortlist colleges\n2. Talk to a teacher\n- Sit a mock test", ...over,
});
const intake = (over = {}) => ({ learner: { id: "L1" }, audience: "self", is_complete: true, ...over });

test("audience drives the wording: you / your child / them", () => {
  assert.equal(reportWording(report(), intake()).whom, "you");
  assert.equal(reportWording(report(), intake({ audience: "child" })).whom, "your child");
  assert.equal(reportWording(report(), intake({ audience: "sibling" })).whom, "them");
  assert.equal(reportWording(report(), intake({ audience: "other" })).whom, "them");
  // blank audience (pre-v3 intake) and no intake at all read as the learner themself
  assert.equal(reportWording(report(), intake({ audience: "" })).whom, "you");
  assert.equal(reportWording(report(), null).whom, "you");
});

test("a report about a different learner is worded by name, not the active intake", () => {
  const w = reportWording(report(), intake({ learner: { id: "L9" }, audience: "self" }));
  assert.equal(w.whom, "Tlangi");
  assert.equal(w.poss, "Tlangi's");
});

test("countSteps strips bullets and numbering and ignores blank lines", () => {
  assert.equal(countSteps("1. a\n\n2) b\n• c\n* d\n- e"), 5);
  assert.equal(countSteps("One paragraph only."), 1);
  assert.equal(countSteps(""), 0);
  assert.equal(countSteps(undefined), 0);
});

test("action cards: steps, career report, guides, follow-up — in that order", () => {
  const cards = reportActions(report(), intake(), HOME);
  assert.deepEqual(cards.map((c) => c.key), ["steps", "path", "guides", "follow-up"]);
  assert.match(cards[0].body, /3 next steps/);
  assert.equal(cards[1].cta.href, `${HOME}/counselling/path`);
  assert.equal(cards[3].cta.href, `${HOME}/counselling/counsellors/2`);
});

test("parent wording on a child's report", () => {
  const cards = reportActions(report(), intake({ audience: "child" }), HOME);
  assert.match(cards[0].body, /for your child/);
  assert.match(cards[1].body, /your child's career report/);
  assert.match(cards[3].body, /your child has worked/);
});

test("incomplete intake offers the wizard instead of the report", () => {
  const keys = reportActions(report(), intake({ is_complete: false }), HOME).map((c) => c.key);
  assert.ok(keys.includes("profile") && !keys.includes("path"));
});

test("no next steps, no counsellor id → only the cards that make sense", () => {
  const keys = reportActions(report({ next_steps: "", counselor_id: null }), intake(), HOME).map((c) => c.key);
  assert.deepEqual(keys, ["path", "guides"]);
});

test("a report about another learner skips the active profile's report/wizard card", () => {
  const keys = reportActions(report(), intake({ learner: { id: "L9" } }), HOME).map((c) => c.key);
  assert.deepEqual(keys, ["steps", "guides", "follow-up"]);
});

test("no card says anything about price", () => {
  for (const audience of ["self", "child", "sibling", "other"]) {
    for (const c of reportActions(report(), intake({ audience }), HOME)) {
      const text = `${c.title} ${c.body} ${c.cta?.label || ""}`;
      assert.doesNotMatch(text, /free|no charge|₹|price|cost|fee/i);
    }
  }
});

test("next session: soonest confirmed, else soonest pending, else none", () => {
  const s = (id, status, at) => ({ id, status, scheduled_at: at });
  assert.equal(pickNextSession([s(1, "pending", "2026-12-11"), s(2, "confirmed", "2026-12-14"), s(3, "confirmed", "2026-12-12")]).id, 3);
  assert.equal(pickNextSession([s(1, "pending", "2026-12-13"), s(2, "pending", "2026-12-11")]).id, 2);
  assert.equal(pickNextSession([]), null);
  assert.equal(pickNextSession(null), null);
});

test("my counsellors: confirmed + completed only, upcoming first, then most recent", () => {
  const c = (id) => ({ id, display_name: `C${id}` });
  const upcoming = [
    { counselor: c(1), status: "pending", scheduled_at: "2026-12-20" },
    { counselor: c(2), status: "confirmed", scheduled_at: "2026-12-22" },
    { counselor: c(2), status: "confirmed", scheduled_at: "2026-12-21" },
  ];
  const past = [
    { counselor: c(3), status: "completed", scheduled_at: "2026-11-01" },
    { counselor: c(4), status: "completed", scheduled_at: "2026-12-01" },
    { counselor: c(4), status: "completed", scheduled_at: "2026-10-01" },
    { counselor: c(5), status: "cancelled", scheduled_at: "2026-12-05" },
  ];
  const rows = myCounsellors(upcoming, past);
  assert.deepEqual(rows.map((r) => r.counselor.id), [2, 4, 3]);
  assert.equal(rows[0].nextAt.toISOString().slice(0, 10), "2026-12-21");
  assert.equal(rows[1].completed, 2);
});
