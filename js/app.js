/* Byte Club app logic. No build step; progress is kept in localStorage. */
(function () {
"use strict";

const KEY = "byteclub.v1";
const MOD = Object.fromEntries(MODULES.map(m => [m.id, m]));
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));

/* ---------- storage ---------- */
let mem = null;
function load() {
  try { const raw = localStorage.getItem(KEY) || localStorage.getItem("bringup.v1"); if (raw) return JSON.parse(raw); } catch (e) {}
  return mem;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { mem = S; }
}
let S = load() || fresh();
function fresh() { return {v:1, profile:null, plan:[], done:{}, notes:{}, custom:{}, added:[], removed:[], stars:{}}; }

/* ---------- dates ---------- */
const DAY = 86400000;
const iso = d => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); };
const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const todayStr = () => iso(new Date());
const addDays = (s, n) => iso(new Date(parse(s).getTime() + n * DAY + 3600000));
const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / DAY);
const fmt = s => parse(s).toLocaleDateString(undefined, {weekday: "short", month: "short", day: "numeric"});
const dayDate = i => addDays(S.profile.start, i);
const todayIdx = () => diffDays(S.profile.start, todayStr());

/* ---------- levels & plan ---------- */
function trackSkip(tr) {
  // how many levels of this track to skip (modules with lv < skip are skipped)
  const p = S.profile;
  if (tr === "c") return p.c.score >= 9 ? 1 : 0;
  if (tr === "intv" || !(tr in p.rate)) return 0;
  const r = p.rate[tr];
  return r >= 3 ? 2 : (r >= 2 ? 1 : 0);
}
function levelName(tr) {
  const p = S.profile;
  if (tr === "c") { const s = p.c.score; return s >= 11 ? "Strong" : s >= 7 ? "Solid basics" : s >= 4 ? "Some gaps" : "Start from basics"; }
  return ["Start from basics", "Know the basics", "Comfortable", "Strong"][p.rate[tr] || 0];
}
function isSkipped(m) { return m.lv < trackSkip(m.tr); }
function roleTracks() { return ["c","ds","arch","os","emb","rtos","cpp","intv"].concat(ROLES[S.profile.role].extra); }

function buildPlan() {
  const p = S.profile;
  const tracks = roleTracks();
  let seq = [];
  SEQUENCE.forEach(id => { if (id === "@role") seq.push(...ROLE_SEQ[p.role]); else seq.push(id); });
  seq = seq.filter(id => MOD[id] && tracks.includes(MOD[id].tr));
  let picked = seq.filter(id => (!isSkipped(MOD[id]) || S.added.includes(id)) && !S.removed.includes(id));
  const cap = p.weeks * 6;
  const dropOrder = [m => m.pri === 3, m => m.pri === 2 && m.lv === 2, m => m.pri === 2];
  for (const test of dropOrder) {
    for (let i = picked.length - 1; i >= 0 && picked.length > cap; i--) {
      const m = MOD[picked[i]];
      if (test(m) && !S.added.includes(m.id)) picked.splice(i, 1);
    }
  }
  if (picked.length > cap) picked = picked.slice(0, cap);
  let k = 1;
  while (picked.length < cap) picked.push("practice-" + (k++));
  // keep the mock near the end
  const mi = picked.indexOf("intv-mock");
  if (mi >= 0 && mi < picked.length - 1 && picked.some(x => x.startsWith("practice-"))) {
    picked.splice(mi, 1); picked.push("intv-mock"); picked.splice(picked.indexOf("practice-" + (k - 1)), 1);
  }
  const plan = [];
  let w = 1;
  picked.forEach((id, i) => { plan.push(id); if ((i + 1) % 6 === 0) plan.push("review-" + (w++)); });
  S.plan = plan;
}

/* ---------- day content ---------- */
function prevModule(i) { for (let j = i - 1; j >= 0; j--) if (MOD[S.plan[j]]) return MOD[S.plan[j]]; return null; }
function weekModules(i) { const out = []; for (let j = i - 1; j >= 0 && !S.plan[j].startsWith("review-"); j--) if (MOD[S.plan[j]]) out.unshift(MOD[S.plan[j]]); return out; }
function doneModules(i) { return S.plan.slice(0, i).map(id => MOD[id]).filter(Boolean); }

function dayTitle(i) {
  const id = S.plan[i];
  if (MOD[id]) return MOD[id].t;
  if (id.startsWith("review-")) return "Weekly review";
  return "Practice day";
}
function dayTrack(i) { const m = MOD[S.plan[i]]; return m ? m.tr : null; }

