// Anonymous learning events (no names, no audio, no free text beyond the learner's short answer).
import { getStore } from "@netlify/blobs";

const ALLOWED = new Set(["start", "answer", "pre_done", "lesson_view", "lesson_try", "lesson_check", "drill_done", "practice", "hint", "audio", "mic_start", "toggle_script", "complete", "recall", "analysis", "lesson_skip"]);

export default async (req) => {
  if (req.method !== "POST") return new Response("POST only", { status: 405 });
  try {
    const b = await req.json();
    if (!ALLOWED.has(b.event) || typeof b.sid !== "string") return new Response("ignored", { status: 202 });
    const sid = b.sid.replace(/[^a-z0-9]/gi, "").slice(0, 24);
    const t = Date.now();
    const rec = { sid, event: b.event, t, data: b.data || {} };
    if (JSON.stringify(rec).length > 4000) return new Response("too big", { status: 413 });
    await getStore("events-v3").setJSON(`ev/${b.event}/${t}-${sid}-${Math.random().toString(36).slice(2, 6)}`, rec);
    return new Response("ok");
  } catch (e) {
    return new Response("err", { status: 500 });
  }
};

export const config = { path: "/api/log" };
