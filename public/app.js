/* Bhaiya, kitne ka hai? v3 · single-page app, no framework, no build step.
   Design rules for this version (from the review):
   - One job per screen: a heading, at most one or two supporting things, and one button.
   - The bottom button is the only thing that moves you forward. Tapping an option only selects it.
   - Hear first, then see. Teach, then practise, then test. Never test anything that wasn't taught.
   - Plain copy, written the way a friend would say it. */
(() => {
  "use strict";
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";

  // ---------------- state ----------------
  const KEY = "bhaiya-v3";
  const fresh = () => ({
    sid: Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
    step: "welcome", i: 0,
    order: Math.random() < 0.5 ? "AB" : "BA",
    confPre: null, confPost: null,
    pre: {}, post: {}, recall: {},
    shopTries: 0, hints: 0, startedAt: null, completedAt: null,
  });
  let S = load();
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch { return fresh(); } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }
  const PRE = () => (S.order === "BA" ? FORM_B : FORM_A);
  const POST = () => (S.order === "BA" ? FORM_A : FORM_B);

  const $app = document.getElementById("app");
  const $bottom = document.getElementById("bottom");
  const $progress = document.getElementById("progress");
  const $stage = document.getElementById("stageLabel");
  const $toggle = document.getElementById("scriptToggle");

  // Roman letters first. The अ button adds Hindi script under each line, for learners who want to start reading signs.
  if (localStorage.getItem("bhaiya-deva") !== "on") { document.body.classList.add("no-deva"); $toggle.setAttribute("aria-pressed", "false"); }
  $toggle.onclick = () => {
    const off = document.body.classList.toggle("no-deva");
    $toggle.setAttribute("aria-pressed", String(!off));
    localStorage.setItem("bhaiya-deva", off ? "off" : "on");
    toast(off ? "Hiding the Hindi script" : "Showing the Hindi script too");
    log("toggle_script", { on: !off });
  };

  // ---------------- logging (anonymous) ----------------
  function log(event, data = {}) {
    const body = JSON.stringify({ sid: S.sid, event, data: { v: 3, ...data }, t: Date.now() });
    try {
      if (navigator.sendBeacon) navigator.sendBeacon("/api/log", new Blob([body], { type: "application/json" }));
      else fetch("/api/log", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true });
    } catch {}
  }

  // ---------------- helpers ----------------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const add = (html) => { const el = typeof html === "string" ? h(html) : html; $app.appendChild(el); return el; };
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function toast(msg) { const t = document.getElementById("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), 2200); }
  const ic = (n) => `<i data-lucide="${n}"></i>`;
  let iconQueued = false;
  // Only draw icons that haven't been drawn yet. (Redrawing existing ones replaced the speaker icon in a loop,
  // so a tap on the icon itself hit an element that had just been removed and nothing played.)
  new MutationObserver(() => { if (iconQueued || !document.querySelector("i[data-lucide]")) return; iconQueued = true; requestAnimationFrame(() => { iconQueued = false; if (window.lucide) lucide.createIcons(); }); }).observe(document.body, { childList: true, subtree: true });

  // The one button at the bottom. Optional ghost button on its left (e.g. "Skip").
  function setBottom(main, ghost) {
    $bottom.innerHTML = "";
    if (!main) return;
    const row = h(`<div class="bottom-inner"></div>`);
    if (ghost) { const g = h(`<button class="btn btn-ghost">${esc(ghost.label)}</button>`); g.onclick = ghost.onClick; row.appendChild(g); }
    const b = h(`<button class="btn btn-primary" id="nextBtn">${esc(main.label)}</button>`);
    b.disabled = !!main.disabled; b.onclick = main.onClick; row.appendChild(b);
    $bottom.appendChild(row);
    return b;
  }
  const enableNext = (on = true) => { const b = document.getElementById("nextBtn"); if (b) b.disabled = !on; };

  // ---------------- audio: Gemini TTS via /api/tts (pre-generated + cached), browser voice as fallback ----------------
  const audioCache = new Map();
  const player = new Audio();
  let onEnded = null;
  player.addEventListener("ended", () => { document.body.classList.remove("speaking"); const f = onEnded; onEnded = null; f && f(); });
  player.addEventListener("playing", () => document.body.classList.add("speaking"));
  ["pause", "error"].forEach((e) => player.addEventListener(e, () => document.body.classList.remove("speaking")));
  let unlocked = false;
  document.addEventListener("pointerdown", () => { // iOS needs one play inside a tap before later playback works
    if (unlocked) return; unlocked = true;
    player.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA="; player.play().catch(() => {});
  }, { once: true });

  function getAudio(line, slow) {
    const key = line.d + (slow ? "|slow" : "");
    if (audioCache.has(key)) return audioCache.get(key);
    const p = fetch(`/api/tts?t=${encodeURIComponent(line.d)}&s=${slow ? 1 : 0}&v=f`).then((r) => { if (!r.ok) throw new Error("tts"); return r.blob(); }).then((b) => URL.createObjectURL(b));
    audioCache.set(key, p); p.catch(() => audioCache.delete(key));
    return p;
  }
  const prefetch = (lines) => lines.forEach((l) => l && getAudio(l, false).catch(() => {}));

  async function speak(line, slow = false, done) {
    log("audio", { r: line.r, slow });
    onEnded = done || null;
    try {
      const url = await getAudio(line, slow);
      player.src = url; await player.play();
    } catch {
      if (!("speechSynthesis" in window)) { toast("Sound isn't working on this device"); done && done(); return; }
      const u = new SpeechSynthesisUtterance(line.d); u.lang = "hi-IN"; u.rate = slow ? 0.6 : 0.9;
      const v = speechSynthesis.getVoices().find((x) => (x.lang || "").toLowerCase().startsWith("hi")); if (v) u.voice = v;
      u.onend = () => { const f = onEnded; onEnded = null; f && f(); };
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    }
  }

  // One audio control: the whole card is the play button (icon included), plus a separate "Slower" button.
  function audioCard(line, { label = "Tap to listen", onFirstEnd } = {}) {
    const el = h(`<div class="audio-card">
      <button class="play-main" aria-label="Play">${ic("volume-2")}<span class="play-label">${esc(label)}</span></button>
      <button class="play-slow" aria-label="Play slower">${ic("snail")}<span>Slower</span></button>
    </div>`);
    const main = el.querySelector(".play-main"), slow = el.querySelector(".play-slow");
    let first = true;
    const finish = () => { el.classList.remove("on"); main.querySelector(".play-label").textContent = "Play again"; if (first) { first = false; onFirstEnd && onFirstEnd(); } };
    main.onclick = () => { el.classList.add("on"); speak(line, false, finish); };
    slow.onclick = () => { el.classList.add("on"); speak(line, true, finish); };
    return el;
  }

  // A Hindi line: Roman letters large, Hindi script (if switched on) below, meaning below that.
  function hindiLine(line, { meaning = true, play = true, big = false } = {}) {
    const el = h(`<div class="hline ${big ? "big" : ""}">
      <div class="hl-text"><div class="hl-r">${esc(line.r)}</div><div class="hl-d" lang="hi">${esc(line.d)}</div>${meaning ? `<div class="hl-en">${esc(line.en)}</div>` : ""}</div>
      ${play ? `<span class="mini-play" aria-hidden="true">${ic("volume-2")}</span>` : ""}
    </div>`);
    // The whole card plays, not just the small speaker icon.
    if (play) { el.classList.add("tappable"); el.setAttribute("role", "button"); el.setAttribute("tabindex", "0"); el.setAttribute("aria-label", "Play: " + line.r);
      el.onclick = () => speak(line); el.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); speak(line); } }; }
    return el;
  }

  // Options: tap selects, the bottom button confirms.
  function options(list, onPick, { notSure = false } = {}) {
    const wrap = h(`<div class="options" role="radiogroup"></div>`);
    const all = notSure ? [...list, "I'm not sure"] : list;
    all.forEach((txt, k) => {
      const b = h(`<button class="opt ${notSure && k === all.length - 1 ? "unsure" : ""}" role="radio" aria-checked="false"><span class="opt-dot"></span><span>${esc(txt)}</span></button>`);
      b.onclick = () => { [...wrap.children].forEach((c) => c.setAttribute("aria-checked", String(c === b))); onPick(txt); };
      wrap.appendChild(b);
    });
    return wrap;
  }

  // ---------------- speaking: browser speech recognition, typing as a fallback ----------------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function speakBox({ onReady = enableNext } = {}) {
    const wrap = h(`<div class="speak">
      ${SR ? `<button class="mic" aria-label="Tap and speak">${ic("mic")}</button><div class="mic-label">Tap the mic and say it</div><div class="or"><span>or type it</span></div>` : `<div class="note">The mic doesn't work in this browser, so just type your answer.</div>`}
      <input class="text-in" type="text" autocomplete="off" autocapitalize="sentences" placeholder="Type it here in English letters" />
      <div class="heard" hidden></div>
    </div>`);
    const input = wrap.querySelector(".text-in"), heard = wrap.querySelector(".heard"), mic = wrap.querySelector(".mic"), label = wrap.querySelector(".mic-label");
    let alts = [];
    input.addEventListener("input", () => { alts = []; heard.hidden = true; onReady(input.value.trim().length > 1); });
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { const b = document.getElementById("nextBtn"); if (b && !b.disabled) b.click(); } });
    const fail = (msg) => { heard.hidden = false; heard.className = "heard warn"; heard.textContent = msg; input.focus(); };
    if (mic) {
      let rec = null, got = false;
      mic.onclick = () => {
        if (rec) { rec.stop(); return; }
        try {
          rec = new SR(); rec.lang = "hi-IN"; rec.interimResults = false; rec.maxAlternatives = 3; got = false;
          mic.classList.add("listening"); label.textContent = "Listening… tap again when you're done";
          rec.onresult = (e) => {
            got = true; alts = Array.from(e.results[0]).map((a) => a.transcript);
            input.value = alts[0] || "";
            heard.hidden = false; heard.className = "heard"; heard.textContent = `We heard “${alts[0] || "…"}”. If that's not right, just fix it below.`;
            onReady(!!input.value.trim());
          };
          rec.onerror = (e) => {
            got = true;
            fail(e.error === "not-allowed" || e.error === "service-not-allowed" ? "Your mic is blocked here. No problem, just type your answer below." : "That didn't work. Try the mic again, or just type it below.");
          };
          rec.onend = () => { rec = null; mic.classList.remove("listening"); label.textContent = "Tap the mic and say it"; if (!got) fail("We didn't catch that. Try again, or just type it below."); };
          rec.start(); log("mic_start");
        } catch { rec = null; mic.classList.remove("listening"); fail("The mic doesn't work here, so just type your answer below."); }
      };
    }
    wrap.texts = () => { const typed = input.value.trim(); return alts.length && alts[0] === typed ? alts : [typed]; };
    wrap.how = () => (alts.length ? "voice" : "typed");
    wrap.input = input;
    return wrap;
  }

  // AI judges meaning (Gemini via /api/evaluate). If it's unavailable, a rule-based grader takes over.
  async function evaluate(expected, situation, texts) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 11000);
      const res = await fetch("/api/evaluate", { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ expected, situation, texts, lang: "en" }) });
      clearTimeout(t);
      const j = await res.json();
      if (!res.ok || typeof j.correct !== "boolean") throw new Error("eval");
      return { correct: j.correct, feedback: j.feedback, source: "ai" };
    } catch {
      const r = ruleGrade(expected, situation, texts);
      return { correct: r.correct, feedback: r.feedback, source: "rules" };
    }
  }
  const MOVE_SENTENCE = { ask_price: S1, bargain: S2, accept: S3 };

  // Feedback always ends with the taught sentence, never a new one.
  // A small reward for a right answer: a soft two-note chime and a tiny buzz on phones.
  let actx = null;
  function cheer() {
    try { navigator.vibrate && navigator.vibrate(25); } catch {}
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      [660, 880].forEach((f, k) => {
        const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + k * 0.11;
        o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.3);
      });
    } catch {}
  }
  // Points at the अ button once, the first time the learner sees a Hindi sentence written down.
  function scriptTip() {
    if (localStorage.getItem("bhaiya-tip")) return;
    localStorage.setItem("bhaiya-tip", "1");
    $toggle.classList.add("nudge");
    toast("Tip: tap अ at the top to also see it in Hindi script");
    setTimeout(() => $toggle.classList.remove("nudge"), 3500);
  }
  function feedbackCard(good, text, model) {
    if (good) cheer();
    const el = h(`<div class="feedback ${good ? "good" : "try"}" role="status">
      <div class="fb-head">${ic(good ? "check" : "rotate-ccw")}<b>${good ? "That's right!" : "Not quite"}</b></div>
      ${text ? `<p>${esc(text)}</p>` : ""}
    </div>`);
    if (model) { el.appendChild(h(`<div class="fb-label">${good ? "Hear it once more" : "Try saying it like this"}</div>`)); el.appendChild(hindiLine(model, { meaning: false })); }
    return el;
  }

  // ---------------- progress header ----------------
  const STAGES = ["Quick check", "Learn", "At the stall", "Final check"];
  function setProgress(stage, done, total) {
    if (stage < 0) { $progress.hidden = true; $stage.innerHTML = ""; return; }
    $progress.hidden = false;
    if (!$progress.children.length) STAGES.forEach(() => $progress.appendChild(h(`<div class="seg"><i></i></div>`)));
    [...$progress.children].forEach((seg, k) => { seg.firstChild.style.width = (k < stage ? 100 : k === stage ? Math.max(6, (done / total) * 100) : 0) + "%"; });
    $stage.innerHTML = `<span>${STAGES[stage]}</span><span>${total ? `${Math.min(done + 1, total)} of ${total}` : ""}</span>`;
  }

  // ---------------- router ----------------
  function go(step, i = 0) { S.step = step; S.i = i; save(); render(); window.scrollTo(0, 0); $app.focus({ preventScroll: true }); }
  function render() {
    $app.innerHTML = ""; setBottom(null);
    const qs = new URLSearchParams(location.search);
    if (qs.get("check") === "1") { history.replaceState(null, "", location.pathname); S.step = "recall"; S.i = 0; S.recall = {}; }
    if (!render.done) { render.done = true; if (S.startedAt && !S.completedAt && !["welcome", "resume"].includes(S.step)) { S.resumeTo = { step: S.step, i: S.i }; S.step = "resume"; } }
    const screens = { welcome, resume, mix, confPre, preIntro, pre: () => testItem("pre"), start, learn, shopIntro, shop, shopDone, postIntro, post: () => testItem("post"), confPost, results, recall: () => testItem("recall"), recallDone };
    (screens[S.step] || welcome)();
  }

  // ---------------- 1. Welcome: the situation and the promise ----------------
  function welcome() {
    setProgress(-1);
    const back = S.completedAt && Date.now() - S.completedAt > 6 * 3600 * 1000;
    add(`<div class="hero">
      <div class="stall" aria-hidden="true">${ic("shopping-basket")}</div>
      <h1>New to a Hindi-speaking city?</h1>
      <p class="lead">Let's get you buying vegetables in Hindi. It takes about 7 minutes.</p>
    </div>`);
    if (!back) {
      add(`<div class="preview-label">By the end, you'll be saying this. Tap to hear it.</div>`);
      add(hindiLine(S1));
    }
    if (back) {
      add(`<div class="card"><b>Welcome back!</b><p class="muted">Want to see if your Hindi stuck? It's just 3 quick questions.</p></div>`);
      setBottom({ label: "Let's check", onClick: () => { S.recall = {}; go("recall"); } }, { label: "Start over", onClick: begin });
    } else setBottom({ label: "Let's start", onClick: begin });
    function begin() { S = { ...fresh(), sid: S.sid, startedAt: Date.now() }; log("start", { order: S.order, lang: "English", ua: navigator.userAgent.slice(0, 80) }); go("preIntro"); }
    prefetch([PRE()[0].audio]);
  }

  // ---------------- confidence (asked before and after) ----------------
  function confidence(field, next) {
    add(`<h2>${field === "confPre" ? "How sure do you feel about asking a price in Hindi right now?" : "And how sure do you feel now?"}</h2>`);
    const labels = ["Not sure at all", "A little sure", "Somewhat sure", "Pretty sure", "Very sure"];
    add(options(labels, (txt) => { S[field] = labels.indexOf(txt) + 1; enableNext(true); }));
    setBottom({ label: "Continue", disabled: !S[field], onClick: next });
  }
  function confPre() { setProgress(-1); $stage.innerHTML = `<span>Quick check</span><span></span>`; confidence("confPre", () => go("pre")); }

  // Coming back half-way through: say where they were, let them pick up or restart.
  const STEP_NAMES = { preIntro: "the quick check", confPre: "the quick check", pre: "the quick check", start: "the quick check", learn: "learning the sentences", mix: "practising", shopIntro: "the stall", shop: "the stall", shopDone: "the stall", postIntro: "the final check", post: "the final check", confPost: "the final check" };
  function resume() {
    setProgress(-1);
    const to = S.resumeTo || { step: "welcome", i: 0 };
    add(`<div class="intro">
      <div class="intro-ic" aria-hidden="true">${ic("hand")}</div>
      <h2>Welcome back!</h2>
      <p class="lead">You were in the middle of ${STEP_NAMES[to.step] || "the lesson"}. Want to carry on from there?</p>
    </div>`);
    setBottom({ label: "Carry on", onClick: () => go(to.step, to.i) }, { label: "Start over", onClick: () => { S = { ...fresh(), sid: S.sid }; go("welcome"); } });
  }

  // ---------------- 2. Quick check intro: say it's a check, and that it's not graded ----------------
  function preIntro() {
    setProgress(-1);
    add(`<div class="intro">
      <div class="intro-ic" aria-hidden="true">${ic("clipboard-check")}</div>
      <h2>First, let's see what you already know</h2>
      <p class="lead">Just 6 quick questions, so we know where to begin. Getting them wrong is totally fine.</p>
      <p class="muted">Don't know one? Just tap “I'm not sure”.</p>
    </div>`);
    setBottom({ label: "Start", onClick: () => go("confPre") });
  }

  // ---------------- tests (quick check, final check, recall): no right/wrong shown ----------------
  const pending = {};
  function testItem(phase) {
    const set = phase === "pre" ? PRE() : phase === "post" ? POST() : RECALL;
    const item = set[S.i];
    if (!item) return go(phase === "pre" ? "start" : phase === "post" ? "confPost" : "recallDone");
    setProgress(phase === "pre" ? 0 : phase === "post" ? 3 : -1, S.i, set.length);
    if (phase === "recall") $stage.innerHTML = `<span>1-minute check</span><span>${S.i + 1} of ${set.length}</span>`;
    const store = S[phase];
    const next = () => { save(); go(phase, S.i + 1); };
    const t0 = Date.now();
    const logAns = (correct, unsure) => log("answer", { phase, item: item.id, skill: item.skill, correct: !!correct, unsure: !!unsure, ms: Date.now() - t0 });
    let picked = null;

    if (item.type === "listen") {
      add(`<h2>Listen to this</h2>`);
      add(audioCard(item.audio));
      add(`<p class="q">${esc(item.prompt)}</p>`);
      add(options(shuffle(item.options), (t) => { picked = t; enableNext(true); }, { notSure: true }));
    } else if (item.type === "choose") {
      add(`<h2>${esc(item.prompt)}</h2>`);
      add(options(shuffle(item.options), (t) => { picked = t; enableNext(true); }, { notSure: true }));
    } else {
      add(`<h2>Now say it in Hindi</h2>`);
      add(`<p class="q">${esc(item.prompt)}</p>`);
      const box = add(speakBox());
      setBottom({ label: "Next", disabled: true, onClick: () => {
        const texts = box.texts();
        store[item.id] = { skill: item.skill, texts, how: box.how() };
        const ms = Date.now() - t0;
        pending[phase + item.id] = evaluate(item.move, item.situation, texts).then((r) => { store[item.id].correct = r.correct; store[item.id].source = r.source; save(); log("answer", { phase, item: item.id, skill: item.skill, correct: r.correct, unsure: false, ms, how: box.how(), src: r.source }); });
        next();
      } }, { label: "I'm not sure", onClick: () => { store[item.id] = { skill: item.skill, correct: false, skipped: true }; logAns(false, true); next(); } });
      return;
    }
    setBottom({ label: "Next", disabled: true, onClick: () => {
      store[item.id] = { skill: item.skill, correct: picked === item.answer, skipped: picked === "I'm not sure" };
      logAns(picked === item.answer, picked === "I'm not sure");
      next();
    } });
    const nxt = set[S.i + 1]; if (nxt && nxt.audio) prefetch([nxt.audio]);
  }

  // Waits for any speaking answers still being graded, then scores by skill.
  async function scoreOf(phase) {
    await Promise.all(Object.keys(pending).filter((k) => k.startsWith(phase)).map((k) => pending[k].catch(() => {})));
    const set = phase === "pre" ? PRE() : phase === "post" ? POST() : RECALL;
    const by = { listen: [0, 0], read: [0, 0], speak: [0, 0] };
    set.forEach((q) => {
      const a = S[phase][q.id] || {};
      if (a.correct === undefined && a.texts) a.correct = ruleGrade(q.move, q.situation, a.texts).correct; // e.g. page reloaded mid-grading
      by[q.skill][1]++; if (a.correct) by[q.skill][0]++;
    });
    const total = Object.values(by).reduce((s, [c]) => s + c, 0);
    return { by, total, of: set.length };
  }
  const frac = (sc) => ({ total: sc.total / sc.of, ...Object.fromEntries(Object.entries(sc.by).map(([k, [c, n]]) => [k, c / n])) });
  const SKILL_NAMES = { listen: "Listening", read: "Reading", speak: "Speaking" };

  // ---------------- 3. Starting point: one line, details on tap ----------------
  async function start() {
    setProgress(0, 6, 6);
    add(`<div class="loading-line"><span class="spinner"></span> Checking your answers…</div>`);
    const sc = await scoreOf("pre");
    S.preScore = sc; save();
    log("pre_done", { by: sc.by, total: sc.total });
    $app.innerHTML = "";
    const line = sc.total <= 1 ? "You're starting from zero. Perfect, this was made for you." : sc.total <= 4 ? "You know a bit already. Nice!" : "You already know quite a lot! This will be quick.";
    add(`<div class="intro">
      ${sc.total ? `<div class="score-big">${sc.total}<span> of ${sc.of}</span></div>` : `<div class="intro-ic" aria-hidden="true">${ic("sprout")}</div>`}
      <h2>${line}</h2>
      <p class="lead">Next, you'll learn 3 sentences. With just these, you can buy vegetables at any stall.</p>
    </div>`);
    add(detailsBlock("See how you did", sc.by));
    setBottom({ label: "Start learning", onClick: () => go("learn") });
    prefetch(SENTENCES);
  }
  function detailsBlock(title, by, before) {
    const head = before ? `<div class="skill-row head"><span></span><span>At the start</span><span>Now</span></div>` : "";
    const rows = head + Object.keys(by).map((k) => before
      ? `<div class="skill-row"><span>${SKILL_NAMES[k]}</span><span>${before[k][0]} of ${before[k][1]}</span><b>${by[k][0]} of ${by[k][1]}</b></div>`
      : `<div class="skill-row"><span>${SKILL_NAMES[k]}</span><b>${by[k][0]} of ${by[k][1]} right</b></div>`).join("");
    return h(`<details class="more"><summary>${esc(title)} ${ic("chevron-down")}</summary><div class="more-body">${rows}</div></details>`);
  }

  // ---------------- 4. Learn: for each sentence, hear → understand → build → say ----------------
  // Light adaptation: if the learner couldn't say anything in the quick check, the sentence stays visible
  // while they practise saying it. If they could, they say it from memory (with a "Show me" hint).
  const LEARN_STEPS = ["meet", "build", "say"];
  function learn() {
    const s = SENTENCES[Math.floor(S.i / 3)];
    if (!s) return go("mix");
    const kind = LEARN_STEPS[S.i % 3];
    if (kind === "build" && S.preScore && S.preScore.total >= 5) return go("learn", S.i + 1); // already knows it: skip straight to saying it
    const n = SENTENCES.indexOf(s) + 1;
    setProgress(1, S.i, 9);
    $stage.innerHTML = `<span>Learn</span><span>Sentence ${n} of 3</span>`;
    log("lesson_view", { s: s.key, kind });
    const next = () => go("learn", S.i + 1);

    if (kind === "meet") {
      add(`<h2>${n === 1 ? "How to ask the price" : n === 2 ? "How to ask for a discount" : "How to say yes and buy"}</h2>`);
      const hintLine = add(`<p class="muted">Tap and listen first. You'll see the words after.</p>`);
      const reveal = h(`<div class="reveal" hidden></div>`);
      const showWords = () => { reveal.hidden = false; reveal.classList.add("in"); hintLine.remove(); enableNext(true); scriptTip(); };
      add(audioCard(s, { onFirstEnd: showWords }));
      reveal.appendChild(hindiLine(s, { big: true, play: false }));
      reveal.appendChild(h(`<div class="words">${s.words.map(([w, m]) => `<div class="word"><b>${esc(w)}</b><span>${esc(m)}</span></div>`).join("")}</div>`));
      reveal.appendChild(h(`<p class="when">${ic("lightbulb")}<span>${esc(s.when)}</span></p>`));
      add(reveal);
      setBottom({ label: "Continue", disabled: true, onClick: next });
      // If sound can't play on this device, don't trap the learner.
      const skip = add(`<button class="link-btn subtle">No sound? Show me the words</button>`);
      reveal.addEventListener("animationstart", () => skip.remove(), { once: true });
      skip.onclick = () => { showWords(); skip.remove(); };
      return;
    }

    if (kind === "build") {
      add(`<h2>Now build the sentence</h2>`);
      add(`<p class="muted">It means: “${esc(s.en)}”</p>`);
      if (s.careful) add(`<p class="careful">${esc(s.careful)}</p>`);
      const line = add(`<div class="build-line" aria-live="polite"><span class="ph">Tap the words in the right order</span></div>`);
      const bank = add(`<div class="bank"></div>`);
      let built = [];
      const draw = () => {
        line.innerHTML = built.length ? "" : `<span class="ph">Tap the words in the right order</span>`;
        built.forEach((w, k) => { const t = h(`<button class="tile in">${esc(w)}</button>`); t.onclick = () => { built.splice(k, 1); draw(); }; line.appendChild(t); });
        [...bank.children].forEach((t) => { t.disabled = built.filter((x) => x === t.dataset.w).length >= Number(t.dataset.n); });
        enableNext(built.length === s.tiles.length);
      };
      const counts = {}; [...s.tiles, ...s.decoys].forEach((w) => (counts[w] = (counts[w] || 0) + 1));
      shuffle(Object.keys(counts)).forEach((w) => { const t = h(`<button class="tile" data-w="${esc(w)}" data-n="${counts[w]}">${esc(w)}</button>`); t.onclick = () => { built.push(w); draw(); }; bank.appendChild(t); });
      setBottom({ label: "Check", disabled: true, onClick: () => {
        const ok = built.join(" ") === s.tiles.join(" ");
        log("lesson_check", { s: s.key, kind, ok });
        [...bank.children].forEach((t) => (t.disabled = true)); line.querySelectorAll("button").forEach((t) => (t.disabled = true));
        add(feedbackCard(ok, ok ? "" : (s.careful && built.some((w) => s.decoys.includes(w)) ? "Remember, “kaisa” and “kya” don't ask the price." : "Close! The words just go in a different order."), ok ? null : s));
        if (ok) speak(s);
        setBottom({ label: "Continue", onClick: next });
      } });
      return;
    }

    // say
    const showText = !S.preScore || S.preScore.by.speak[0] === 0;
    add(`<h2>Now say it out loud</h2>`);
    add(`<p class="q">${esc(s.sayPrompt)}</p>`);
    const model = h(`<div></div>`); model.appendChild(hindiLine(s, { meaning: false }));
    if (showText) add(model);
    else { const b = add(`<button class="link-btn">${ic("eye")} Show me the sentence</button>`); b.onclick = () => { b.replaceWith(model); S.hints++; save(); log("hint", { s: s.key }); }; }
    const box = add(speakBox());
    setBottom({ label: "Check", disabled: true, onClick: async () => {
      const btn = document.getElementById("nextBtn"); btn.disabled = true; btn.innerHTML = `<span class="spinner"></span> Checking…`;
      const r = await evaluate(s.move, "A male vegetable seller at a street stall. " + s.when, box.texts());
      log("lesson_check", { s: s.key, kind, ok: r.correct, how: box.how(), src: r.source });
      $app.querySelectorAll(".feedback").forEach((x) => x.remove());
      add(feedbackCard(r.correct, r.feedback, s));
      if (r.correct) setBottom({ label: "Continue", onClick: next });
      else setBottom({ label: "Try again", onClick: () => go("learn", S.i) }, { label: "Skip", onClick: next });
    } });
  }

  // ---------------- 4b. Mix it up: practise hearing and choosing, all three sentences mixed, with feedback ----------------
  function mix() {
    const q = MIX[S.i];
    if (!q) return go("shopIntro");
    setProgress(1, 9, 9);
    $stage.innerHTML = `<span>Mix it up</span><span>${S.i + 1} of ${MIX.length}</span>`;
    if (S.i === 0) add(`<p class="kicker">All 3 sentences, mixed up. Can you tell them apart?</p>`);
    let picked = null;
    if (q.type === "listen") { add(`<h2>Listen to this</h2>`); add(audioCard(q.audio)); add(`<p class="q">${esc(q.prompt)}</p>`); }
    else add(`<h2>${esc(q.prompt)}</h2>`);
    const opts = add(options(shuffle(q.options), (t) => { picked = t; enableNext(true); }));
    setBottom({ label: "Check", disabled: true, onClick: () => {
      const ok = picked === q.answer;
      log("lesson_check", { mix: q.id, ok });
      [...opts.children].forEach((c) => { c.disabled = true; if (c.textContent.trim() === q.answer) c.classList.add("right"); else if (c.getAttribute("aria-checked") === "true") c.classList.add("wrong"); });
      add(feedbackCard(ok, q.why, q.audio || null));
      setBottom({ label: "Continue", onClick: () => go("mix", S.i + 1) });
    } });
    if (MIX[S.i + 1] && MIX[S.i + 1].audio) prefetch([MIX[S.i + 1].audio]);
  }

  // ---------------- 5. At the stall: a short role-play using only the 3 sentences ----------------
  function shopIntro() {
    setProgress(2, 0, 3); $stage.innerHTML = `<span>At the stall</span><span></span>`;
    add(`<div class="intro">
      <div class="intro-ic saffron" aria-hidden="true">${ic("store")}</div>
      <h2>Time to try it for real</h2>
      <p class="lead">Ramesh bhaiya sells vegetables near your PG. Let's buy some tomatoes from him using your 3 sentences.</p>
      <p class="muted">He'll reply in Hindi, but we'll tell you what he means.</p>
    </div>`);
    setBottom({ label: "Let's go", onClick: () => { S.shopTries = 0; go("shop"); } });
    prefetch(SHOP.turns.map((t) => t.reply));
  }
  function shop() {
    const turn = SHOP.turns[S.i];
    if (!turn) return go("shopDone");
    setProgress(2, S.i, 3);
    const prev = SHOP.turns[S.i - 1];
    if (prev) add(sellerBubble(prev.reply));
    add(`<h2>${esc(turn.task)}</h2>`);
    const hintSlot = add(`<div></div>`);
    const showHint = () => { hintSlot.innerHTML = ""; hintSlot.appendChild(hindiLine(turn.hint, { meaning: false })); };
    if (S.shopTries >= 2) showHint();
    else { const b = h(`<button class="link-btn">${ic("eye")} Stuck? Show me the sentence</button>`); b.onclick = () => { showHint(); S.hints++; save(); log("hint", { shop: S.i }); }; hintSlot.appendChild(b); }
    const box = add(speakBox());
    setBottom({ label: "Check", disabled: true, onClick: async () => {
      const btn = document.getElementById("nextBtn"); btn.disabled = true; btn.innerHTML = `<span class="spinner"></span> Checking…`;
      const r = await evaluate(turn.move, `Role-play at a tomato stall with Ramesh, a male seller. Task: ${turn.task}`, box.texts());
      log("practice", { step: "shop" + (S.i + 1), correct: r.correct, tries: S.shopTries, how: box.how(), src: r.source });
      $app.querySelectorAll(".feedback").forEach((x) => x.remove());
      if (r.correct) {
        S.shopTries = 0; save();
        $app.innerHTML = ""; setBottom(null);
        add(`<div class="you-said">${ic("check")}<span>${esc(box.texts()[0])}</span></div>`);
        add(sellerBubble(turn.reply, true));
        setBottom({ label: S.i === SHOP.turns.length - 1 ? "Finish" : "Continue", onClick: () => go("shop", S.i + 1) });
      } else {
        S.shopTries++; save();
        add(feedbackCard(false, r.feedback, turn.hint));
        setBottom({ label: "Try again", onClick: () => go("shop", S.i) });
      }
    } });
  }
  function sellerBubble(reply, autoplay) {
    const el = h(`<div class="seller">
      <div class="seller-av" aria-hidden="true">${ic("user-round")}</div>
      <div class="seller-say"><div class="seller-name">Ramesh bhaiya</div><div class="seller-r">${esc(reply.r)}</div><div class="hl-d" lang="hi">${esc(reply.d)}</div><div class="seller-en">He means: <b>${esc(reply.en)}</b></div></div>
      <span class="mini-play" aria-hidden="true">${ic("volume-2")}</span>
    </div>`);
    el.classList.add("tappable"); el.setAttribute("role", "button"); el.setAttribute("tabindex", "0"); el.setAttribute("aria-label", "Play what Ramesh bhaiya said");
    el.onclick = () => speak(reply);
    if (autoplay) speak(reply);
    return el;
  }

  // The memorable moment: you just did it, in Hindi, and saved money.
  function shopDone() {
    setProgress(2, 3, 3);
    add(`<div class="win">
      <div class="burst" aria-hidden="true">${"<i></i>".repeat(12)}</div>
      <div class="price-drop"><s>₹40</s><span>₹30</span></div>
      <h1>You just bought tomatoes in Hindi, and got ₹10 off!</h1>
      <p class="lead">That's really all it takes at any vegetable stall.</p>
    </div>`);
    setBottom({ label: "Continue", onClick: () => go(S.completedAt ? "results" : "postIntro") });
  }

  // ---------------- 6. Final check ----------------
  function postIntro() {
    setProgress(3, 0, 6); $stage.innerHTML = `<span>Final check</span><span></span>`;
    add(`<div class="intro">
      <div class="intro-ic" aria-hidden="true">${ic("flag")}</div>
      <h2>One last check</h2>
      <p class="lead">Same kind of questions as the start, just new situations. Let's see how much you've picked up.</p>
    </div>`);
    setBottom({ label: "Start", onClick: () => go("post") });
    prefetch(POST().filter((q) => q.audio).map((q) => q.audio));
  }
  function confPost() { setProgress(3, 6, 6); confidence("confPost", () => go("results")); }

  // ---------------- 7. Results: one headline, details on tap ----------------
  async function results() {
    setProgress(-1);
    add(`<div class="loading-line"><span class="spinner"></span> Checking your answers…</div>`);
    const pre = S.preScore || (await scoreOf("pre"));
    const post = await scoreOf("post");
    $app.innerHTML = "";
    if (!S.completedAt) { S.completedAt = Date.now(); save(); log("complete", { order: S.order, lang: "English", tl: "en", pre: frac(pre), post: frac(post), confPre: S.confPre, confPost: S.confPost, hints: S.hints, mins: Math.round((Date.now() - S.startedAt) / 60000) }); }
    const up = post.total - pre.total;
    const head = post.total >= 5 ? "You can shop in Hindi now!" : up > 0 ? "You're getting there!" : "Let's go over it one more time.";
    add(`<h1 class="res-head">${head}</h1>`);
    add(`<div class="compare">
      <div class="cmp-row"><span class="cmp-label">At the start</span><div class="cmp-bar before"><i style="width:${(pre.total / pre.of) * 100}%"></i></div><b>${pre.total} of ${pre.of}</b></div>
      <div class="cmp-row"><span class="cmp-label">Now</span><div class="cmp-bar now"><i style="width:${(post.total / post.of) * 100}%"></i></div><b>${post.total} of ${post.of}</b></div>
    </div>`);
    add(detailsBlock("See each skill", post.by, pre.by));
    const kit = add(`<div class="card kit"><div class="kit-title">Your 3 sentences</div></div>`);
    SENTENCES.forEach((s) => kit.appendChild(hindiLine(s)));
    add(`<p class="muted center">Come back tomorrow for a quick 1-minute check, to see if it stuck.</p>`);
    if (post.total < 4) setBottom({ label: "Go over the 3 sentences again", onClick: () => go("learn", 0) });
    else setBottom({ label: "Go to the stall again", onClick: () => { S.shopTries = 0; go("shop", 0); } });
  }

  function recallDone() {
    setProgress(-1);
    add(`<div class="loading-line"><span class="spinner"></span> Checking…</div>`);
    scoreOf("recall").then((sc) => {
      $app.innerHTML = "";
      log("recall", { score: frac(sc), hoursSince: S.completedAt ? Math.round((Date.now() - S.completedAt) / 3600000) : null });
      add(`<div class="intro"><div class="score-big">${sc.total}<span> of ${sc.of}</span></div><h2>${sc.total === sc.of ? "You still remember it all. Nice!" : "Almost there! Have a quick look at your sentences."}</h2></div>`);
      const kit = add(`<div class="card kit"><div class="kit-title">Your 3 sentences</div></div>`);
      SENTENCES.forEach((s) => kit.appendChild(hindiLine(s)));
      setBottom({ label: "Go to the stall", onClick: () => { S.shopTries = 0; go("shop", 0); } });
    });
  }

  render();
})();