function dayItems(i) {
  const id = S.plan[i];
  const hours = S.profile.hours;
  const items = [];
  const m = MOD[id];
  if (m) {
    const pm = prevModule(i);
    if (pm) items.push({k: "rev", lab: "Revise", txt: "Yesterday: " + pm.t, notes: pm.n});
    if (m.learn.length) items.push({k: "learn", lab: "Learn", learn: m.learn});
    items.push({k: "drill", lab: "Build", txt: m.dr});
    (hours <= 1 ? m.lc.slice(0, 1) : m.lc).forEach(p => items.push({k: "lc" + p[0], lab: "Solve", lc: p}));
  } else if (id.startsWith("review-")) {
    const wk = weekModules(i);
    items.push({k: "rev", lab: "Revise", txt: "Read this week's notes and say each one out loud.", week: wk});
    items.push({k: "redo", lab: "Build", txt: "Redo one drill from this week from memory, without looking at your old code."});
    items.push({k: "explain", lab: "Explain", txt: "Explain 3 of this week's topics out loud as if in an interview, 2 minutes each: " + wk.slice(0, 3).map(x => x.t).join(", ") + "."});
    const lcs = wk.flatMap(x => x.lc).slice(0, 2);
    lcs.forEach(p => items.push({k: "lc" + p[0], lab: "Re-solve", lc: p}));
  } else {
    const pool = doneModules(i).flatMap(x => x.lc);
    const n = parseInt(id.split("-")[1], 10) || 1;
    const pick = pool.length ? [pool[(n * 7) % pool.length], pool[(n * 13 + 3) % pool.length]] : [];
    items.push({k: "explain", lab: "Explain", txt: "Pick two topics you feel weakest on and explain them out loud from memory."});
    [...new Map(pick.map(p => [p[0], p])).values()].forEach(p => items.push({k: "lc" + p[0], lab: "Re-solve", lc: p}));
    items.push({k: "proj", lab: "Build", txt: "Spend 45 minutes on your own project: a driver, a simulator, or a write-up of something you built."});
  }
  (S.custom[id] || []).forEach(c => items.push({k: "cu" + c.id, lab: "Your task", txt: c.t, custom: c.id}));
  return items;
}
const ikey = (i, k) => S.plan[i] + "|" + k;
function dayProgress(i) { const its = dayItems(i); const d = its.filter(it => S.done[ikey(i, it.k)]).length; return [d, its.length]; }

/* ---------- rendering helpers ---------- */
function chip(tr) { if (!tr) return ""; const t = TRACKS[tr]; return `<span class="chip tr" style="background:${t.color}">${esc(t.name)}</span>`; }
function resLink(id, what) {
  const r = RES[id];
  if (!r) return esc(what);
  const name = r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.t)}</a>` : `<b>${esc(r.t)}</b>`;
  return `${name}${r.free ? ' <span class="chip">free</span>' : ""}<span class="src mut small">${esc(what)}</span>`;
}
function lcLink(p) { return `<a href="https://leetcode.com/problems/${esc(p[2])}/" target="_blank" rel="noopener">LC ${p[0]}. ${esc(p[1])}</a>`; }
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("show"), 1800); }

function itemHTML(i, it, prefix) {
  const key = ikey(i, it.k);
  const done = !!S.done[key];
  let body = "";
  if (it.learn) body = `<ul>${it.learn.map(l => `<li>${resLink(l[0], l[1])}</li>`).join("")}</ul>`;
  else if (it.lc) body = `<div class="txt">${lcLink(it.lc)}</div>`;
  else body = `<div class="txt">${esc(it.txt)}</div>`;
  if (it.notes) body += `<details><summary>Revision notes</summary><ul>${it.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul></details>`;
  if (it.week) body += `<details><summary>This week's notes</summary>${it.week.map(m => `<p><b>${esc(m.t)}</b></p><ul>${m.n.map(n => `<li>${esc(n)}</li>`).join("")}</ul>`).join("")}</details>`;
  const del = it.custom ? `<button class="x" title="Remove" data-act="delcustom" data-day="${i}" data-cid="${esc(it.custom)}">×</button>` : "";
  return `<label class="item ${done ? "done" : ""}"><input type="checkbox" data-act="check" data-key="${esc(key)}" ${done ? "checked" : ""}>
    <div class="body"><div class="lab">${prefix ? esc(prefix) + " · " : ""}${esc(it.lab)}</div>${body}</div>${del}</label>`;
}

/* ---------- views ---------- */
const VIEWS = {};

