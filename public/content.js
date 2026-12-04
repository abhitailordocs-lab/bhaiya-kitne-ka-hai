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

// ---------- PRE-TEST: diagnose, don't teach. No right/wrong shown until the end. ----------
// Every multiple-choice item has an honest "I'm not sure" so guesses don't inflate the baseline.
const PRE_TEST = [
  {
    id: "pre_ask_mcq", skill: "ask", type: "mcq",
    prompt: "At a vegetable stall you point at the tomatoes. Which line asks the price?",
    options: [
      { r: "Bhaiya, yeh kitne ka hai?", en: null, correct: true },
      { r: "Bhaiya, yeh kya hai?" },
      { r: "Bhaiya, yeh kahaan hai?" },
    ],
  },
  {
    id: "pre_hear_audio", skill: "hear", type: "listen",
    prompt: "The shopkeeper tells you the price. What did he say?",
    audio: priceLine(50, false, "m"),
    options: [{ label: "₹5" }, { label: "₹15" }, { label: "₹50", correct: true }, { label: "₹500" }],
  },
  {
    id: "pre_hear_read", skill: "hear", type: "mcq",
    prompt: "The shopkeeper says “bees rupaye”. How much is that?",
    options: [{ label: "₹2" }, { label: "₹12" }, { label: "₹20", correct: true }, { label: "₹200" }],
  },
  {
    id: "pre_reply_mcq", skill: "reply", type: "mcq",
    prompt: "He says “sau rupaye kilo” (₹100 a kilo). That feels too high. What do you say?",
    options: [
      { r: "Thoda kam kijiye.", correct: true },
      { r: "Thoda aur dijiye." },
      { r: "Bahut accha hai." },
    ],
  },
  {
    id: "pre_ask_speak", skill: "ask", type: "produce", move: "ask_price",
    prompt: "Your turn. A man is selling onions. Say or type how you'd ask him the price.",
    situation: "A male vegetable seller, you are pointing at onions.",
  },
];

// ---------- LESSON: one idea per card, hear it before you read rules ----------
const LESSON = [
  {
    id: "l_scene", kind: "scene",
    title: "Your first evening market",
    body: "You've just moved to Gurugram for work. The sabzi wala near your PG has no price tags. In the next few minutes you'll learn three things: ask the price, understand the answer, and reply politely.",
  },
  {
    id: "l_ask", kind: "phrase", skill: "ask",
    title: "1. Ask the price",
    phrase: PHRASES.askBhaiya,
    breakdown: [
      { r: "Bhaiya", d: "भैया", en: "brother: the friendly, respectful way to address a male shopkeeper" },
      { r: "yeh", d: "यह", en: "this (just point, you don't need the vegetable's name)" },
      { r: "kitne ka", d: "कितने का", en: "how much (for)" },
      { r: "hai?", d: "है?", en: "is?" },
    ],
    tip: { r: "Didi, yeh kitne ka hai?", d: "दीदी, यह कितने का है?", en: "If the seller is a woman, say Didi (sister) instead of Bhaiya." },
    repeat: { move: "ask_price", target: PHRASES.askBhaiya },
  },
  {
    id: "l_numbers", kind: "numbers", skill: "hear",
    title: "2. Understand the price",
    body: "Most everyday prices are in tens. Learn these six and you can follow most answers. Tap each to hear it.",
    note: "You'll usually hear “rupaye” (rupees) after the number, and “kilo” if the price is per kilo.",
    drill: [30, 50, 20, 100, 40],
  },
  {
    id: "l_reply", kind: "phrases", skill: "reply",
    title: "3. Reply: bargain or buy",
    phrases: [
      { p: PHRASES.less, when: "Price feels high? Ask politely for a little less. “Kijiye” makes it polite." },
      { p: PHRASES.ok, when: "Happy with the price? Accept and ask for it." },
      { p: PHRASES.total, when: "Bought a few things? Ask for the total." },
    ],
    check: {
      prompt: "You've picked tomatoes and onions. You want to pay. What do you ask?",
      options: [
        { r: "Kitna hua?", correct: true, why: "“Kitna hua?” means “how much has it come to?”: the total." },
        { r: "Yeh kitne ka hai?", why: "This asks the price of one item, not your total bill." },
        { r: "Thoda kam kijiye.", why: "This asks for a discount, not the total." },
      ],
    },
  },
];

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

