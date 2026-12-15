import { plan, intake } from "./engine.mjs";
const $ = (id) => document.getElementById(id),
  esc = (x) =>
    String(x).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const pad = (n) => String(n).padStart(2, "0"),
  iso = (d) =>
    d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
function date(s, i = 0) {
  const d = new Date(s + "T12:00:00");
  d.setDate(d.getDate() + i);
  return d;
}
const time = (n) => pad(Math.floor(n / 60)) + ":" + pad(n % 60),
  human = (n) =>
    (Math.floor(n / 60) % 12 || 12) +
    (n % 60 ? ":" + pad(n % 60) : "") +
    (n >= 720 ? " PM" : " AM"),
  mins = (s) => +s.split(":")[0] * 60 + +s.split(":")[1];
const days = (i) => date(state.start, i),
  day = (i) => days(i).toLocaleDateString("en-US", { weekday: "short" }),
  label = (i) => day(i) + " " + days(i).getDate();
const fmt = (n) =>
  Math.floor(n / 60)
    ? Math.floor(n / 60) + "h" + (n % 60 ? " " + (n % 60) + "m" : "")
    : n + "m";
const today = () => iso(new Date());
const key = "studypilot-v3.1",
  copy = structuredClone;
function seed(empty = false) {
  const start = iso(date(today(), 1));
  const p = {
    name: "Carson",
    theme: "Iris",
    start,
    alarm: 10,
    focus: 50,
    rest: 10,
    energy: "any",
    limit: 3,
    now: 0,
    days: [],
    tasks: [],
    blocks: [],
    example: !empty,
  };
  for (let i = 0; i < 7; i++) {
    const weekend = [0, 6].includes(date(start, i).getDay());
    p.days.push({
      start: weekend ? 600 : 540,
      end: 1200,
      cap: weekend ? 90 : 150,
    });
    if (!empty) {
      p.blocks.push({
        name: weekend ? "Slow morning" : "Lunch break",
        kind: "Free time",
        day: i,
        start: weekend ? 600 : 720,
        end: weekend ? 720 : 780,
      });
      if (!weekend && [0, 2, 4].includes(i))
        p.blocks.push({
          name: "Web design",
          kind: "Class",
          day: i,
          start: 600,
          end: 690,
        });
      if (!weekend && [1, 3].includes(i))
        p.blocks.push({
          name: "Work shift",
          kind: "Work",
          day: i,
          start: 840,
          end: 1050,
        });
      if (i === 5)
        p.blocks.push({
          name: "Game night",
          kind: "Free time",
          day: i,
          start: 1020,
          end: 1200,
        });
    }
  }
  if (!empty) {
    if (p.days[0].start === 600) {
      p.blocks = p.blocks.filter((b) => b.day !== 0);
      p.days[0].start = 540;
      p.days[0].cap = 150;
      p.blocks.push({
        name: "Web design",
        kind: "Class",
        day: 0,
        start: 600,
        end: 690,
      });
    }
    p.tasks = [
      ["Quiz review", 50, 600, 2],
      ["Java lab", 150, 2 * 1440 + 960, 3],
      ["Data charts", 130, 3 * 1440 + 1080, 2],
      ["Project slides", 170, 5 * 1440 + 1080, 2],
      ["Read chapter 8", 80, 6 * 1440 + 1200, 1],
    ].map(([name, minutes, due, priority]) => ({
      name,
      minutes,
      due,
      priority,
      done: 0,
    }));
  }
  return p;
}
let state,
  output,
  idx = 0,
  view = "week",
  busy = false,
  source = "",
  approved = false,
  activeTimer = null,
  agenda = window.matchMedia("(max-width: 720px)").matches,
  agendaDay = 0;
try {
  state = JSON.parse(localStorage.getItem(key));
  if (state) plan(state);
} catch {
  state = null;
}
state = state || seed();
function nowFor(s) {
  const d = new Date(),
    diff = Math.round((date(today()) - date(s.start)) / 86400000);
  return Math.max(
    0,
    Math.min(
      10080,
      diff * 1440 +
        d.getHours() * 60 +
        d.getMinutes() +
        (d.getSeconds() ? 1 : 0),
    ),
  );
}
function persist() {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    $("message").textContent = "Storage unavailable. Export before closing.";
  }
}
function clean(s) {
  return {
    days: s.days,
    tasks: s.tasks.map((t, i) => ({ ...t, name: "Task " + (i + 1) })),
    blocks: s.blocks.map((b, i) => ({ ...b, name: "Block " + (i + 1) })),
    now: s.now,
    focus: s.focus,
    rest: s.rest,
    energy: s.energy,
    limit: s.limit,
  };
}
async function run(next, manual, approve = false, simulate = false) {
  if (busy) return false;
  busy = true;
  next = copy(next);
  next.now = nowFor(next);
  $("message").textContent = "Checking your week…";
  $("err").textContent = "";
  try {
    const input = clean(next);
    intake(input);
    let result, backend;
    try {
      if (simulate) throw Error("Simulation");
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input, manual }),
        signal: AbortSignal.timeout(6500),
      });
      if (!res.ok) throw Error("Service unavailable");
      result = await res.json();
      if (!result?.versions?.length) throw Error("Invalid response");
      backend = location.hostname === "localhost" ? "Local API" : "Vercel API";
    } catch {
      result = plan(input, manual);
      result.events.unshift({
        from: "Client",
        to: "Intake",
        tool: "recoverLocal",
        input: { simulated: simulate },
        output: {
          explanation:
            "API unavailable. The loaded browser ran the same scheduling engine.",
        },
      });
      backend = simulate
        ? "Simulated outage · local recovery"
        : "API unavailable · local recovery";
    }
    const v = result.versions[result.bestIndex];
    if (v.audit.errors.length) {
      if (output) {
        output.events.push(...result.events);
        review();
        compareRounds();
      }
      throw Error(
        v.audit.errors.join(" · ") + ". Previous plan kept. See Agent review.",
      );
    }
    if (approve && !v.sessions.length) throw Error("Add an assignment first.");
    if (approve && v.audit.missing)
      throw Error("Resolve the unscheduled minutes before approving.");
    if (manual !== undefined) {
      next.manual = manual;
      next.approved = approve;
    } else {
      delete next.manual;
      delete next.approved;
      delete next.trace;
    }
    if (
      approve &&
      output &&
      JSON.stringify(output.versions[idx].sessions) ===
        JSON.stringify(manual) &&
      !simulate
    ) {
      output.events.push(...result.events);
      output.reason = "Approved after recheck";
      next.trace = output;
    } else {
      output =
        approve &&
        next.trace &&
        JSON.stringify(next.trace.versions[next.trace.bestIndex].sessions) ===
          JSON.stringify(manual)
          ? next.trace
          : result;
      idx = output.bestIndex;
    }
    state = next;
    approved = approve;
    source = backend;
    $("message").textContent = backend.includes("recovery")
      ? backend + ". Your plan was computed in this browser."
      : "";
    persist();
    $("modal").close();
    render();
    return true;
  } catch (e) {
    $("message").textContent = e.message;
    $("err").textContent = e.message;
    return false;
  } finally {
    busy = false;
  }
}
const v = () => output.versions[idx],
  sessions = () => v().sessions,
  first = () => sessions()[0],
  sum = (a) => a.reduce((s, n) => s + n, 0);