VIEWS.welcome = () => `
<div class="hero">
  <h1>Interview prep for embedded &amp; firmware engineers.</h1>
  <p class="lead">Most prep is built for software roles: LeetCode, web-scale system design. Firmware interviews ask about bits, pointers, interrupts, RTOS and reading a datasheet. Byte Club checks where your C stands, then builds a day-by-day plan for that path.</p>
  <div class="row"><a class="btn acc" href="#/start">Take the 5-minute skill check</a> <a class="btn ghost" href="#/roadmap">Browse the roadmap</a></div>
</div>
<div class="grid3" style="margin-top:28px">
  <div class="card"><h3>Skill check</h3><p class="mut small">14 C questions plus a quick self-rating. Skips what you already know.</p></div>
  <div class="card"><h3>Daily plan</h3><p class="mut small">One topic, one resource, one build task, one problem. Unfinished items roll over.</p></div>
  <div class="card"><h3>Companies &amp; outreach</h3><p class="mut small">Who hires firmware engineers, and how to reach people there.</p></div>
</div>`;

/* onboarding */
let OB = null;
function obInit() { OB = {step: 0, role: "general", ans: Array(QUIZ.length).fill(null), qi: 0, rate: {}, weeks: 8, hours: 2, start: todayStr()}; }
VIEWS.start = () => {
  if (!OB) obInit();
  const total = 4;
  const head = `<div class="step">Step ${Math.min(OB.step + 1, total)} of ${total}</div>`;
  if (OB.step === 0) return head + `<h1>What are you preparing for?</h1><p class="lead">Every plan covers the embedded core. Your target adds its own topics.</p>
    ${Object.entries(ROLES).map(([k, r]) => `<button class="opt ${OB.role === k ? "sel" : ""}" data-act="role" data-v="${k}"><b>${esc(r.name)}</b><br><span class="mut small">${esc(r.desc)}</span></button>`).join("")}
    <div class="row" style="margin-top:16px"><button class="btn" data-act="next">Next: C skill check</button></div>`;
  if (OB.step === 1) {
    const q = QUIZ[OB.qi], a = OB.ans[OB.qi];
    const parts = q.q.split("\n\n");
    return head + `<h1>C skill check</h1><p class="lead">Question ${OB.qi + 1} of ${QUIZ.length}. No pressure: wrong answers just mean more practice in that area.</p>
    <div class="card"><b>${esc(parts[0])}</b>${parts[1] ? `<pre class="q">${esc(parts[1])}</pre>` : ""}
    ${q.o.map((o, j) => { let c = ""; if (a !== null) c = j === q.a ? "right" : (j === a ? "wrong" : ""); return `<button class="opt ${c}" data-act="ans" data-v="${j}" ${a !== null ? "disabled" : ""}>${esc(o)}</button>`; }).join("")}
    ${a !== null ? `<p class="small ${a === q.a ? "" : "mut"}">${a === q.a ? "Correct. " : "Not quite. "}${esc(q.ex)}</p>` : ""}
    </div>
    <div class="row"><button class="btn" data-act="qnext" ${a === null ? "disabled" : ""}>${OB.qi < QUIZ.length - 1 ? "Next question" : "Next: rate yourself"}</button>
    ${a === null ? `<button class="btn ghost" data-act="ans" data-v="-1">I don't know</button>` : ""}</div>`;
  }
  if (OB.step === 2) return head + `<h1>Rate yourself on the rest</h1><p class="lead">Be honest. "Comfortable" skips the basics in that area.</p>
    ${SELF_RATE.map(r => `<div><b>${esc(r.label)}</b> <span class="mut small">${esc(r.hint)}</span>
      <div class="rate">${RATE_LABELS.map((l, j) => `<button class="${OB.rate[r.k] === j ? "sel" : ""}" data-act="rate" data-k="${r.k}" data-v="${j}">${esc(l)}</button>`).join("")}</div></div>`).join("")}
    <div class="row"><button class="btn" data-act="next" ${SELF_RATE.every(r => OB.rate[r.k] != null) ? "" : "disabled"}>Next: your time</button></div>`;
  if (OB.step === 3) return head + `<h1>How much time do you have?</h1><p class="lead">The plan fits the most important topics into your time and drops nice-to-haves first.</p>
    <div class="grid3">
      <div><b>Weeks</b><select data-act="set" data-k="weeks">${[4,6,8,10,12].map(w => `<option ${OB.weeks === w ? "selected" : ""}>${w}</option>`).join("")}</select></div>
      <div><b>Hours a day</b><select data-act="set" data-k="hours">${[1,2,3,4].map(w => `<option ${OB.hours === w ? "selected" : ""}>${w}</option>`).join("")}</select></div>
      <div><b>Start date</b><input type="date" data-act="set" data-k="start" value="${OB.start}"></div>
    </div>
    <p class="mut small">Each week has 6 topic days and 1 review day.</p>
    <div class="row" style="margin-top:12px"><button class="btn acc" data-act="finish">Build my plan</button></div>`;
  return "";
};

