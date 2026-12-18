import { getStore } from "@netlify/blobs";
import { timingSafeEqual } from "node:crypto";

const MAX_CHARS = 400_000;
const reply = (body, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

const same = (a, b) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export default async (req) => {
  const expected = (process.env.EDIT_PIN || "").trim();
  const pin = (req.headers.get("x-edit-pin") || "").trim();
  const ok = !!expected && same(pin, expected);

  try {
    const store = getStore("tracker");

    if (req.method === "POST") {
      if (!ok) return reply({ error: "Unauthorized" }, 401);
      let body;
      try { body = await req.json(); } catch { return reply({ error: "Invalid JSON" }, 400); }
      const s = body && body.s;
      if (!s || typeof s !== "object" || Array.isArray(s) || !Array.isArray(s.acts) || s.acts.length > 300)
        return reply({ error: "Invalid data" }, 400);
      if (JSON.stringify(s).length > MAX_CHARS) return reply({ error: "Data too large" }, 413);
      await store.setJSON("state", { s, ts: Date.now() });
      return reply({ ok: true });
    }

    if (req.method !== "GET") return reply({ error: "Method not allowed" }, 405);
    const d = await store.get("state", { type: "json" });
    return reply({ s: d ? d.s : null, ts: d ? d.ts : 0, editor: ok, configured: !!expected });
  } catch (e) {
    console.error("data function error", e);
    return reply({ error: "Server error" }, 500);
  }
};
