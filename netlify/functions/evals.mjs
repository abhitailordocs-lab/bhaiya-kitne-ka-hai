// Stores and returns grader eval runs, so results can be compared across prompt versions.
import { getStore } from "@netlify/blobs";

export default async (req) => {
  const store = getStore("evals");
  if (req.method === "POST") {
    let body; try { body = await req.json(); } catch { return new Response("bad json", { status: 400 }); }
    if (!Array.isArray(body.rows) || body.rows.length > 100) return new Response("bad run", { status: 400 });
    const run = { at: new Date().toISOString(), summary: body.summary || {}, rows: body.rows.slice(0, 100) };
    if (JSON.stringify(run).length > 200000) return new Response("too big", { status: 413 });
    await store.setJSON(`runs/${Date.now()}`, run);
    return new Response("saved");
  }
  const { blobs } = await store.list({ prefix: "runs/" });
  const keys = blobs.map((b) => b.key).sort().slice(-10);
  const runs = (await Promise.all(keys.map((k) => store.get(k, { type: "json" }).catch(() => null)))).filter(Boolean);
  const full = new URL(req.url).searchParams.get("full") === "1";
  return new Response(JSON.stringify({ runs: runs.map((r, i) => (full || i === runs.length - 1 ? r : { at: r.at, summary: r.summary })) }, null, 2), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
};

export const config = { path: "/api/evals" };