function cResult(ans) {
  const by = {};
  QUIZ.forEach((q, j) => { by[q.topic] = by[q.topic] || [0, 0]; by[q.topic][1]++; if (ans[j] === q.a) by[q.topic][0]++; });
  return {score: QUIZ.reduce((s, q, j) => s + (ans[j] === q.a ? 1 : 0), 0), by};
}

VIEWS.results = () => {
  const p = S.profile;
  const tracks = roleTracks().filter(t => t !== "intv");
  const weak = Object.entries(p.c.by).filter(([, v]) => v[0] < v[1]).map(([k]) => k);
  const nMods = S.plan.filter(id => MOD[id]).length;
  const skipped = MODULES.filter(m => roleTracks().includes(m.tr) && isSkipped(m)).length;
  return `<h1>Your plan is ready</h1>
  <p class="lead">C skill check: <b>${p.c.score}/${QUIZ.length}</b>. ${weak.length ? "Focus areas in C: " + weak.join(", ") + "." : "No gaps in the C basics, nice."}</p>
  <div class="levels">${tracks.map(t => `<div class="card">${chip(t)}<div style="margin-top:6px"><b>${esc(levelName(t))}</b></div></div>`).join("")}</div>
  <div class="card acc" style="margin-top:16px"><b>${S.plan.length} days</b>, starting ${fmt(p.start)}: ${nMods} topics${skipped ? `, ${skipped} basics skipped because you know them` : ""}, plus weekly reviews. You can add skipped topics back from the roadmap.</div>
  <h2>Start with these</h2>
  ${[...new Set(S.plan.filter(id => MOD[id]).slice(0, 6).flatMap(id => MOD[id].learn.map(l => l[0])))].slice(0, 4).map(r => `<div class="card">${resLink(r, RES[r].by)}</div>`).join("")}
  <div class="row"><a class="btn acc" href="#/today">Go to today</a></div>`;
};

VIEWS.today = (arg) => {
  const total = S.plan.length;
  let ti = todayIdx();
  const viewing = arg != null ? parseInt(arg, 10) : null;
  if (ti < 0 && viewing == null) return `<h1>Your plan starts ${fmt(S.profile.start)}</h1><p class="lead">${diffDays(todayStr(), S.profile.start)} days to go. Peek at day 1 or browse the roadmap.</p><a class="btn" href="#/day/0">See day 1</a>`;
  if (ti >= total && viewing == null) return `<h1>Plan complete</h1><p class="lead">You finished all ${total} days. Add weeks in settings to keep going, or redo the mock interview.</p><a class="btn" href="#/settings">Extend plan</a>`;
  const i = viewing != null ? Math.max(0, Math.min(total - 1, viewing)) : ti;
  const isToday = i === ti;
  // stats
  const allKeys = S.plan.flatMap((_, j) => dayItems(j).map(it => ikey(j, it.k)));
  const doneN = allKeys.filter(k => S.done[k]).length;
  const pct = allKeys.length ? Math.round(100 * doneN / allKeys.length) : 0;
  // catch-up
  let catchup = "";
  if (isToday) {
    const rows = [];
    for (let j = 0; j < ti && j < total; j++) {
      dayItems(j).filter(it => !S.done[ikey(j, it.k)]).forEach(it => {
        const what = it.lc ? lcLink(it.lc) : it.learn ? "Learn: " + esc(RES[it.learn[0][0]] ? RES[it.learn[0][0]].t : "") : esc(it.lab + ": " + (it.txt || "").slice(0, 90) + ((it.txt || "").length > 90 ? "…" : ""));
        rows.push(`<label class="cu"><input type="checkbox" data-act="check" data-key="${esc(ikey(j, it.k))}"><div><div>${what}</div><div class="mut">${fmt(dayDate(j))} · ${esc(dayTitle(j))} · <a href="#/day/${j}">open day</a></div></div></label>`);
      });
    }
    if (rows.length) catchup = `<div class="card warn"><details ${rows.length <= 4 ? "open" : ""}><summary><b>Catch up: ${rows.length} unfinished item${rows.length > 1 ? "s" : ""} from earlier days</b></summary>${rows.join("")}</details></div>`;
  }
  const id = S.plan[i];
  const m = MOD[id];
  const items = dayItems(i);
  const [d, n] = dayProgress(i);
  return `
  <div class="row" style="justify-content:space-between"><div class="step">Day ${i + 1} of ${total} · ${fmt(dayDate(i))}${isToday ? " · today" : ""}</div>
  <div class="row" style="gap:6px">${i > 0 ? `<a class="btn ghost sm" href="#/day/${i - 1}">← Prev</a>` : ""}${!isToday && ti >= 0 && ti < total ? `<a class="btn ghost sm" href="#/today">Today</a>` : ""}${i < total - 1 ? `<a class="btn ghost sm" href="#/day/${i + 1}">Next →</a>` : ""}</div></div>
  ${isToday ? `<div class="stats"><div class="stat"><b>${pct}%</b><span>of plan done</span></div><div class="stat"><b>${streak()}</b><span>day streak</span></div><div class="stat"><b>${Math.max(0, total - ti - 1)}</b><span>days left</span></div></div>` : ""}
  ${catchup}
  <div class="card">
    <div class="row" style="justify-content:space-between"><h1 style="font-size:24px;margin:0">${esc(dayTitle(i))}</h1>${chip(dayTrack(i))}</div>
    ${m ? `<p class="mut" style="margin:6px 0 4px">${esc(m.why)}</p>` : ""}
    <div class="bar" style="margin:10px 0 6px"><i style="width:${n ? 100 * d / n : 0}%"></i></div>
    <p class="small mut" style="margin:0 0 6px">${d} of ${n} done</p>
    ${items.map(it => itemHTML(i, it)).join("")}
    <div class="row" style="margin-top:12px"><input type="text" id="newtask" placeholder="Add your own task for this day" style="flex:1"><button class="btn ghost" data-act="addcustom" data-day="${i}">Add</button></div>
  </div>
  ${m ? `<div class="card"><details><summary>Revision notes for this topic</summary><ul>${m.n.map(x => `<li>${esc(x)}</li>`).join("")}</ul></details></div>` : ""}
  <div class="card"><b>Your notes</b><textarea data-act="note" data-id="${esc(id)}" placeholder="What clicked, what didn't, questions to look up...">${esc(S.notes[id] || "")}</textarea></div>
  ${isToday ? `<div class="row"><button class="btn ghost sm" data-act="push">Need a break? Push the plan back a day</button></div>` : ""}`;
};
VIEWS.day = VIEWS.today;

