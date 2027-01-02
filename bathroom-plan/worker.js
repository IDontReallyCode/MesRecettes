import { DurableObject } from "cloudflare:workers";
import { applyChange } from "./apply.js";
import page from "./page.html";

// Used once, the first time the list opens. After that the database is the list.
const SEED = [
  "Install new fan, new exhaust, pipe, and new exhaust exit in soffit",
  "Closet design",
  "Remove speakers, patch, plaster, prime, paint",
  "Shower ceiling: sanding, primer, paint",
  "Texture on wall",
  "Primer",
  "Paint ceiling",
  "Vacuum, clean floor + Schluter primer",
  "PS Ditra-Heat",
  "Ditra wire: test",
  "Ditra wire: install",
  "Floor tiles",
  "Grout on floor",
  "Paint walls to match",
  "Paint vanities",
  "Closet install",
  "Closet lights",
  "Closet door frames",
  "Install vanities",
  "Install sink",
  "Sink plumbing",
  "New vanity lights",
  "Mirrors",
  "Shower fixture: install + test",
  "Shower door",
  "Toilet install",
  "Bidet install",
  "Baseboard",
  "Vent install",
  "Vanity doors: install new hardware",
  "Vanity drawers: new hardware",
  "Closet doors install",
  "Pantry doors",
];

export class WorkOrder extends DurableObject {
  async read() {
    return (await this.ctx.storage.get("list")) ?? {
      v: 1,
      items: SEED.map((text, i) => ({ id: "s" + (i + 1), text, done: false, note: "" })),
    };
  }
  async change(ops) {
    const list = await this.read();
    for (const op of ops) if (op.t !== "add" || list.items.length < 300) applyChange(list.items, op);
    list.v++;
    await this.ctx.storage.put("list", list);
    return list;
  }
}

const str = (x, max) => typeof x === "string" && x.length <= max;
function valid(op) {
  if (!op || !str(op.id, 60) || !op.id) return false;
  switch (op.t) {
    case "add": return str(op.text, 200) && op.text.trim() !== "";
    case "done": return typeof op.value === "boolean";
    case "note": return str(op.value, 5000) && str(op.base, 20000);
    case "move": return (op.after === null || str(op.after, 60)) && Number.isInteger(op.at) && op.at >= 0;
    case "del": return true;
  }
  return false;
}

const plain = (text, status) =>
  new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
const json = (data) => Response.json(data, { headers: { "Cache-Control": "no-store" } });

export default {
  async fetch(request, env, ctx) {
    // Cloudflare Access sets this after the Google login. Without it, nothing opens.
    if (!ctx.access) return plain("Locked. Turn on Access for this project in Cloudflare (All traffic).", 401);

    const url = new URL(request.url);
    const list = env.LIST.get(env.LIST.idFromName("main"));

    if (url.pathname === "/" && request.method === "GET") {
      const nonce = crypto.randomUUID();
      const html = page.replaceAll("__NONCE__", nonce).replace("/*APPLY*/", () => applyChange.toString());
      return new Response(html, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer",
          "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`,
        },
      });
    }
    if (url.pathname === "/list" && request.method === "GET") {
      const now = await list.read();
      return json(String(now.v) === url.searchParams.get("v") ? { v: now.v } : now);
    }
    if (url.pathname === "/list" && request.method === "POST") {
      if (request.headers.get("Origin") !== url.origin) return plain("Wrong origin", 403);
      const ops = await request.json().catch(() => null);
      if (!Array.isArray(ops) || ops.length > 500 || !ops.every(valid)) return plain("Bad change", 400);
      return json(await list.change(ops));
    }
    if (url.pathname === "/copy" && request.method === "GET") {
      const { items } = await list.read();
      const text = items.map((x, i) =>
        `${i + 1}. [${x.done ? "x" : " "}] ${x.text}` + (x.note ? "\n" + x.note.split("\n").map((l) => "      " + l).join("\n") : "")).join("\n");
      const res = plain("Bathroom work order\n\n" + text + "\n", 200);
      res.headers.set("Content-Disposition", 'attachment; filename="bathroom-work-order.txt"');
      return res;
    }
    return plain("Not found", 404);
  },
};
