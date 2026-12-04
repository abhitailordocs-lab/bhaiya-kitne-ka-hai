// Gemini TTS proxy. Keeps the API key server-side, converts Gemini's raw PCM to WAV,
// and caches every generated clip in Netlify Blobs + the CDN so each line is generated once.
import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";

const MODELS = [process.env.TTS_MODEL, "gemini-2.5-flash-preview-tts", "gemini-3.1-flash-tts-preview"].filter(Boolean);
const VOICES = { f: process.env.TTS_VOICE_F || "Kore", m: process.env.TTS_VOICE_M || "Charon" };

export default async (req) => {
  const url = new URL(req.url);
  const text = (url.searchParams.get("t") || "").trim().slice(0, 160);
  const slow = url.searchParams.get("s") === "1";
  const v = url.searchParams.get("v") === "m" ? "m" : "f";
  if (!text) return new Response("missing text", { status: 400 });
  // One consistent tutor voice everywhere (v=m kept only for backwards compatibility).
  // Only Hindi (Devanagari) lines from the module are spoken: stops the endpoint being used as a free TTS service.
  if (!/^[ऀ-ॿ\s,.?!।]+$/.test(text)) return new Response("unsupported text", { status: 400 });

  const key = createHash("sha256").update(`${text}|${slow}|${v}`).digest("hex");
  let store = null;
  try { store = getStore("tts"); const hit = await store.get(key, { type: "arrayBuffer" }); if (hit) return wavResponse(hit, "blob"); } catch {}

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return new Response("TTS not configured", { status: 503 });

  const prompt = slow
    ? `Read this Hindi slowly and very clearly, pausing slightly between words, like a patient teacher: ${text}`
    : v === "m"
      ? `Say this in Hindi, naturally, like a friendly vegetable seller in Delhi talking to a customer: ${text}`
      : `Say this in Hindi, clearly and warmly, like a friendly teacher: ${text}`;

  let lastErr = "";
  for (const model of MODELS) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICES[v] } } } },
        }),
      });
      if (!r.ok) { lastErr = `${model} ${r.status} ${(await r.text()).slice(0, 200)}`; continue; }
      const j = await r.json();
      const part = j?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      if (!part) { lastErr = `${model} no audio`; continue; }
      const rate = Number((part.inlineData.mimeType || "").match(/rate=(\d+)/)?.[1] || 24000);
      const wav = pcmToWav(Buffer.from(part.inlineData.data, "base64"), rate);
      try { if (store) await store.set(key, wav); } catch {}
      return wavResponse(wav, model);
    } catch (e) { lastErr = `${model} ${e.message}`; }
  }
  console.error("tts failed", lastErr);
  return new Response("TTS failed", { status: 502 });
};

function wavResponse(buf, src) {
  return new Response(buf, {
    headers: {
      "content-type": "audio/wav",
      "cache-control": "public, max-age=86400",
      "netlify-cdn-cache-control": "public, max-age=31536000, immutable",
      "x-audio-source": src,
    },
  });
}

function pcmToWav(pcm, rate) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVE", 8);
  h.write("fmt ", 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

export const config = { path: "/api/tts" };