function streak() {
  const days = new Set(Object.values(S.done).filter(v => typeof v === "string"));
  let s = 0, d = todayStr();
  if (!days.has(d)) d = addDays(d, -1);
  while (days.has(d)) { s++; d = addDays(d, -1); }
  return s;
}

VIEWS.plan = () => {
  const ti = todayIdx();
  let html = `<h1>Your plan</h1><p class="lead">${S.plan.length} days from ${fmt(S.profile.start)}. Reorder or remove days; tap a day to open it.</p>`;
  let wk = [];
  const flush = (n) => { html += `<div class="card"><h3>Week ${n}</h3>${wk.join("")}</div>`; wk = []; };
  let w = 1;
  S.plan.forEach((id, i) => {
    const [d, n] = dayProgress(i);
    const dot = d === n && n ? "full" : d ? "part" : "";
    const isRev = id.startsWith("review-");
    wk.push(`<div class="day ${i === ti ? "today" : ""}"><span class="dot ${dot}"></span><span class="d">${esc(parse(dayDate(i)).toLocaleDateString(undefined, {weekday: "short", month: "short", day: "numeric"}))}</span>
      <a class="t" href="#/day/${i}" style="color:inherit">${esc(dayTitle(i))} <span class="mut small">${d}/${n}</span></a>
      ${isRev ? "" : `<span class="tools"><button class="btn ghost sm" data-act="mv" data-i="${i}" data-d="-1" title="Move earlier">↑</button><button class="btn ghost sm" data-act="mv" data-i="${i}" data-d="1" title="Move later">↓</button><button class="btn ghost sm" data-act="rm" data-i="${i}" title="Remove">×</button></span>`}</div>`);
    if (isRev) flush(w++);
  });
  if (wk.length) flush(w);
  return html;
};

VIEWS.roadmap = () => {
  const has = !!S.profile;
  const inPlan = has ? new Set(S.plan) : new Set();
  const trackList = Object.keys(TRACKS);
  return `<h1>The embedded roadmap</h1>
  <p class="lead">What firmware interviews actually cover, by area. <span class="chip">L0</span> fundamentals, <span class="chip">L1</span> core, <span class="chip">L2</span> advanced.${has ? " Topics you skipped can be added back to your plan." : ""}</p>
  ${trackList.map(tr => {
    const mods = MODULES.filter(m => m.tr === tr);
    if (!mods.length) return "";
    const roleOnly = ["storage", "gpu", "linux"].includes(tr);
    return `<div class="card"><div class="row" style="justify-content:space-between">${chip(tr)}${roleOnly ? `<span class="mut small">for ${esc(Object.values(ROLES).find(r => r.extra.includes(tr)).name)} roles</span>` : ""}</div>
    ${mods.map(m => {
      let status = "";
      if (has) {
        const idx = S.plan.indexOf(m.id);
        if (idx >= 0) { const [d, n] = dayProgress(idx); status = d === n ? `<span class="chip" style="background:var(--accbg);color:var(--acc)">done</span>` : `<a class="chip" href="#/day/${idx}">day ${idx + 1}</a>`; }
        else status = `<button class="btn ghost sm" data-act="addmod" data-id="${m.id}">Add to plan</button>`;
      }
      return `<div class="mod"><div class="t"><b>${esc(m.t)}</b> <span class="lv">L${m.lv}</span><div class="mut small">${esc(m.why)}</div></div>${status}</div>`;
    }).join("")}</div>`;
  }).join("")}`;
};

