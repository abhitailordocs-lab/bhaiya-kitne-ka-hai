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
  const loadTR = () => { try { TR = S.tl && S.tl !== "en" ? JSON.parse(localStorage.getItem("bhaiya-tr2-" + S.tl) || "{}") : {}; } catch { TR = {}; } };
  const T = (str) => (str && TR[str]) || str;
  loadTR();
  async function prepareTranslations(tl, onProgress) {
    if (tl === "en") return true;
    const key = "bhaiya-tr2-" + tl;
    let have = {}; try { have = JSON.parse(localStorage.getItem(key) || "{}"); } catch {}
    const todo = allTranslatable().filter((x) => !have[x]);
    for (let i = 0; i < todo.length; i += 8) {
      onProgress && onProgress(Math.round((i / todo.length) * 100));
      try {
        const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 26000);
        const res = await fetch("/api/translate", { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ lang: tl, strings: todo.slice(i, i + 8) }) });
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
  const tutor = (html, raw = false) => h(`<div class="tutor"><div class="orb" aria-hidden="true"><i></i></div><div class="say"><div class="name">Meera, your tutor</div>${raw ? html : T(html)}</div></div>`);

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
    if (S.i === 0 && phase === "pre") box.appendChild(tutor(`Namaste! I'm <b>Meera</b>. First, a quick check so I can see where you're starting.`));
    if (S.i === 0 && phase === "pre") box.appendChild(h(`<p class="note">${esc(T("Six questions, nothing graded. Tap “I'm not sure” whenever you don't know."))}</p>`));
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

  // ---------------- levels per skill (listening, reading, speaking) ----------------
  // Listening = the two audio questions; reading = the three situational choices; speaking = the produce item.
  function levels(store, set) {
    const ok = (q) => store[q.id] && store[q.id].correct;
    const hear = set.filter((q) => q.type === "listen"), read = set.filter((q) => q.type === "mcq"), prod = set.find((q) => q.type === "produce");
    const h = hear.filter(ok).length, r = read.filter(ok).length, pr = store[prod.id];
    return {
      listen: h === hear.length ? 2 : h > 0 ? 1 : 0,
      read: r === read.length ? 2 : r >= 2 ? 1 : 0,
      speak: pr && pr.correct ? 2 : pr && !pr.unsure ? 1 : 0,
    };
  }
  function levelRows(L, Lafter) {
    return Object.keys(SKILL3).map((k) => `<div class="lvl-row"><span class="lvl-name">${esc(T(SKILL3[k]))}</span>
      <span class="lvl-meter" aria-hidden="true">${[0, 1, 2].map((x) => `<i class="${x <= (Lafter ? Lafter[k] : L[k]) ? "on" : ""}"></i>`).join("")}</span>
      <span class="lvl-tag l${Lafter ? Lafter[k] : L[k]}">${Lafter ? `${esc(T(LEVEL_NAMES[L[k]]))} ${ic("arrow-right")} ` : ""}${esc(T(LEVEL_NAMES[Lafter ? Lafter[k] : L[k]]))}</span></div>`).join("");
  }
  // What the learner actually did, for Meera's AI analysis.
  function answerTrace(store, set) {
    return set.map((q) => { const a = store[q.id] || {}; return { skill: q.type === "listen" ? "listening" : q.type === "mcq" ? "reading" : "speaking", question: q.prompt, correct: !!a.correct, unsure: !!a.unsure, answer: a.choice || null, seconds: a.ms ? Math.round(a.ms / 100) / 10 : null, replays: a.plays || 0 }; });
  }
  async function analyse(phase, el) {
    el.innerHTML = `<p class="muted"><span class="spinner"></span> Meera is looking at your answers…</p>`;
    const L0 = levels(S.pre, PRE());
    const body = { phase, lang: S.tl || "en", firstLanguage: S.lang, levels: L0, answers: answerTrace(S.pre, PRE()), plan: S.plan ? S.plan.map((x) => x.kind) : [] };
    if (phase === "post") { body.levelsAfter = levels(S.post, POST()); body.answersAfter = answerTrace(S.post, POST()); body.confidence = [S.confPre, S.confPost]; }
    let out = null;
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 11000);
      const r = await fetch("/api/profile", { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      clearTimeout(tm); const j = await r.json(); if (j.summary) out = j;
    } catch {}
    if (!out) out = ruleAnalysis(phase, L0, body.levelsAfter);
    S["analysis_" + phase] = out; save(); log("analysis", { phase, ai: !out.rules });
    el.innerHTML = "";
    const say = tutor(`${esc(out.summary)}${out.plan && out.plan.length ? `<ul class="plan">${out.plan.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}`, true);
    el.appendChild(say);
  }
  function ruleAnalysis(phase, L, L2) {
    const names = { listen: "listening", read: "reading", speak: "speaking" };
    const order = Object.keys(L).sort((a, b) => L[a] - L[b]);
    const same = L[order[0]] === L[order[2]];
    if (phase === "pre") return { rules: true,
      summary: same ? (L.listen === 0 ? "You're starting fresh in all three skills, which is perfect for this lesson." : L.listen === 2 ? "You already handle all three skills well, so we'll go faster with harder practice." : "You're partway there in all three skills.")
        : `Your ${names[order[2]]} is your strongest skill right now; ${names[order[0]]} needs the most work.`,
      plan: same && L.listen === 2 ? ["Full shop sentences, normal speed", "Trickier word choices"] : [`Extra practice on ${names[order[0]]}`, "Short steps: listen, build, then say it"] };
    const up = Object.keys(L).filter((k) => L2[k] > L[k]).map((k) => names[k]);
    return { rules: true, summary: up.length ? `You moved up in ${up.join(" and ")}.` : "You held your level. A second round will lock it in.", plan: ["Try the line at a real stall this week", "Take the 1-minute check tomorrow"] };
  }

  function preDone() {
    setProgress(0, 1, "Quick check · done");
    const L = levels(S.pre, PRE());
    if (!S.plan) { S.plan = buildPlan(L); save(); }
    $app.appendChild(h(`<div>
      <h2>${esc(T("Your starting level"))}</h2>
      <div class="card lvl">${levelRows(L)}</div>
      <div class="eyebrow">${esc(T("Meera's read on you"))}</div>
      <div id="ana"></div>
      <p class="small muted" style="margin-top:14px">${esc(T("Your path"))}: ${S.plan.length} ${esc(T("short steps, made for your level"))}.</p>
    </div>`));
    log("pre_done", { pre: skillScores(S.pre, PRE()), levels: L, steps: S.plan.length });
    const ana = document.getElementById("ana");
    if (S.analysis_pre) { ana.appendChild(tutor(`${esc(S.analysis_pre.summary)}${(S.analysis_pre.plan || []).length ? `<ul class="plan">${S.analysis_pre.plan.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}`, true)); }
    else analyse("pre", ana);
    setBottom([{ label: "Start my lesson", onClick: () => go("lesson", 0) }]);
    prefetch([PHRASES.askBhaiya, ...CHUNKS]);
  }

  // The learner's own path: every step is something to do, not something to read.
  function buildPlan(L) {
    const p = [{ kind: "hear_phrase" }];
    if (L.read === 0 || L.speak === 0) p.push({ kind: "chunks" });
    p.push({ kind: "build", distract: L.read === 2 ? 2 : L.read === 1 ? 1 : 0 });
    p.push({ kind: "say", hint: L.speak < 2 });
    p.push({ kind: "didi" });
    if (L.listen < 2) { p.push({ kind: "numbers", slow: L.listen === 0 }); p.push({ kind: "drill", opts: L.listen === 0 ? 3 : 4, slow: L.listen === 0 }); }
    else p.push({ kind: "sentences" });
    if (L.read === 0) REPLIES.forEach((_, i) => p.push({ kind: "reply", i }));
    else p.push({ kind: "reply_all" });
    return p;
  }

  // ---------------- lesson ----------------
  function lesson() {
    if (!S.plan) S.plan = buildPlan(levels(S.pre, PRE()));
    const st = S.plan[S.i];
    if (!st) return go("practice");
    setProgress(1, S.i / S.plan.length, `Learn · ${S.i + 1} of ${S.plan.length}`);
    $back.hidden = S.i === 0; $back.onclick = () => go("lesson", S.i - 1);
    log("lesson_view", { step: st.kind, i: S.i });
    const box = h(`<div class="step"></div>`); $app.appendChild(box);
    const next = (label = "Continue", disabled = true) => setBottom([{ label, id: "nextBtn", disabled, onClick: () => go("lesson", S.i + 1) }]);
    const L = levels(S.pre, PRE());

    if (st.kind === "hear_phrase") {
      box.appendChild(tutor(`${T("Listen first.")} ${T("Tap to hear it, then see the words.")}`));
      const bp = h(`<button class="big-play"><span class="circle">${ic("volume-2")}</span><span>Bhaiya, yeh kitne ka hai?<small>${esc(T(PHRASES.askBhaiya.en))}</small></span>${WAVE}</button>`);
      const reveal = h(`<div class="card" hidden></div>`); reveal.appendChild(hindiBlock(PHRASES.askBhaiya));
      bp.querySelector("span:not(.circle):not(.wave)").style.filter = "blur(6px)";
      bp.onclick = () => { speak(PHRASES.askBhaiya, L.listen === 0, bp); bp.querySelector("span:not(.circle):not(.wave)").style.filter = ""; reveal.hidden = false; enableNext(true); };
      box.append(h(`<h2>${esc(T(SKILLS.ask.name))}</h2>`), bp, reveal);
      next();
    }

    if (st.kind === "chunks") {
      box.appendChild(h(`<h2>Bhaiya · yeh · kitne ka hai?</h2>`));
      box.appendChild(tutor(T("Tap each part to hear it.")));
      const list = h(`<div class="parts"></div>`); const seen = new Set();
      CHUNKS.forEach((c, k) => { const b = h(`<button class="part"><span class="w"><b>${esc(c.r)}</b><span class="deva" lang="hi">${esc(c.d)}</span></span><span class="en" style="visibility:hidden">${esc(T(c.en))}</span></button>`);
        b.onclick = () => { speak(c, L.listen === 0); b.querySelector(".en").style.visibility = "visible"; seen.add(k); if (seen.size === CHUNKS.length) enableNext(true); }; list.appendChild(b); });
      box.appendChild(list); next();
    }

    if (st.kind === "build") {
      box.appendChild(h(`<h2>${esc(T("Put the words in order."))}</h2>`));
      const bp = h(`<button class="big-play"><span class="circle">${ic("volume-2")}</span><span>${esc(T(PHRASES.askBhaiya.en))}</span>${WAVE}</button>`); bp.onclick = () => speak(PHRASES.askBhaiya, L.listen === 0, bp);
      const tiles = shuffle([...BUILD.answer, ...BUILD.distract.slice(0, st.distract)]);
      const slots = h(`<div class="slots"></div>`), bank = h(`<div class="bank"></div>`), fbx = h(`<div></div>`); const picked = [];
      const redraw = () => { slots.innerHTML = ""; picked.forEach((p, i) => { const t = h(`<button class="tile">${esc(p.w)}</button>`); t.onclick = () => { picked.splice(i, 1); p.el.classList.remove("used"); fbx.innerHTML = ""; redraw(); }; slots.appendChild(t); });
        if (picked.length === BUILD.answer.length) { const ok = picked.map((p) => p.w).join(" ") === BUILD.answer.join(" ");
          fbx.innerHTML = ""; fbx.appendChild(fb(ok, T(ok ? "Correct order" : "Not quite. Listen and try again."), ok ? "" : esc(BUILD.answer.join(" "))));
          log("lesson_try", { step: "build", correct: ok }); if (ok) { speak(PHRASES.askBhaiya); enableNext(true); } } };
      tiles.forEach((w) => { const t = h(`<button class="tile">${esc(w)}</button>`); t.onclick = () => { if (t.classList.contains("used") || picked.length >= BUILD.answer.length) return; t.classList.add("used"); picked.push({ w, el: t }); redraw(); }; bank.appendChild(t); });
      box.append(bp, slots, bank, fbx); next();
    }

    if (st.kind === "say") {
      box.appendChild(h(`<h2>${esc(T("Now say it out loud."))}</h2>`));
      box.appendChild(tutor(T("Say the whole line. You'll get feedback straight away.")));
      if (st.hint) { const hb = h(`<div class="hint-box"><div class="hint-head">Hint</div></div>`); hb.appendChild(hindiBlock(PHRASES.askBhaiya, { small: true })); box.appendChild(hb); }
      const fbx = h(`<div></div>`);
      const pw = produceWidget({ onSubmit: async (texts) => {
        const b = document.getElementById("nextBtn"); b.disabled = true; b.innerHTML = `<span class="spinner"></span>`;
        const res = await evaluate("ask_price", "A male vegetable seller, the learner points at tomatoes.", texts);
        fbx.innerHTML = ""; fbx.appendChild(feedbackCard(res)); log("lesson_try", { step: "say", correct: res.correct, src: res.source });
        setBottom([{ label: res.correct ? "Continue" : "Try again", ghost: !res.correct, onClick: () => res.correct ? go("lesson", S.i + 1) : render() }, ...(res.correct ? [] : [{ label: "Continue", onClick: () => go("lesson", S.i + 1) }])]);
      } });
      box.append(pw, fbx);
      setBottom([{ label: "Check", id: "nextBtn", disabled: true, onClick: () => pw.submit() }]);
    }

    if (st.kind === "didi") {
      box.appendChild(h(`<h2>${esc(T("The seller is a woman. What do you say?"))}</h2>`));
      const opts = h(`<div class="options"></div>`), fbx = h(`<div></div>`);
      shuffle([{ r: PHRASES.askDidi.r, ok: true }, { r: PHRASES.askBhaiya.r }, { r: "Didi, yeh kya hai?" }]).forEach((o, k) => { const b = h(`<button class="opt"><span class="key">${"ABC"[k]}</span><span>${esc(o.r)}</span></button>`);
        b.onclick = () => { [...opts.children].forEach((c) => c.classList.remove("wrong")); b.classList.add(o.ok ? "correct" : "wrong"); fbx.innerHTML = "";
          fbx.appendChild(fb(!!o.ok, T(o.ok ? "Right" : "Not this one"), esc(T("Use Didi (sister) for a woman, Bhaiya (brother) for a man."))));
          if (o.ok) { speak(PHRASES.askDidi); [...opts.children].forEach((c) => (c.disabled = true)); enableNext(true); } log("lesson_check", { step: "didi", correct: !!o.ok }); }; opts.appendChild(b); });
      box.append(opts, fbx); next();
    }

    if (st.kind === "numbers") {
      box.appendChild(h(`<h2>${esc(T(SKILLS.hear.name))}</h2>`));
      box.appendChild(tutor(`${T("Most prices are in tens. Learn these six.")} ${T("Tap a number to hear it.")}`));
      const grid = h(`<div class="num-grid"></div>`); const heard = new Set();
      NUMBERS.forEach((x) => { const t = h(`<button class="num"><div class="n">₹${x.n}</div><div class="w">${esc(x.r)}</div><div class="deva" lang="hi">${esc(x.d)}</div></button>`);
        t.onclick = () => { [...grid.children].forEach((c) => c.classList.remove("playing")); t.classList.add("playing"); speak(x, st.slow); heard.add(x.n); if (heard.size >= 4) enableNext(true); }; grid.appendChild(t); });
      box.appendChild(grid); next();
    }

    if (st.kind === "drill" || st.kind === "sentences") {
      const sent = st.kind === "sentences";
      box.appendChild(h(`<h2>${esc(T(sent ? "Listen to the full sentence. What's the price?" : "Listen and tap the price"))}</h2>`));
      const drill = h(`<div></div>`); box.appendChild(drill);
      const missed = PRE().filter((q) => q.skill === "hear" && S.pre[q.id] && !S.pre[q.id].correct).map((q) => parseInt(q.options.find((o) => o.correct).label.replace(/\D/g, ""), 10));
      const queue = sent ? shuffle(SENTENCES.map((x) => x.n)) : [...new Set([...missed, 30, 50, 20, 100, 40])];
      const requeued = new Set(); let k = 0, got = 0;
      const round = () => {
        drill.innerHTML = "";
        if (k >= queue.length) { const first = queue.length - requeued.size; drill.appendChild(fb(true, `${got} / ${first}`, "")); S.lesson[st.kind] = got; save(); log("drill_done", { got, kind: st.kind }); enableNext(true); return; }
        const n = queue[k];
        const line = sent ? SENTENCES.find((x) => x.n === n) : { r: cap(num(n).r) + " rupaye.", d: num(n).d + " रुपये।" };
        drill.appendChild(h(`<p class="small muted">${k + 1} / ${queue.length}</p>`));
        const bp = h(`<button class="big-play"><span class="circle">${ic("volume-2")}</span><span>${esc(T(sent ? "Listen to the full sentence. What's the price?" : "Listen and tap the price"))}</span>${WAVE}</button>`);
        bp.onclick = () => speak(line, !!st.slow, bp);
        const nOpts = st.opts || 4;
        const choices = shuffle([n, ...shuffle(NUMBERS.map((x) => x.n).filter((x) => x !== n)).slice(0, nOpts - 1)]);
        const opts = h(`<div class="options price-grid"></div>`); let first = true;
        choices.forEach((c) => { const b = h(`<button class="opt">₹${c}</button>`); b.onclick = () => {
          if (c === n) { b.classList.add("correct"); if (first) got++; drill.appendChild(fb(true, sent ? line.r : `${cap(num(n).r)} = ₹${n}`, sent ? esc(T(line.en)) : "")); [...opts.children].forEach((o) => (o.disabled = true)); setTimeout(() => { k++; round(); }, sent ? 1600 : 900); }
          else { b.classList.add("wrong"); if (first && !requeued.has(n) && k < queue.length - requeued.size) { requeued.add(n); queue.push(n); } first = false; toast(T("Listen again")); }
        }; opts.appendChild(b); });
        drill.append(bp, opts);
        if (k === 0) setTimeout(() => speak(line, !!st.slow, bp), 300);
      };
      round(); next();
    }

    if (st.kind === "reply" || st.kind === "reply_all") {
      const items = st.kind === "reply" ? [REPLIES[st.i]] : REPLIES;
      box.appendChild(h(`<h2>${esc(T(SKILLS.reply.name))}</h2>`));
      items.forEach((x) => { const c = h(`<div class="card"><div class="small muted" style="margin-bottom:8px">${esc(T(x.when))}</div></div>`); c.appendChild(hindiBlock(x.p, { en: true })); box.appendChild(c); });
      const target = st.kind === "reply" ? REPLIES[st.i] : REPLIES[2];
      const q = h(`<div><div class="q-prompt">${esc(T(target.q))}</div></div>`);
      const opts = h(`<div class="options"></div>`), fbx = h(`<div></div>`);
      shuffle(REPLIES.map((x) => x.p)).forEach((p, k) => { const b = h(`<button class="opt"><span class="key">${"ABC"[k]}</span><span>${esc(p.r)}</span></button>`);
        b.onclick = () => { const ok = p === target.p; [...opts.children].forEach((c) => c.classList.remove("wrong")); b.classList.add(ok ? "correct" : "wrong"); fbx.innerHTML = "";
          fbx.appendChild(fb(ok, T(ok ? "Right" : "Not this one"), esc(T(p.en)))); if (ok) { [...opts.children].forEach((c) => (c.disabled = true)); enableNext(true); } log("lesson_check", { step: st.kind, correct: ok }); }; opts.appendChild(b); });
      q.append(opts, fbx); box.appendChild(q);
      next(S.i === S.plan.length - 1 ? "Start practice" : "Continue");
      if (S.i === S.plan.length - 1) prefetch(practiceShopkeeperLines());
    }
  }

  // ---------------- practice: guided role-play with AI feedback ----------------
  function practice() {
    const P = S.practice;
    setProgress(2, Math.min(1, P.step / 4), "Practice · at Ramesh bhaiya's stall");
    const SK = practiceShopkeeperLines();
    if (!P.log.length) P.log.push({ who: "them", line: SK[0] });
    const box = h(`<div><h2>Your turn at the stall</h2><div class="stall"><div class="avatar" aria-hidden="true">R</div><div><b>Ramesh bhaiya</b><span class="muted small">Sells tomatoes near your PG</span></div></div></div>`);
    box.appendChild(tutor(`Ramesh bhaiya sells tomatoes. <b>Bol ke dekho!</b> Speak or type.`));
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
      area.appendChild(fb(true, T("You just bought tomatoes in Hindi"), esc(T("Next, a final check in new situations."))));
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
    if (levels(S.pre, PRE()).speak === 0 && !P.tries) hintBtn.click(); // beginners get the line shown; it fades once they succeed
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
      <div class="eyebrow">${esc(T("Your level, before and after"))}</div>
      <div class="card lvl">${levelRows(levels(S.pre, PRE()), levels(S.post, POST()))}</div>
      <div class="eyebrow">${esc(T("Meera's analysis"))}</div>
      <div id="ana2"></div>
      <div class="card">${bars}<div class="legend"><span><i style="background:#59587a"></i>Before</span><span><i style="background:var(--mint)"></i>After</span></div></div>
      <div class="card"><div class="eyebrow" style="margin-top:0">Your phrase kit</div></div>
      <div class="card"><div class="eyebrow" style="margin-top:0">Final check answers</div>${review}</div>
      <div class="card"><b class="display">${ic("calendar-clock")} Come back tomorrow</b><p class="small muted">Open this link again on this phone for a 1-minute check. Real learning is what you still remember tomorrow.</p></div>
    </div>`));
    const ana2 = document.getElementById("ana2");
    if (S.analysis_post) ana2.appendChild(tutor(`${esc(S.analysis_post.summary)}${(S.analysis_post.plan || []).length ? `<ul class="plan">${S.analysis_post.plan.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}`, true));
    else analyse("post", ana2);
    const kit = [...$app.querySelectorAll(".card")].find((c) => c.textContent.includes("Your phrase kit"));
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
