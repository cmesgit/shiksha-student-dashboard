// Pure helpers behind the counselling Home and Reports screens (v3 spec §10
// rail Home + §7 "What this means for you"). Kept free of React so they can
// be tested with `node --test src/pages/counselling/` — the app has no test
// framework and doesn't need one for this.

// ── Who a report is about, in words ──────────────────────────────────────
// `audience` is CounselingIntake.audience (self | child | sibling | other),
// the same field the public My Path report words itself from. The spec says
// "What this means for you / your child / them" — sibling and other both
// read "them", as on the website.
const WORDING = {
  self: { whom: "you", poss: "your", subj: "you", has: "have" },
  child: { whom: "your child", poss: "your child's", subj: "your child", has: "has" },
  sibling: { whom: "them", poss: "their", subj: "they", has: "have" },
  other: { whom: "them", poss: "their", subj: "they", has: "have" },
};

// The intake belongs to the ACTIVE learner profile, but /reports/ also
// returns reports the account booked for someone else (a parent on their own
// profile sees the session they booked for a child). The intake's audience
// says nothing about that other learner, so name them instead of guessing.
export function reportWording(report, intake) {
  const reportLearner = report?.learner?.id ? String(report.learner.id) : "";
  const intakeLearner = intake?.learner?.id ? String(intake.learner.id) : "";
  if (reportLearner && intakeLearner && reportLearner !== intakeLearner) {
    const name = (report.learner.display_name || "").trim();
    if (name) return { whom: name, poss: `${name}'s`, subj: name, has: "has" };
    return WORDING.other;
  }
  return WORDING[intake?.audience] || WORDING.self;
}

// "1. Do X\n- Do Y\n\n• Do Z" → 3. A single paragraph counts as one.
export function countSteps(text) {
  return (text || "").split(/\n+/).map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean).length;
}

// The action cards under a published session report. Each card is
// {key, title, body, cta?: {label, href}}. No card mentions price — the
// owner's rule is that counselling is not free but no price is shown yet.
export function reportActions(report, intake, homeUrl) {
  const w = reportWording(report, intake);
  const name = report?.counselor_name || "your counsellor";
  const forSelf = w.whom === "you";
  const cards = [];

  const steps = countSteps(report?.next_steps);
  if (steps > 0) {
    const what = steps > 1 ? `${steps} next steps` : "a next step";
    cards.push({
      key: "steps",
      title: "Start on the next steps",
      body: forSelf
        ? `${name} left ${what}. Pick the first one and put a date on it this week.`
        : w.whom === "your child"
          ? `${name} left ${what} for your child. Go through them together and agree who does what.`
          : `${name} left ${what} for ${w.whom}. Share them and help ${w.whom} pick a first one.`,
    });
  }

  // Only the active profile's intake is known here, so the report/profile
  // cards point at it only when the report is about that learner.
  const sameLearner = !report?.learner?.id || !intake?.learner?.id
    || String(report.learner.id) === String(intake.learner.id);
  if (sameLearner && intake?.is_complete) {
    cards.push({
      key: "path",
      title: "Line it up with the career report",
      body: `Compare ${name}'s recommendations with ${w.poss} career report. If they point somewhere new, update the profile so the report follows.`,
      cta: { label: "Open career report", href: `${homeUrl}/counselling/path` },
    });
  } else if (sameLearner) {
    cards.push({
      key: "profile",
      title: "Build a career profile",
      body: `A few questions about ${w.poss} studies and interests turn into a career report you can keep next to this one.`,
      cta: { label: "Start the profile wizard", href: `${homeUrl}/counselling/profile` },
    });
  }

  cards.push({
    key: "guides",
    title: "Read around the recommendations",
    body: `The career guides cover courses, exams and jobs in more depth than one session can — useful before ${w.subj} decide${w.has === "has" ? "s" : ""} anything.`,
    cta: { label: "Browse career guides", href: `${homeUrl}/counselling/guides` },
  });

  if (report?.counselor_id) {
    cards.push({
      key: "follow-up",
      title: "Check in again",
      body: `Once ${w.subj} ${w.has} worked through these steps, a follow-up with ${name} keeps the plan moving.`,
      cta: { label: `Book a follow-up with ${name}`, href: `${homeUrl}/counselling/counsellors/${report.counselor_id}` },
    });
  }
  return cards;
}

// ── Home: next session ───────────────────────────────────────────────────
// The soonest confirmed session (including one happening now — the caller's
// list keeps a session until its room closes). With none confirmed, the
// soonest pending request, so a student who has only asked still sees it.
export function pickNextSession(upcoming) {
  const rows = [...(upcoming || [])].sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at));
  return rows.find((s) => s.status === "confirmed") || rows.find((s) => s.status === "pending") || null;
}

// ── Home: my counsellors ─────────────────────────────────────────────────
// Spec: "counsellors with confirmed/completed sessions". Pending requests and
// declined/cancelled bookings don't make someone "my counsellor".
export function myCounsellors(upcoming, past) {
  const byId = new Map();
  for (const s of [...(upcoming || []), ...(past || [])]) {
    if (!s.counselor?.id || !["confirmed", "completed"].includes(s.status)) continue;
    const row = byId.get(s.counselor.id) || { counselor: s.counselor, completed: 0, nextAt: null, lastAt: null };
    const at = new Date(s.scheduled_at);
    if (s.status === "completed") {
      row.completed += 1;
      if (!row.lastAt || at > row.lastAt) row.lastAt = at;
    } else if (!row.nextAt || at < row.nextAt) {
      row.nextAt = at;
    }
    byId.set(s.counselor.id, row);
  }
  // Someone you're about to meet first, then whoever you met most recently.
  return [...byId.values()].sort((a, b) => {
    if (a.nextAt && b.nextAt) return a.nextAt - b.nextAt;
    if (a.nextAt || b.nextAt) return a.nextAt ? -1 : 1;
    return (b.lastAt || 0) - (a.lastAt || 0);
  });
}