function btn(txt, action, cl = "") {
  return (
    '<button type="button" class="' +
    cl +
    '" data-act="' +
    action +
    '">' +
    esc(txt) +
    "</button>"
  );
}
function page(x) {
  view = x;
  for (const el of document.querySelectorAll("[data-page]"))
    el.classList.toggle("active", el.dataset.page === x);
  for (const k of ["week", "tasks", "agents"]) $(k).hidden = k !== x;
}
const when = (s) =>
  label(s.day) + " · " + human(s.start) + " – " + human(s.end);
function render() {
  $("workspace").hidden = false;
  document.body.dataset.theme = state.theme;
  $("profile").textContent = state.name + " · Settings";
  $("dates").textContent =
    (state.example ? "Sample week  /  " : "") +
    [0, 6]
      .map((i) =>
        days(i).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      )
      .join(" – ");
  $("hello").textContent = "Plan your week, " + state.name;
  const a = v().audit,
    items = [
      ...state.blocks.map((b, i) => ({
        ...b,
        act: "b:" + i,
        cl: b.kind === "Free time" ? "free" : b.kind.toLowerCase(),
      })),
      ...sessions().map((s, i) => ({
        ...s,
        name: state.tasks[s.task].name,
        act: "s:" + i,
        cl: "study",
      })),
    ];
  const free = sum(
    state.blocks
      .filter((b) => b.kind === "Free time")
      .map((b) => b.end - b.start),
  );
  const hrs = state.days.filter((d) => d.cap);
  const low = Math.floor(
      Math.min(540, ...hrs.map((d) => d.start), ...items.map((s) => s.start)) /
        60,
    ),
    high = Math.ceil(
      Math.max(1200, ...hrs.map((d) => d.end), ...items.map((s) => s.end)) / 60,
    );
  const H = 58,
    px = (m) => ((m - low * 60) * H) / 60;
  let grid =
    '<div class="scroll"><div class="grid" style="--hour:' +
    H +
    'px"><div></div>';
  state.days.forEach(
    (d, i) =>
      (grid +=
        '<div class="head ' +
        (iso(days(i)) === today() ? "today" : "") +
        '"><small>' +
        day(i) +
        "</small><strong>" +
        days(i).getDate() +
        "</strong></div>"),
  );
  grid +=
    '<div style="position:relative;height:' +
    (high - low) * H +
    'px">' +
    Array.from(
      { length: high - low },
      (_, i) =>
        '<span class="time" style="top:' +
        (i * H + 4) +
        'px">' +
        human((i + low) * 60) +
        "</span>",
    ).join("") +
    "</div>";
  state.days.forEach((d, i) => {
    grid +=
      '<div class="col drop-calendar" data-drop-day="' + i + '" data-low="' + low + '" data-hour="' + H + '">' +
      (d.cap
        ? '<div class="shade" style="height:' +
          px(d.start) +
          'px"></div><div class="shade" style="top:' +
          px(d.end) +
          'px;bottom:0"></div>'
        : '<div class="shade" style="height:100%">Day off</div>');
    for (const e of items.filter((e) => e.day === i)) {
      grid +=
        '<button data-act="' +
        e.act +
        '" draggable="true" data-drag="' + e.act + '" class="event draggable ' +
        e.cl +
        '" style="top:' +
        px(e.start) +
        "px;height:" +
        Math.max(9, ((e.end - e.start) * H) / 60 - 2) +
        'px" title="' +
        esc(e.name) +
        " · " +
        when(e) +
        '">' +
        (e.end - e.start >= 45 ? "<span>" + human(e.start) + "</span>" : "") +
        esc(e.name) +
        "</button>";
    }
    grid += "</div>";
  });
  grid += "</div></div>";
  if (agenda) {
    const todayItems = items
      .filter((e) => e.day === agendaDay)
      .sort((x, y) => x.start - y.start);
    grid =
      '<div class="pad"><div class="pick">' +
      state.days
        .map((_, i) =>
          btn(
            label(i),
            "day:" + i,
            "tiny " + (agendaDay === i ? "active" : ""),
          ),
        )
        .join("") +
      '</div><p class="drag-help">Drag an event onto another day or time below. Tap it to edit or delete.</p><p>' +
      fmt(a.load[agendaDay]) +
      " planned · " +
      fmt(state.days[agendaDay].cap) +
      " daily cap</p>" +
      (todayItems
        .map(
          (e) =>
            '<div class="item row draggable agenda-event" draggable="true" data-drag="' + e.act + '"><span class="drag-handle" data-drag="' + e.act + '" role="button" aria-label="Drag to reschedule" tabindex="0">⠿</span><div><strong>' +
            esc(e.name) +
            "</strong><small>" +
            human(e.start) +
            " – " +
            human(e.end) +
            "</small></div>" +
            btn("Edit / move", e.act, "tiny") +
            "</div>",
        )
        .join("") || "<p>No sessions or commitments here.</p>") +
      '<details class="drop-slots"><summary>Move a session to a time on '+label(agendaDay)+'</summary><p>Drag an event onto a start time, or open its edit button to choose a new time.</p><div class="slot-grid">' +
      Array.from({length: Math.ceil((state.days[agendaDay].end-state.days[agendaDay].start)/30)}, (_,k) => {
        const n=state.days[agendaDay].start+k*30;
        return '<button type="button" class="drop-slot" data-drop-day="'+agendaDay+'" data-drop-time="'+n+'">'+human(n)+'</button>';
      }).join("") + '</div></details></div>';
  }
  $("calendar").innerHTML =
    '<div class="row pad"><h2>Weekly schedule</h2><div class="tools">' +
    btn("Week", "grid", agenda ? "" : "active") +
    btn("Day", "agenda", agenda ? "active" : "") +
    btn("＋ Add", "quick", "primary") +
    btn("Auto-plan", "run") +
    '</div></div><div class="row strip ' +
    (a.missing ? "warn" : "") +
    '"><strong>' +
    (a.missing
      ? fmt(a.missing) + " unscheduled"
      : approved
        ? "Plan approved"
        : sessions().length + " study sessions") +
    " · " +
    fmt(free) +
    " free time protected</strong>" +
    btn("How was this planned?", "inspect") +
    "</div>" +
    grid +
    '<div class="tools pad legend">' +
    ["Study", "Free time", "Class", "Work", "Other"]
      .map(
        (l, i) =>
          '<span class="key ' +
          ["study", "free", "class", "work", "other"][i] +
          '">' +
          l +
          "</span>",
      )
      .join("") +
    "<small>Tip: drag an item to another day, or tap it to edit, move, and delete.</small></div>";
  const t = first(),
    total = sum(state.tasks.map((t) => t.minutes)),
    done = sum(state.tasks.map((t) => t.done));
  $("focus").innerHTML =
    '<img src="/buddy.svg" alt=""><div class="eyebrow">Focus timer</div><h2 id="focusName">' +
    (t ? esc(state.tasks[t.task].name) : "No sessions") +
    "</h2><p>" +
    (t ? when(t) : "Plan your next task") +
    '</p><div id="clock"></div><div id="timerBtns" class="tools"></div>';
  tick();
  $("progress").innerHTML =
    "<h2>Week progress</h2><p>" +
    fmt(done) +
    " done of " +
    fmt(total) +
    '</p><progress max="' +
    (total || 1) +
    '" value="' +
    done +
    '"></progress><div class="row"><small>' +
    state.tasks.filter((t) => t.done === t.minutes).length +
    " / " +
    state.tasks.length +
    " tasks done</small>" +
    btn("Manage tasks", "todos", "tiny") +
    "</div><p>" +
    esc(
      idx === output.bestIndex
        ? output.explanation
        : "Viewing an earlier draft. Return to the best plan to export.",
    ) +
    "</p>" +
    btn(approved ? "Recheck plan" : "Approve plan", "approve", "primary");
  $("phone").innerHTML =
    "<h2>Take it with you</h2><p>Save a phone wallpaper or import calendar alerts " +
    state.alarm +
    ' minutes before study time.</p><div class="tools">' +
    btn("Lock screen", "wall") +
    btn("Calendar", "ics") +
    "</div>";
  const taskCards = state.tasks.map((t,i)=>{
    const assigned=sessions().map((s,j)=>({...s,sessionIndex:j})).filter(s=>s.task===i);
    const scheduled=sum(assigned.map(s=>s.end-s.start));
    const remaining=Math.max(0,t.minutes-t.done-scheduled);
    const pct=Math.min(100,Math.round(100*(t.done+scheduled)/Math.max(1,t.minutes)));
    return '<article class="task-card"><div class="task-header"><div><span class="eyebrow">'+
      (["","Low","Normal","High"][t.priority])+' priority</span><h3>'+esc(t.name)+'</h3><p>Due '+label(Math.floor(t.due/1440))+' · '+human(t.due%1440)+'</p></div>'+
      '<span class="task-status '+(remaining?'needs-time':'ready')+'">'+(remaining?fmt(remaining)+' left':'Scheduled ✓')+'</span></div>'+
      '<div class="task-meter"><span style="width:'+pct+'%"></span></div><p class="task-totals">'+fmt(t.done)+' done · '+fmt(scheduled)+' on calendar · '+fmt(t.minutes)+' total</p>'+
      '<div class="task-actions">'+btn('Edit','t:'+i)+btn('＋ Add time','schedule:'+i,'primary')+
      (t.done<t.minutes?btn('Mark done','done:'+i):'')+'</div>'+
      '<details class="task-sessions"><summary>Study sessions ('+assigned.length+')</summary><div class="task-session-list">'+
      (assigned.length?assigned.map(s=>'<div class="task-session-row"><span>'+when(s)+'</span>'+btn('Move / delete','s:'+s.sessionIndex,'tiny')+'</div>').join(''):'<p>No sessions yet. Tap Add time or Auto-plan.</p>')+
      '</div></details></article>';
  }).join('');
  $("list").innerHTML = '<div class="tasks-heading"><div><span class="eyebrow">Your work</span><h2>Assignments</h2><p>Edit a task, schedule time, or tap a session to move or remove it. Calendar changes show here automatically.</p></div>'+btn('＋ Assignment','task','primary')+'</div>'+
    (taskCards||'<div class="empty-state"><h3>No assignments yet</h3><p>Add your first assignment to start building a schedule.</p>'+btn('＋ Add an assignment','task','primary')+'</div>')+
    '<details class="protected-list"><summary>Classes, work & personal time ('+state.blocks.length+')</summary><p>These events remain protected on your calendar.</p>'+
    state.blocks.map((b,i)=>'<div class="task-session-row"><span>'+esc(b.name)+' · '+when(b)+'</span>'+btn('Edit / remove','b:'+i,'tiny')+'</div>').join('')+
    btn('＋ Add personal event','block')+'</details>';
  $("todaytasks").innerHTML = '<div class="row"><h2>Assignments</h2>'+btn('＋ Add','task','primary tiny')+'</div>'+
    (state.tasks.length?state.tasks.slice(0,4).map((t,i)=>{
      const allocated=sum(sessions().filter(s=>s.task===i).map(s=>s.end-s.start));
      return '<div class="preview-task"><div><strong>'+esc(t.name)+'</strong><small>'+fmt(allocated)+' scheduled · '+fmt(Math.max(0,t.minutes-t.done-allocated))+' left</small></div><div class="tools">'+btn('Edit','t:'+i,'tiny')+btn('＋ Time','schedule:'+i,'tiny')+'</div></div>';
    }).join(''):'<p>No tasks yet. Add an assignment to get started.</p>')+
    (state.tasks.length>4?btn('See all '+state.tasks.length+' assignments','todos','tiny'):'');
  review();
  compareRounds();
  $("foot").innerHTML =
    "<span>StudyPilot 3.0 · " +
    source +
    ' · Saved on this device</span><div class="tools">' +
    btn("New week", "fresh") +
    btn("Load example", "demo") +
    btn("Backup", "backup") +
    btn("Restore", "restore") +
    "</div>";
  page(view);
}
function review() {
  $("review").innerHTML =
    '<div class="row"><h2>Agent review</h2><div class="tools">' +
    btn("Simulate API outage", "offline") +
    btn("Export trace", "trace") +
    "</div></div><p>" +
    source +
    " · " +
    esc(output.reason) +
    ' · A trained selector chooses between deadline and recovery searches. The reviewer checks each result. Names stay on this device.</p><div class="pick">' +
    output.versions
      .map((z, i) =>
        btn(
          (i ? "R" + i : "First pass") +
            " · " +
            z.who +
            " · " +
            z.audit.missing +
            "m missing" +
            (i === output.bestIndex ? " ✓" : ""),
          "version:" + i,
          idx === i ? "active" : "",
        ),
      )
      .join("") +
    "</div><p>" +
    esc(output.explanation) +
    "</p>" +
    btn("View selected week", "show", "primary") +
    "<h3>Agent handoffs &amp; tool calls</h3><p>Expand a call to see its exact input and output. Open a revision above to see changed sessions.</p>" +
    output.events
      .map(
        (e) =>
          "<details><summary><strong>" +
          e.from +
          " → " +
          e.to +
          "</strong>　<code>" +
          e.tool +
          "()</code>　<small>" +
          esc(
            e.output.explanation ||
              (e.output.next
                ? "Selected " +
                  e.output.next +
                  " · recovery probability " +
                  Math.round(e.output.recoveryProbability * 100) +
                  "%"
                : e.output.probes != null
                  ? e.output.probes + " candidates checked"
                  : e.output.missing != null
                    ? e.output.missing +
                      "m missing · " +
                      (e.output.errors.length
                        ? "invalid"
                        : e.output.kept
                          ? e.output.missing
                            ? "needs revision"
                            : "kept"
                          : "rejected")
                    : e.output.windows + " windows"),
          ) +
          "</small></summary><pre>" +
          esc(JSON.stringify(e, null, 2)) +
          "</pre></details>",
      )
      .join("") +
    '<details><summary><strong>Midterm comparison · 30 synthetic weeks</strong></summary><p>StudyPilot 3.0 scheduled every requested minute in 19 weeks. The original 2.0 scheduler did so in 2. That is 9.5× as many complete plans on these fixtures. Ten cases deliberately used short gaps. Neither version completed the ten overloaded weeks. Missing work fell from 13,280 to 5,565 minutes. This measures scheduling, not grades.</p><a href="/benchmark.json" download>Download per-week results</a></details>' +
    "<h3>Selected schedule</h3>" +
    sessions()
      .map(
        (s) =>
          '<div class="item">' +
          esc(state.tasks[s.task].name) +
          " · " +
          when(s) +
          "</div>",
      )
      .join("");
}
const field = (l, id, val, type = "text", attr = "") =>
  "<label>" +
  l +
  '<input required id="f' +
  id +
  '" type="' +
  type +
  '" value="' +
  esc(val) +
  '" ' +
  attr +
  "></label>";