// ---------- POST-TEST: same three skills, NEW situations and numbers (transfer, not memory) ----------
const POST_TEST = [
  {
    id: "post_hear_audio1", skill: "hear", type: "listen",
    prompt: "A fruit seller tells you the price. What did she say?",
    audio: priceLine(30, false),
    options: [{ label: "₹3" }, { label: "₹13" }, { label: "₹30", correct: true }, { label: "₹300" }],
  },
  {
    id: "post_hear_audio2", skill: "hear", type: "listen",
    prompt: "You ask about bananas. What's the price?",
    audio: priceLine(40, true),
    options: [{ label: "₹14 a kilo" }, { label: "₹40 a kilo", correct: true }, { label: "₹4 a kilo" }, { label: "₹400 a kilo" }],
  },
  {
    id: "post_ask_build", skill: "ask", type: "build",
    prompt: "Build the question to ask a shopkeeper the price.",
    answer: ["Bhaiya,", "yeh", "kitne", "ka", "hai?"],
    extra: ["kya"],
  },
  {
    id: "post_reply_mcq", skill: "reply", type: "mcq",
    prompt: "She says “pachaas rupaye”. That's fine with you. What do you say?",
    options: [
      { r: "Theek hai, de dijiye.", correct: true },
      { r: "Thoda kam kijiye." },
      { r: "Kitna hua?" },
    ],
  },
  {
    id: "post_reply_total", skill: "reply", type: "mcq",
    prompt: "You've bought bananas and apples. You want the full amount to pay. You say…",
    options: [
      { r: "Kitna hua?", correct: true },
      { r: "Yeh kitne ka hai?" },
      { r: "Thoda aur dijiye." },
    ],
  },
  {
    id: "post_ask_speak", skill: "ask", type: "produce", move: "ask_price",
    prompt: "New stall. A woman is selling bananas. Say or type how you'd ask her the price.",
    situation: "A FEMALE fruit seller, you are pointing at bananas. Ideal: 'Didi, yeh kitne ka hai?'. Using Bhaiya for a woman is a minor slip: still counts as asking the price, but mention Didi.",
  },
];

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
  LESSON.forEach((c) => (c.breakdown || []).forEach((b) => lines.push(b)));
  lines.push(...practiceShopkeeperLines());
  [...PRE_TEST, ...POST_TEST, ...RECALL].forEach((q) => q.audio && lines.push(q.audio));
  [30, 50, 20, 100, 40].forEach((n) => lines.push({ r: cap(num(n).r) + " rupaye.", d: num(n).d + " रुपये।" }));
  const seen = new Set();
  return lines.filter((l) => { const k = l.d + "|" + (l.v || "f"); if (seen.has(k)) return false; seen.add(k); return true; });
}

function practiceShopkeeperLines() {
  return [
    { v: "m", r: "Haan ji, boliye!", d: "हाँ जी, बोलिए!", en: "Yes, tell me!" },
    { v: "m", r: "Chaalees rupaye kilo.", d: "चालीस रुपये किलो।", en: "Forty rupees a kilo." },
    { v: "m", r: "Achha, aapke liye tees rupaye.", d: "अच्छा, आपके लिए तीस रुपये।", en: "Okay, for you, thirty rupees." },
    { v: "m", r: "Ye lijiye, phir aaiyega!", d: "ये लीजिए, फिर आइएगा!", en: "Here you go, do come again!" },
  ];
}
