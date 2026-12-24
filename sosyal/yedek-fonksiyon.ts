// Enetherion · "yedek" sunucu fonksiyonu (Supabase Edge Function), JWT doğrulaması AÇIK; kimliği ayrıca kendisi de denetler.
// Yedek e-postayla giriş yapan kişi buraya kendi oturumuyla gelir; o adres bir hesaba bağlıysa
// asıl hesap için tek kullanımlık giriş anahtarı döner. İstemci bunu verifyOtp({ token_hash, type: "magiclink" }) ile kullanır.
import { createClient } from "npm:@supabase/supabase-js@2";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: { user } } = await db.auth.getUser(jwt);   // imza ve süre burada doğrulanır
  if (!user) return json({ error: "login" }, 401);
  const { data: asil, error } = await db.rpc("yedek_asil", { p_uid: user.id });
  if (error) return json({ error: "server" }, 500);
  if (!asil) return json({ yok: true });
  const { data, error: e2 } = await db.auth.admin.generateLink({ type: "magiclink", email: asil });   // e-posta GÖNDERMEZ
  if (e2 || !data?.properties?.hashed_token) return json({ error: "server" }, 500);
  return json({ anahtar: data.properties.hashed_token });
});
