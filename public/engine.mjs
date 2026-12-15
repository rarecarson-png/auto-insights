import weights from "./model.mjs";
// All times are local wall-clock minutes within a seven-day horizon.
const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
const text = (x) =>
  typeof x === "string" &&
  x.trim().length &&
  x.length <= 72 &&
  !/[\x00-\x1f]/.test(x);
const intersects = (a, b) => a.start < b.end && a.end > b.start;
const sum = (a) => a.reduce((s, x) => s + x, 0);
export function intake(p) {
  if (
    !p ||
    !Array.isArray(p.days) ||
    p.days.length !== 7 ||
    !p.days.every(
      (d) =>
        d &&
        int(d.start, 0, 1439) &&
        int(d.end, d.start + 1, 1440) &&
        int(d.cap, 0, 720),
    ) ||
    !int(p.now, 0, 10080)
  )
    throw Error("Check each daily window and study limit.");
  if (
    !int(p.focus, 15, 120) ||
    !int(p.rest, 0, 60) ||
    !["early", "late", "any"].includes(p.energy) ||
    !int(p.limit, 0, 3)
  )
    throw Error("Check focus length, break, preference and revision cap.");
  if (
    !Array.isArray(p.tasks) ||
    p.tasks.length > 30 ||
    !p.tasks.every(
      (t) =>
        t &&
        text(t.name) &&
        int(t.minutes, 5, 3000) &&
        int(t.done, 0, t.minutes) &&
        int(t.due, 1, 10080) &&
        int(t.priority, 1, 3),
    )
  )
    throw Error(
      "Use a task name, a deadline this week, and 5–3000 minutes. Progress cannot exceed the estimate.",
    );
  if (
    !Array.isArray(p.blocks) ||
    p.blocks.length > 150 ||
    !p.blocks.every(
      (b) =>
        b &&
        text(b.name) &&
        int(b.day, 0, 6) &&
        int(b.start, 0, 1439) &&
        int(b.end, b.start + 1, 1440) &&
        ["Free time", "Class", "Work", "Other"].includes(b.kind),
    )
  )
    throw Error("Check block names and times. End each block after it starts.");
  return p.tasks.map((t) => t.minutes - t.done);
}
function gaps(p) {
  const slots = [];
  p.days.forEach((d, day) => {
    if (!d.cap) return;
    let a = Math.max(d.start, p.now - day * 1440);
    for (const b of [
      ...p.blocks.filter((b) => b.day === day),
      { start: d.end, end: d.end },
    ].sort((x, y) => x.start - y.start)) {
      const end = Math.min(d.end, b.start);
      if (end > a) slots.push({ day, start: a, end });
      a = Math.max(a, b.end);
    }
  });
  return slots;
}
function review(p, sessions, need) {
  const left = need.slice(),
    load = Array(7).fill(0),
    errors = new Set();
  if (!Array.isArray(sessions) || sessions.length > 1800)
    throw Error("Invalid session list.");
  const ordered = sessions
    .slice()
    .sort((a, b) => a.day - b.day || a.start - b.start);
  ordered.forEach((s, i) => {
    if (
      !s ||
      !int(s.task, 0, need.length - 1) ||
      !int(s.day, 0, 6) ||
      !int(s.start, 0, 1439) ||
      !int(s.end, s.start + 1, 1440)
    )
      throw Error("Invalid session time.");
    const d = p.days[s.day],
      n = s.end - s.start,
      prev = ordered[i - 1];
    if (s.start < d.start || s.end > d.end || s.day * 1440 + s.start < p.now)
      errors.add("Outside availability");
    if (s.day * 1440 + s.end > p.tasks[s.task].due) errors.add("Past deadline");
    if (p.blocks.some((b) => b.day === s.day && intersects(s, b)))
      errors.add("Protected time");
    if (prev && prev.day === s.day && prev.end + p.rest > s.start)
      errors.add("Overlap or missing break");
    if (n > p.focus) errors.add("Session too long");
    if ((load[s.day] += n) > d.cap) errors.add("Daily cap");
    if ((left[s.task] -= n) < 0) errors.add("Excess time");
  });
  const preferred = sum(
    ordered.map((s) =>
      (
        p.energy === "early"
          ? s.start < 720
          : p.energy === "late"
            ? s.start >= 1020
            : true
      )
        ? s.end - s.start
        : 0,
    ),
  );
  return {
    left,
    load,
    errors: [...errors],
    missing: sum(left),
    preferred,
    score: [
      errors.size,
      sum(left),
      sum(left.map((n, i) => n * p.tasks[i].priority)),
      -preferred,
      ordered.length,
    ],
  };
}
const better = (a, b) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
};
// The deadline and focus agents use different job ordering and chunk sizes.
function search(p, slots, need, strategy, feedback) {
  let probes = 0;
  const left = need.slice(),
    load = Array(7).fill(0),
    sessions = [],
    last = Array(7).fill(-999);
  const ordered = slots.slice();
  if (strategy === "Energy" && p.energy === "late") {
    // Leave earlier gaps available to the competing deadline agent.
    for (const g of ordered)
      if (g.start < 1020 && g.end > 1020)
        ordered[ordered.indexOf(g)] = { ...g, start: 1020 };
  }
  for (const g of ordered) {
    let at = Math.max(g.start, last[g.day] + p.rest);
    if (strategy === "Energy" && p.energy === "late" && g.end <= 1020) continue;
    while (at < g.end) {
      const abs = 1440 * g.day + at,
        free = Math.min(g.end - at, p.days[g.day].cap - load[g.day]);
      if (free < 1) break;
      let best;
      left.forEach((rem, i) => {
        if (!rem) return;
        probes++;
        const t = p.tasks[i],
          duration = Math.min(rem, p.focus),
          size = Math.min(duration, free, t.due - abs);
        if (
          size <= 0 ||
          (size < duration &&
            (strategy === "Draft" || size < Math.min(rem, 10)))
        )
          return;
        const slack = t.due - abs - rem;
        const rank =
          strategy === "Draft"
            ? [-t.priority, t.due]
            : strategy === "Recovery"
              ? [feedback[i] > 0 ? 0 : 1, slack, -t.priority]
              : strategy === "Energy"
                ? [-t.priority, slack]
                : [t.due, -t.priority];
        if (!best || better(rank, best.rank)) best = { i, size, rank };
      });
      if (!best) break;
      const { i, size } = best;
      sessions.push({ task: i, day: g.day, start: at, end: at + size });
      left[i] -= size;
      load[g.day] += size;
      last[g.day] = at + size;
      at += size + p.rest;
    }
  }
  return { sessions, probes };
}
// Estimate which specialist is likely to beat the other on the review score.
export function features(p, a, slots) {
  const missing = a.left.map((m, i) => (m ? p.tasks[i] : null)).filter(Boolean);
  return [
    1,
    a.missing / 600,
    missing.length / 10,
    slots.filter((g) => g.end - g.start < p.focus).length /
      Math.max(1, slots.length),
    Math.min(10080, ...missing.map((t) => t.due)) / 10080,
    sum(missing.map((t) => t.priority)) / Math.max(1, missing.length) / 3,
  ];
}
export const predict = (x, w) =>
  1 / (1 + Math.exp(-x.reduce((s, n, i) => s + n * w[i], 0)));
