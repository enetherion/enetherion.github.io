// Dikey video akışı (?akis=1 ya da ?akis=<video>): tam ekran, kaydırdıkça sıradaki video
import { SIMLER, ad } from "../sosyal/video-bilgi.js";
const S = {
  tr: { ses: "Sesi aç", kapat: "Kapat", yukari: "Önceki", asagi: "Sonraki", begen: "Beğen", yorum: "Yorumlar", paylas: "Paylaş", dene: "Kendin dene", tam: "Ayrıntılar", bit: "Hepsini izledin", bit2: "Yeni dikey videolar gelince burada olacak. İstersen sıradakini sen yükle.", yukle: "Video yükle", bas: "Başa dön", yok: "Henüz dikey video yok.", yaz: "Yorum yaz…", gonder: "Gönder", ilk: "İlk yorumu sen yaz.", kap: "Bu videoda yorumlar kapalı.", giris: "Bunun için giriş yapmalısın.", kopya: "Bağlantı kopyalandı", hata: "Bir şey ters gitti, tekrar dene.", sik: "Şikâyet et", kurucu: "Kurucu", sil: "Yorumu sil", oynat: "Oynat", yz: "Yapay zekâ ile üretilmiş ya da canlandırılmış görüntü ya da ses içerebilir.", acilmadi: "Video açılamadı" },
  en: { ses: "Unmute", kapat: "Close", yukari: "Previous", asagi: "Next", begen: "Like", yorum: "Comments", paylas: "Share", dene: "Try it yourself", tam: "Details", bit: "You're all caught up", bit2: "New vertical videos will show up here. Or upload the next one yourself.", yukle: "Upload a video", bas: "Back to start", yok: "No vertical videos yet.", yaz: "Write a comment…", gonder: "Send", ilk: "Be the first to comment.", kap: "Comments are turned off for this video.", giris: "Log in to do that.", kopya: "Link copied", hata: "Something went wrong, try again.", sik: "Report", kurucu: "Founder", sil: "Delete comment", oynat: "Play", yz: "May contain AI-generated or re-created footage or audio.", acilmadi: "Could not open the video" },
};
const IK = { x: "M18 6 6 18M6 6l12 12", yuk: "m18 15-6-6-6 6", as: "m6 9 6 6 6-6", kalp: "M20.8 5.6a5.5 5.5 0 0 0-7.8 0L12 6.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 22l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z", yorum: "M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.7A8.4 8.4 0 1 1 21 11.5Z", pay: "M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13", dene: "M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7.5 15h9", bay: "M4 22V4s1-1 4-1 5 2 8 2 4-1 4-1v11s-1 1-4 1-5-2-8-2-4 1-4 1", sesk: "M11 5 6 9H2v6h4l5 4V5ZM22 9l-6 6M16 9l6 6", sesa: "M11 5 6 9H2v6h4l5 4V5ZM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14", oyn: "M7 4v16l13-8Z" };
const NS = "http://www.w3.org/2000/svg";
const ikon = (k) => { const s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", IK[k]); s.append(p); return s; };
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const dug = (c, k, adi, fn) => { const b = el("button", c); b.type = "button"; b.setAttribute("aria-label", adi); b.title = adi; b.append(ikon(k)); b.onclick = (e) => { e.stopPropagation(); fn(e); }; return b; };
const oku = (k) => { try { return JSON.parse(localStorage.getItem(k) || "[]"); } catch { return []; } };
const yaz = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let acik = null;
export function akisKapat() { if (acik) { const a = acik; acik = null; a(); } }

// o: { sb, me, isAdmin, admins, lang, VSEL, imzala(ids, tam), bag(id) -> {v,t}, avNode, fmtNum, ago, go, toast, sikayet(id), ilk }
export async function akisAc(o) {
  akisKapat();
  const T = S[o.lang], kok = el("div", "akis"), ray = el("div", "akray"); let bitti = false, sessiz = localStorage.getItem("akis_sessiz") === "1", simdi = -1, son = null, dahaVar = true, yukleniyor = false;
  kok.setAttribute("role", "dialog"); kok.setAttribute("aria-modal", "true"); kok.setAttribute("aria-label", T.oynat);
  const ust = el("div", "akust"), sesB = dug("akd", "sesa", T.ses, () => sesAyar(!sessiz)); ust.append(dug("akd", "x", T.kapat, cik), el("span", "grow"), sesB);
  const ok = el("div", "akok"); ok.append(dug("akd", "yuk", T.yukari, () => git(-1)), dug("akd", "as", T.asagi, () => git(1)));
  const sesP = el("button", "aksesp", T.ses); sesP.hidden = true; sesP.onclick = (e) => { e.stopPropagation(); sesAyar(false); };
  kok.append(ray, ust, ok, sesP); document.body.append(kok); document.documentElement.classList.add("akacik");
  const K = [], varOlan = new Set();                    // kareler: { v, kutu, vid, begendi }
  const gz = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting && e.intersectionRatio > 0.6) { const i = K.findIndex((k) => k.kutu === e.target); if (i >= 0) sec(i); else { K[simdi]?.vid?.pause(); simdi = K.length; } } }, { root: ray, threshold: [0.61] });
  const altCubuk = () => { const n = document.querySelector(".anav"), h = n && getComputedStyle(n).display !== "none" ? n.getBoundingClientRect().height : 0; kok.style.bottom = h + "px"; }; altCubuk(); addEventListener("resize", altCubuk);
  const gizli = () => { const v = K[simdi]?.vid; if (!v) return; if (document.hidden) v.pause(); else if (!K[simdi].durdu) v.play().catch(() => {}); };
  const tus = (e) => { if (e.target.matches?.("input,textarea,select") || document.querySelector("dialog[open]")) return; const y = { ArrowDown: 1, j: 1, PageDown: 1, ArrowUp: -1, k: -1, PageUp: -1 }[e.key]; if (y) { e.preventDefault(); git(y); } else if (e.key === " " && !e.target.closest?.("button,a")) { e.preventDefault(); cevir(K[simdi]); } else if (e.key === "m") sesAyar(!sessiz); else if (e.key === "Escape") { const s = kok.querySelector(".aksay"); s ? s.remove() : cik(); } };
  document.addEventListener("visibilitychange", gizli); document.addEventListener("keydown", tus);
  acik = () => { bitti = true; removeEventListener("resize", altCubuk); gz.disconnect(); document.removeEventListener("visibilitychange", gizli); document.removeEventListener("keydown", tus); for (const k of K) birak(k); kok.remove(); document.documentElement.classList.remove("akacik"); };
  function cik() { o.go({}); }
  function git(y) { const h = ray.children[Math.max(0, Math.min(ray.children.length - 1, simdi + y))]; h?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
  function sesAyar(s) { sessiz = s; yaz("akis_sessiz", s ? 1 : 0); sesP.hidden = true; sesCiz(); const v = K[simdi]?.vid; if (v) { v.muted = s; if (!K[simdi].durdu) v.play().catch(() => {}); } }
  function sesCiz() { sesB.replaceChildren(ikon(sessiz ? "sesk" : "sesa")); } sesCiz();
  function birak(k) { if (!k.vid) return; k.vid.pause(); k.vid.removeAttribute("src"); k.vid.load(); k.vid.remove(); k.vid = null; k.kutu.classList.remove("oynuyor"); }
  function cevir(k) { if (!k?.vid) return; if (k.vid.paused) { k.durdu = false; k.vid.play().catch(() => {}); } else { k.durdu = true; k.vid.pause(); } }

  async function hazirla(i) {
    const k = K[i]; if (!k || k.vid || bitti) return; if (!(o.bag(k.v.id) || {}).v) await o.imzala([k.v.id], [k.v.id]);
    if (bitti || k.vid || Math.abs(i - simdi) > 1) return; const b = o.bag(k.v.id) || {}; if (!b.v) { k.kutu.classList.add("bozuk"); return; }
    const v = k.vid = el("video"); v.playsInline = true; v.loop = true; v.preload = i === simdi ? "auto" : "metadata"; v.muted = sessiz; if (b.t) v.poster = b.t; v.src = b.v;
    v.onplaying = () => { k.kutu.classList.add("oynuyor"); k.kutu.classList.remove("durdu"); }; v.onpause = () => k.kutu.classList.toggle("durdu", !!k.durdu); v.onerror = () => { if (k.vid === v && v.getAttribute("src")) k.kutu.classList.add("bozuk"); };
    v.ontimeupdate = () => { k.cub.style.transform = `scaleX(${v.duration ? v.currentTime / v.duration : 0})`; if (v.currentTime > 2) izlendi(k.v.id); };
    k.yer.prepend(v); if (i === simdi) oynat(k);
  }
  function oynat(k) { const v = k.vid; v.muted = sessiz; v.preload = "auto"; v.play().catch((e) => { if (e.name !== "NotAllowedError" || bitti || k.vid !== v) return; v.muted = true; sesP.hidden = sessiz; v.play().catch(() => { k.durdu = true; k.kutu.classList.add("durdu"); }); }); } // tarayıcı sesli başlatmaya izin vermezse sessiz başlar
  function sec(i) {
    if (i === simdi && K[i].vid) return; const eski = K[simdi]; simdi = i; if (eski && eski !== K[i]) { eski.vid?.pause(); eski.durdu = false; eski.kutu.classList.remove("durdu"); }
    kok.querySelector(".aksay")?.remove(); sesP.hidden = true; K.forEach((k, n) => { if (Math.abs(n - i) > 1) birak(k); });
    const k = K[i]; if (k.vid) { k.vid.currentTime = 0; oynat(k); } else hazirla(i); hazirla(i + 1); hazirla(i - 1);
    const q = "?" + new URLSearchParams({ akis: k.v.id, lang: o.lang }); if (location.search !== q) history.replaceState(null, "", q); document.title = k.v.title + " · Enetherion";
    const g = oku("akis_gorulen").filter((x) => x !== k.v.id); g.unshift(k.v.id); yaz("akis_gorulen", g.slice(0, 400)); if (i > K.length - 4) daha();
  }
  function izlendi(id) { let s = {}; try { s = JSON.parse(localStorage.getItem("vseen") || "{}"); } catch {} const n = Date.now(); if (s[id] && n - s[id] < 6 * 3600e3) return; s[id] = n; for (const x in s) if (n - s[x] > 864e5) delete s[x]; yaz("vseen", s); o.sb.rpc("video_view", { vid: id }).then(() => {}, () => {}); }

  function kare(v) {
    const k = { v, begendi: false, durdu: false }, kutu = k.kutu = el("section", "ak"), yer = k.yer = el("div", "akyer"), pr = v.profiles || {}; k.kutu.dataset.id = v.id;
    const b = o.bag(v.id) || {}; if (b.t) yer.style.backgroundImage = `url("${b.t}")`;
    const oy = el("span", "akoyn"); oy.append(ikon("oyn")); const bz = el("span", "akboz", T.acilmadi);
    const bil = el("div", "akbil"), kim = el("a", "akkim"); kim.href = "?" + new URLSearchParams({ kanal: pr.username || "", lang: o.lang }); kim.onclick = (e) => { e.preventDefault(); e.stopPropagation(); o.go({ kanal: pr.username }); }; const ka = el("b", null, pr.display_name || "?"); kim.append(o.avNode(pr), ka); if (o.admins.has(v.user_id)) kim.append(el("span", "badge", T.kurucu));
    const bas = el("button", "akbas", v.title); bas.type = "button"; const ac = el("div", "akac"); ac.hidden = true; ac.append(el("p", null, v.description || "")); if (v.synthetic) ac.append(el("p", "akyz", T.yz)); const ay = el("a", null, T.tam); ay.href = "?" + new URLSearchParams({ v: v.id, lang: o.lang }); ay.onclick = (e) => { e.preventDefault(); e.stopPropagation(); o.go({ v: v.id }); }; ac.append(ay);
    bas.setAttribute("aria-expanded", "false"); bas.onclick = (e) => { e.stopPropagation(); ac.hidden = !ac.hidden; bas.setAttribute("aria-expanded", String(!ac.hidden)); kutu.classList.toggle("genis", !ac.hidden); }; ac.onclick = (e) => e.stopPropagation(); bil.append(kim, bas, ac);
    if (v.sim && ad(SIMLER, v.sim, o.lang)) { const d = el("a", "akdene"); d.href = `/${v.sim}/?lang=${o.lang}`; d.onclick = (e) => e.stopPropagation(); const w = el("span"); w.append(el("small", null, T.dene), el("b", null, ad(SIMLER, v.sim, o.lang))); d.append(ikon("dene"), w); bil.append(d); }
    const yan = el("div", "akyan"), say = (d, n) => { const s = el("span", null, n); const w = el("div", "aks"); w.append(d, s); yan.append(w); return s; };
    const bb = dug("akd", "kalp", T.begen, () => begen(k)); k.bb = bb; k.bs = say(bb, o.fmtNum(v.like_count)); k.ys = say(dug("akd", "yorum", T.yorum, () => yorumlar(k)), o.fmtNum(v.comment_count)); say(dug("akd", "pay", T.paylas, () => paylas(v)), T.paylas);
    if (o.me && o.me.id !== v.user_id) say(dug("akd", "bay", T.sik, () => o.sikayet(v.id)), "");
    const cb = el("div", "akcub"); k.cub = el("i"); cb.append(k.cub); let tik = 0;
    yer.onclick = () => { if (tik) { clearTimeout(tik); tik = 0; if (!k.begendi) begen(k); return; } tik = setTimeout(() => { tik = 0; cevir(k); }, 240); }; // tek dokunuş: durdur, çift dokunuş: beğen
    yer.append(oy, bz, bil, cb); kutu.append(yer, yan); return k;
  }
  const begenCiz = (k) => { k.bb.classList.toggle("on", k.begendi); k.bb.setAttribute("aria-pressed", String(k.begendi)); k.bs.textContent = o.fmtNum(k.v.like_count); };
  async function begen(k) {
    if (!o.me) return o.toast(T.giris); if (k.mes) return; k.mes = true; const e = k.begendi, d = (n) => { k.begendi = !k.begendi; k.v.like_count += n; begenCiz(k); }; d(e ? -1 : 1);
    const r = e ? await o.sb.from("video_likes").delete().eq("video_id", k.v.id).eq("user_id", o.me.id) : await o.sb.from("video_likes").insert({ video_id: k.v.id, user_id: o.me.id }); k.mes = false; if (r.error && r.error.code !== "23505") { d(e ? 1 : -1); o.toast(T.hata); }
  }
  const paylas = (v) => window.BAG.paylas("/videolar/?akis=" + v.id, v.title);
  function yorumlar(k) {
    const eski = kok.querySelector(".aksay"); if (eski) { eski.remove(); return; } const v = k.v, p = el("div", "aksay"), h = el("div", "aksayu"), l = el("div", "akyl"); const hb = el("b", null, T.yorum); h.append(hb, el("span", "grow"), dug("akd", "x", T.kapat, () => p.remove())); p.append(h, l); p.onclick = (e) => e.stopPropagation();
    const acikYanit = new Set(); let cevap = null;
    if (!v.comments_on) l.append(el("p", "muted", T.kap));
    else if (o.me) { const f = el("form", "akyf"), i = el("input"), g = el("button", "primary", T.gonder); i.placeholder = T.yaz; i.maxLength = 1000; i.setAttribute("aria-label", T.yaz); f.append(i, g); f.onsubmit = async (e) => { e.preventDefault(); const body = i.value.trim(); if (!body) return; g.disabled = true; const hdf = cevap.hedef, satir = { video_id: v.id, user_id: o.me.id, body }; if (hdf) satir.reply_to = hdf.id; const { error } = await o.sb.from("video_comments").insert(satir); g.disabled = false; if (error) return o.toast(error.code === "P0001" ? error.message.split(" / ")[o.lang === "tr" ? 0 : 1] || error.message : T.hata); if (hdf) acikYanit.add(hdf.parent_id || hdf.id); i.value = ""; cevap.sil(); cek(); }; p.append(f); cevap = window.YORUM.cevap(f, i, o.lang); }
    else p.append(el("p", "muted akyf", T.giris));
    async function cek() {
      const { data, error } = await o.sb.from("video_comments").select("id,user_id,parent_id,reply_to,body,created_at,profiles!video_comments_user_id_fkey(username,display_name,avatar,photo)").eq("video_id", v.id).order("created_at", { ascending: false }).limit(200); if (error) { l.replaceChildren(el("p", "muted", T.hata)); return; }
      v.comment_count = data.length; k.ys.textContent = o.fmtNum(data.length); hb.textContent = `${T.yorum} · ${data.length}`; l.replaceChildren(); if (!data.length) l.append(el("p", "muted", T.ilk));
      window.YORUM.liste(l, data, (c) => { const r = el("div", "cmt"), y = el("div", "b", c.body), w = el("div", "grow"), a = el("div", "small"), q = c.profiles || {}; a.append(el("b", null, q.display_name || "?"), el("span", "muted", " · " + o.ago(c.created_at))); w.append(a, y); r.append(o.avNode(q), w); if (o.me && (o.me.id === c.user_id || o.me.id === v.user_id || o.isAdmin)) r.append(dug("akd kck", "x", T.sil, async () => { const { error: e } = await o.sb.from("video_comments").delete().eq("id", c.id); if (e) return o.toast(T.hata); cek(); })); return { kok: r, yazi: y, ic: w }; }, { lang: o.lang, acik: acikYanit, yanitla: (c) => cevap ? cevap.sec(c) : o.toast(T.giris) });
    }
    if (v.comments_on) cek(); kok.append(p);
  }

  const sicak = (v) => (v.views + 3 * v.like_count + 5 * v.comment_count + 1) / Math.pow((Date.now() - new Date(v.created_at)) / 864e5 + 2, 1.3);
  async function daha() {
    if (yukleniyor || !dahaVar || bitti) return; yukleniyor = true;
    try {
      let yeni = [];
      while (dahaVar && yeni.length < 8) { let q = o.sb.from("videos").select(o.VSEL).eq("hidden", false).eq("visibility", "public").is("group_id", null).order("created_at", { ascending: false }).limit(120); if (son) q = q.lt("created_at", son); const { data, error } = await q; if (error) { o.toast(T.hata); break; } dahaVar = data.length === 120; if (data.length) son = data[data.length - 1].created_at; yeni.push(...data.filter((v) => v.h > v.w && !varOlan.has(v.id))); }
      const gor = new Set(oku("akis_gorulen")); yeni.sort((a, b) => gor.has(a.id) - gor.has(b.id) || sicak(b) - sicak(a)); // önce izlenmemişler
      if (!K.length && o.ilk) { let i = yeni.findIndex((v) => v.id === o.ilk); if (i < 0) { const { data } = await o.sb.from("videos").select(o.VSEL).eq("id", o.ilk).maybeSingle(); if (data && data.h > data.w) { yeni.unshift(data); i = 0; } } if (i > 0) yeni.unshift(...yeni.splice(i, 1)); }
      if (!yeni.length || bitti) return; const ids = yeni.map((v) => v.id); ids.forEach((x) => varOlan.add(x)); for (let i = 0; i < ids.length; i += 100) await o.imzala(ids.slice(i, i + 100), i || K.length ? [] : ids.slice(0, 2)); if (bitti) return;
      const kareler = yeni.map(kare); for (const k of kareler) { K.push(k); ray.insertBefore(k.kutu, ray.querySelector(".akson")); gz.observe(k.kutu); }
      if (o.me) { const { data } = await o.sb.from("video_likes").select("video_id").eq("user_id", o.me.id).in("video_id", ids); const b = new Set((data || []).map((x) => x.video_id)); for (const k of kareler) if (b.has(k.v.id)) { k.begendi = true; begenCiz(k); } }
    } finally { yukleniyor = false; if (!dahaVar && !bitti && !ray.querySelector(".akson")) sonKare(); }
  }
  function sonKare() { const s = el("section", "ak akson"), w = el("div"); w.append(el("h2", null, K.length ? T.bit : T.yok), el("p", "muted", T.bit2)); const r = el("div", "row"), y = el("button", "primary", T.yukle); y.onclick = () => (o.me ? o.go({ yukle: 1 }) : (location.href = "../topluluk/?lang=" + o.lang)); r.append(y); if (K.length) { const b = el("button", null, T.bas); b.onclick = () => ray.scrollTo({ top: 0, behavior: "auto" }); r.append(b); } w.append(r); s.append(w); ray.append(s); gz.observe(s); }
  await daha();
}
export const AKSTIL = `
.akacik,.akacik body{overflow:hidden!important}.akacik .toast{z-index:1300}
.akis{position:fixed;inset:0;z-index:1200;background:#050608;color:#f1f0ec}.akray{position:absolute;inset:0;overflow-y:scroll;scroll-snap-type:y mandatory;overscroll-behavior:contain;scrollbar-width:none}.akray::-webkit-scrollbar{display:none}
.ak{position:relative;height:100%;scroll-snap-align:start;scroll-snap-stop:always;display:flex;align-items:center;justify-content:center;gap:16px}
.akyer{position:relative;height:min(100% - 32px,900px);aspect-ratio:9/16;background:#000 center/contain no-repeat;border-radius:14px;overflow:hidden;cursor:pointer}.akyer video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:block}
.akyer::after{content:"";position:absolute;inset:auto 0 0;height:46%;background:linear-gradient(0deg,rgba(0,0,0,.82),rgba(0,0,0,.5) 45%,transparent);pointer-events:none;transition:height .2s}.genis .akyer::after{height:80%;background:linear-gradient(0deg,rgba(0,0,0,.94),rgba(0,0,0,.82) 70%,transparent)}
.akis svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;display:block}
.akis .akd{width:46px;height:46px;min-height:0;padding:0!important;border-radius:50%!important;border:0!important;background:rgba(255,255,255,.1)!important;color:#fff!important;display:grid;place-items:center;flex:none}.akis .akd:hover{background:rgba(255,255,255,.2)!important}.akis .akd:focus-visible,.akis a:focus-visible,.akis button:focus-visible{outline:2px solid #e9b45a;outline-offset:2px}.akis .akd.kck{width:28px;height:28px;background:none!important}.akd.kck svg{width:14px;height:14px}
.akis .akd.on{color:#ef7a78!important}.akd.on svg{fill:currentColor}
.akust{position:absolute;inset:0 0 auto;display:flex;padding:14px;z-index:3;pointer-events:none}.akust button{pointer-events:auto}.akok{position:absolute;right:18px;top:50%;transform:translateY(-50%);display:grid;gap:12px;z-index:3}
.akis .aksesp{position:absolute;left:50%;top:18px;transform:translateX(-50%);z-index:4;background:#f1f0ec!important;color:#0a0b0d!important;border:0!important;border-radius:999px!important;padding:10px 18px!important;font-weight:600}
.akyan{display:grid;gap:16px;align-self:flex-end;padding-bottom:34px;z-index:2}.aks{display:grid;justify-items:center;gap:5px;font-size:12px;min-width:50px;text-shadow:0 1px 3px #000}
.akbil{position:absolute;left:14px;right:14px;bottom:18px;z-index:2;display:grid;gap:9px;justify-items:start;text-shadow:0 1px 3px rgba(0,0,0,.8)}.akkim{display:flex;align-items:center;gap:9px;color:inherit!important;text-decoration:none!important;font-size:14.5px}
.akis .akbas{background:none!important;border:0!important;padding:0!important;color:#fff!important;text-align:left;justify-content:flex-start;font-size:16px;line-height:1.35;font-weight:600;display:block;white-space:normal;text-shadow:inherit}.akac{font-size:14px;line-height:1.5;max-height:38vh;overflow-y:auto;overflow-wrap:anywhere;width:100%;cursor:auto}.akac p{margin:0 0 8px;white-space:pre-wrap}.akyz{border-left:2px solid #e9b45a;padding-left:10px;color:#c9cbd0}
.akdene{display:flex;align-items:center;gap:10px;background:rgba(18,20,24,.86);border:1px solid rgba(233,180,90,.55);border-radius:11px;padding:8px 14px 8px 11px;color:#f1f0ec!important;text-decoration:none!important;text-shadow:none}.akdene svg{color:#e9b45a}.akdene small{display:block;color:#e9b45a;font-size:11.5px}.akdene b{font-size:14px}
.akcub{position:absolute;inset:auto 0 0;height:3px;background:rgba(255,255,255,.22);z-index:2}.akcub i{display:block;height:100%;background:#e9b45a;transform:scaleX(0);transform-origin:left}
.akoyn,.akboz{position:absolute;inset:0;margin:auto;width:76px;height:76px;border-radius:50%;background:rgba(0,0,0,.55);display:none;place-items:center;pointer-events:none;z-index:1}.akoyn svg{width:32px;height:32px;fill:currentColor}.durdu .akoyn{display:grid}.akboz{width:max-content;height:max-content;border-radius:10px;padding:10px 16px}.bozuk .akboz{display:grid}
.aksay{position:absolute;right:0;top:0;bottom:0;width:min(400px,100%);background:#121418;border-left:1px solid #24272d;z-index:5;display:flex;flex-direction:column}.aksayu{display:flex;align-items:center;padding:12px 14px;border-bottom:1px solid #24272d}.akyl{flex:1;overflow-y:auto;padding:4px 16px;overscroll-behavior:contain}.akyf{display:flex;gap:8px;padding:12px 14px calc(12px + env(safe-area-inset-bottom));border-top:1px solid #24272d;margin:0}
.akis:has(.aksay) .akok{display:none}@media(min-width:701px){.akis:has(.aksay) .akray{right:400px}}
.akson>div{text-align:center;max-width:360px;padding:20px}.akson .row{justify-content:center;margin-top:16px}
@media(max-width:700px){.akok{display:none}.akyer{width:100%;height:100%;aspect-ratio:auto;border-radius:0}.akyan{position:absolute;right:8px;bottom:calc(86px + env(safe-area-inset-bottom));padding:0;gap:14px}.akyan .akd{background:rgba(0,0,0,.35)!important}.akust{padding:calc(10px + env(safe-area-inset-top)) 10px 10px}.akust .akd{background:rgba(0,0,0,.4)!important}.akbil{right:74px;bottom:calc(18px + env(safe-area-inset-bottom))}.akis .aksesp{top:calc(66px + env(safe-area-inset-top))}
.aksay{top:auto;width:100%;height:66%;border-left:0;border-top:1px solid #24272d;border-radius:16px 16px 0 0}}
@media(max-height:520px){.akyan{gap:6px}.akyan .akd{width:38px;height:38px}}`;
