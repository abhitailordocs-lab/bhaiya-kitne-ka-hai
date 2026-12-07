// All learning content lives here so it can be reviewed and edited without touching app logic.
// Every Hindi line has: r = Roman (primary for a learner who can't read Devanagari yet),
// d = Devanagari (shown smaller, also used for TTS so pronunciation is native), en = meaning.

const SKILLS = {
  ask: { name: "Ask the price", short: "Ask" },
  hear: { name: "Understand the price", short: "Understand" },
  reply: { name: "Reply: bargain or buy", short: "Reply" },
};

const PHRASES = {
  askBhaiya: { r: "Bhaiya, yeh kitne ka hai?", d: "भैया, यह कितने का है?", en: "Brother, how much is this?" },
  askDidi: { r: "Didi, yeh kitne ka hai?", d: "दीदी, यह कितने का है?", en: "Sister, how much is this?" },
  total: { r: "Kitna hua?", d: "कितना हुआ?", en: "How much is it in total?" },
  less: { r: "Thoda kam kijiye.", d: "थोड़ा कम कीजिए।", en: "Please make it a little less." },
  ok: { r: "Theek hai, de dijiye.", d: "ठीक है, दे दीजिए।", en: "Okay, please give it to me." },
};

const NUMBERS = [
  { n: 10, r: "das", d: "दस" },
  { n: 20, r: "bees", d: "बीस" },
  { n: 30, r: "tees", d: "तीस" },
  { n: 40, r: "chaalees", d: "चालीस" },
  { n: 50, r: "pachaas", d: "पचास" },
  { n: 100, r: "sau", d: "सौ" },
];

const num = (n) => NUMBERS.find((x) => x.n === n);
const priceLine = (n, perKilo, v) => ({
  v,
  r: `${cap(num(n).r)} rupaye${perKilo ? " kilo" : ""}.`,
  d: `${num(n).d} रुपये${perKilo ? " किलो" : ""}।`,
  en: `${n} rupees${perKilo ? " a kilo" : ""}.`,
});
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

// ---------- TESTS: two parallel forms of equal difficulty ----------
// Each learner gets one form as the quick check and the other as the final check, in random order
// (counterbalanced), so the before/after gain can't be explained by one form being easier.
// Same six slots in both forms: ask (recognise), hear (price), hear (per kilo), reply (bargain/accept),
// reply (total), ask (produce, AI-graded). Pre-test shows no right/wrong; "I'm not sure" stops guessing.
const FORM_A = [
  {
    id: "A1_ask_mcq", skill: "ask", type: "mcq",
    prompt: "At a vegetable stall you point at the tomatoes. Which line asks the price?",
    options: [{ r: "Bhaiya, yeh kitne ka hai?", correct: true }, { r: "Bhaiya, yeh kya hai?" }, { r: "Bhaiya, yeh kahaan hai?" }],
  },
  {
    id: "A2_hear", skill: "hear", type: "listen",
    prompt: "The shopkeeper tells you the price. What did he say?",
    audio: priceLine(50, false),
    options: [{ label: "₹5" }, { label: "₹15" }, { label: "₹50", correct: true }, { label: "₹500" }],
  },
  {
    id: "A3_hear_kilo", skill: "hear", type: "listen",
    prompt: "You ask about onions. What's the price?",
    audio: priceLine(20, true),
    options: [{ label: "₹2 a kilo" }, { label: "₹12 a kilo" }, { label: "₹20 a kilo", correct: true }, { label: "₹200 a kilo" }],
  },
  {
    id: "A4_reply", skill: "reply", type: "mcq",
    prompt: "He says “sau rupaye kilo” (₹100 a kilo). That feels too high. What do you say?",
    options: [{ r: "Thoda kam kijiye.", correct: true }, { r: "Thoda aur dijiye." }, { r: "Bahut accha hai." }],
  },
  {
    id: "A5_total", skill: "reply", type: "mcq",
    prompt: "You've picked tomatoes and onions. You want to know how much to pay in total. You say…",
    options: [{ r: "Kitna hua?", correct: true }, { r: "Yeh kitne ka hai?" }, { r: "Thoda kam kijiye." }],
  },
  {
    id: "A6_ask_speak", skill: "ask", type: "produce", move: "ask_price",
    prompt: "Your turn. A man is selling potatoes. Say or type how you'd ask him the price.",
    situation: "A male vegetable seller, you are pointing at potatoes. Ideal: 'Bhaiya, yeh kitne ka hai?'.",
  },
];

