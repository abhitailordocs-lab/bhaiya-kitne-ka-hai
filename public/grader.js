// Offline rule-based grader. The app uses it when the AI is unavailable, and /evals.html uses it as the baseline the AI must beat.
function normalise(s) {
  const map = [["कैसा", "kaisa"], ["कैसे", "kaise"], ["क्या", "kya"], ["कहाँ", "kahaan"], ["कितने", "kitne"], ["कितना", "kitna"], ["कितनी", "kitni"], ["का", "ka"], ["की", "ki"], ["के", "ke"], ["है", "hai"], ["हुआ", "hua"], ["कम", "kam"], ["ठीक", "theek"], ["दीजिए", "dijiye"], ["दीजिये", "dijiye"], ["दे", "de"], ["दो", "do"], ["भैया", "bhaiya"], ["भइया", "bhaiya"], ["दीदी", "didi"], ["यह", "yeh"], ["ये", "yeh"], ["कीजिए", "kijiye"], ["कीजिये", "kijiye"], ["थोड़ा", "thoda"], ["हाँ", "haan"], ["महंगा", "mehenga"], ["महँगा", "mehenga"], ["ज़्यादा", "zyada"], ["ज्यादा", "zyada"], ["हुए", "hue"]];
  let x = " " + s.toLowerCase().replace(/[?.,!।]/g, " ") + " ";
  map.forEach(([a, b]) => { x = x.split(a).join(b); });
  return x.replace(/\s+/g, " ");
}
function detectMove(t) {
  if (/kit+n[aeiy]{1,2}\s*hu?[aeo]\b/.test(t)) return "ask_total";
  if (/\bkit+n(?:[aei]|ey)\s+k[aei]\b/.test(t) || /\b(rate|daam|bhaav|bhav)\b/.test(t)) return "ask_price";
  if (/\bkam\b/.test(t) || /\b(mehe?nga|zyada|jyada)\b/.test(t)) return "bargain";
  if (/(th?ee?k|thik|tik)\s*hai|\bde\s*(do|dijiye|dijie|dena)\b|\bhaan\b|\bok(ay)?\b/.test(t)) return "accept";
  return "other";
}
const MOVE_LINE = { ask_price: PHRASES.askBhaiya, ask_total: PHRASES.total, bargain: PHRASES.less, accept: PHRASES.ok };
function ruleGrade(expected, situation, texts) {
  const exp = [].concat(expected);
  let best = "other";
  for (const tx of texts) { const m = detectMove(normalise(tx)); if (exp.includes(m)) { best = m; break; } if (best === "other") best = m; }
  const correct = exp.includes(best);
  const female = /female|woman|didi/i.test(situation || "");
  const t0 = normalise(texts[0] || "");
  let feedback;
  let better = MOVE_LINE[exp[0]];
  if (exp[0] === "ask_price" && female) better = PHRASES.askDidi;
  if (correct) {
    feedback = "Nice, that works.";
    if (best === "ask_price" && female && /bhaiya/.test(t0)) feedback = "That asks the price. Since she's a woman, say “Didi” instead of “Bhaiya”.";
    if (best === "ask_price" && !/bhaiya|didi/.test(t0)) feedback = "That asks the price. Adding “Bhaiya” or “Didi” makes it sound friendly and natural.";
  } else {
    const said = { ask_total: "That asks for the total bill.", bargain: "That asks for a lower price.", accept: "That accepts the price.", ask_price: "That asks the price." }[best];
    if (/kaisa|kaise/.test(t0)) feedback = "“Kaisa” means “how / what kind”, so this asks what it's like, not the price. Use “kitne ka hai”.";
    else if (/\bkya hai\b/.test(t0)) feedback = "“Kya hai?” means “what is it?”. To ask the price, use “kitne ka hai”.";
    else feedback = (said ? said + " " : "Not quite. ") + "Try the line below.";
  }
  return { move: best, correct, feedback, better };
}

