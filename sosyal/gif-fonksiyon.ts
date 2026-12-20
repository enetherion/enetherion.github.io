// Fizik Oyun Alanı · "gif" sunucu fonksiyonu (Supabase Edge Function)
// KLIPY GIF aramasını sunucu üzerinden yapar; KLIPY anahtarı tarayıcıya hiç gitmez.
// Anahtar Supabase panelinde Edge Functions > Secrets altında KLIPY_KEY adıyla saklanır.
// İstek: {"q": "kara delik", "page": 1}  (q boşsa popüler GIF'ler)
// Yanıt: {"items": [{"id","url","prev","w","h","title"}], "next": true|false}
// Yalnızca giriş yapmış kullanıcılar arayabilir (JWT doğrulaması AÇIK).
import { createClient } from "jsr:@supabase/supabase-js@2";

const KEY = Deno.env.get("KLIPY_KEY") || "";
const MEDIA = /^https:\/\/static[0-9]?\.klipy\.com\/[^\s"'<>]{1,400}$/;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

// Kısa süreli önbellek: aynı arama 10 dakika boyunca KLIPY'ye tekrar sorulmaz
const cache = new Map<string, { t: number; v: unknown }>();

type Size = { url?: string; width?: number; height?: number };
function pick(file: Record<string, Record<string, Size>> | undefined, sizes: string[], fmts: string[]): Size | null {
  if (!file) return null;
  for (const s of sizes) for (const f of fmts) {
    const v = file[s]?.[f];
    if (v && typeof v.url === "string" && MEDIA.test(v.url)) return v;
  }
  return null;
}
// KLIPY yanıtındaki GIF listesini bul (biçim değişse de dayanıklı olsun)
function findList(o: unknown): unknown[] {
  if (Array.isArray(o)) return o;
  if (o && typeof o === "object") {
    const r = o as Record<string, unknown>;
    for (const k of ["data", "results", "items"]) if (Array.isArray(r[k])) return r[k] as unknown[];
    for (const k of ["data", "results"]) if (r[k] && typeof r[k] === "object") { const x = findList(r[k]); if (x.length) return x; }
  }
  return [];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  // Giriş kontrolü
  const auth = req.headers.get("Authorization") || "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return json({ error: "login" }, 401);
  if (!KEY) return json({ error: "nokey" }, 503);

  let body: { q?: unknown; page?: unknown; lang?: unknown } = {};
  try { body = await req.json(); } catch { /* boş */ }
  const q = typeof body.q === "string" ? body.q.trim().slice(0, 60) : "";
  const page = Math.min(Math.max(parseInt(String(body.page || 1)) || 1, 1), 20);
  const locale = body.lang === "en" ? "us" : "tr";
  const ck = `${q.toLowerCase()}|${page}|${locale}`;
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.t < 600_000) return json(hit.v);

  const params = new URLSearchParams({ page: String(page), per_page: "24", locale, content_filter: "high", customer_id: u.user.id });
  if (q) params.set("q", q);
  const url = `https://api.klipy.com/api/v1/${encodeURIComponent(KEY)}/gifs/${q ? "search" : "trending"}?${params}`;
  let raw: Record<string, unknown>;
  try {
    const r = await fetch(url, { headers: { Accept: "application/json" } });
    if (!r.ok) return json({ error: "upstream", status: r.status }, 502);
    raw = await r.json();
  } catch { return json({ error: "upstream" }, 502); }

  const items = [];
  for (const it of findList(raw?.data ?? raw) as Record<string, unknown>[]) {
    if (!it || typeof it !== "object" || (it.type && it.type !== "gif")) continue; // reklamları atla
    const file = it.file as Record<string, Record<string, Size>> | undefined;
    const full = pick(file, ["md", "sm", "hd"], ["webp", "gif"]);
    const prev = pick(file, ["sm", "xs", "md"], ["webp", "gif"]);
    if (!full) continue;
    items.push({
      id: String(it.slug ?? it.id ?? "").slice(0, 120),
      url: full.url, prev: (prev || full).url,
      w: Number(full.width) || 0, h: Number(full.height) || 0,
      title: typeof it.title === "string" ? it.title.slice(0, 100) : "",
    });
  }
  const d = (raw?.data ?? {}) as Record<string, unknown>;
  const out = { items, next: d.has_next === true || items.length >= 24 };
  cache.set(ck, { t: Date.now(), v: out });
  if (cache.size > 500) cache.clear();
  return json(out);
});