const select = (l, id, val, opts) =>
  "<label>" +
  l +
  '<select id="f' +
  id +
  '">' +
  opts
    .map(
      (o, i) =>
        '<option value="' +
        i +
        '" ' +
        (i === val ? "selected" : "") +
        ">" +
        esc(o) +
        "</option>",
    )
    .join("") +
  "</select></label>";
const pair = (a, b) => '<div class="fields">' + a + b + "</div>",
  get = (id) => $("f" + id).value;
function dialog(title, html, save, submit, remove) {
  $("title").textContent = title;
  $("fields").innerHTML = html;
  $("err").textContent = "";
  $("remove").hidden = !remove;
  $("remove").textContent = "Remove";
  $("remove").onclick = remove || null;
  $("save").textContent = save;
  $("form").onsubmit = async (e) => {
    e.preventDefault();
    try {
      await submit();
    } catch (e) {
      $("err").textContent = e.message;
    }
  };
  $("modal").showModal();
}
$("close").onclick = () => $("modal").close();
function modify(fn, adjustManual) {
  const next = copy(state);
  fn(next);
  next.example = false;
  // Preserve a student's chosen session positions across edits to names and deadlines.
  // The reviewer still blocks invalid changes and retains the old schedule.
  if (state.manual && adjustManual !== false) {
    const kept = copy(sessions());
    const aligned = typeof adjustManual === "function" ? adjustManual(kept) : kept;
    return run(next, aligned);
  }
  return run(next);
}
function manualChange(nextSessions) {
  return run(state, nextSessions.slice().sort((a,b)=>a.day-b.day||a.start-b.start));
}
function relocate(type, index, day, start) {
  if (busy || !Number.isInteger(day) || day<0 || day>6 || !Number.isInteger(start)) return;
  if (type === "b") {
    const b=state.blocks[index]; if(!b) return;
    if(start<0 || start+b.end-b.start>1440) {
      $("message").textContent="That move would go outside the day.";return;
    }
    if(state.blocks.some((x,i)=>i!==index && x.day===day && x.start<start+b.end-b.start && start<x.end)) {
      $("message").textContent="That move would overlap another protected event.";return;
    }
    return modify(p=>{p.blocks[index]={...b,day,start,end:start+b.end-b.start};});
  }
  const existing=sessions()[index]; if(!existing) return;
  const candidate=copy(sessions());
  candidate[index]={...existing,day,start,end:start+existing.end-existing.start};
  return manualChange(candidate);
}
function quickAdd() {
  dialog("Add to your week", '<p>Choose what to add. Study sessions belong to assignments; other events protect your time.</p><div class="quick-chooser">'+
    btn("＋ Assignment", "quick-task", "primary") + btn("＋ Class, work or personal time", "quick-block") + '</div>', "Close", ()=>$("modal").close());
}
function scheduleTask(i) {
  const task=state.tasks[i];if(!task)return;
  const used=sessions().filter(s=>s.task===i).reduce((a,s)=>a+s.end-s.start,0);
  const remaining=task.minutes-task.done-used;
  const duration=Math.max(1,Math.min(state.focus,remaining));
  dialog("Schedule · "+task.name,
    '<p>'+fmt(used)+' scheduled · '+fmt(Math.max(0,remaining))+' still needs time. Drag the new session after adding.</p>'+
    pair(select("Day","day",agendaDay,state.days.map((_,i)=>label(i))),field("Start time","start",time(state.days[agendaDay].start),"time"))+
    field("Minutes to add","duration",duration,"number","min=1 max=120"),"Add session",()=>{
      if(remaining<=0)throw Error("This assignment already has enough study time. Move a session instead.");
      const day=+get("day"),start=mins(get("start")),length=+get("duration");
      if(!Number.isInteger(length)||length<1||length>remaining)throw Error("Minutes must fit the remaining assignment time.");
      return manualChange([...sessions(),{task:i,day,start,end:start+length}]);
    });
}