export function trainingPair(p) {
  const need = intake(p),
    slots = gaps(p);
  const a = review(p, search(p, slots, need, "Draft", need).sessions, need);
  if (!a.missing) return;
  const [d, r] = ["Deadline", "Recovery"].map(
    (k) => review(p, search(p, slots, need, k, a.left).sessions, need).score,
  );
  if (better(d, r) || better(r, d))
    return [features(p, a, slots), +better(r, d)];
}
export function plan(p, manual) {
  const need = intake(p),
    slots = gaps(p),
    events = [],
    versions = [];
  const log = (from, to, tool, input, output) =>
    events.push({ from, to, tool, input, output });
  log(
    "Intake",
    "Planner",
    "subtractBlocks",
    { blocks: p.blocks.length, need },
    { windows: slots.length, minutes: sum(slots.map((g) => g.end - g.start)) },
  );
  let best,
    reason = "Revision cap",
    bestIndex = 0;
  const attempted = new Set();
  for (let round = 0; round <= p.limit; round++) {
    const feedback = best?.audit.left || need;
    let who = "Draft";
    if (manual !== undefined) who = "Edited";
    else if (best) {
      const x = features(p, best.audit, slots),
        probability = predict(x, weights);
      const choices = best.audit.missing
        ? probability > 0.5
          ? ["Recovery", "Deadline", "Energy"]
          : ["Deadline", "Recovery", "Energy"]
        : ["Energy", "Deadline", "Recovery"];
      who = choices.find((x) => !attempted.has(x));
      if (!who) {
        reason = "Search exhausted";
        break;
      }
      log(
        "Planner",
        who,
        "selectSpecialist",
        { features: x, alreadyTried: [...attempted] },
        { recoveryProbability: probability, next: who, unplaced: feedback },
      );
    }
    attempted.add(who);
    const { sessions, probes } =
      manual !== undefined
        ? { sessions: manual, probes: 0 }
        : search(p, slots, need, who, feedback);
    log(
      who === "Draft" ? "Planner" : who,
      "Reviewer",
      manual !== undefined ? "validateEdit" : "searchSlots",
      { strategy: who, remaining: feedback },
      { probes, sessions: sessions.length, placements: sessions },
    );
    const audit = review(p, sessions, need),
      kept = !best || better(audit.score, best.audit.score);
    const version = { who, sessions, audit, kept };
    versions.push(version);
    if (kept) {
      best = version;
      bestIndex = round;
    }
    const satisfied =
      !best.audit.missing &&
      !best.audit.errors.length &&
      best.audit.preferred === sum(need);
    log(
      "Reviewer",
      manual !== undefined ||
        satisfied ||
        round === p.limit ||
        !slots.length ||
        attempted.size === 4
        ? "Coach"
        : "Planner",
      "checkConstraints",
      { round, placements: sessions.length },
      {
        errors: audit.errors,
        missing: audit.missing,
        remaining: audit.left,
        preferred: audit.preferred,
        kept,
      },
    );
    if (manual !== undefined) {
      reason = audit.errors.length ? "Edit rejected" : "Edit checked";
      break;
    }
    if (satisfied) {
      reason = "All goals met";
      break;
    }
    if (!slots.length) {
      reason = "No open windows";
      break;
    }
    if (attempted.size === 4) {
      reason = "Search exhausted";
      break;
    }
  }
  const { missing, errors, left, preferred } = best.audit;
  const explanation = errors.length
    ? errors.join(" · ")
    : missing
      ? missing +
        " min still need a slot. Extend an available window before the deadline or reduce the workload."
      : !sum(need)
        ? "Add a task to start planning."
        : preferred < sum(need)
          ? "All work fits. Some sessions fall outside your preferred hours to meet deadlines."
          : "All remaining work fits your preferred hours and deadlines.";
  log(
    "Coach",
    "Student",
    "summarize",
    { bestIndex, left },
    { reason, explanation },
  );
  return { versions, bestIndex, events, reason, explanation };
}
