// Aggregates learning events into the numbers that show whether the module teaches.
import { getStore } from "@netlify/blobs";

async function readAll(store, prefix, limit = 3000) {
  const { blobs } = await store.list({ prefix });
  const keys = blobs.slice(-limit).map((b) => b.key);
  const out = [];
  for (let i = 0; i < keys.length; i += 25) {
    const chunk = await Promise.all(keys.slice(i, i + 25).map((k) => store.get(k, { type: "json" }).catch(() => null)));
    out.push(...chunk.filter(Boolean));
  }
  return out;
}
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);

export default async (req) => {
  const need = process.env.STATS_KEY;
  if (need && new URL(req.url).searchParams.get("key") !== need) return new Response("forbidden", { status: 403 });
  const store = getStore("events-v4");
  const [starts, completes, answers, practice, recalls, hints] = await Promise.all(
    ["start", "complete", "answer", "practice", "recall", "hint"].map((e) => readAll(store, `ev/${e}/`))
  );
  const exclude = new Set((process.env.STATS_EXCLUDE || "").split(",").filter(Boolean));
  const keep = (x) => !exclude.has(x.sid);
  const S = starts.filter(keep), C = completes.filter(keep), A = answers.filter(keep), P = practice.filter(keep), R = recalls.filter(keep);

  const skills = ["listen", "read", "speak"];
  const pre = C.map((c) => c.data.pre), post = C.map((c) => c.data.post);
  const gains = C.map((c) => { const p = c.data.pre.total, q = c.data.post.total; return p >= 1 ? null : (q - p) / (1 - p); }).filter((x) => x != null);

  const items = {};
  A.forEach((a) => { const k = `${a.data.phase}:${a.data.item}`; items[k] ||= { phase: a.data.phase, item: a.data.item, skill: a.data.skill, n: 0, correct: 0, unsure: 0, ms: [] }; const it = items[k]; it.n++; if (a.data.correct) it.correct++; if (a.data.unsure) it.unsure++; it.ms.push(a.data.ms); });
  const itemRows = Object.values(items).map((it) => ({ ...it, pctCorrect: r2(it.correct / it.n), pctUnsure: r2(it.unsure / it.n), medianSec: r2((it.ms.sort((a, b) => a - b)[Math.floor(it.ms.length / 2)] || 0) / 1000), ms: undefined }));

  const steps = {};
  P.forEach((p) => { const k = p.data.step; steps[k] ||= { step: k, attempts: 0, correct: 0, firstTry: 0, sessions: new Set() }; const s = steps[k]; s.attempts++; if (p.data.correct) s.correct++; if (p.data.correct && !p.data.tries) s.firstTry++; s.sessions.add(p.sid); });
  const stepRows = Object.values(steps).map((s) => ({ step: s.step, sessions: s.sessions.size, attempts: s.attempts, firstTrySuccess: r2(s.firstTry / Math.max(1, s.sessions.size)), aiGraded: undefined }));

  const byLang = {};
  S.forEach((s) => { const l = s.data.lang || "?"; byLang[l] ||= { started: 0, completed: 0 }; byLang[l].started++; });
  C.forEach((c) => { const l = c.data.lang || "?"; byLang[l] ||= { started: 0, completed: 0 }; byLang[l].completed++; });

  const body = {
    sessionsStarted: S.length,
    sessionsCompleted: C.length,
    completionRate: r2(C.length / Math.max(1, S.length)),
    avgPre: r2(avg(pre.map((x) => x.total))),
    avgPost: r2(avg(post.map((x) => x.total))),
    avgNormalisedGain: r2(avg(gains)),
    perSkill: Object.fromEntries(skills.map((k) => [k, { pre: r2(avg(pre.map((x) => x[k]))), post: r2(avg(post.map((x) => x[k]))) }])),
    unsure: { pre: r2(avg(pre.map((x) => x.unsure))), post: r2(avg(post.map((x) => x.unsure))) },
    confidence: { pre: r2(avg(C.map((c) => c.data.confPre))), post: r2(avg(C.map((c) => c.data.confPost))) },
    medianMinutes: r2(((a) => a.length ? a[Math.floor(a.length / 2)] : null)(C.map((c) => c.data.mins).filter((m) => m != null && m < 120).sort((a, b) => a - b))),
    avgHints: r2(avg(C.map((c) => c.data.hints))),
    recall: { n: R.length, avgScore: r2(avg(R.map((r) => r.data.score.total))), avgHoursAfter: r2(avg(R.map((r) => r.data.hoursSince).filter((x) => x != null))) },
    practiceSteps: stepRows,
    items: itemRows.sort((a, b) => (a.phase + a.item).localeCompare(b.phase + b.item)),
    byLanguage: byLang,
    byFormOrder: Object.fromEntries(["AB", "BA"].map((o) => { const cs = C.filter((c) => c.data.order === o); return [o, { n: cs.length, pre: r2(avg(cs.map((c) => c.data.pre.total))), post: r2(avg(cs.map((c) => c.data.post.total))) }]; })),
    byExplanationLanguage: (() => { const g = {}; C.forEach((c) => { const k = c.data.tl || "en"; (g[k] ||= []).push(c.data.post.total - c.data.pre.total); }); return Object.fromEntries(Object.entries(g).map(([k, v]) => [k, { n: v.length, avgGain: r2(avg(v)) }])); })(),
    hintsUsed: hints.length,
    generatedAt: new Date().toISOString(),
  };
  return new Response(JSON.stringify(body, null, 2), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
};

export const config = { path: "/api/stats" };