VIEWS.resources = () => {
  const kinds = ["Book", "Course", "Video", "Docs", "Blog", "Practice"];
  const used = r => MODULES.filter(m => m.learn.some(l => l[0] === r)).map(m => m.t);
  return `<h1>Resources</h1><p class="lead">Everything the plan links to, in one place. Most are free.</p>
  ${kinds.map(k => {
    const list = Object.entries(RES).filter(([, r]) => r.kind === k);
    if (!list.length) return "";
    return `<h2>${k === "Docs" ? "Docs & standards" : k + "s"}</h2>${list.map(([id, r]) => {
      const u = used(id);
      return `<div class="card">${resLink(id, r.by)}${u.length ? `<p class="small mut" style="margin:6px 0 0">Used in: ${esc(u.slice(0, 5).join(", "))}${u.length > 5 ? ` +${u.length - 5} more` : ""}</p>` : ""}</div>`;
    }).join("")}`;
  }).join("")}`;
};

let coFilter = "All", coQuery = "";
VIEWS.companies = () => {
  const sectors = ["All", "Starred"].concat(COMPANIES.map(c => c.s));
  const q = coQuery.toLowerCase();
  const groups = COMPANIES.map(c => ({...c, list: c.list.filter(n => (!q || n.toLowerCase().includes(q)) && (coFilter === "All" || coFilter === c.s || (coFilter === "Starred" && S.stars[n])))})).filter(c => c.list.length);
  const jobs = n => `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent("firmware " + n)}`;
  const people = n => `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent("firmware engineer " + n)}`;
  return `<h1>Who hires firmware engineers</h1>
  <p class="lead">Embedded roles are spread far beyond big tech. Star the ones you're targeting. Links open LinkedIn searches for firmware jobs and for firmware engineers at each company.</p>
  <input type="text" id="coq" placeholder="Search companies" value="${esc(coQuery)}" style="margin-bottom:10px">
  <div class="filters">${sectors.map(s => `<button class="${coFilter === s ? "on" : ""}" data-act="cofilter" data-v="${esc(s)}">${esc(s)}</button>`).join("")}</div>
  ${groups.length ? groups.map(c => `<div class="card"><h3>${esc(c.s)}</h3><p class="mut small" style="margin:0 0 6px">${esc(c.note)}</p>
    ${c.list.map(n => `<div class="co"><div class="row" style="gap:10px"><button class="star ${S.stars[n] ? "on" : ""}" data-act="star" data-v="${esc(n)}" title="Star">★</button><b>${esc(n)}</b></div>
    <div class="row" style="gap:6px"><a class="btn ghost sm" href="${jobs(n)}" target="_blank" rel="noopener">Jobs</a><a class="btn ghost sm" href="${people(n)}" target="_blank" rel="noopener">Engineers</a></div></div>`).join("")}</div>`).join("") : `<p class="mut">No companies match.</p>`}
  <p class="small mut">Tip: on the Engineers search, add your school under "School" to find alumni first.</p>`;
};

VIEWS.network = () => `<h1>Reach out</h1>
  <p class="lead">Firmware teams are small, and a lot of hiring happens through people. A short, specific message to an engineer often works better than another cold application.</p>
  <div class="card"><h3>How to find people</h3><ul>${OUTREACH_TIPS.map(t => `<li>${esc(t)}</li>`).join("")}</ul>
  <a class="btn ghost sm" href="#/companies">Find engineers by company →</a></div>
  <h2>Message templates</h2>
  ${TEMPLATES.map((t, j) => `<div class="card"><div class="row" style="justify-content:space-between"><h3>${esc(t.t)}</h3><button class="btn ghost sm" data-act="copy" data-j="${j}">Copy</button></div><div class="tpl">${esc(t.body)}</div></div>`).join("")}
  <h2>Communities to learn from</h2>
  ${COMMUNITIES.map(c => `<div class="card"><a href="${esc(c.url)}" target="_blank" rel="noopener"><b>${esc(c.t)}</b></a><div class="mut small">${esc(c.d)}</div></div>`).join("")}`;