function editTask(i) {
  const t = state.tasks[i] || {
    name: "",
    minutes: 60,
    done: 0,
    due: 6 * 1440 + 1080,
    priority: 2,
  };
  dialog(
    state.tasks[i] ? "Edit assignment" : "New assignment",
    field(
      "Course / assignment",
      "name",
      t.name,
      "text",
      'maxlength=60 placeholder="e.g. CS · Java lab"',
    ) +
      pair(
        field("Estimated minutes", "m", t.minutes, "number", "min=5 max=3000"),
        field("Minutes completed", "done", t.done, "number", "min=0"),
      ) +
      pair(
        select(
          "Due day",
          "day",
          Math.floor(t.due / 1440),
          state.days.map((_, i) => label(i)),
        ),
        field("Due time", "due", time(t.due % 1440), "time"),
      ) +
      select("Priority", "pri", t.priority - 1, ["Low", "Normal", "High"]),
    "Save & replan",
    () =>
      modify((p) => {
        p.tasks[i ?? p.tasks.length] = {
          name: get("name").trim(),
          minutes: +get("m"),
          done: +get("done"),
          due: +get("day") * 1440 + mins(get("due")),
          priority: +get("pri") + 1,
        };
      }),
    state.tasks[i] ? () => modify((p) => p.tasks.splice(i, 1), (list)=>list.filter(s=>s.task!==i).map(s=>({...s,task:s.task>i?s.task-1:s.task}))) : null,
  );
}
function editBlock(i) {
  const b = state.blocks[i] || {
      name: "",
      kind: "Free time",
      day: agendaDay,
      start: 1080,
      end: 1140,
    },
    kinds = ["Free time", "Class", "Work", "Other"];
  dialog(
    "Protect your time",
    field(
      "Label",
      "name",
      b.name,
      "text",
      'maxlength=60 placeholder="Gym, friends, gaming…"',
    ) +
      select("Type", "kind", kinds.indexOf(b.kind), kinds) +
      '<p>No study session can use these hours. Check multiple days to repeat.</p><div class="weekdays">' +
      state.days
        .map(
          (_, j) =>
            '<label><input type="checkbox" id="day' +
            j +
            '" ' +
            (b.day === j ? "checked" : "") +
            ">" +
            day(j) +
            "</label>",
        )
        .join("") +
      "</div>" +
      pair(
        field("Starts", "a", time(b.start), "time"),
        field("Ends", "b", time(b.end), "time"),
      ),
    "Protect & replan",
    () =>
      modify((p) => {
        if (p.blocks[i]) p.blocks.splice(i, 1);
        const selected = p.days
          .map((_, j) => j)
          .filter((j) => $("day" + j).checked);
        if (!selected.length) throw Error("Pick at least one day.");
        for (const day of selected) {
          const n = {
            name: get("name").trim(),
            kind: kinds[+get("kind")],
            day,
            start: mins(get("a")),
            end: mins(get("b")),
          };
          if (
            p.blocks.some(
              (o) => o.day === day && o.start < n.end && n.start < o.end,
            )
          )
            throw Error("Another block overlaps on " + label(day) + ".");
          p.blocks.push(n);
        }
      }),
    state.blocks[i] ? () => modify((p) => p.blocks.splice(i, 1)) : null,
  );
}
function settings() {
  const themes = ["Iris", "Ocean", "Rose"],
    energies = ["any", "early", "late"];
  dialog(
    "Personalize your week",
    pair(
      field("First name", "name", state.name, "text", "maxlength=22"),
      select("Color", "theme", themes.indexOf(state.theme), themes),
    ) +
      field(
        "Week starts · shifts all deadlines and blocks together",
        "start",
        state.start,
        "date",
      ) +
      '<h3>Daily availability</h3><p>Set a study limit of 0 for a day off. Blocks always take precedence.</p><div class="dayrow"><strong>Day</strong><strong>From</strong><strong>Until</strong><strong>Limit (m)</strong></div>' +
      state.days
        .map(
          (d, i) =>
            '<div class="dayrow"><span id="dl' +
            i +
            '">' +
            day(i) +
            '</span><input aria-label="Start ' +
            i +
            '" type="time" id="fa' +
            i +
            '" required value="' +
            time(d.start) +
            '"><input aria-label="End ' +
            i +
            '" type="time" id="fb' +
            i +
            '" required value="' +
            time(d.end) +
            '"><input aria-label="Cap ' +
            i +
            '" id="fc' +
            i +
            '" required type="number" min="0" max="720" value="' +
            d.cap +
            '"></div>',
        )
        .join("") +
      pair(
        field(
          "Focus length (min)",
          "focus",
          state.focus,
          "number",
          "min=15 max=120",
        ),
        field("Break (min)", "rest", state.rest, "number", "min=0 max=60"),
      ) +
      pair(
        select("Best focus hours", "energy", energies.indexOf(state.energy), [
          "Any time",
          "Before noon",
          "After 5 PM",
        ]),
        field(
          "Alert lead (min)",
          "alarm",
          state.alarm,
          "number",
          "min=1 max=120",
        ),
      ) +
      field(
        "Agent revision limit (0–3)",
        "limit",
        state.limit,
        "number",
        "min=0 max=3",
      ) +
      "<p>Replanning replaces manual moves. Your progress and blocks stay saved.</p>",
    "Save & replan",
    () =>
      modify((p) => {
        p.name = get("name").trim();
        if (!p.name) throw Error("Enter a name.");
        p.start = get("start");
        p.theme = themes[+get("theme")];
        p.energy = energies[+get("energy")];
        for (const k of ["focus", "rest", "alarm", "limit"]) p[k] = +get(k);
        p.days = p.days.map((_, i) => ({
          start: mins(get("a" + i)),
          end: mins(get("b" + i)),
          cap: +get("c" + i),
        }));
      }),
  );
  $("fstart").onchange = () => {
    if (get("start"))
      state.days.forEach(
        (_, i) =>
          ($("dl" + i).textContent = date(get("start"), i).toLocaleDateString(
            "en-US",
            { weekday: "short" },
          )),
      );
  };
}
function editSession(i) {
  const s = sessions()[i],
    t = state.tasks[s.task];
  dialog(
    t.name,
    "<p>" +
      when(s) +
      " · " +
      (s.end - s.start) +
      " min</p>" +
      pair(
        select(
          "Move to",
          "day",
          s.day,
          state.days.map((_, i) => label(i)),
        ),
        field("Start", "start", time(s.start), "time"),
      ) +
      field("Duration (minutes)", "duration", s.end-s.start, "number", "min=1 max=120") +
      '<p>Move or resize this session. Changes update Assignments immediately. Reviewer checks deadlines, breaks, overlaps, daily limits and protected time.</p><div class="tools">' +
      btn("Start focus", "start:" + i) +
      btn("Mark session done", "finish:" + i) +
      "</div>",
    "Check & move",
    () => {
      const list = copy(sessions()),
        start = mins(get("start"));
      list[i] = { ...s, day: +get("day"), start, end: start + +get("duration") };
      return manualChange(list);
    },
    () => manualChange(sessions().filter((_, j)=>j!==i)),
  );
  $("remove").textContent = "Delete session";
}
function start(i) {
  const s = sessions()[i];
  activeTimer = {
    task: state.tasks[s.task],
    index: s.task,
    minutes: s.end - s.start,
    until: Date.now() + (s.end - s.start) * 60000,
  };
  $("modal").close();
  tick();
  if ($("extraTools")) $("extraTools").open = true;
  $("focus").scrollIntoView({ block: "nearest" });
}
function tick() {
  if (!$("timerBtns")) return;
  const t = activeTimer,
    s = first();
  if (!t && !s) {
    $("timerBtns").innerHTML = "";
    $("clock").textContent = "";
    return;
  }
  const sec = t
    ? Math.max(0, Math.ceil((t.until - Date.now()) / 1000))
    : (s.end - s.start) * 60;
  $("clock").textContent = pad(Math.floor(sec / 60)) + ":" + pad(sec % 60);
  $("focusName").textContent = t ? t.task.name : state.tasks[s.task].name;
  $("focus").querySelector("p").textContent = t
    ? sec
      ? "Focus in progress"
      : "Session finished · log your time"
    : when(s);
  const html = t
    ? btn(sec ? "Stop" : "Dismiss", "stop") + btn("Log minutes", "log")
    : btn("▶ Start focus", "start:0") + btn("Done", "finish:0");
  if ($("timerBtns").dataset.html !== html) {
    $("timerBtns").innerHTML = html;
    $("timerBtns").dataset.html = html;
  }
}
setInterval(tick, 1000);
function downloads(type) {
  if (
    idx !== output.bestIndex ||
    !sessions().length ||
    v().audit.missing ||
    !approved
  ) {
    $("message").textContent =
      "Approve a complete, reviewed plan before exporting. Choose the best revision and click Approve plan.";
    return;
  }
  if (type === "ics")
    dialog(
      "Calendar reminders",
      "<p>Open the .ics file in a calendar that supports imported alerts. Each study session asks for a reminder " +
        state.alarm +
        " minutes before it starts. Allow calendar notifications on your phone and check a test event.</p><p>Times follow the calendar’s local time. This is a snapshot. Delete outdated entries before importing a replacement.</p>",
      "Download .ics",
      () => {
        calendar();
        $("modal").close();
      },
    );
  else
    dialog(
      "Lock-screen schedule",
      select(
        "Choose a day",
        "day",
        first().day,
        state.days.map((_, i) => label(i)),
      ) +
        "<p>Save the PNG and set it as your wallpaper. The top is left clear for your clock. This snapshot includes personal labels and won’t update automatically.</p>",
      "Save wallpaper",
      () => {
        wall(+get("day"));
        $("modal").close();
      },
    );
}
function download(name, blob) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function calendar() {
  const stamp =
    new Date()
      .toISOString()
      .replaceAll("-", "")
      .replaceAll(":", "")
      .slice(0, 15) + "Z";
  const dt = (s, m) =>
    iso(days(s.day)).replaceAll("-", "") +
    "T" +
    time(m).replace(":", "") +
    "00";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//StudyPilot//Study//EN",
  ];
  for (const s of sessions()) {
    const title = state.tasks[s.task].name
      .replaceAll("\\", "\\\\")
      .replaceAll(";", "\\;")
      .replaceAll(",", "\\,");
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + dt(s, s.start) + "-" + s.task + "@studypilot",
      "DTSTAMP:" + stamp,
      "DTSTART:" + dt(s, s.start),
      "DTEND:" + dt(s, s.end),
      "SUMMARY:" + title,
      "BEGIN:VALARM",
      "TRIGGER:-PT" + state.alarm + "M",
      "ACTION:DISPLAY",
      "DESCRIPTION:Study session soon",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR", "");
  const enc = new TextEncoder();
  const file = lines
    .map((line) => {
      let out = "",
        n = 0;
      for (const ch of line) {
        const k = enc.encode(ch).length;
        if (n + k > 74) {
          out += "\r\n ";
          n = 1;
        }
        out += ch;
        n += k;
      }
      return out;
    })
    .join("\r\n");
  download(
    "StudyPilot.ics",
    new Blob([file], { type: "text/calendar;charset=utf-8" }),
  );
}
function wall(i) {
  const c = document.createElement("canvas");
  c.width = 1170;
  c.height = 2532;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 1170, 2532);
  g.addColorStop(0, "#171630");
  g.addColorStop(
    1,
    getComputedStyle(document.body).getPropertyValue("--accent"),
  );
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);
  function draw(t, y, size, color = "#fff", x = 96, w = 980) {
    ctx.fillStyle = color;
    ctx.font = "bold " + size + "px Arial";
    ctx.fillText(t, x, y, w);
  }
  draw("STUDYPILOT    /    " + state.name.toUpperCase(), 740, 35, "#eae3ff");
  draw(
    days(i).toLocaleDateString("en-US", {
      weekday: "long",
      month: "short",
      day: "numeric",
    }),
    870,
    78,
  );
  const list = [
    ...sessions().map((s) => ({ ...s, name: state.tasks[s.task].name })),
    ...state.blocks,
  ]
    .filter((s) => s.day === i)
    .sort((a, b) => a.start - b.start);
  if (!list.length) draw("Your day is open.", 1070, 52);
  list.slice(0, 10).forEach((s, j) => {
    const y = 1000 + j * 120;
    draw(human(s.start), y, 36, "#ddd4ff", 96, 210);
    draw(s.name, y, 48, s.kind === "Free time" ? "#98ffdb" : "#fff", 345, 730);
  });
  if (list.length > 10)
    draw("+" + (list.length - 10) + " more in StudyPilot", 2220, 38);
  c.toBlob((b) => download("StudyPilot-" + iso(days(i)) + ".png", b));
}
function compareRounds() {
  const wrap = document.createElement("div");
  wrap.className = "compare";
  const h = output.versions;
  wrap.innerHTML =
    "<h3>What changed</h3>" +
    h
      .map((z, i) => {
        const prev = h
          .slice(0, i)
          .reverse()
          .find((v) => v.kept);
        const diff = (a, b) =>
          a.filter(
            (x) =>
              !b.some(
                (y) =>
                  x.task === y.task &&
                  x.day === y.day &&
                  x.start === y.start &&
                  x.end === y.end,
              ),
          );
        const show = (list, prefix) =>
          list
            .map(
              (x) =>
                "<div><small>" +
                prefix +
                " " +
                esc(state.tasks[x.task].name) +
                " · " +
                when(x) +
                "</small></div>",
            )
            .join("");
        return (
          "<details>" +
          "<summary>" +
          esc(z.who) +
          " · " +
          (i ? "Revision " + i : "Initial plan") +
          " · " +
          (z.kept ? "Kept" : "Rejected") +
          " · " +
          (prev ? prev.audit.missing + " → " : "") +
          z.audit.missing +
          " min missing</summary>" +
          (prev
            ? show(diff(prev.sessions, z.sessions), "Removed") +
              show(diff(z.sessions, prev.sessions), "Added")
            : show(z.sessions, "Scheduled")) +
          "<p>" +
          z.audit.left
            .map((n, k) =>
              n ? esc(state.tasks[k].name) + " needs " + n + "m" : "",
            )
            .filter(Boolean)
            .join(" · ") +
          "</p></details>"
        );
      })
      .join("");
  $("review").querySelector("h3").before(wrap);
}
function reset(blank) {
  dialog(
    blank ? "Start a new week" : "Load the example",
    "<p>This replaces the current week, including assignments and blocks. Use Backup first if you want to keep it.</p>" +
      (blank
        ? field("Start date", "date", today(), "date") +
          '<label><input type="checkbox" id="keep"> Repeat my availability and protected blocks</label>'
        : ""),
    "Replace week",
    () => {
      const next = seed(blank);
      if (blank) {
        for (const k of ["name", "theme", "alarm", "focus", "rest", "energy"])
          next[k] = state[k];
        next.start = get("date");
        if ($("keep").checked) {
          const offset = (date(next.start).getDay() - days(0).getDay() + 7) % 7;
          next.days = state.days.map((_, i) => state.days[(i + offset) % 7]);
          next.blocks = state.blocks.map((b) => ({
            ...b,
            day: (b.day + 7 - offset) % 7,
          }));
        }
      }
      activeTimer = null;
      agendaDay = 0;
      view = "week";
      return run(next);
    },
  );
}
async function action(key) {
  const [cmd, n] = key.split(":"),
    i = n === undefined ? undefined : Number(n);
  if (busy) return;
  switch (cmd) {
    case "quick": quickAdd(); break;
    case "quick-task": $("modal").close(); editTask(); break;
    case "quick-block": $("modal").close(); editBlock(); break;
    case "schedule": scheduleTask(i); break;
    case "task":
    case "t":
      editTask(i);
      break;
    case "b":
      editBlock(i);
      break;
    case "s":
      editSession(i);
      break;
    case "day":
      agendaDay = i;
      render();
      break;
    case "agenda":
    case "grid":
      agenda = cmd === "agenda";
      render();
      break;
    case "version":
      idx = i;
      approved = !!state.approved && i === output.bestIndex;
      render();
      break;
    case "inspect":
      page("agents");
      break;
    case "show":
      page("week");
      break;
    case "todos":
      // The full task list has inline actions; no dead-end screen or hidden controls.
      page("tasks");
      requestAnimationFrame(()=>$('list').scrollIntoView({behavior:'smooth',block:'start'}));
      break;
    case "start":
      start(i);
      break;
    case "stop":
      activeTimer = null;
      tick();
      break;
    case "log": {
      const t = activeTimer;
      if (!t) break;
      if (state.tasks[t.index]?.name !== t.task.name) {
        $("message").textContent =
          "Task changed. Log your progress in Assignments.";
        break;
      }
      dialog(
        "Log progress",
        field(
          "Minutes studied",
          "studied",
          Math.min(
            t.minutes,
            Math.max(1, t.minutes - Math.ceil((t.until - Date.now()) / 60000)),
          ),
          "number",
          "min=1 max=720",
        ),
        "Log & replan",
        () => {
          activeTimer = null;
          return modify((p) => {
            const a = p.tasks[t.index];
            a.done = Math.min(a.minutes, a.done + +get("studied"));
          });
        },
      );
      break;
    }
    case "done":
    case "finish":
      activeTimer = null;
      await modify((p) => {
        const s = sessions()[i],
          t = p.tasks[cmd === "done" ? i : s.task];
        t.done =
          cmd === "done"
            ? t.minutes
            : Math.min(t.minutes, t.done + s.end - s.start);
      });
      break;
    case "run":
    case "offline":
      await run(state, undefined, false, cmd === "offline");
      break;
    case "approve":
      if (idx !== output.bestIndex) {
        $("message").textContent =
          "Select the recommended revision in Agent review first.";
        break;
      }
      await run(state, sessions(), true);
      break;
    case "ics":
    case "wall":
      downloads(cmd);
      break;
    case "clear-plan":
      dialog(
        "Clear your entire week?",
        '<p>This will permanently remove <strong>all assignments, study sessions, classes, work shifts, personal events, and progress</strong> from the displayed week.</p>' +
          '<p>Your name and scheduling preferences will be kept. Use <strong>Backup</strong> first if you want a copy of this week.</p>',
        "Yes, clear everything",
        async () => {
          // A full reset must change the source data, not only the generated sessions.
          // Otherwise the UI continues displaying assignments and protected blocks.
          const next = copy(state);
          next.tasks = [];
          next.blocks = [];
          next.manual = [];
          next.approved = false;
          next.example = false;
          delete next.trace;
          activeTimer = null;
          agendaDay = 0;
          const ok = await run(next, [], false);
          if (ok) {
            page("week");
            $("message").textContent = "Your week is clear. Add an assignment or personal event to start fresh.";
          }
        },
      );
      break;
    case "fresh":
    case "demo":
      reset(cmd === "fresh");
      break;
    case "backup":
      download(
        "StudyPilot-backup.json",
        new Blob([JSON.stringify(state)], { type: "application/json" }),
      );
      break;
    case "restore":
      dialog(
        "Restore a backup",
        '<p>Replaces this week with the selected StudyPilot backup and recalculates sessions.</p><input type="file" required accept=".json" id="restoreFile">',
        "Restore & replan",
        async () => {
          const f = $("restoreFile").files[0];
          if (f.size > 150000) throw Error("File too large");
          const x = JSON.parse(await f.text());
          if (
            typeof x.name !== "string" ||
            !["Iris", "Ocean", "Rose"].includes(x.theme) ||
            typeof x.start !== "string" ||
            iso(date(x.start)) !== x.start ||
            !Number.isInteger(x.alarm) ||
            x.alarm < 1 ||
            x.alarm > 120
          )
            throw Error("Invalid backup.");
          delete x.trace;
          plan(x);
          activeTimer = null;
          return run(x);
        },
      );
      break;
    case "trace":
      download(
        "StudyPilot-audit.json",
        new Blob([JSON.stringify({ input: clean(state), output }, null, 2)], {
          type: "application/json",
        }),
      );
      break;
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b?.dataset.act && !suppressClick) action(b.dataset.act);
  suppressClick = false;
  if (b?.dataset.page) page(b.dataset.page);
});

