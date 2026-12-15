const fs = require("fs"),
  assert = require("node:assert/strict");
async function test() {
  const { plan } = await import("./public/engine.mjs"),
    old = await import("./midterm.mjs");
  const demo = require("./public/demo.json"),
    fixed = plan(demo);
  const get = (p) => p.versions[p.bestIndex],
    checks = [];
  const ok = (name, b) => {
    assert(b, name);
    checks.push(name);
  };
  ok(
    "revision",
    fixed.versions[0].audit.missing === 60 && get(fixed).audit.missing === 0,
  );
  ok("cap", plan({ ...demo, limit: 0 }).versions.length === 1);
  ok(
    "protected days",
    get(plan({ ...demo, days: demo.days.map((d) => ({ ...d, cap: 0 })) })).audit
      .missing === 180,
  );
  ok(
    "partial progress",
    get(plan({ ...demo, tasks: [{ ...demo.tasks[0], done: 20 }] })).sessions[0]
      .end === 580,
  );
  for (const [k, o] of Object.entries({
    badLimit: { limit: 20 },
    badFocus: { focus: 0 },
    badDays: { days: [] },
    badTasks: { tasks: [{}] },
    badBlocks: { blocks: [{}] },
  })) {
    assert.throws(() => plan({ ...demo, ...o }));
    checks.push(k);
  }
  const edits = [];
  for (let i = 0; i < 10; i++) {
    const change = structuredClone(get(fixed).sessions);
    change[0].start += i < 5 ? 60 + i : 0;
    change[0].end += i < 5 ? 60 + i : 0;
    if (i >= 5) {
      change.at(-1).start += i;
      change.at(-1).end += i;
    }
    const audited = get(plan(demo, change)).audit;
    edits.push({ i, errors: audited.errors });
    ok("edit " + i, !!audited.errors.length === i < 5);
  }
  const dates = old.dates("2027-02-01"),
    rows = [];
  let seed = 332;
  function rand(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  }
  for (let i = 0; i < 30; i++) {
    const x = structuredClone(demo);
    const type = ["ordinary", "fragmented", "overloaded"][Math.floor(i / 10)];
    x.focus = 50;
    x.rest = 10;
    x.blocks = [];
    x.days = x.days.map((d) => ({ ...d, cap: 150 }));
    if (type === "fragmented")
      for (let day = 0; day < 7; day++)
        for (let h = 9; h < 18; h++)
          x.blocks.push({
            day,
            start: h * 60 + 35,
            end: h * 60 + 60,
            name: "Busy",
            kind: "Free time",
          });
    x.tasks = Array.from(
      { length: type === "overloaded" ? 12 : 6 },
      (_, j) => ({
        name: "T" + j,
        minutes: 60 + rand(6) * 15,
        done: 0,
        priority: 1 + rand(3),
        due: (1 + rand(type === "overloaded" ? 3 : 6)) * 1440 + 1020,
      }),
    );
    const tasks = x.tasks.map((t, j) => ({
      id: j,
      title: t.name,
      minutes: t.minutes,
      completed: t.done,
      priority: t.priority,
      due: dates[Math.floor(t.due / 1440)] + "T" + old.clock(t.due % 1440),
    }));
    const days = x.days.map((d, j) => ({
      ...d,
      date: dates[j],
      start: old.clock(d.start),
      end: old.clock(d.end),
    }));
    const events = x.blocks.map((b) => ({
      ...b,
      date: dates[b.day],
      start: old.clock(b.start),
      end: old.clock(b.end),
    }));
    const base = old.generate(
      tasks,
      days,
      events,
      { ...x, break: x.rest },
      new Date("2027-01-31T12:00:00"),
    );
    const result = plan(x),
      a = get(result).audit;
    assert(
      !a.errors.length && result.explanation && result.versions.length <= 4,
    );
    rows.push({
      i,
      type,
      requested: tasks.reduce((s, t) => s + t.minutes, 0),
      before: base.unmet.reduce((s, t) => s + t.remaining, 0),
      after: a.missing,
      rounds: result.versions.length - 1,
    });
  }
  const app = require("./api/plan"),
    server = app.listen(0);
  try {
    for (const [val, code] of [
      [JSON.stringify({ input: demo }), 200],
      ["{}", 400],
      ["{", 400],
    ]) {
      const res = await fetch(
        "http://127.0.0.1:" + server.address().port + "/api/plan",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: val,
        },
      );
      ok("HTTP " + code, res.status === code);
    }
  } finally {
    server.close();
  }
  const totals = ["ordinary", "fragmented", "overloaded", "all"].map((type) => {
    const group = rows.filter((x) => type === "all" || type === x.type);
    return {
      type,
      ...Object.fromEntries(
        ["requested", "before", "after"].map((k) => [
          k,
          group.reduce((s, t) => s + t[k], 0),
        ]),
      ),
      oldComplete: group.filter((x) => !x.before).length,
      newComplete: group.filter((x) => !x.after).length,
    };
  });
  console.table(totals);
  console.log(checks.length);
  fs.writeFileSync(
    "evidence/results.json",
    JSON.stringify({ checks, edits, rows, totals, trace: fixed }, null, 2),
  );
}
test();
