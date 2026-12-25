// Enetherion · "dosya-yedek" sunucu fonksiyonu (Supabase Edge Function). JWT doğrulaması AÇIK;
// ayrıca yalnızca veritabanındaki gece işi çağırır; "x-yedek" başlığındaki parola tutmazsa hiçbir şey yapmaz.
// Kaynak: Supabase dosyaları (media, avatars, dm, snapshots) ve Cloudflare R2 videoları. Hedef: Backblaze B2'deki gizli depo.
// Fotoğraf ve mesaj ekleri AES-256-GCM ile şifrelenip "yedek/<yer>/<yol>.enc" adıyla, videolar R2'deki adıyla saklanır.
//   {"a":"yedekle"}  yeni dosyaları kopyalar, 25 günden önce silinmiş olanları yedekten kaldırır
//   {"a":"sina"}     rastgele yedekleri açıp aslıyla karşılaştırır
//   {"a":"prova"}    deneme dosyasıyla tam tur: yükle, yedekle, sil, geri getir, karşılaştır, temizle
//   {"a":"say"}      depodaki dosyaları sayar, kaydı olmayan artıkları bildirir
//   {"a":"geri"}     canlıda eksik dosyaları yedekten geri koyar; "kaynak"/"yol" ile daraltılır, "silinen":"2026-12-25" o günden sonra silinenleri de katar
import { createClient } from "npm:@supabase/supabase-js@2";
import { AwsClient } from "npm:aws4fetch@1.0.20";
const env = (k: string) => Deno.env.get(k) || "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const TAVAN = 9.5e9, SURE = 85e3, PARCA = 16 * 1024 * 1024;   // Backblaze'in ücretsiz 10 GB'ı aşılmaz
type Depo = { base: string; aws: AwsClient };
type Dosya = { kaynak: string; yol: string; boyut: number; tip: string; sahip: string | null; ozet?: string | null };
const host = (k: string) => env(k).replace(/^https?:\/\//, "").replace(/\/.*$/, "");
function depo(ad: "R2" | "B2"): Depo | null {
  const e = host(ad + "_ENDPOINT"), b = env(ad + "_BUCKET"), id = env(ad + "_KEY_ID"), sec = env(ad === "R2" ? "R2_SECRET" : "B2_APP_KEY");
  const region = ad === "R2" ? "auto" : (e.match(/^s3\.([a-z0-9-]+)\.backblazeb2\.com$/) || [])[1] || "";
  return region && e && b && id && sec ? { base: `https://${b}.${e}`, aws: new AwsClient({ accessKeyId: id, secretAccessKey: sec, service: "s3", region }) } : null;
}
const R2 = depo("R2"), B2 = depo("B2");
const url = (key: string, d: Depo) => `${d.base}/${key.split("/").map(encodeURIComponent).join("/")}`;
async function istek(d: Depo, u: string, o: RequestInit = {}) { const r = await d.aws.fetch(u, o); if (!r.ok) { const y = (await r.text().catch(() => "")).match(/<Message>([^<]*)/); throw new Error(`${d === B2 ? "B2" : "R2"} ${o.method || "GET"} ${r.status}${y ? " " + y[1].slice(0, 90) : ""}`); } return r; }
// Dosya boyutu, yoksa -1. Backblaze'de okuma günde 1 GB ile sınırlı ve dolunca HEAD de reddedilir; bu yüzden orada depo listesinden bakılır
async function boy(key: string, d: Depo) {
  if (d === B2) {
    const y = await (await istek(d, `${d.base}/?list-type=2&max-keys=1&prefix=${encodeURIComponent(key)}`)).text(), k = (y.match(/<Key>([^<]+)</) || [])[1];
    return k === key ? Number((y.match(/<Size>(\d+)</) || [])[1]) : -1;
  }
  const r = await d.aws.fetch(url(key, d), { method: "HEAD" }); if (r.ok) return Number(r.headers.get("content-length") || 0); if (r.status === 404) return -1; throw new Error("R2 boyut " + r.status);
}
const bos = async (r: Response) => { await r.arrayBuffer(); };
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const ozet = async (b: BufferSource) => hex(await crypto.subtle.digest("SHA-256", b));

// Depodan depoya parça parça: bellek dolmaz. Aynı boyutta varsa kopyalamaz
async function kopyala(key: string, tip: string, a: Depo, z: Depo) {
  const n = await boy(key, a); if (n <= 0) throw new Error("kaynak yok"); if (await boy(key, z) === n) return n;
  const oku = async (i: number, j: number) => { const b = await (await istek(a, url(key, a), { headers: { Range: `bytes=${i}-${j}` } })).arrayBuffer(); if (b.byteLength !== j - i + 1) throw new Error("eksik okuma"); return b; };
  const u = url(key, z), h = { "Content-Type": tip || "application/octet-stream" };
  if (n <= PARCA) await bos(await istek(z, u, { method: "PUT", headers: h, body: await oku(0, n - 1) }));
  else {
    const id = ((await (await istek(z, u + "?uploads", { method: "POST", headers: h })).text()).match(/<UploadId>([^<]+)</) || [])[1]; if (!id) throw new Error("parçalı yükleme açılmadı");
    const q = "uploadId=" + encodeURIComponent(id);
    try {
      let x = "";
      for (let i = 0, p = 1; i < n; i += PARCA, p++) { const r = await istek(z, `${u}?partNumber=${p}&${q}`, { method: "PUT", body: await oku(i, Math.min(n, i + PARCA) - 1) }); x += `<Part><PartNumber>${p}</PartNumber><ETag>${r.headers.get("etag")}</ETag></Part>`; await bos(r); }
      const c = await (await istek(z, `${u}?${q}`, { method: "POST", body: `<CompleteMultipartUpload>${x}</CompleteMultipartUpload>` })).text(); if (c.includes("<Error>")) throw new Error("birleştirme");
    } catch (e) { await z.aws.fetch(`${u}?${q}`, { method: "DELETE" }).then(bos, () => {}); throw e; }
  }
  if (await boy(key, z) !== n) throw new Error("boyut tutmadı"); return n;
}

let anahtar: CryptoKey;
const ad = (d: { kaynak: string; yol: string }) => d.kaynak === "r2" ? d.yol : `yedek/${d.kaynak}/${d.yol}.enc`;
const ek = (d: Dosya) => new TextEncoder().encode(d.kaynak + "/" + d.yol);   // şifreye dosyanın yeri de bağlanır: karışan dosya açılmaz
async function canli(d: Dosya) { const { data, error } = await db.storage.from(d.kaynak).download(d.yol); if (error || !data) throw new Error("okunamadı"); return await data.arrayBuffer(); }
async function yedekle(d: Dosya) {
  let n: number, o: string | null = null;
  if (d.kaynak === "r2") n = await kopyala(d.yol, d.tip, R2!, B2!);
  else {
    const ham = await canli(d), iv = crypto.getRandomValues(new Uint8Array(12)); o = await ozet(ham); n = ham.byteLength;
    const s = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: ek(d) }, anahtar, ham)), g = new Uint8Array(12 + s.length); g.set(iv); g.set(s, 12);
    await bos(await istek(B2!, url(ad(d), B2!), { method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: g }));
  }
  const { error } = await db.from("dosya_yedek").upsert({ kaynak: d.kaynak, yol: d.yol, boyut: n, tip: d.tip, sahip: d.sahip, ozet: o, yedeklendi: new Date().toISOString(), silindi: null }); if (error) throw new Error("kayıt");
  return n;
}
async function ac(d: Dosya) {
  const g = new Uint8Array(await (await istek(B2!, url(ad(d), B2!))).arrayBuffer());
  const ham = await crypto.subtle.decrypt({ name: "AES-GCM", iv: g.slice(0, 12), additionalData: ek(d) }, anahtar, g.slice(12));
  if (d.ozet && await ozet(ham) !== d.ozet) throw new Error("özet tutmadı"); return ham;
}
async function geri(d: Dosya) {
  if (d.kaynak === "r2") { await kopyala(d.yol, d.tip, B2!, R2!); return; }
  const { error } = await db.storage.from(d.kaynak).upload(d.yol, await ac(d), { contentType: d.tip, upsert: false }); if (error) throw new Error("geri yazılamadı: " + error.message);
}
const varMi = async (d: Dosya) => d.kaynak === "r2" ? await boy(d.yol, R2!) > 0 : !!(await db.storage.from(d.kaynak).exists(d.yol)).data;
// Backblaze'de düz silme dosyayı yalnızca gizler; gerçekten gitmesi için her sürüm kimliğiyle silinir
type Surum = { key: string; id: string; boyut: number; son: boolean; isaret: boolean };
async function surumler(onek: string): Promise<Surum[]> {
  const l: Surum[] = []; let ek2 = "";
  for (let i = 0; i < 20; i++) {
    const y = await (await istek(B2!, `${B2!.base}/?versions&max-keys=1000&prefix=${encodeURIComponent(onek)}${ek2}`)).text(), al = (x: string, t: string) => (x.match(new RegExp(`<${t}>([^<]*)<`)) || [])[1] || "";
    for (const m of y.matchAll(/<(Version|DeleteMarker)>([\s\S]*?)<\/\1>/g)) l.push({ key: al(m[2], "Key").replace(/&amp;/g, "&"), id: al(m[2], "VersionId"), boyut: Number(al(m[2], "Size") || 0), son: al(m[2], "IsLatest") === "true", isaret: m[1] === "DeleteMarker" });
    if (al(y, "IsTruncated") !== "true") return l;
    ek2 = `&key-marker=${encodeURIComponent(al(y, "NextKeyMarker"))}&version-id-marker=${encodeURIComponent(al(y, "NextVersionIdMarker"))}`;
  }
  throw new Error("sürüm listesi çok uzun");
}
const yedektenSil = async (d: { kaynak: string; yol: string }) => {
  for (const v of await surumler(ad(d))) if (v.key === ad(d)) await bos(await istek(B2!, `${url(v.key, B2!)}?versionId=${encodeURIComponent(v.id)}`, { method: "DELETE" }));
  if ((await surumler(ad(d))).some((v) => v.key === ad(d))) throw new Error("yedekten silinemedi"); await db.from("dosya_yedek").delete().eq("kaynak", d.kaynak).eq("yol", d.yol);
};
const doldu = (e: unknown) => /cap exceeded/.test((e as Error).message);   // Backblaze günlük ücretsiz indirme hakkı (1 GB) bitti; 00:00 UTC'de yenilenir
const kisa = (d: { kaynak: string; yol: string }, e: unknown) => `${d.kaynak} …${d.yol.slice(-14)}: ${(e as Error).message}`.slice(0, 160);