// Pointer drag works with a mouse, pen and touch; native DnD supports desktop keyboards/mice.
let dragSource=null, pointerDrag=null, suppressClick=false;
function dragId(el){
  const k=el?.dataset?.drag; if(!k)return null;
  const [type,index]=k.split(":");
  if(!["s","b"].includes(type))return null;
  return {type,index:+index};
}
function dropPosition(el, y) {
  const day=Number(el.dataset.dropDay);
  let start=el.dataset.dropTime!==undefined?Number(el.dataset.dropTime):null;
  if(start===null){
    const box=el.getBoundingClientRect();
    const low=Number(el.dataset.low||9), hour=Number(el.dataset.hour||58);
    start=Math.max(0,Math.round((low*60+(y-box.top)*60/hour)/15)*15);
  }
  return {day,start};
}
function highlighted(el){
  document.querySelectorAll('.drop-target').forEach(x=>x.classList.remove('drop-target'));
  if(el)el.classList.add('drop-target');
}
function targetAt(x,y) {
  const e=document.elementFromPoint(x,y);
  if(!e)return null;
  const target=e.closest('[data-drop-day]');
  if(target)return target;
  // On mobile, dragging onto a day chip keeps the original start time.
  const chip=e.closest('button[data-act^="day:"]');
  return chip||null;
}
function place(source,target,y){
  if(!source||!target)return;
  if(target.dataset.act?.startsWith('day:')){
    const day=Number(target.dataset.act.split(':')[1]);
    const original=source.type==='s'?sessions()[source.index]:state.blocks[source.index];
    return relocate(source.type,source.index,day,original.start);
  }
  const {day,start}=dropPosition(target,y);
  return relocate(source.type,source.index,day,start);
}
document.addEventListener('dragstart',e=>{
  const s=dragId(e.target.closest('[data-drag]'));
  if(!s)return;
  dragSource=s;
  e.dataTransfer.effectAllowed='move';
  e.dataTransfer.setData('text/plain',e.target.dataset.drag);
});
document.addEventListener('dragover',e=>{
  if(!dragSource)return;
  const target=targetAt(e.clientX,e.clientY);
  if(target){e.preventDefault();e.dataTransfer.dropEffect='move';highlighted(target);}
});
document.addEventListener('drop',e=>{
  if(!dragSource)return;
  e.preventDefault();const target=targetAt(e.clientX,e.clientY);
  const source=dragSource;dragSource=null;highlighted(null);place(source,target,e.clientY);
});
document.addEventListener('dragend',()=>{dragSource=null;highlighted(null)});
// Touch: hold a session/card briefly then drag it onto a day or time.
document.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse'||e.button!==0)return;
  const el=e.target.closest('.drag-handle');
  if(!el)return;
  const source=dragId(el);if(!source)return;
  e.preventDefault();
  pointerDrag={source,x:e.clientX,y:e.clientY,active:false,el:el.closest('.agenda-event') || el};
});
document.addEventListener('pointermove',e=>{
  if(!pointerDrag)return;
  const d=pointerDrag;
  if(!d.active&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>12){d.active=true;d.el.classList.add('is-dragging');}
  if(!d.active)return;
  const target=targetAt(e.clientX,e.clientY);
  highlighted(target);
});
document.addEventListener('pointerup',e=>{
  const d=pointerDrag;pointerDrag=null;
  if(!d)return;
  d.el.classList.remove('is-dragging');
  if(d.active){suppressClick=true;setTimeout(()=>{suppressClick=false},150);const target=targetAt(e.clientX,e.clientY);highlighted(null);place(d.source,target,e.clientY);}
});
document.addEventListener('pointercancel',()=>{if(pointerDrag)pointerDrag.el.classList.remove('is-dragging');pointerDrag=null;highlighted(null)});

$("profile").onclick = $("settings").onclick = settings;
$("block").onclick = () => editBlock();
$("add").onclick = quickAdd;
$("clearPlan").onclick = () => action("clear-plan");
if ($("extraTools")) $("extraTools").open = !window.matchMedia("(max-width: 720px)").matches;
if (!(await run(state, state.manual, !!state.approved))) {
  delete state.trace;
  await run(state);
}
