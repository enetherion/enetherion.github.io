// Fizik Oyun Alanı · "push" sunucu fonksiyonu (Supabase Edge Function)
// Supabase panelinde Edge Functions > "push" olarak yayınlanır, JWT doğrulaması KAPALI.
// - {"key": 1}  -> tarayıcıların abone olurken kullandığı herkese açık anahtarı döndürür
// - {"test": 1} -> giriş yapmış kişinin kendi telefonlarına deneme bildirimi
// - {"id": N}   -> N numaralı bildirim henüz gönderilmediyse sahibinin cihazlarına gönderir
// Herkes çağırabilir ama yalnızca gerçek, henüz gönderilmemiş bildirimleri kendi sahiplerine yollar.
// Gizli anahtarlar koda yazılmaz: VAPID anahtarı ilk çalışmada üretilip push_config tablosunda saklanır.
import { createClient } from "npm:@supabase/supabase-js@2";
import * as webpush from "jsr:@negrel/webpush@0.5.0";

const SITE = "https://enetherion.com";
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
  tr: { title: "Enetherion", like: "gönderini beğendi", comment: "gönderine yorum yaptı", reply: "yorumuna yanıt verdi", follow: "seni takip etmeye başladı", message: "sana mesaj gönderdi", friend_req: "sana arkadaşlık isteği gönderdi", friend_ok: "arkadaşlık isteğini kabul etti", group: "gruba mesaj yazdı" },
  en: { title: "Enetherion", like: "liked your post", comment: "commented on your post", reply: "replied to your comment", follow: "started following you", message: "sent you a message", friend_req: "sent you a friend request", friend_ok: "accepted your friend request", group: "sent a message to the group" },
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

