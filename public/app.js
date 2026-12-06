/* Bhaiya, kitne ka hai? · single-page app, no framework, no build step. */
(() => {
  "use strict";

  // ---------------- state ----------------
  const KEY = "bhaiya-v1";
  const fresh = () => ({
    sid: Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
    step: "welcome", i: 0,
    lang: null, confPre: null, confPost: null,
    order: Math.random() < 0.5 ? "AB" : "BA", // which parallel form is the quick check vs the final check
    tl: "en", // explanation language
    pre: {}, post: {}, recall: {},
    lesson: {}, practice: { step: 0, log: [], tries: 0, done: false },
    startedAt: null, completedAt: null, hints: 0, plays: 0,
  });
  let S = load();
  if (!S.order) S.order = Math.random() < 0.5 ? "AB" : "BA";
  const PRE = () => (S.order === "BA" ? FORM_B : FORM_A);
  const POST = () => (S.order === "BA" ? FORM_A : FORM_B);
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch { return fresh(); } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }

  // ---------------- mother-tongue explanations ----------------
  // Hindi stays Hindi. Only the English explanations around it are shown in the learner's language.
  const TL_NAMES = { en: "English", ta: "Tamil", te: "Telugu", kn: "Kannada", ml: "Malayalam", bn: "Bengali" };
  const LANG_TO_TL = { Tamil: "ta", Telugu: "te", Kannada: "kn", Malayalam: "ml", Bengali: "bn" };
  let TR = {};
  const loadTR = () => { try { TR = S.tl && S.tl !== "en" ? JSON.parse(localStorage.getItem("bhaiya-tr-" + S.tl) || "{}") : {}; } catch { TR = {}; } };
  const T = (str) => (str && TR[str]) || str;
  loadTR();
  async function prepareTranslations(tl, onProgress) {
    if (tl === "en") return true;
    const key = "bhaiya-tr-" + tl;
    let have = {}; try { have = JSON.parse(localStorage.getItem(key) || "{}"); } catch {}
    const todo = allTranslatable().filter((x) => !have[x]);
    for (let i = 0; i < todo.length; i += 30) {
      onProgress && onProgress(Math.round((i / todo.length) * 100));
      try {
        const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 12000);
        const res = await fetch("/api/translate", { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ lang: tl, strings: todo.slice(i, i + 30) }) });
        clearTimeout(tm);
        const j = await res.json(); Object.assign(have, j.map || {});
      } catch {}
    }
    try { localStorage.setItem(key, JSON.stringify(have)); } catch {}
    return Object.keys(have).length >= allTranslatable().length * 0.9;
  }

  const $app = document.getElementById("app");
  const $bottom = document.getElementById("bottom");
  const $progress = document.getElementById("progress");
  const $stage = document.getElementById("stageLabel");
  const $back = document.getElementById("backBtn");
  const $toggle = document.getElementById("scriptToggle");

  // Devanagari on by default: Roman is primary, script is shown smaller for exposure.
  if (localStorage.getItem("bhaiya-deva") === "off") { document.body.classList.add("no-deva"); $toggle.setAttribute("aria-pressed", "false"); }
  $toggle.onclick = () => {
    const off = document.body.classList.toggle("no-deva");
    $toggle.setAttribute("aria-pressed", String(!off));
    localStorage.setItem("bhaiya-deva", off ? "off" : "on");
    toast(off ? "Hindi script hidden" : "Hindi script shown");
    log("toggle_script", { on: !off });
  };

  // ---------------- logging (anonymous, for measuring learning) ----------------
  function log(event, data = {}) {
    const body = JSON.stringify({ sid: S.sid, event, data, t: Date.now() });
    try {
      if (navigator.sendBeacon) navigator.sendBeacon("/api/log", new Blob([body], { type: "application/json" }));
      else fetch("/api/log", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true });
    } catch {}
  }

  // ---------------- helpers ----------------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const h = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function toast(msg) { const t = document.getElementById("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), 1800); }
  const ic = (n) => `<i data-lucide="${n}"></i>`;
  const WAVE = `<span class="wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>`;
  // Lucide line icons replace emoji; re-render icons whenever the screen changes.
  let iconQueued = false;
  new MutationObserver(() => { if (iconQueued) return; iconQueued = true; requestAnimationFrame(() => { iconQueued = false; if (window.lucide) lucide.createIcons(); }); }).observe(document.body, { childList: true, subtree: true });
  const ICON_PLAY_OLD = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a4.5 4.5 0 010 7M18.5 6a8 8 0 010 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
  const ICON_MIC_OLD = `<svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

  // Meera didi: one friendly tutor voice that speaks in easy Hinglish, like the learner's real-life helper.
  const tutor = (html) => h(`<div class="tutor"><div class="orb" aria-hidden="true"><i></i></div><div class="say"><div class="name">Meera, your tutor</div>${T(html)}</div></div>`);

  function setBottom(buttons) {
    $bottom.innerHTML = "";
    if (!buttons || !buttons.length) return;
    const row = h(`<div class="bottom-inner"></div>`);
    buttons.forEach((b) => {
      const el = h(`<button class="btn ${b.ghost ? "btn-ghost" : "btn-primary"}">${esc(b.label)}</button>`);
      el.disabled = !!b.disabled; el.onclick = b.onClick; if (b.id) el.id = b.id;
      row.appendChild(el);
    });
    $bottom.appendChild(row);
  }
  const enableNext = (on = true) => { const b = document.getElementById("nextBtn"); if (b) b.disabled = !on; };

  // ---------------- audio: Gemini TTS via /api/tts (cached), browser voice as fallback ----------------
  const audioCache = new Map();
  const player = new Audio();
  // The orb and waveforms react while Meera is speaking.
  const speaking = (on) => document.body.classList.toggle("speaking", on);
  player.addEventListener("playing", () => speaking(true));
  ["ended", "pause", "error"].forEach((e) => player.addEventListener(e, () => { speaking(false); document.querySelectorAll(".big-play.active").forEach((b) => b.classList.remove("active")); }));
  let unlocked = false;
  function unlockAudio() { // iOS needs one user-gesture play before async playback works
    if (unlocked) return; unlocked = true;
    player.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
    player.play().catch(() => {});
  }
  document.addEventListener("pointerdown", unlockAudio, { once: true });

  async function getAudio(text, slow, voice) {
    const key = text + (slow ? "|slow" : "") + "|" + (voice || "f");
    if (audioCache.has(key)) return audioCache.get(key);
    const p = (async () => {
      const res = await fetch(`/api/tts?t=${encodeURIComponent(text)}&s=${slow ? 1 : 0}&v=${voice || "f"}`);
      if (!res.ok) throw new Error("tts " + res.status);
      return URL.createObjectURL(await res.blob());
    })();
    audioCache.set(key, p);
    p.catch(() => audioCache.delete(key));
    return p;
  }
  function prefetch(lines) { lines.forEach((l) => getAudio(l.d, false, l.v).catch(() => {})); }

  async function speak(line, slow = false, btn = null) {
    S.plays++; log("audio", { r: line.r, slow });
    btn && btn.classList.add("loading");
    document.querySelectorAll(".big-play.active").forEach((b) => b.classList.remove("active"));
    if (btn && btn.classList.contains("big-play")) btn.classList.add("active");
    try {
      const url = await getAudio(line.d, slow, line.v);
      player.src = url; player.playbackRate = 1;
      await player.play();
    } catch {
      browserSpeak(line.d, slow);
    } finally { btn && btn.classList.remove("loading"); }
  }
  function browserSpeak(text, slow) {
    if (!("speechSynthesis" in window)) { toast("Audio unavailable on this device"); return; }
    const u = new SpeechSynthesisUtterance(text); u.lang = "hi-IN"; u.rate = slow ? 0.6 : 0.9;
    const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.toLowerCase().startsWith("hi"));
    if (v) u.voice = v;
    u.onstart = () => speaking(true); u.onend = () => speaking(false);
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }

  // A Hindi line: Roman first (the learner can't read Devanagari yet), Devanagari smaller, meaning below.
  function hindiBlock(line, { small = false, en = true, slowBtn = true } = {}) {
    const el = h(`<div class="hi ${small ? "sm" : ""}">
      <div class="hi-text"><div class="hi-r">${esc(line.r)}</div><div class="hi-d" lang="hi">${esc(line.d)}</div>${en && line.en ? `<div class="hi-en">${esc(T(line.en))}</div>` : ""}</div>
      <div class="audio-btns"><button class="play" aria-label="Play audio">${ic("volume-2")}</button>${slowBtn ? `<button class="play slow" aria-label="Play slowly">${ic("snail")} slow</button>` : ""}</div>
    </div>`);
    const [p, s] = el.querySelectorAll(".play");
    p.onclick = () => speak(line, false, p);
    if (s) s.onclick = () => speak(line, true, s);
    return el;
  }

  // ---------------- speech input (browser) + answer evaluation (Gemini, with rule fallback) ----------------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  // produceWidget: mic (if supported) + type box. Calls onSubmit(texts[]) with all recogniser alternatives.
  function produceWidget({ onSubmit, onReady = enableNext, placeholder = "Type it in English letters, e.g. Bhaiya…" }) {
    const wrap = h(`<div class="produce">
      ${SR ? `<button class="mic" aria-label="Tap and speak">${ic("mic")}</button><div class="mic-label">Tap and speak in Hindi</div><div class="or">or type it</div>` : ""}
      <input class="text-in" type="text" autocomplete="off" autocapitalize="sentences" placeholder="${esc(placeholder)}" />
      <div class="heard" hidden></div>
    </div>`);
    const input = wrap.querySelector(".text-in");
    const heard = wrap.querySelector(".heard");
    let alts = [];
    input.addEventListener("input", () => { alts = []; onReady(input.value.trim().length > 1); });
    input.addEventListener("keydown", (e) => { if (e.key === "Enter" && input.value.trim()) submit(); });
    const mic = wrap.querySelector(".mic");
    if (mic) {
      let rec = null;
      mic.onclick = () => {
        if (rec) { rec.stop(); return; }
        try {
          rec = new SR(); rec.lang = "hi-IN"; rec.interimResults = false; rec.maxAlternatives = 3;
          mic.classList.add("listening"); wrap.querySelector(".mic-label").textContent = "Listening… tap to stop";
          rec.onresult = (e) => {
            alts = Array.from(e.results[0]).map((a) => a.transcript);
            input.value = alts[0] || "";
            heard.hidden = false; heard.textContent = `We heard: “${alts[0] || "…"}”. Edit it if that's not what you said.`;
            onReady(!!input.value.trim());
          };
          rec.onerror = (e) => { if (e.error === "not-allowed") toast("Mic blocked: type your answer instead"); };
          rec.onend = () => { rec = null; document.body.classList.remove("listening"); mic.classList.remove("listening"); wrap.querySelector(".mic-label").textContent = "Tap and speak in Hindi"; };
          rec.start(); document.body.classList.add("listening"); log("mic_start");
        } catch { toast("Mic not available: type instead"); }
      };
    }
    function submit() {
      const typed = input.value.trim(); if (!typed) return;
      const texts = alts.length && alts[0] === typed ? alts : [typed];
      onSubmit(texts, alts.length ? "voice" : "typed");
    }
    wrap.submit = submit;
    wrap.input = input;
    return wrap;
  }

  async function evaluate(expected, situation, texts) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 11000);
      const res = await fetch("/api/evaluate", { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ expected, situation, texts, lang: S.tl || "en" }) });
      clearTimeout(t);
      if (!res.ok) throw new Error("eval " + res.status);
      const j = await res.json();
      if (typeof j.correct !== "boolean") throw new Error("bad eval");
      return { ...j, source: "ai" };
    } catch {
      return { ...ruleGrade(expected, situation, texts), source: "rules" };
    }
  }

  function fb(good, title, bodyHtml = "") {
    return h(`<div class="feedback ${good ? "good" : "try"}" role="status"><div class="fb-ic" aria-hidden="true">${ic(good ? "check" : "rotate-ccw")}</div><div class="fb-title">${esc(title)}</div><div>${bodyHtml}</div></div>`);
  }
  function feedbackCard(res, { goodTitle = "Sahi! That works", tryTitle = "Almost. Try it like this" } = {}) {
    const el = fb(res.correct, T(res.correct ? goodTitle : tryTitle), esc(res.feedback || ""));
    if (res.better && res.better.r) {
      const b = h(`<div class="better"><div class="small muted">${res.correct ? "Model answer" : "Say it like this"}</div></div>`);
      b.appendChild(hindiBlock(res.better, { small: true, slowBtn: false }));
      el.appendChild(b);
    }
    return el;
  }

  // ---------------- progress header ----------------
  const STAGES = ["Quick check", "Learn", "Practice", "Final check"];
  function setProgress(stage, frac, label) {
    if (stage < 0) { $progress.hidden = true; $stage.innerHTML = label ? `<span>${esc(label)}</span>` : ""; return; }
    $progress.hidden = false;
    if (!$progress.children.length) STAGES.forEach(() => $progress.appendChild(h(`<div class="seg"><i></i></div>`)));
    [...$progress.children].forEach((seg, k) => { seg.firstChild.style.width = (k < stage ? 100 : k === stage ? Math.max(4, frac * 100) : 0) + "%"; });
    const [a, b] = (label || STAGES[stage]).split(" · ");
    $stage.innerHTML = `<span>${esc(a)}</span><span>${esc(b || "")}</span>`;
  }

  // ---------------- router ----------------
  function go(step, i = 0) { S.step = step; S.i = i; save(); render(); window.scrollTo(0, 0); $app.focus({ preventScroll: true }); }
  function render() {
    $app.innerHTML = ""; setBottom([]); $back.hidden = true;
    const qs = new URLSearchParams(location.search);
    if (qs.get("check") === "1" && S.step !== "recall" && S.step !== "recallDone") { history.replaceState(null, "", location.pathname); S.step = "recall"; S.i = 0; S.recall = {}; }
    ({ welcome, pre: () => testItem("pre"), preDone, lesson, practice, postIntro, post: () => testItem("post"), confPost, results, recall: () => testItem("recall"), recallDone }[S.step] || welcome)();
  }

  // ---------------- screens ----------------
  function welcome() {
    setProgress(-1, 0, "");
    const doneBefore = S.completedAt && Date.now() - S.completedAt > 6 * 3600 * 1000;
    $app.appendChild(h(`<div>
      <div class="welcome">
        <div class="orb lg" aria-hidden="true"><i></i></div>
        <h1>Bhaiya, kitne ka hai?</h1>
        <p class="lead">Just moved to a Hindi-speaking city? Learn to shop for vegetables in Hindi in about 7 minutes, with Meera, your voice tutor.</p>
        <ul class="promise">
          <li><span class="ic">${ic("message-circle-question")}</span><span><b>Ask the price</b><span class="s">One sentence that works at any stall</span></span></li>
          <li><span class="ic">${ic("ear")}</span><span><b>Understand the answer</b><span class="s">Prices from ₹10 to ₹100, by ear</span></span></li>
          <li><span class="ic">${ic("handshake")}</span><span><b>Bargain or buy</b><span class="s">Politely, like a local</span></span></li>
        </ul>
      </div>
      ${doneBefore ? `<div class="card"><b>Welcome back!</b><p class="muted small">Take the 1-minute check to see what you still remember.</p><button class="btn btn-primary" id="recallBtn" style="width:100%">Take the 1-minute check</button></div>` : ""}
      <p class="field-label">What's your first language?</p>
      <div class="chips" id="langs"></div>
      <div id="tlRow"></div>
      <p class="field-label">How confident would you feel asking a price in Hindi today?</p>
      <div class="scale" id="conf"></div>
      <div class="scale-ends"><span>Not at all</span><span>Very</span></div>
    </div>`));
    if (doneBefore) document.getElementById("recallBtn").onclick = () => { S.recall = {}; go("recall"); };
    const langs = ["Tamil", "Telugu", "Kannada", "Malayalam", "Bengali", "English", "Other"];
    const lw = document.getElementById("langs");
    langs.forEach((l) => { const b = h(`<button class="chip" aria-pressed="${S.lang === l}">${l}</button>`); b.onclick = () => { S.lang = l; S.tl = LANG_TO_TL[l] || "en"; [...lw.children].forEach((c) => c.setAttribute("aria-pressed", c === b)); drawTl(); check(); }; lw.appendChild(b); });
    // Explanations in the learner's mother tongue (Supernova's own approach, applied to Hindi).
    const tlRow = document.getElementById("tlRow");
    const drawTl = () => {
      const mt = LANG_TO_TL[S.lang];
      tlRow.innerHTML = "";
      if (!mt) return;
      tlRow.appendChild(h(`<p class="field-label">Meera explains in</p>`));
      const row = h(`<div class="chips"></div>`);
      [[mt, TL_NAMES[mt]], ["en", "English"]].forEach(([code, name]) => {
        const c = h(`<button class="chip" aria-pressed="${S.tl === code}">${name}</button>`);
        c.onclick = () => { S.tl = code; [...row.children].forEach((x) => x.setAttribute("aria-pressed", x === c)); };
        row.appendChild(c);
      });
      tlRow.appendChild(row);
      tlRow.appendChild(h(`<p class="small muted" style="margin-top:8px">Hindi is always shown in Hindi. Only the explanations change.</p>`));
    };
    drawTl();
    const cw = document.getElementById("conf");
    [1, 2, 3, 4, 5].forEach((n) => { const b = h(`<button aria-pressed="${S.confPre === n}">${n}</button>`); b.onclick = () => { S.confPre = n; [...cw.children].forEach((c) => c.setAttribute("aria-pressed", c === b)); check(); }; cw.appendChild(b); });
    const check = () => enableNext(!!S.lang && !!S.confPre);
    setBottom([{ label: "Start", id: "nextBtn", disabled: !(S.lang && S.confPre), onClick: async () => {
      const keep = { lang: S.lang, confPre: S.confPre, sid: S.sid, tl: S.tl || "en" };
      S = { ...fresh(), ...keep, startedAt: Date.now() };
      if (S.tl !== "en") {
        const btn = document.getElementById("nextBtn"); btn.disabled = true;
        btn.innerHTML = `<span class="spinner"></span> Preparing ${TL_NAMES[S.tl]}…`;
        const ok = await prepareTranslations(S.tl, (p) => { btn.innerHTML = `<span class="spinner"></span> Preparing ${TL_NAMES[S.tl]}… ${p}%`; });
        if (!ok) toast(`Some ${TL_NAMES[S.tl]} explanations aren't ready, showing English for those`);
      }
      loadTR();
      log("start", { order: S.order, tl: S.tl, lang: S.lang, confPre: S.confPre, ua: navigator.userAgent.slice(0, 80) });
      go("pre");
    } }]);
    prefetch([PRE()[1].audio]);
  }

  // Generic test runner for pre / post / recall. Pre & post show NO right/wrong, so they measure cleanly.
  function testItem(phase) {
    const set = phase === "pre" ? PRE() : phase === "post" ? POST() : RECALL;
    const store = S[phase];
    const item = set[S.i];
    if (!item) return phase === "pre" ? go("preDone") : phase === "post" ? go("confPost") : go("recallDone");
    const stageIdx = phase === "pre" ? 0 : phase === "post" ? 3 : -1;
    const label = (phase === "pre" ? "Quick check" : phase === "post" ? "Final check" : "1-minute check") + ` · ${S.i + 1} of ${set.length}`;
    setProgress(stageIdx, S.i / set.length, label);
    const t0 = Date.now();
    let plays = 0;
    const box = h(`<div></div>`);
    if (S.i === 0 && phase === "pre") box.appendChild(tutor(`Namaste! I'm <b>Meera didi</b>. Pehle ek quick check, just to see where you're starting.`));
    if (S.i === 0 && phase === "pre") box.appendChild(h(`<p class="note">${esc(T("Six questions, nothing graded. Tap “I'm not sure” whenever you don't know. It helps Meera focus on what's new for you."))}</p>`));
    if (S.i === 0 && phase === "post") box.appendChild(tutor(`Final check! <b>Aap kar loge.</b> Answer like you're at a real stall.`));
    if (S.i === 0 && phase === "post") box.appendChild(h(`<p class="note">${esc(T("New shops and new prices. No hints this time."))}</p>`));
    box.appendChild(h(`<div class="q-prompt">${esc(T(item.prompt))}</div>`));
    $app.appendChild(box);

    const record = (data) => {
      store[item.id] = { skill: item.skill, ms: Date.now() - t0, plays, ...data };
      log("answer", { phase, item: item.id, skill: item.skill, correct: data.correct, unsure: !!data.unsure, ms: Date.now() - t0, plays, src: data.source });
      S.i++; save(); render(); window.scrollTo(0, 0);
    };

    if (item.type === "listen") {
      const bp = h(`<button class="big-play"><span class="circle">${ic("volume-2")}</span><span>Play the shopkeeper<small>Replay as often as you like</small></span>${WAVE}</button>`);
      bp.onclick = () => { plays++; speak(item.audio, false, bp); };
      box.appendChild(bp);
      prefetch([item.audio]);
    }

    if (item.type === "mcq" || item.type === "listen") {
      let choice = null;
      const isPrice = item.options[0].label;
      const opts = h(`<div class="options ${isPrice ? "price-grid" : ""}"></div>`);
      const list = item.options.map((o, k) => ({ ...o, k }));
      (isPrice ? list : shuffle(list)).forEach((o, idx) => {
        const b = h(`<button class="opt" aria-pressed="false">${o.label ? esc(o.label) : `<span class="key">${"ABCD"[idx]}</span><span>${esc(o.r)}</span>`}</button>`);
        b.onclick = () => { choice = o; [...opts.children].forEach((c) => c.setAttribute("aria-pressed", c === b)); enableNext(true); };
        opts.appendChild(b);
      });
      if (phase !== "recall") {
        const u = h(`<button class="opt unsure" aria-pressed="false">${ic("circle-help")} I'm not sure</button>`);
        u.onclick = () => { choice = { unsure: true }; [...opts.children].forEach((c) => c.setAttribute("aria-pressed", c === u)); enableNext(true); };
        opts.appendChild(u);
      }
      box.appendChild(opts);
      setBottom([{ label: "Next", id: "nextBtn", disabled: true, onClick: () => record({ correct: !!choice.correct, unsure: !!choice.unsure, choice: choice.unsure ? "unsure" : (choice.label || choice.r) }) }]);
    }

    if (item.type === "build") {
      const tiles = shuffle([...item.answer, ...(item.extra || [])]);
      const slots = h(`<div class="slots" aria-label="Your sentence"></div>`);
      const bank = h(`<div class="bank"></div>`);
      const picked = [];
      const redraw = () => {
        slots.innerHTML = picked.length ? "" : `<span class="muted small" style="padding:8px">Tap the words in order</span>`;
        picked.forEach((p, idx) => { const t = h(`<button class="tile">${esc(p.w)}</button>`); t.onclick = () => { picked.splice(idx, 1); p.el.classList.remove("used"); redraw(); }; slots.appendChild(t); });
        enableNext(picked.length >= item.answer.length);
      };
      tiles.forEach((w) => { const t = h(`<button class="tile">${esc(w)}</button>`); t.onclick = () => { if (t.classList.contains("used")) return; t.classList.add("used"); picked.push({ w, el: t }); redraw(); }; bank.appendChild(t); });
      box.append(slots, bank); redraw();
      const clean = (a) => a.map((x) => x.toLowerCase().replace(/[?,.]/g, "")).join(" ");
      setBottom([{ label: "Next", id: "nextBtn", disabled: true, onClick: () => record({ correct: clean(picked.map((p) => p.w)) === clean(item.answer), choice: picked.map((p) => p.w).join(" ") }) }]);
    }

    if (item.type === "produce") {
      const pw = produceWidget({ onSubmit: async (texts, via) => {
        const btn = document.getElementById("nextBtn"); btn.disabled = true; btn.innerHTML = `<span class="spinner"></span> Saving`;
        const res = await evaluate(item.move, item.situation, texts);
        record({ correct: !!res.correct, choice: texts[0], via, source: res.source, feedback: res.feedback, better: res.better });
      } });
      box.appendChild(pw);
      const skip = h(`<button class="hint-btn" style="margin-top:14px">${ic("circle-help")} I don't know yet</button>`);
      skip.onclick = () => record({ correct: false, unsure: true, choice: "unsure" });
      if (phase === "pre") box.appendChild(skip);
      setBottom([{ label: "Next", id: "nextBtn", disabled: true, onClick: () => pw.submit() }]);
    }
  }

  function skillScores(store, set) {
    const out = {};
    Object.keys(SKILLS).forEach((k) => { const items = set.filter((x) => x.skill === k); const got = items.filter((x) => store[x.id] && store[x.id].correct).length; out[k] = items.length ? got / items.length : 0; });
    const all = set.filter((x) => store[x.id]); out.total = all.length ? all.filter((x) => store[x.id].correct).length / set.length : 0;
    out.unsure = set.filter((x) => store[x.id] && store[x.id].unsure).length;
    return out;
  }

  function preDone() {
    setProgress(0, 1, "Quick check · done");
    const sc = skillScores(S.pre, PRE());
    const row = (k) => `<div class="review-item"><div style="display:flex;justify-content:space-between;align-items:center"><b>${SKILLS[k].name}</b>${sc[k] === 1 ? `<span class="tag ok">${ic("check")} You know this</span>` : `<span class="tag no">We'll learn this</span>`}</div></div>`;
    $app.appendChild(h(`<div>
      <h2>Here's your starting point</h2>
      <p class="muted">Thanks for being honest. Here's what the next few minutes will focus on:</p>
      <div class="card">${Object.keys(SKILLS).map(row).join("")}</div>
      <p class="muted small">You'll see the right answers at the end, when we compare your before and after.</p>
    </div>`));
    log("pre_done", { pre: sc });
    setBottom([{ label: "Start the lesson", onClick: () => go("lesson", 0) }]);
    prefetch([PHRASES.askBhaiya, PHRASES.askDidi, ...LESSON[1].breakdown]);
  }

  // ---------------- lesson ----------------
  function lesson() {
    const card = LESSON[S.i];
    if (!card) return go("practice");
    setProgress(1, S.i / LESSON.length, `Learn · ${S.i + 1} of ${LESSON.length}`);
    $back.hidden = S.i === 0; $back.onclick = () => go("lesson", S.i - 1);
    log("lesson_view", { card: card.id });
    const pre = skillScores(S.pre, PRE());
    const known = card.skill && pre[card.skill] === 1;
    const box = h(`<div></div>`); $app.appendChild(box);
    if (known) box.appendChild(h(`<p class="note">${esc(T("You got this right in the quick check. Skip ahead, or use this as a refresher."))}</p>`));
    // Adaptive: if the quick check showed this skill is already known, offer to skip the card.
    const next = (label = "Continue", disabled = false) => setBottom([
      ...(known ? [{ label: "Skip", ghost: true, onClick: () => { log("lesson_skip", { card: card.id }); go("lesson", S.i + 1); } }] : []),
      { label, id: "nextBtn", disabled, onClick: () => go("lesson", S.i + 1) },
    ]);

    if (card.kind === "scene") {
      box.appendChild(tutor(`<b>Chalo, market chalte hain!</b> Let's go to the market.`));
      box.appendChild(h(`<div>
        <h2>${esc(T(card.title))}</h2><p class="lead">${esc(T(card.body))}</p>
        <ul class="promise">
          <li><span class="ic">${ic("message-circle-question")}</span><span><b>Ask “how much is this?”</b></span></li>
          <li><span class="ic">${ic("ear")}</span><span><b>Understand prices from ₹10 to ₹100</b></span></li>
          <li><span class="ic">${ic("handshake")}</span><span><b>Bargain politely, or buy</b></span></li>
        </ul>
      </div>`));
      next("Let's go");
    }

    if (card.kind === "phrase") {
      box.appendChild(h(`<h2>${esc(T(card.title))}</h2>`));
      box.appendChild(tutor(`One sentence works at almost every shop. <b>Pehle suniye</b> (listen first), then look at the parts.`));
      const c1 = h(`<div class="card"></div>`); c1.appendChild(hindiBlock(card.phrase)); box.appendChild(c1);
      const parts = h(`<div class="parts" aria-label="Word by word"></div>`);
      card.breakdown.forEach((b) => { const p = h(`<button class="part"><span class="w"><b>${esc(b.r)}</b><span class="deva" lang="hi">${esc(b.d)}</span></span><span class="en">${esc(T(b.en))}</span></button>`); p.onclick = () => speak(b); parts.appendChild(p); });
      box.appendChild(h(`<div class="eyebrow">${esc(T("Word by word (tap any part to hear it)"))}</div>`)); box.appendChild(parts);
      const tip = h(`<div class="card"><div class="eyebrow" style="margin-top:0">${esc(T("If the seller is a woman"))}</div></div>`);
      tip.appendChild(hindiBlock(card.tip, { small: true })); box.appendChild(tip);
      // optional say-it-aloud
      const say = h(`<div class="card"><div class="eyebrow" style="margin-top:0">${esc(T("Now you say it"))}</div><p class="small muted">${esc(T("Say it out loud. You'll get feedback straight away."))}</p></div>`);
      const fbx = h(`<div></div>`);
      const pw = produceWidget({ onReady: () => {}, onSubmit: async (texts) => {
        fbx.innerHTML = `<p class="muted"><span class="spinner"></span> Checking…</p>`;
        const res = await evaluate("ask_price", "A male vegetable seller.", texts);
        fbx.innerHTML = ""; fbx.appendChild(feedbackCard(res));
        S.lesson[card.id] = res.correct; save();
        log("lesson_try", { card: card.id, correct: res.correct, src: res.source });
      } });
      const checkBtn = h(`<button class="hint-btn" style="margin-top:10px">Check my answer</button>`);
      checkBtn.onclick = () => pw.submit();
      say.append(pw, checkBtn, fbx); box.appendChild(say);
      next("Continue");
      prefetch(NUMBERS);
    }

    if (card.kind === "numbers") {
      box.appendChild(h(`<h2>${esc(T(card.title))}</h2>`));
      box.appendChild(h(`<p class="muted">${esc(T(card.body))}</p>`));
      const grid = h(`<div class="num-grid"></div>`);
      NUMBERS.forEach((x) => { const t = h(`<button class="num"><div class="n">₹${x.n}</div><div class="w">${esc(x.r)}</div><div class="deva" lang="hi">${esc(x.d)}</div></button>`); t.onclick = () => { [...grid.children].forEach((c) => c.classList.remove("playing")); t.classList.add("playing"); speak(x); }; grid.appendChild(t); });
      box.appendChild(grid);
      box.appendChild(h(`<p class="small muted" style="margin-top:12px">${esc(T(card.note))}</p>`));
      // listening drill with instant feedback
      const drill = h(`<div class="card"><div class="eyebrow" style="margin-top:0">${esc(T("Listen and tap the price"))}</div></div>`);
      box.appendChild(drill);
      // Adaptive drill: prices missed in the quick check come first, and any price missed here comes back once at the end.
      const missed = PRE().filter((q) => q.skill === "hear" && S.pre[q.id] && !S.pre[q.id].correct).map((q) => parseInt(q.options.find((o) => o.correct).label.replace(/\D/g, ""), 10));
      const queue = [...new Set([...missed, ...card.drill])];
      const requeued = new Set();
      let k = 0, got = 0;
      const round = () => {
        drill.querySelectorAll(".round").forEach((r) => r.remove());
        if (k >= queue.length) {
          const firstRounds = queue.length - requeued.size;
          const done = fb(true, `${got} of ${firstRounds} on the first try`, got >= firstRounds - 1 ? "Your ears are ready for the market." : "Tap the number tiles to listen again whenever you like."); done.classList.add("round"); drill.appendChild(done);
          S.lesson[card.id] = got; save(); log("drill_done", { got }); enableNext(true); return;
        }
        const n = queue[k];
        const line = { r: cap(num(n).r) + " rupaye.", d: num(n).d + " रुपये।" };
        const r = h(`<div class="round"><p class="small muted">Round ${k + 1} of ${queue.length}${missed.includes(n) && k < missed.length ? " (you missed this one earlier)" : ""}${k >= queue.length - requeued.size && requeued.has(n) ? " (one more try)" : ""}</p></div>`);
        const bp = h(`<button class="big-play"><span class="circle">${ic("volume-2")}</span><span>Play the price</span>${WAVE}</button>`); bp.onclick = () => speak(line, false, bp);
        const choices = shuffle([n, ...shuffle(NUMBERS.map((x) => x.n).filter((x) => x !== n)).slice(0, 3)]);
        const opts = h(`<div class="options price-grid"></div>`);
        let first = true;
        choices.forEach((c) => { const b = h(`<button class="opt">₹${c}</button>`); b.onclick = () => {
          if (c === n) { b.classList.add("correct"); if (first) got++; const f = fb(true, `${cap(num(n).r)} = ₹${n}`); r.appendChild(f); [...opts.children].forEach((o) => (o.disabled = true)); setTimeout(() => { k++; round(); }, 900); }
          else { b.classList.add("wrong"); if (first && !requeued.has(n) && k < queue.length - requeued.size) { requeued.add(n); queue.push(n); } first = false; toast(`That was ${num(n).r}. Listen again`); }
        }; opts.appendChild(b); });
        r.append(bp, opts); drill.appendChild(r);
      };
      round();
      next("Continue", true);
    }

    if (card.kind === "phrases") {
      box.appendChild(h(`<h2>${esc(T(card.title))}</h2>`));
      card.phrases.forEach(({ p, when }) => { const c = h(`<div class="card"><div class="small muted" style="margin-bottom:8px">${esc(T(when))}</div></div>`); c.appendChild(hindiBlock(p)); box.appendChild(c); });
      const ch = card.check;
      const q = h(`<div class="card"><div class="eyebrow" style="margin-top:0">${esc(T("Quick check"))}</div><div class="q-prompt" style="margin-top:6px">${esc(T(ch.prompt))}</div></div>`);
      const opts = h(`<div class="options"></div>`);
      const fbx = h(`<div></div>`);
      shuffle(ch.options).forEach((o) => { const b = h(`<button class="opt">${esc(o.r)}</button>`); b.onclick = () => {
        [...opts.children].forEach((c) => c.classList.remove("wrong"));
        b.classList.add(o.correct ? "correct" : "wrong");
        fbx.innerHTML = ""; fbx.appendChild(fb(!!o.correct, T(o.correct ? "Right" : "Not this one"), esc(T(o.why))));
        if (o.correct) { [...opts.children].forEach((c) => (c.disabled = true)); enableNext(true); S.lesson[card.id] = true; save(); }
        log("lesson_check", { card: card.id, correct: !!o.correct });
      }; opts.appendChild(b); });
      q.append(opts, fbx); box.appendChild(q);
      next("Start practice", true);
      prefetch(practiceShopkeeperLines());
    }
  }

  // ---------------- practice: guided role-play with AI feedback ----------------
  function practice() {
    const P = S.practice;
    setProgress(2, Math.min(1, P.step / 4), "Practice · at Ramesh bhaiya's stall");
    const SK = practiceShopkeeperLines();
    if (!P.log.length) P.log.push({ who: "them", line: SK[0] });
    const box = h(`<div><h2>Your turn at the stall</h2><div class="stall"><div class="avatar" aria-hidden="true">R</div><div><b>Ramesh bhaiya</b><span class="muted small">Sells tomatoes near your PG</span></div></div></div>`);
    box.appendChild(tutor(`Ramesh bhaiya sells tomatoes. <b>Bol ke dekho!</b> Talk to him like you would for real. Speak or type.`));
    const chat = h(`<div class="chat" aria-live="polite"></div>`);
    P.log.forEach((m) => {
      const b = h(`<div class="bubble ${m.who}"><div class="who">${m.who === "me" ? "You" : "Ramesh bhaiya"}</div></div>`);
      if (m.who === "them") b.appendChild(hindiBlock(m.line, { small: true, slowBtn: true }));
      else b.appendChild(h(`<div class="hi-r" style="font-size:18px">${esc(m.text)}</div>`));
      chat.appendChild(b);
    });
    box.appendChild(chat); $app.appendChild(box);
    const area = h(`<div></div>`); box.appendChild(area);
    const say = (line) => { P.log.push({ who: "them", line }); save(); };
    const me = (text) => { P.log.push({ who: "me", text }); save(); };
    const autoplayLast = () => { const last = P.log[P.log.length - 1]; if (last.who === "them") speak(last.line); };

    if (P.done) {
      area.appendChild(fb(true, T("You just bought tomatoes in Hindi"), esc(T("You asked the price, understood it, bargained and accepted. Next, a final check in new situations."))));
      setBottom([{ label: "Final check", onClick: () => go("postIntro") }]);
      return;
    }
    const step = PRACTICE.steps[P.step];
    area.appendChild(h(`<div class="coach">${ic("message-circle")} <span>${esc(T(step.coach))}</span></div>`));

    if (step.kind === "hear") {
      const opts = h(`<div class="options price-grid"></div>`);
      const fbx = h(`<div></div>`);
      [4, 14, 40, 400].forEach((n) => { const b = h(`<button class="opt">₹${n} / kilo</button>`); b.onclick = () => {
        if (n === 40) { b.classList.add("correct"); fbx.innerHTML = ""; fbx.appendChild(fb(true, "Chaalees = 40", esc(T("₹40 a kilo.")))); log("practice", { step: step.id, correct: P.tries === 0 }); P.tries = 0; P.step++; save(); setTimeout(() => render(), 900); }
        else { b.classList.add("wrong"); P.tries++; fbx.innerHTML = ""; fbx.appendChild(fb(false, T("Listen again"), esc(T("Tap the speaker on his message. Hint: chaalees.")))); }
      }; opts.appendChild(b); });
      area.append(opts, fbx);
      return;
    }

    const fbx = h(`<div></div>`);
    const hintBtn = h(`<button class="hint-btn">${ic("lightbulb")} ${esc(T("Show me how"))}</button>`);
    hintBtn.onclick = () => {
      S.hints++; log("hint", { step: step.id }); hintBtn.remove();
      const hb = h(`<div class="hint-box"><div class="hint-head">Hint</div></div>`); hb.appendChild(hindiBlock(step.hint, { small: true })); fbx.before(hb);
    };
    const pw = produceWidget({ onSubmit: async (texts) => {
      const btn = document.getElementById("nextBtn"); btn.disabled = true; btn.innerHTML = `<span class="spinner"></span> Checking`;
      const expected = step.alt ? [step.move, step.alt] : [step.move];
      const res = await evaluate(expected, `Practice at a male tomato seller (Ramesh bhaiya). He quoted ₹40/kilo${P.step >= 3 ? ", then lowered to ₹30" : ""}.`, texts);
      log("practice", { step: step.id, correct: res.correct, move: res.move, tries: P.tries, src: res.source });
      fbx.innerHTML = ""; fbx.appendChild(feedbackCard(res));
      if (res.correct) {
        me(texts[0]); P.tries = 0;
        if (step.move === "ask_price") { say(SK[1]); P.step = 1; }
        else if (res.move === "accept") { say(SK[3]); P.done = true; if (P.step === 2) P.note = "skipped bargain"; }
        else { say(SK[2]); P.step = 3; }
        save();
        setBottom([{ label: "Continue", onClick: () => { render(); setTimeout(autoplayLast, 50); } }]);
      } else {
        P.tries++; save();
        btn.disabled = false; btn.textContent = "Try again";
        pw.input.value = ""; pw.input.focus();
        if (P.tries >= 2) {
          const use = h(`<button class="hint-btn">Use the model line and continue →</button>`);
          use.onclick = () => { me(step.hint.r + " (with help)"); P.tries = 0; if (step.move === "ask_price") { say(SK[1]); P.step = 1; } else if (step.move === "bargain") { say(SK[2]); P.step = 3; } else { say(SK[3]); P.done = true; } save(); render(); setTimeout(autoplayLast, 50); };
          fbx.appendChild(use);
        }
      }
    } });
    area.append(pw, hintBtn, fbx);
    setBottom([{ label: "Check", id: "nextBtn", disabled: true, onClick: () => pw.submit() }]);
  }

  function postIntro() {
    setProgress(3, 0, "Final check");
    $app.appendChild(h(`<div><h2>Final check</h2><p class="lead">Six questions with different stalls and new prices.</p>
      <ul class="promise"><li><span class="ic">${ic("lightbulb-off")}</span><span><b>No hints this time</b></span></li><li><span class="ic">${ic("volume-2")}</span><span><b>Replay audio as often as you like</b></span></li><li><span class="ic">${ic("circle-help")}</span><span><b>“I'm not sure” is still fine</b></span></li></ul>
      <p class="muted small">This shows whether you can use what you learned, not just repeat it.</p></div>`));
    setBottom([{ label: "Start", onClick: () => go("post", 0) }]);
    prefetch(POST().filter((x) => x.audio).map((x) => x.audio));
  }

  function confPost() {
    setProgress(3, 1, "Almost done");
    $app.appendChild(h(`<div><p class="q-prompt">How confident would you feel asking a price in Hindi now?</p><div class="scale" id="conf"></div><div class="scale-ends"><span>Not at all</span><span>Very</span></div></div>`));
    const cw = document.getElementById("conf");
    [1, 2, 3, 4, 5].forEach((n) => { const b = h(`<button aria-pressed="false">${n}</button>`); b.onclick = () => { S.confPost = n; [...cw.children].forEach((c) => c.setAttribute("aria-pressed", c === b)); enableNext(true); }; cw.appendChild(b); });
    setBottom([{ label: "See my results", id: "nextBtn", disabled: true, onClick: () => {
      S.completedAt = Date.now();
      const pre = skillScores(S.pre, PRE()), post = skillScores(S.post, POST());
      log("complete", { order: S.order, pre, post, confPre: S.confPre, confPost: S.confPost, mins: Math.round((S.completedAt - S.startedAt) / 6000) / 10, hints: S.hints, plays: S.plays, lang: S.lang });
      go("results");
    } }]);
  }

  function results() {
    setProgress(-1, 0, "Your results");
    const pre = skillScores(S.pre, PRE()), post = skillScores(S.post, POST());
    const pct = (x) => Math.round(x * 100);
    const bars = Object.keys(SKILLS).map((k) => `<div class="bar-row"><div class="bar-label"><b>${SKILLS[k].name}</b><span class="muted">${pct(pre[k])}% to <b style="color:var(--mint)">${pct(post[k])}%</b></span></div>
      <div class="bar"><i class="pre" style="width:${pct(pre[k])}%"></i></div><div class="bar"><i class="post" style="width:${pct(post[k])}%"></i></div></div>`).join("");
    const review = POST().map((q) => { const a = S.post[q.id] || {}; const right = q.options ? q.options.find((o) => o.correct) : null;
      const ans = q.type === "build" ? q.answer.join(" ") : q.type === "produce" ? (/female|woman/i.test(q.situation) ? PHRASES.askDidi.r : PHRASES.askBhaiya.r) : (right.label || right.r);
      return `<div class="review-item"><div style="display:flex;justify-content:space-between;gap:8px"><span class="small">${esc(q.prompt)}</span>${a.correct ? `<span class="tag ok">${ic("check")}</span>` : `<span class="tag no">${a.unsure ? "skipped" : ic("x")}</span>`}</div>
      ${a.correct ? "" : `<div class="small" style="margin-top:4px">You: <i>${esc(a.choice || "-")}</i><br>Answer: <b>${esc(ans)}</b>${a.feedback ? `<br><span class="muted">${esc(a.feedback)}</span>` : ""}</div>`}</div>`; }).join("");
    $app.appendChild(h(`<div>
      <h2>Your before and after</h2>
      <div class="card"><div class="rings">${ring(pre.total, "#59587a", "Quick check")}<span class="ring-arrow">${ic("arrow-right")}</span>${ring(post.total, "var(--mint)", "Final check")}</div>
        <p class="small muted" style="text-align:center">Confidence went from ${S.confPre}/5 to <b style="color:var(--ink)">${S.confPost}/5</b>. “Not sure” answers: ${pre.unsure} before, ${post.unsure} after.</p></div>
      <div class="card">${bars}<div class="legend"><span><i style="background:#59587a"></i>Before</span><span><i style="background:var(--mint)"></i>After</span></div></div>
      <div class="card"><div class="eyebrow" style="margin-top:0">Your phrase kit</div></div>
      <div class="card"><div class="eyebrow" style="margin-top:0">Final check answers</div>${review}</div>
      <div class="card"><b class="display">${ic("calendar-clock")} Come back tomorrow</b><p class="small muted">Open this link again on this phone for a 1-minute check. Real learning is what you still remember tomorrow.</p></div>
    </div>`));
    const kit = $app.querySelectorAll(".card")[2];
    [PHRASES.askBhaiya, PHRASES.askDidi, PHRASES.less, PHRASES.ok, PHRASES.total].forEach((p) => { const d = h(`<div style="margin-top:12px"></div>`); d.appendChild(hindiBlock(p, { small: true, slowBtn: false })); kit.appendChild(d); });
    setBottom([{ label: "Start over", ghost: true, onClick: () => { if (confirm("Start the module again from the beginning?")) { const sid = S.sid; S = fresh(); S.sid = sid; go("welcome"); } } }, { label: "Practise again", onClick: () => { S.practice = { step: 0, log: [], tries: 0, done: false }; go("practice"); } }]);
  }

  function ring(v, color, label) {
    const C = 2 * Math.PI * 52, pct = Math.round(v * 100);
    return `<div class="ring"><svg viewBox="0 0 124 124" aria-hidden="true"><circle cx="62" cy="62" r="52" fill="none" stroke="var(--raised)" stroke-width="10"/><circle cx="62" cy="62" r="52" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - v)}"/></svg><div class="val"><b>${pct}%</b><span>${label}</span></div></div>`;
  }

  function recallDone() {
    setProgress(-1, 0, "1-minute check");
    const sc = skillScores(S.recall, RECALL);
    const hrs = S.completedAt ? Math.round((Date.now() - S.completedAt) / 360000) / 10 : null;
    log("recall", { score: sc, hoursSince: hrs });
    $app.appendChild(h(`<div><h2>You remembered ${Math.round(sc.total * 100)}%</h2><p class="muted">${hrs ? `${hrs} hours after the lesson. ` : ""}${sc.total >= 0.67 ? "That's stuck. Try it at a real shop this week!" : "A quick practice round will lock it in."}</p></div>`));
    setBottom([{ label: "Practise again", onClick: () => { S.practice = { step: 0, log: [], tries: 0, done: false }; go("practice"); } }]);
  }

  render();
})();
