// Fizik Oyun Alanı · "push" sunucu fonksiyonu (Supabase Edge Function)
// Supabase panelinde Edge Functions > "push" olarak yayınlanır, JWT doğrulaması KAPALI.
// - {"key": 1}  -> tarayıcıların abone olurken kullandığı herkese açık anahtarı döndürür
// - {"id": N}   -> N numaralı bildirim henüz gönderilmediyse sahibinin cihazlarına gönderir
// Herkes çağırabilir ama yalnızca gerçek, henüz gönderilmemiş bildirimleri kendi sahiplerine yollar.
// Gizli anahtarlar koda yazılmaz: VAPID anahtarı ilk çalışmada üretilip push_config tablosunda saklanır.
import { createClient } from "npm:@supabase/supabase-js@2";
import * as webpush from "jsr:@negrel/webpush@0.5.0";

const SITE = "https://enetherion.github.io";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const TEXT: Record<string, Record<string, string>> = {
  tr: { title: "Fizik Oyun Alanı", like: "gönderini beğendi", comment: "gönderine yorum yaptı", follow: "seni takip etmeye başladı", message: "sana mesaj gönderdi" },
  en: { title: "Physics Playground", like: "liked your post", comment: "commented on your post", follow: "started following you", message: "sent you a message" },
};

let appServer: webpush.ApplicationServer | null = null;
let appKey = "";
async function server() {
  if (appServer) return appServer;
  let { data } = await db.from("push_config").select("public_jwk,private_jwk").eq("id", 1).maybeSingle();
  if (!data) {
    const fresh = await webpush.generateVapidKeys({ extractable: true });
    const exp = await webpush.exportVapidKeys(fresh);
    await db.from("push_config").insert({ id: 1, public_jwk: exp.publicKey, private_jwk: exp.privateKey });
    // Aynı anda iki çağrı anahtar üretirse kazanan kayıt kullanılsın
    ({ data } = await db.from("push_config").select("public_jwk,private_jwk").eq("id", 1).single());
  }
  const keys = await webpush.importVapidKeys(
    { publicKey: data!.public_jwk, privateKey: data!.private_jwk },
    { extractable: false },
  );
  appServer = await webpush.ApplicationServer.new({ contactInformation: SITE, vapidKeys: keys });
  appKey = await webpush.exportApplicationServerKey(keys);
  return appServer;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const srv = await server();
    if (body.key) return json({ key: appKey });

    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) return json({ error: "id" }, 400);
    // Bir bildirim yalnızca bir kez gönderilir
    const { data: rows } = await db.from("notifications").update({ pushed: true })
      .eq("id", id).eq("pushed", false).select("id,user_id,actor_id,kind,post_id,comment_id");
    const n = rows?.[0];
    if (!n) return json({ sent: 0, skipped: true });

    const [{ data: actor }, { data: subs }] = await Promise.all([
      db.from("profiles").select("username,display_name").eq("id", n.actor_id).single(),
      db.from("push_subscriptions").select("id,endpoint,p256dh,auth,lang").eq("user_id", n.user_id),
    ]);
    let snippet = "";
    if (n.kind === "comment" && n.comment_id) {
      const { data: c } = await db.from("comments").select("body").eq("id", n.comment_id).single();
      snippet = (c?.body || "").slice(0, 120);
    }

    let sent = 0, gone = 0, failed = 0;
    for (const s of subs || []) {
      const lang = s.lang === "en" ? "en" : "tr";
      const L = TEXT[lang];
      const who = actor ? `${actor.display_name} (@${actor.username})` : "?";
      const u = encodeURIComponent(actor?.username || "");
      // Mesaj içeriği kilit ekranında gösterilmez; yalnızca kimden geldiği yazar
      const url = `${SITE}/topluluk/?${n.kind === "message" ? "mesaj=" + u : n.post_id ? "p=" + n.post_id : "u=" + u}&lang=${lang}`;
      const payload = JSON.stringify({ title: L.title, body: `${who} ${L[n.kind]}${snippet ? ": “" + snippet + "”" : ""}`, url, tag: n.kind === "message" ? "m" + n.actor_id : "n" + n.id });
      try {
        const sub = srv.subscribe({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } });
        // deno-lint-ignore no-explicit-any
        await sub.pushTextMessage(payload, { ttl: 86400, urgency: webpush.Urgency.High } as any);
        sent++;
      } catch (e) {
        if (e instanceof webpush.PushMessageError && e.isGone()) {
          await db.from("push_subscriptions").delete().eq("id", s.id);
          gone++;
        } else {
          failed++;
          console.error("push failed", String(e));
        }
      }
    }
    return json({ sent, gone, failed });
  } catch (e) {
    console.error(e);
    return json({ error: "internal" }, 500);
  }
});
