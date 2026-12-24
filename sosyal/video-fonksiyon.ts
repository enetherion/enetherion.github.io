// Fizik Oyun Alanı · "video" sunucu fonksiyonu (Supabase Edge Function)
// Videolar Backblaze B2'ye tarayıcıdan DOĞRUDAN yüklenir; bu fonksiyon yalnızca kısa ömürlü,
// imzalı yükleme bağlantısı verir ve yükleme bitince denetleyip veritabanına kaydeder.
// B2 anahtarı tarayıcıya hiç gitmez. Gerekli gizli değerler (Edge Functions > Secrets):
//   B2_KEY_ID, B2_APP_KEY, B2_BUCKET (ör. fizik-videolar), B2_ENDPOINT (ör. s3.eu-central-003.backblazeb2.com)
// İşlemler (POST, giriş gerekir):
//   {"a":"sign","size":N,"type":"video/mp4","thumb":true}  -> imzalı yükleme bağlantıları
//   {"a":"finish","key":..,"thumb":..,"title":..,"description":..,"science":bool,"w":..,"h":..,"dur":..,"group_id"?:..}
//   (finish ayrıca: visibility, comments_on, category, level, lang, tags[], sources[{ad,url}], sim, synthetic, license)
//   {"a":"thumb","id":N} -> yeni kapak için imzalı bağlantı; {"a":"thumbset","id":N,"thumb":..} -> kapağı değiştirir
//   {"a":"delete","id":N}            -> sahibi ya da yönetici siler (dosyalar dahil)
//   {"a":"setup"}                    -> yalnızca yönetici: depoya tarayıcıdan yükleme izni (CORS) verir
import { createClient } from "jsr:@supabase/supabase-js@2";
import { AwsClient } from "npm:aws4fetch@1.0.20";

const SITE = "https://enetherion.com";
const MAX = 200 * 1024 * 1024;           // video başına 200 MB
const MAX_DUR = 900.5;                    // 15 dakika
const PER_DAY = 5;                        // kişi başı günlük yükleme
const TOTAL_CAP = 9.5 * 1024 ** 3;        // ücretsiz 10 GB'ı aşmamak için toplam sınır
const TYPES: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };

const env = (k: string) => Deno.env.get(k) || "";
const BUCKET = env("B2_BUCKET"), ENDPOINT = env("B2_ENDPOINT").replace(/^https?:\/\//, "").replace(/\/$/, "");
const REGION = (ENDPOINT.match(/^s3\.([a-z0-9-]+)\.backblazeb2\.com$/) || [])[1] || "";
const BASE = `https://${BUCKET}.${ENDPOINT}`;
const aws = new AwsClient({ accessKeyId: env("B2_KEY_ID"), secretAccessKey: env("B2_APP_KEY"), service: "s3", region: REGION });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const fail = (m: string, s = 400) => json({ error: m }, s);
const rid = () => Date.now().toString(36) + crypto.getRandomValues(new Uint32Array(2)).reduce((a, n) => a + n.toString(36), "");
const objUrl = (key: string) => `${BASE}/${key.split("/").map(encodeURIComponent).join("/")}`;

async function presign(key: string, type: string) {
  const u = new URL(objUrl(key)); u.searchParams.set("X-Amz-Expires", "3600");
  const r = await aws.sign(new Request(u, { method: "PUT", headers: { "Content-Type": type } }), { aws: { signQuery: true } });
  return r.url;
}
// Gizli depo: izleme için kısa ömürlü imzalı okuma bağlantısı
async function presignGet(key: string, secs = 86400) {
  const u = new URL(objUrl(key)); u.searchParams.set("X-Amz-Expires", String(secs));
  const r = await aws.sign(new Request(u, { method: "GET" }), { aws: { signQuery: true } });
  return r.url;
}
async function head(key: string) {
  const r = await aws.fetch(objUrl(key), { method: "HEAD" });
  return r.ok ? Number(r.headers.get("content-length") || 0) : -1;
}
async function del(key: string) { try { await aws.fetch(objUrl(key), { method: "DELETE" }); } catch { /* yok say */ } }

// Ayrıntılar: tanınmayan değerler varsayılana düşer, asıl denetim veritabanındadır
const pick1 = (v: unknown, ok: string, def: string) => (ok.split(" ").includes(String(v)) ? String(v) : def);
function extras(b: Record<string, unknown>) {
  const tags = [...new Set((Array.isArray(b.tags) ? b.tags : []).map((t) => String(t).replace(/[<>"#,\u0000-\u001f]/g, "").trim().toLowerCase().slice(0, 30)).filter((t) => t.length >= 2))].slice(0, 12);
  const sources = (Array.isArray(b.sources) ? b.sources : []).map((s) => ({ ad: String(s?.ad || "").trim().slice(0, 120), url: String(s?.url || "").trim() }))
    .filter((s) => /^https?:\/\/[^\s"'<>]{4,390}$/.test(s.url)).slice(0, 10);
  return {
    visibility: pick1(b.visibility, "public followers private", "public"), comments_on: b.comments_on !== false,
    category: pick1(b.category, "fizik uzay kimya biyoloji matematik teknoloji dunya saglik tarih deney egitim gunluk eglence muzik oyun diger", "diger"),
    level: pick1(b.level, "herkes orta ileri", "herkes"), lang: pick1(b.lang, "tr en de es fr ar ru yok diger", "tr"),
    license: pick1(b.license, "standart ccby", "standart"), synthetic: b.synthetic === true, tags, sources,
    sim: /^[a-z-]{2,20}$/.test(String(b.sim || "")) ? String(b.sim) : null,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail("method", 405);
  if (!BUCKET || !REGION || !env("B2_KEY_ID") || !env("B2_APP_KEY")) return fail("nokey", 503);

  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* boş */ }
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));

  // İzleme bağlantıları: giriş gerekmez; gizlenmiş videolar yalnızca sahibine ve yöneticiye
  if (b.a === "urls") {
    const ids = (Array.isArray(b.ids) ? b.ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 100);
    if (!ids.length) return json({ urls: {} });
    let viewer = "", admin = false;
    const authz = req.headers.get("Authorization") || "";
    if (authz.split(".").length === 3) {
      const ud = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: authz } } });
      const { data: uu } = await ud.auth.getUser();
      if (uu?.user) { viewer = uu.user.id; const { data: ad } = await db.from("admins").select("user_id").eq("user_id", viewer).maybeSingle(); admin = !!ad; }
    }
    const { data: rows } = await db.from("videos").select("id,user_id,hidden,group_id,visibility,video_key,thumb_key").in("id", ids);
    // Grup videoları: açık (gizlenmemiş) grupta herkes, gizli grupta yalnızca üyeler
    const gids = [...new Set((rows || []).map((r) => r.group_id).filter(Boolean))];
    const gOpen = new Set<number>(), gMember = new Set<number>();
    if (gids.length) {
      const { data: gs } = await db.from("groups").select("id,privacy,hidden").in("id", gids);
      for (const g of gs || []) if (g.privacy === "open" && !g.hidden) gOpen.add(g.id);
      if (viewer) {
        const { data: ms } = await db.from("group_members").select("group_id").eq("user_id", viewer).in("group_id", gids);
        for (const m of ms || []) gMember.add(m.group_id);
      }
    }
    // Yalnızca takipçilere açık videolar
    const fol = new Set<string>();
    const owners = [...new Set((rows || []).filter((r) => r.visibility === "followers").map((r) => r.user_id))];
    if (viewer && owners.length) {
      const { data: fs } = await db.from("follows").select("followee").eq("follower", viewer).in("followee", owners);
      for (const f of fs || []) fol.add(f.followee);
    }
    const full = new Set((Array.isArray(b.full) ? b.full : []).map(Number));
    const out: Record<string, { v?: string; t?: string }> = {};
    for (const r of rows || []) {
      if (r.hidden && r.user_id !== viewer && !admin) continue;
      if (r.group_id && !admin && !gOpen.has(r.group_id) && !gMember.has(r.group_id)) continue;
      if (r.visibility !== "public" && r.user_id !== viewer && !admin && !(r.visibility === "followers" && fol.has(r.user_id))) continue;
      const o: { v?: string; t?: string } = {};
      if (r.thumb_key) o.t = await presignGet(r.thumb_key);
      if (full.has(r.id)) o.v = await presignGet(r.video_key);
      out[r.id] = o;
    }
    return json({ urls: out }, 200);
  }

  const userDb = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
  const { data: u } = await userDb.auth.getUser();
  if (!u?.user) return fail("login", 401);
  const uid = u.user.id;
  const [{ data: prof }, { data: ban }, { data: adm }] = await Promise.all([
    db.from("profiles").select("id").eq("id", uid).maybeSingle(),
    db.from("bans").select("user_id").eq("user_id", uid).maybeSingle(),
    db.from("admins").select("user_id").eq("user_id", uid).maybeSingle(),
  ]);
  if (!prof) return fail("profile", 403);
  const isAdmin = !!adm;

  if (b.a === "setup") {
    if (!isAdmin) return fail("forbidden", 403);
    // B2 yerel API ile depoya CORS kuralı: yalnızca bu siteden yükleme ve okuma
    const auth = await fetch("https://api.backblazeb2.com/b2api/v3/b2_authorize_account", {
      headers: { Authorization: "Basic " + btoa(env("B2_KEY_ID") + ":" + env("B2_APP_KEY")) } });
    const a = await auth.json();
    if (!auth.ok) return fail("b2auth: " + (a.message || auth.status), 502);
    const api = a.apiInfo?.storageApi; const accountId = a.accountId;
    const lb = await fetch(`${api.apiUrl}/b2api/v3/b2_list_buckets`, { method: "POST", headers: { Authorization: a.authorizationToken },
      body: JSON.stringify({ accountId, bucketName: BUCKET }) });
    const lj = await lb.json(); const bucket = lj.buckets?.[0];
    if (!bucket) return fail("bucket: " + (lj.message || "bulunamadı"), 502);
    const ub = await fetch(`${api.apiUrl}/b2api/v3/b2_update_bucket`, { method: "POST", headers: { Authorization: a.authorizationToken },
      body: JSON.stringify({ accountId, bucketId: bucket.bucketId, corsRules: [{
        corsRuleName: "siteYukleme", allowedOrigins: [SITE, "https://enetherion.github.io", "http://localhost:8080"],
        allowedOperations: ["s3_put", "s3_get", "s3_head"], allowedHeaders: ["*"], exposeHeaders: ["ETag"], maxAgeSeconds: 3600 }],
      // Silinen dosyaların eski sürümleri 1 gün sonra gerçekten silinsin (yer kaplamasın)
      lifecycleRules: [{ fileNamePrefix: "", daysFromHidingToDeleting: 1, daysFromUploadingToHiding: null }] }) });
    const uj = await ub.json();
    if (!ub.ok) return fail("cors: " + (uj.message || ub.status), 502);
    return json({ ok: true, bucketType: bucket.bucketType });
  }

  if (b.a === "sign") {
    if (ban) return fail("banned", 403);
    const size = Number(b.size), type = String(b.type || "");
    if (!TYPES[type]) return fail("type");
    if (!(size > 0 && size <= MAX)) return fail("size");
    const since = new Date(Date.now() - 864e5).toISOString();
    const [{ count: today }, { data: sum }, { data: stale }] = await Promise.all([
      db.from("videos").select("id", { count: "exact", head: true }).eq("user_id", uid).gte("created_at", since),
      db.from("videos").select("size_bytes"),
      db.from("video_uploads").select("key").eq("user_id", uid).lt("created_at", new Date(Date.now() - 2 * 3600e3).toISOString()),
    ]);
    if (!isAdmin && (today || 0) >= PER_DAY) return fail("daily");
    const total = (sum || []).reduce((s, r: { size_bytes: number }) => s + Number(r.size_bytes), 0);
    if (total + size > TOTAL_CAP) return fail("full");
    for (const s of stale || []) { await del(s.key); await db.from("video_uploads").delete().eq("key", s.key); }
    const id = rid(), key = `v/${uid}/${id}.${TYPES[type]}`, tkey = `v/${uid}/${id}.webp`;
    await db.from("video_uploads").insert([{ key, user_id: uid }, { key: tkey, user_id: uid }]);
    return json({ key, url: await presign(key, type), thumb: tkey, thumbUrl: b.thumb ? await presign(tkey, "image/webp") : null });
  }

  if (b.a === "finish") {
    if (ban) return fail("banned", 403);
    const key = String(b.key || ""), tkey = b.thumb ? String(b.thumb) : null;
    const pre = `v/${uid}/`;
    if (!key.startsWith(pre) || !/^v\/[0-9a-f-]{36}\/[0-9a-z]+\.(mp4|webm|mov)$/.test(key)) return fail("key");
    if (tkey && (!tkey.startsWith(pre) || !/^v\/[0-9a-f-]{36}\/[0-9a-z]+\.webp$/.test(tkey))) return fail("key");
    const { data: up } = await db.from("video_uploads").select("key").eq("key", key).eq("user_id", uid).maybeSingle();
    if (!up) return fail("key");
    const size = await head(key);
    if (size <= 0) return fail("missing");
    if (size > MAX) { await del(key); if (tkey) await del(tkey); await db.from("video_uploads").delete().in("key", [key, tkey || key]); return fail("size"); }
    const tsize = tkey ? await head(tkey) : -1;
    if (tkey && tsize > 2 * 1024 * 1024) { await del(tkey); }
    const dur = Number(b.dur), w = Math.round(Number(b.w)), h = Math.round(Number(b.h));
    if (!(dur > 0 && dur <= MAX_DUR) || !(w >= 16 && h >= 16)) { await del(key); if (tkey) await del(tkey); return fail("meta"); }
    let gid: number | null = null;
    if (b.group_id != null) {
      gid = Number(b.group_id);
      const { data: gm } = await db.from("group_members").select("user_id").eq("group_id", gid).eq("user_id", uid).maybeSingle();
      if (!Number.isInteger(gid) || !gm) { await del(key); if (tkey) await del(tkey); await db.from("video_uploads").delete().in("key", [key, tkey || key]); return fail("group", 403); }
    }
    const row = {
      user_id: uid, group_id: gid, title: String(b.title || "").trim().slice(0, 120), description: String(b.description || "").trim().slice(0, 3000),
      sci_status: b.science && !gid ? "pending" : "none", video_url: objUrl(key), video_key: key,
      thumb_url: tkey && tsize > 0 && tsize <= 2 * 1024 * 1024 ? objUrl(tkey) : null, thumb_key: tkey && tsize > 0 ? tkey : null,
      w: Math.min(w, 8192), h: Math.min(h, 8192), duration: Math.max(1, Math.round(dur)), size_bytes: size, ...extras(b),
    };
    const { data: v, error } = await db.from("videos").insert(row).select("id").single();
    if (error) return fail(error.message.includes("title") ? "title" : "db");
    await db.from("video_uploads").delete().in("key", [key, tkey || key]);
    return json({ id: v.id });
  }

  if (b.a === "thumb" || b.a === "thumbset") {
    if (ban) return fail("banned", 403);
    const { data: v } = await db.from("videos").select("id,user_id,thumb_key").eq("id", Number(b.id)).maybeSingle();
    if (!v || v.user_id !== uid) return fail("forbidden", 403);
    if (b.a === "thumb") {
      const k = `v/${uid}/${rid()}.webp`; await db.from("video_uploads").insert({ key: k, user_id: uid });
      return json({ thumb: k, thumbUrl: await presign(k, "image/webp") });
    }
    const k = String(b.thumb || "");
    const { data: up } = await db.from("video_uploads").select("key").eq("key", k).eq("user_id", uid).maybeSingle();
    if (!up || !/^v\/[0-9a-f-]{36}\/[0-9a-z]+\.webp$/.test(k)) return fail("key");
    const n = await head(k); if (n <= 0) return fail("missing");
    if (n > 2 * 1024 * 1024) { await del(k); return fail("size"); }
    const { error } = await db.from("videos").update({ thumb_key: k, thumb_url: objUrl(k) }).eq("id", v.id);
    if (error) return fail("db");
    await db.from("video_uploads").delete().eq("key", k); if (v.thumb_key) await del(v.thumb_key);
    return json({ ok: true });
  }

  if (b.a === "delete") {
    const id = Number(b.id);
    const { data: v } = await db.from("videos").select("id,user_id,title,group_id,video_key,thumb_key").eq("id", id).maybeSingle();
    if (!v) return fail("notfound", 404);
    let gmod = false;
    if (v.group_id && v.user_id !== uid && !isAdmin) {
      const { data: gm } = await db.from("group_members").select("role").eq("group_id", v.group_id).eq("user_id", uid).maybeSingle();
      gmod = !!gm && (gm.role === "owner" || gm.role === "mod");
    }
    if (v.user_id !== uid && !isAdmin && !gmod) return fail("forbidden", 403);
    await del(v.video_key); if (v.thumb_key) await del(v.thumb_key);
    await db.from("videos").delete().eq("id", id);
    if (isAdmin && v.user_id !== uid) {
      await db.from("admin_log").insert({ admin_id: uid, action: "video_delete", target: `video #${id} ${String(v.title).slice(0, 60)}`, reason: String(b.why || "").slice(0, 200) });
    }
    return json({ ok: true });
  }
  return fail("action");
});