// --- Android uygulaması: Firebase Cloud Messaging (HTTP v1)
// Gizli anahtar yalnızca Supabase Secrets'ta durur: FIREBASE_SERVICE_ACCOUNT (hizmet hesabı JSON'u)
const b64u = (x: string | Uint8Array) => {
  const u = typeof x === "string" ? new TextEncoder().encode(x) : x;
  let s = "";
  for (const c of u) s += String.fromCharCode(c);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
let fcmTok = "", fcmExp = 0;
async function fcmAuth() {
  const raw = Deno.env.get("FIREBASE_SERVICE_ACCOUNT");
  if (!raw) return null;
  const sa = JSON.parse(raw), now = Math.floor(Date.now() / 1000);
  if (now > fcmExp - 120) {
    const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
    const claim = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" })) + "." + b64u(JSON.stringify({
      iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
    }));
    const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(claim)));
    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: claim + "." + b64u(sig) }),
    });
    const d = await r.json();
    if (!d.access_token) throw new Error("fcm auth " + r.status);
    fcmTok = d.access_token;
    fcmExp = now + (d.expires_in || 3600);
  }
  return { token: fcmTok, project: sa.project_id as string };
}
// "ok" | "gone" (uygulama silinmiş) | "fail"
let why = "";
const lastTest = new Map<string, number>();
async function fcmSend(a: { token: string; project: string }, to: string, data: Record<string, string>) {
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project}/messages:send`, {
    method: "POST",
    headers: { Authorization: "Bearer " + a.token, "Content-Type": "application/json" },
    body: JSON.stringify({ message: { token: to, data, android: { priority: "HIGH", ttl: "86400s" } } }),
  });
  if (r.ok) return "ok";
  const t = await r.text();
  if (r.status === 404 || t.includes("UNREGISTERED")) return "gone";
  console.error("fcm", r.status, t.slice(0, 300));
  why = "fcm " + r.status + " " + (t.match(/"(?:errorCode|status)": "([A-Z_]+)"/)?.[1] || "");
  return "fail";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    if (body.key) {
      await server();
      return json({ key: appKey });
    }

    // Kurulum denetimi: Firebase'e bağlanılabiliyor mu? Kimseye bildirim göndermez, yalnızca durum kodu döner
    // (400 = giriş tamam, sahte adres reddedildi; 401/403 = anahtar ya da izin sorunu)
    if (body.check) {
      const a = await fcmAuth().catch(() => null);
      if (!a) return json({ fcm: 0 });
      const r = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project}/messages:send`, {
        method: "POST",
        headers: { Authorization: "Bearer " + a.token, "Content-Type": "application/json" },
        body: JSON.stringify({ validate_only: true, message: { token: "deneme", data: { a: "1" } } }),
      });
      await r.body?.cancel();
      return json({ fcm: r.status });
    }

    // Deneme bildirimi: giriş yapmış kişi yalnızca KENDİ telefonlarına gönderebilir (5 saniyede bir)
    if (body.test) {
      const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
      const { data: u } = await db.auth.getUser(jwt);
      const uid = u?.user?.id;
      if (!uid) return json({ error: "not signed in" }, 401);
      if (Date.now() - (lastTest.get(uid) || 0) < 5000) return json({ sent: 0, why: "wait 5 s" });
      lastTest.set(uid, Date.now());
      const { data: own } = await db.from("app_push_tokens").select("token,lang").eq("user_id", uid);
      if (!own?.length) return json({ sent: 0, why: "no phone" });
      const a = await fcmAuth();
      if (!a) return json({ sent: 0, why: "no key" });
      let sent = 0;
      why = "";
      for (const p of own) {
        const r = await fcmSend(a, p.token, {
          title: "Enetherion",
          message: p.lang === "en" ? "Instant notifications are working." : "Anında bildirimler çalışıyor.",
          body: JSON.stringify({ yol: "/bildirimler", test: 1 }), channelId: "mesaj", color: "#9db6ff", tag: "test",
        });
        if (r === "ok") sent++;
        else if (r === "gone") { await db.from("app_push_tokens").delete().eq("token", p.token); why ||= "gone"; }
      }
      return json({ sent, why });
    }

    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) return json({ error: "id" }, 400);
    // Bir bildirim yalnızca bir kez gönderilir
    const { data: rows } = await db.from("notifications").update({ pushed: true })
      .eq("id", id).eq("pushed", false).select("id,user_id,actor_id,kind,post_id,comment_id,video_id,video_comment_id,group_id");
    const n = rows?.[0];
    if (!n) return json({ sent: 0, skipped: true });

    const [{ data: actor }, { data: subs }, { data: apps }, { data: ses }, { data: grp }] = await Promise.all([
      db.from("profiles").select("username,display_name").eq("id", n.actor_id).single(),
      db.from("push_subscriptions").select("id,endpoint,p256dh,auth,lang").eq("user_id", n.user_id),
      db.from("app_push_tokens").select("token,lang,sessiz").eq("user_id", n.user_id),
      db.rpc("push_sesli", { p_id: n.id }),
      n.group_id ? db.from("groups").select("id,slug,name,emoji").eq("id", n.group_id).maybeSingle() : { data: null },
    ]);
    // Grup mesajı: başlıkta grubun adı, metinde yazan kişi. Mesajın içeriği yine gösterilmez.
    const ne = grp ? "group" : n.kind;
    const tag = grp ? "g" + grp.id : n.kind === "message" ? "m" + n.actor_id : "n" + n.id;
    // Aynı konu bir kez öter, sonrakiler sessiz gelir (kural: bildirim-ses.sql). Kural okunamazsa ses çıkar.
    const sessiz = ses === false;
    let snippet = "";
    if (n.comment_id || n.video_comment_id) {
      const { data: c } = await db.from(n.comment_id ? "comments" : "video_comments").select("body").eq("id", n.comment_id || n.video_comment_id).maybeSingle();
      snippet = (c?.body || "").slice(0, 120);
    }

    let sent = 0, gone = 0, failed = 0;
    if (apps?.length) {
      try {
        const a = await fcmAuth();
        const name = actor?.username || "";
        const yol = grp ? `/sohbet/${grp.slug}?g=${grp.id}&gad=${encodeURIComponent(grp.name)}&gem=${encodeURIComponent(grp.emoji)}` : n.kind === "message" ? "/sohbet/" + name : n.video_id ? "/bildirimler?v=" + n.video_id : n.post_id ? "/gonderi/" + n.post_id : "/bildirimler";
        for (const p of a ? apps : []) {
          if (sessiz && !p.sessiz && n.kind === "message") continue;
          const text = TEXT[p.lang === "en" ? "en" : "tr"][ne] || "";
          const r = await fcmSend(a!, p.token, {
            title: grp?.name || actor?.display_name || "Enetherion",
            message: grp ? `${actor?.display_name || "?"} ${text}` : text.charAt(0).toLocaleUpperCase(p.lang === "en" ? "en" : "tr") + text.slice(1) + (snippet ? ": “" + snippet + "”" : ""),
            body: JSON.stringify({ yol }), channelId: sessiz && p.sessiz ? "sessiz" : "mesaj", color: "#9db6ff",
            tag,
          });
          if (r === "ok") sent++;
          else if (r === "gone") {
            await db.from("app_push_tokens").delete().eq("token", p.token);
            gone++;
          } else failed++;
        }
      } catch (e) {
        failed++;
        console.error("fcm failed", String(e));
      }
    }
    // Uygulamaya ulaştıysa ya da bu cihazda uygulama varken sessizse tarayıcıya ayrıca gitmez: aynı telefon iki kez titremesin
    const srv = subs?.length && !sent && !(sessiz && apps?.length) ? await server() : null;
    for (const s of srv ? subs! : []) {
      const lang = s.lang === "en" ? "en" : "tr";
      const L = TEXT[lang];
      const who = actor ? `${actor.display_name} (@${actor.username})` : "?";
      const u = encodeURIComponent(actor?.username || "");
      // Mesaj içeriği kilit ekranında gösterilmez; yalnızca kimden geldiği yazar
      const url = n.video_id ? `${SITE}/videolar/?v=${n.video_id}&lang=${lang}` : `${SITE}/topluluk/?${grp ? "gsohbet=" + grp.slug : n.kind === "message" ? "mesaj=" + u : n.post_id ? "p=" + n.post_id : n.kind === "friend_req" ? "arkadaslar=istek" : "u=" + u}&lang=${lang}`;
      const payload = JSON.stringify({ title: grp?.name || L.title, body: `${who} ${L[ne]}${snippet ? ": “" + snippet + "”" : ""}`, url, tag, sessiz });
      try {
        const sub = srv!.subscribe({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } });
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