const FORM_B = [
  {
    id: "B1_ask_mcq", skill: "ask", type: "mcq",
    prompt: "A woman is selling bananas. You point at them. Which line asks the price?",
    options: [{ r: "Didi, yeh kitne ka hai?", correct: true }, { r: "Didi, yeh kaisa hai?" }, { r: "Didi, yeh kya hai?" }],
  },
  {
    id: "B2_hear", skill: "hear", type: "listen",
    prompt: "The fruit seller tells you the price. What did she say?",
    audio: priceLine(30, false),
    options: [{ label: "₹3" }, { label: "₹13" }, { label: "₹30", correct: true }, { label: "₹300" }],
  },
  {
    id: "B3_hear_kilo", skill: "hear", type: "listen",
    prompt: "You ask about apples. What's the price?",
    audio: priceLine(40, true),
    options: [{ label: "₹4 a kilo" }, { label: "₹14 a kilo" }, { label: "₹40 a kilo", correct: true }, { label: "₹400 a kilo" }],
  },
  {
    id: "B4_reply", skill: "reply", type: "mcq",
    prompt: "She says “pachaas rupaye” (₹50). That's a fair price. What do you say?",
    options: [{ r: "Theek hai, de dijiye.", correct: true }, { r: "Thoda kam kijiye." }, { r: "Yeh kya hai?" }],
  },
  {
    id: "B5_total", skill: "reply", type: "mcq",
    prompt: "You've bought bananas and apples. You want the full amount to pay. You say…",
    options: [{ r: "Kitna hua?", correct: true }, { r: "Yeh kitne ka hai?" }, { r: "Thoda aur dijiye." }],
  },
  {
    id: "B6_ask_speak", skill: "ask", type: "produce", move: "ask_price",
    prompt: "New stall. A woman is selling mangoes. Say or type how you'd ask her the price.",
    situation: "A FEMALE fruit seller, you are pointing at mangoes. Ideal: 'Didi, yeh kitne ka hai?'. Using Bhaiya for a woman is a minor slip: still counts as asking the price, but mention Didi.",
  },
];

// ---------- LESSON v2: short, hands-on steps. The quick check sets a level per skill
// (listening, reading, speaking) and the app builds each learner's own step list from these pieces. ----------
const CHUNKS = [
  { r: "Bhaiya", d: "भैया", en: "Brother: polite way to call a male seller" },
  { r: "yeh", d: "यह", en: "this (just point at it)" },
  { r: "kitne ka hai?", d: "कितने का है?", en: "how much is it?" },
];
const BUILD = { answer: ["Bhaiya,", "yeh", "kitne", "ka", "hai?"], distract: ["kya", "kaisa"] };

// Full shop sentences for learners whose listening is already confident.
const SENTENCES = [
  { n: 40, r: "Tamatar chaalees rupaye kilo hain.", d: "टमाटर चालीस रुपये किलो हैं।", en: "Tomatoes are 40 rupees a kilo." },
  { n: 30, r: "Pyaaz tees rupaye kilo.", d: "प्याज़ तीस रुपये किलो।", en: "Onions, 30 rupees a kilo." },
  { n: 100, r: "Seb sau rupaye kilo hain.", d: "सेब सौ रुपये किलो हैं।", en: "Apples are 100 rupees a kilo." },
  { n: 20, r: "Aloo bees rupaye kilo.", d: "आलू बीस रुपये किलो।", en: "Potatoes, 20 rupees a kilo." },
  { n: 50, r: "Kele pachaas rupaye darjan.", d: "केले पचास रुपये दर्जन।", en: "Bananas, 50 rupees a dozen." },
];

const REPLIES = [
  { p: PHRASES.less, when: "Price too high? Ask for a little less.", q: "₹100 a kilo feels too high. You say…" },
  { p: PHRASES.ok, when: "Price is fine? Say yes and take it.", q: "₹30 is a fair price. You want to buy. You say…" },
  { p: PHRASES.total, when: "Bought a few things? Ask for the total.", q: "You picked 3 vegetables. You want to pay. You say…" },
];

const LEVEL_NAMES = ["Beginner", "Building", "Confident"];
const SKILL3 = { listen: "Listening", read: "Reading", speak: "Speaking" };

// ---------- PRACTICE: a guided role-play. Shopkeeper lines are scripted (consistent, cacheable audio);
// Gemini only judges what the learner says and gives feedback. ----------
const PRACTICE = {
  seller: { name: "Ramesh bhaiya", item: "tamatar (tomatoes)" },
  quoted: 40, discounted: 30,
  steps: [
    { id: "pr_ask", move: "ask_price", coach: "Point at the tomatoes and ask the price.", hint: PHRASES.askBhaiya },
    { id: "pr_hear", kind: "hear", coach: "What price did he say?" },
    { id: "pr_reply", move: "bargain", alt: "accept", coach: "₹40 a kilo is a bit high. Ask for a little less.", hint: PHRASES.less },
    { id: "pr_accept", move: "accept", coach: "₹30 is fair. Accept it.", hint: PHRASES.ok },
  ],
};