// Sunucu tek seferde en çok 1000 satır verir; kayıtların tamamı sayfa sayfa okunur
async function kayitlar(b: Record<string, unknown> = {}): Promise<Dosya[]> {
  const l: Dosya[] = [];
  for (;;) {
    let q = db.from("dosya_yedek").select("*"); if (b.kaynak) q = q.eq("kaynak", String(b.kaynak)); if (b.yol) q = q.eq("yol", String(b.yol));
    if (!b.hepsi) q = b.silinen ? q.or(`silindi.is.null,silindi.gte.${new Date(String(b.silinen)).toISOString()}`) : q.is("silindi", null);
    const { data, error } = await q.order("boyut").order("kaynak").order("yol").range(l.length, l.length + 999); if (error) throw new Error("kayıtlar: " + error.message);
    l.push(...(data as Dosya[])); if (data.length < 1000) return l;
  }
}

const ISLER: Record<string, (b: Record<string, unknown>) => Promise<Record<string, unknown>>> = {
  async yedekle() {
    const { data, error } = await db.rpc("dosya_yedek_esitle"); if (error) throw new Error("liste: " + error.message);
    const bas = Date.now(), hata: string[] = []; let yeni = 0, bayt = 0, toplam = Number(data.bayt), silinen = 0, kalan = 0; const bozuk: Record<string, number> = {};   // bir kaynak üst üste hata verirse yalnızca o atlanır
    for (const d of data.bekleyen as Dosya[]) {
      if (Date.now() - bas > SURE || (bozuk[d.kaynak] || 0) > 4) { kalan++; continue; }
      if (toplam + d.boyut > TAVAN) { kalan++; if (!hata.includes("yedek deposu doldu")) hata.push("yedek deposu doldu"); continue; }
      try { const n = await yedekle(d); yeni++; bayt += n; toplam += n; } catch (e) { bozuk[d.kaynak] = (bozuk[d.kaynak] || 0) + 1; hata.push(kisa(d, e)); }
    }
    for (const d of data.silinecek as Dosya[]) { if (Date.now() - bas > SURE) break; try { await yedektenSil(d); silinen++; } catch (e) { hata.push(kisa(d, e)); } }
    return { yeni, bayt, silinen, kalan, hata };
  },
  async sina() {
    const hepsi = await kayitlar(), hata: string[] = []; let tamam = 0;
    const sec = (l: Dosya[], n: number) => l.map((d) => [Math.random(), d] as const).sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]);
    for (const d of [...sec(hepsi.filter((x) => x.kaynak !== "r2" && x.boyut < 2e7), 4), ...sec(hepsi.filter((x) => x.kaynak === "r2"), 3)]) try {
      if (d.kaynak !== "r2") { if (await ozet(await ac(d)) !== await ozet(await canli(d))) throw new Error("aslından farklı"); }
      else {
        const n = await boy(d.yol, R2!); if (n !== await boy(d.yol, B2!)) throw new Error("boyut farklı"); const i = Math.floor(Math.random() * Math.max(1, n - 1e6)), R = { headers: { Range: `bytes=${i}-${Math.min(n, i + 1e6) - 1}` } };
        if (await ozet(await (await istek(R2!, url(d.yol, R2!), R)).arrayBuffer()) !== await ozet(await (await istek(B2!, url(d.yol, B2!), R)).arrayBuffer())) throw new Error("içerik farklı");
      }
      tamam++;
    } catch (e) { hata.push(kisa(d, e)); if (doldu(e)) break; }
    return { tamam, hata };
  },
  async prova() {
    const k = crypto.randomUUID(), foto = crypto.getRandomValues(new Uint8Array(60000)), a: Dosya = { kaynak: "snapshots", yol: `yedek-sinama/${k}.png`, boyut: 0, tip: "image/png", sahip: null }, v: Dosya = { kaynak: "r2", yol: `yedek-sinama/${k}.webp`, boyut: 0, tip: "image/webp", sahip: null }, out: Record<string, unknown> = {};
    try {
      const { error } = await db.storage.from(a.kaynak).upload(a.yol, foto, { contentType: a.tip }); if (error) throw new Error("deneme yüklenemedi: " + error.message);
      await bos(await istek(R2!, url(v.yol, R2!), { method: "PUT", headers: { "Content-Type": v.tip }, body: foto })); await yedekle(a); await yedekle(v);
      const { data: s } = await db.from("dosya_yedek").select("ozet").eq("kaynak", a.kaynak).eq("yol", a.yol).single(); a.ozet = s?.ozet;
      const sifreli = new Uint8Array(await (await istek(B2!, url(ad(a), B2!))).arrayBuffer()); out.sifreli = sifreli.length === foto.length + 28 && await ozet(sifreli.slice(12, 60012)) !== a.ozet;
      await db.storage.from(a.kaynak).remove([a.yol]); await bos(await istek(R2!, url(v.yol, R2!), { method: "DELETE" })); out.silindi = !(await varMi(a)) && !(await varMi(v));
      await geri(a); await geri(v); const o = await ozet(foto); out.foto = await ozet(await canli(a)) === o; out.video = await ozet(await (await istek(R2!, url(v.yol, R2!))).arrayBuffer()) === o;
    out.hata = []; if (!out.sifreli || !out.silindi || !out.foto || !out.video) out.hata = ["prova tutmadı"];
    } finally { await db.storage.from(a.kaynak).remove([a.yol]); await R2!.aws.fetch(url(v.yol, R2!), { method: "DELETE" }).then(bos, () => {}); try { await yedektenSil(a); await yedektenSil(v); out.temiz = true; } catch (e) { out.temiz = (e as Error).message; } }
    return out;
  },
  // Depoda ne var: kayıtlı yedekler, gizli eski sürümler, kaydı olmayanlar. Hiçbir şeyi silmez
  async say() {
    const kayitli = new Set((await kayitlar({ hepsi: true })).map(ad)), l = await surumler(""), o = { yedek: 0, gizli: 0, kayitsiz: 0, bayt: 0, artikBayt: 0 };
    for (const v of l) { o.bayt += v.boyut; if (kayitli.has(v.key) && v.son && !v.isaret) o.yedek++; else { if (v.son && !v.isaret) o.kayitsiz++; else o.gizli++; o.artikBayt += v.boyut; } }
    return { ...o, eksik: kayitli.size - o.yedek, hata: [] };
  },
  async geri(b) {
    const data = await kayitlar(b), bas = Date.now(), hata: string[] = []; let dur = false, gelen = 0, yerinde = 0, kalan = 0;
    for (const d of data) { if (dur || Date.now() - bas > SURE) { kalan++; continue; } try { if (await varMi(d)) yerinde++; else { await geri(d); gelen++; } } catch (e) { hata.push(kisa(d, e)); dur = doldu(e); } }
    return { gelen, yerinde, kalan, hata: hata.slice(0, 20) };
  },
};
Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const { data: s } = await db.from("dosya_yedek_ayar").select("cagri,sifre").eq("id", 1).single(), gelen = req.headers.get("x-yedek") || "";
  if (!s || gelen.length !== 64 || await ozet(new TextEncoder().encode(gelen)) !== await ozet(new TextEncoder().encode(s.cagri))) return json({ error: "yetki" }, 401);
  if (!R2 || !B2) return json({ error: "depo ayarı eksik" }, 503);
  const b = await req.json().catch(() => ({})), is_adi = String(b.a || ""), is = Object.hasOwn(ISLER, is_adi) ? ISLER[is_adi] : null; if (!is) return json({ error: "action" }, 400);
  anahtar = await crypto.subtle.importKey("raw", Uint8Array.from(atob(s.sifre), (c) => c.charCodeAt(0)), "AES-GCM", false, ["encrypt", "decrypt"]);
  let sonuc: Record<string, unknown>; try { sonuc = await is(b); } catch (e) { sonuc = { hata: [(e as Error).message.slice(0, 200)] }; }
  await db.from("dosya_yedek_kos").insert({ is_adi, sonuc }); return json(sonuc);
});