VIEWS.about = () => `<h1>Why Byte Club exists</h1>
  <div class="card"><p>Embedded and firmware roles usually get lumped in with software engineering. So people prep the generic way: hundreds of LeetCode problems and web-scale system design.</p>
  <p>Firmware interviews look different. Expect questions like: what does volatile do, compare UART, SPI and I2C, what happens from reset to main(), write a ring buffer an ISR can use, why would you avoid malloc, explain priority inversion. Plus a deep dive into something you built.</p>
  <p>Byte Club is a free plan for that path: a quick skill check, a daily plan with the best free resources, a roadmap of what to know, and a list of who hires.</p>
  <p class="mut small" style="margin-bottom:0">The first rule of Byte Club: you always talk about volatile. Everything is saved in your browser; there are no accounts.</p></div>
  ${S.profile ? "" : `<a class="btn acc" href="#/start">Take the skill check</a>`}`;

VIEWS.settings = () => {
  const p = S.profile;
  return `<h1>Settings</h1>
  <div class="card"><h3>Your plan</h3><p class="mut small">Role: ${esc(ROLES[p.role].name)} · C score ${p.c.score}/${QUIZ.length} · ${p.weeks} weeks · ${p.hours} h/day · starts ${fmt(p.start)}</p>
  <div class="grid3">
    <div><b>Weeks</b><select id="s-weeks">${[4,6,8,10,12,16].map(w => `<option ${p.weeks === w ? "selected" : ""}>${w}</option>`).join("")}</select></div>
    <div><b>Hours a day</b><select id="s-hours">${[1,2,3,4].map(w => `<option ${p.hours === w ? "selected" : ""}>${w}</option>`).join("")}</select></div>
    <div><b>Target</b><select id="s-role">${Object.entries(ROLES).map(([k, r]) => `<option value="${k}" ${p.role === k ? "selected" : ""}>${esc(r.name)}</option>`).join("")}</select></div>
  </div>
  <p class="small mut">Rebuilding keeps everything you've checked off. Manual reordering is reset.</p>
  <button class="btn" data-act="rebuild">Rebuild plan</button></div>
  <div class="card"><h3>Retake the skill check</h3><p class="mut small">Your progress stays; the plan adapts to your new level.</p><a class="btn ghost" href="#/start" data-act="retake">Retake</a></div>
  <div class="card"><h3>Backup</h3><p class="mut small">Progress lives in this browser. Export it to move to another device.</p>
  <div class="row"><button class="btn ghost" data-act="export">Export progress</button><label class="btn ghost">Import<input type="file" id="imp" accept="application/json" hidden></label></div></div>
  <div class="card"><h3>Start over</h3><button class="btn ghost" data-act="reset" style="color:var(--bad)">Delete all progress</button></div>`;
};