// 1-minute delayed check (open the link again tomorrow): 3 fresh items, one per skill.
const RECALL = [
  {
    id: "rec_hear", skill: "hear", type: "listen",
    prompt: "What price did you hear?",
    audio: priceLine(20, true),
    options: [{ label: "₹2 a kilo" }, { label: "₹12 a kilo" }, { label: "₹20 a kilo", correct: true }, { label: "₹200 a kilo" }],
  },
  {
    id: "rec_reply", skill: "reply", type: "mcq",
    prompt: "“Sau rupaye” for a small bag of peas? Too much. You say…",
    options: [{ r: "Thoda kam kijiye.", correct: true }, { r: "Theek hai, de dijiye." }, { r: "Yeh kya hai?" }],
  },
  {
    id: "rec_ask", skill: "ask", type: "produce", move: "ask_price",
    prompt: "Ask a male shopkeeper the price of the mangoes you're pointing at.",
    situation: "A male fruit seller, pointing at mangoes.",
  },
];

// Every line the app may speak, so audio can be pre-generated and cached once.
function allSpeakableLines() {
  const lines = [...Object.values(PHRASES)];
  NUMBERS.forEach((x) => lines.push({ r: x.r, d: x.d }));
  [10, 20, 30, 40, 50, 100].forEach((n) => { lines.push(priceLine(n, false)); lines.push(priceLine(n, true)); });
  CHUNKS.forEach((b) => lines.push(b));
  SENTENCES.forEach((x) => lines.push(x));
  lines.push(...practiceShopkeeperLines());
  [...FORM_A, ...FORM_B, ...RECALL].forEach((q) => q.audio && lines.push(q.audio));
  [30, 50, 20, 100, 40].forEach((n) => lines.push({ r: cap(num(n).r) + " rupaye.", d: num(n).d + " रुपये।" }));
  const seen = new Set();
  return lines.filter((l) => { const k = l.d + "|" + (l.v || "f"); if (seen.has(k)) return false; seen.add(k); return true; });
}

function practiceShopkeeperLines() {
  return [
    { r: "Haan ji, boliye!", d: "हाँ जी, बोलिए!", en: "Yes, tell me!" },
    { r: "Chaalees rupaye kilo.", d: "चालीस रुपये किलो।", en: "Forty rupees a kilo." },
    { r: "Achha, aapke liye tees rupaye.", d: "अच्छा, आपके लिए तीस रुपये।", en: "Okay, for you, thirty rupees." },
    { r: "Ye lijiye, phir aaiyega!", d: "ये लीजिए, फिर आइएगा!", en: "Here you go, do come again!" },
  ];
}

// Every English explanation that can be shown in the learner's mother tongue (used by the app and /warm.html).
const UI_STRINGS = [
  "Namaste! I'm <b>Meera</b>. First, a quick check so I can see where you're starting.",
  "Six questions, nothing graded. Tap “I'm not sure” whenever you don't know.",
  "Final check! <b>Aap kar loge.</b> Answer like you're at a real stall.",
  "New shops and new prices. No hints this time.",
  "Your starting level", "Listening", "Reading", "Speaking", "Beginner", "Building", "Confident",
  "Meera's read on you", "Your path", "short steps, made for your level",
  "Listen first.", "Tap to hear it, then see the words.", "Tap each part to hear it.",
  "Put the words in order.", "Now say it out loud.", "Say the whole line. You'll get feedback straight away.",
  "The seller is a woman. What do you say?", "Use Didi (sister) for a woman, Bhaiya (brother) for a man.",
  "Tap a number to hear it.", "Most prices are in tens. Learn these six.", "Listen and tap the price", "Listen to the full sentence. What's the price?",
  "Sahi! That works", "Almost. Try it like this", "Right", "Not this one", "Listen again", "Show me how",
  "Ramesh bhaiya sells tomatoes. <b>Bol ke dekho!</b> Speak or type.",
  "You just bought tomatoes in Hindi", "Next, a final check in new situations.",
  "Tap the speaker on his message. Hint: chaalees.", "₹40 a kilo.",
  "Correct order", "Not quite. Listen and try again.",
  "Your level, before and after", "Meera's analysis",
];
function allTranslatable() {
  const out = [...UI_STRINGS];
  [...FORM_A, ...FORM_B, ...RECALL].forEach((q) => out.push(q.prompt));
  CHUNKS.forEach((c) => out.push(c.en));
  SENTENCES.forEach((x) => out.push(x.en));
  REPLIES.forEach((x) => { out.push(x.when, x.q); });
  PRACTICE.steps.forEach((st) => out.push(st.coach));
  Object.values(PHRASES).forEach((p) => out.push(p.en));
  practiceShopkeeperLines().forEach((p) => out.push(p.en));
  return [...new Set(out.filter(Boolean))];
}
