import { getStore } from "@netlify/blobs";
import { timingSafeEqual } from "node:crypto";

const MAX_BYTES = 2_500_000;
const ID = /^[A-Za-z0-9_-]{1,40}$/;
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
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!ID.test(id)) return reply({ error: "Bad id" }, 400);

  try {
    const store = getStore("photos");

    if (req.method === "GET") {
      const buf = await store.get(id, { type: "arrayBuffer" });
      if (!buf) return new Response("Not found", { status: 404 });
      return new Response(buf, {
        headers: {
          "content-type": "image/jpeg",
          "cache-control": id === "dashboard" ? "public, max-age=60" : "public, max-age=31536000, immutable",
        },
      });
    }

    if (!ok) return reply({ error: "Unauthorized" }, 401);

    if (req.method === "POST") {
      const buf = await req.arrayBuffer();
      if (buf.byteLength < 100 || buf.byteLength > MAX_BYTES) return reply({ error: "Bad size" }, 413);
      const b = new Uint8Array(buf);
      if (b[0] !== 0xff || b[1] !== 0xd8) return reply({ error: "Not a JPEG" }, 400);
      await store.set(id, buf);
      return reply({ ok: true });
    }

    if (req.method === "DELETE") {
      if (id === "dashboard") return reply({ error: "Not allowed" }, 400);
      await store.delete(id);
      return reply({ ok: true });
    }

    return reply({ error: "Method not allowed" }, 405);
  } catch (e) {
    console.error("photo function error", e);
    return reply({ error: "Server error" }, 500);
  }
};