/* ---------- router ---------- */
const NAV = [["today","Today"],["plan","Plan"],["roadmap","Roadmap"],["resources","Resources"],["companies","Companies"],["network","Reach out"],["settings","Settings"]];
function route() {
  const h = location.hash.replace(/^#\/?/, "");
  let [view, arg] = h.split("/");
  if (!view) view = S.profile ? "today" : "welcome";
  const needsProfile = ["today","day","plan","settings","results"];
  if (!S.profile && needsProfile.includes(view)) view = "welcome";
  if (!VIEWS[view]) view = S.profile ? "today" : "welcome";
  const navItems = S.profile ? NAV : [["welcome","Home"],["roadmap","Roadmap"],["resources","Resources"],["companies","Companies"],["network","Reach out"]];
  const active = view === "day" ? "today" : view;
  $("#nav").innerHTML = navItems.map(([k, l]) => `<a href="#/${k}" class="${active === k ? "on" : ""}">${l}</a>`).join("");
  $("#app").innerHTML = VIEWS[view](arg);
  if (view !== route.last) window.scrollTo(0, 0);
  route.last = view;
}
window.addEventListener("hashchange", route);

/* ---------- events ---------- */
function rerender() { const y = window.scrollY; route(); window.scrollTo(0, y); }
document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const a = el.dataset.act;
  if (a === "check" || a === "note" || a === "set") return; // handled on change
  if (a === "role") { OB.role = el.dataset.v; rerender(); }
  else if (a === "next") { OB.step++; route(); }
  else if (a === "ans") { OB.ans[OB.qi] = parseInt(el.dataset.v, 10); rerender(); }
  else if (a === "qnext") { if (OB.qi < QUIZ.length - 1) OB.qi++; else OB.step++; route(); }
  else if (a === "rate") { OB.rate[el.dataset.k] = parseInt(el.dataset.v, 10); rerender(); }
  else if (a === "finish") {
    const keep = S.profile ? {done: S.done, notes: S.notes, custom: S.custom, stars: S.stars, added: S.added, removed: S.removed} : {};
    S = Object.assign(fresh(), keep);
    S.profile = {role: OB.role, weeks: OB.weeks, hours: OB.hours, start: OB.start, c: cResult(OB.ans), rate: Object.assign({}, OB.rate)};
    buildPlan(); save(); OB = null; location.hash = "#/results";
  }
  else if (a === "retake") { obInit(); }
  else if (a === "addcustom") {
    const inp = $("#newtask"); const t = inp.value.trim(); if (!t) return;
    const id = S.plan[parseInt(el.dataset.day, 10)];
    (S.custom[id] = S.custom[id] || []).push({id: Date.now().toString(36), t}); save(); rerender();
  }
  else if (a === "delcustom") {
    e.preventDefault();
    const id = S.plan[parseInt(el.dataset.day, 10)];
    S.custom[id] = (S.custom[id] || []).filter(c => c.id !== el.dataset.cid); save(); rerender();
  }
  else if (a === "push") { S.profile.start = addDays(S.profile.start, 1); save(); toast("Plan pushed back one day"); rerender(); }
  else if (a === "mv") {
    const i = parseInt(el.dataset.i, 10), d = parseInt(el.dataset.d, 10);
    let j = i + d;
    while (S.plan[j] && S.plan[j].startsWith("review-")) j += d;
    if (j < 0 || j >= S.plan.length) return;
    [S.plan[i], S.plan[j]] = [S.plan[j], S.plan[i]]; save(); rerender();
  }
  else if (a === "rm") {
    const id = S.plan[parseInt(el.dataset.i, 10)];
    S.plan.splice(parseInt(el.dataset.i, 10), 1);
    if (MOD[id]) { S.removed.push(id); S.added = S.added.filter(x => x !== id); }
    save(); toast("Removed. Add it back from the roadmap."); rerender();
  }
  else if (a === "addmod") {
    const id = el.dataset.id;
    S.added.push(id); S.removed = S.removed.filter(x => x !== id);
    const at = Math.max(0, Math.min(S.plan.length, todayIdx() + 1));
    S.plan.splice(at, 0, id); save(); toast("Added after today"); rerender();
  }
  else if (a === "cofilter") { coFilter = el.dataset.v; rerender(); }
  else if (a === "star") { const n = el.dataset.v; if (S.stars[n]) delete S.stars[n]; else S.stars[n] = 1; save(); rerender(); }
  else if (a === "copy") { const t = TEMPLATES[parseInt(el.dataset.j, 10)].body; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast("Copied"), () => toast("Select the text to copy")); }
  else if (a === "rebuild") {
    S.profile.weeks = parseInt($("#s-weeks").value, 10); S.profile.hours = parseInt($("#s-hours").value, 10); S.profile.role = $("#s-role").value;
    buildPlan(); save(); toast("Plan rebuilt"); rerender();
  }
  else if (a === "export") {
    const blob = new Blob([JSON.stringify(S, null, 2)], {type: "application/json"});
    const u = URL.createObjectURL(blob); const l = document.createElement("a"); l.href = u; l.download = "byteclub-progress.json"; l.click(); URL.revokeObjectURL(u);
  }
  else if (a === "reset") {
    if (!el.dataset.armed) { el.dataset.armed = "1"; el.textContent = "Click again to delete everything"; return; }
    S = fresh(); save(); location.hash = "#/welcome"; route();
  }
});

document.addEventListener("change", e => {
  const el = e.target;
  if (el.dataset.act === "check") {
    const k = el.dataset.key;
    if (el.checked) S.done[k] = todayStr(); else delete S.done[k];
    save(); rerender();
  } else if (el.dataset.act === "set") {
    const k = el.dataset.k; OB[k] = k === "start" ? el.value : parseInt(el.value, 10);
  } else if (el.id === "imp" && el.files[0]) {
    el.files[0].text().then(t => { const d = JSON.parse(t); if (d && d.v === 1) { S = d; save(); toast("Imported"); location.hash = "#/today"; route(); } else toast("Not a Byte Club backup"); }).catch(() => toast("Could not read file"));
  }
});
document.addEventListener("input", e => {
  const el = e.target;
  if (el.dataset.act === "note") { S.notes[el.dataset.id] = el.value; save(); }
  else if (el.id === "coq") { coQuery = el.value; const pos = el.selectionStart; route(); const n = $("#coq"); n.focus(); n.setSelectionRange(pos, pos); }
});
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "newtask") { const b = document.querySelector('[data-act="addcustom"]'); if (b) b.click(); } });

route();
})();
