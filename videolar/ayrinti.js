// Video ayrıntı formu (yükleme ve düzenleme aynı formu kullanır) ve izleme sayfasındaki künye
import { KAT, DUZEY, DIL, GOR, LIS, SIMLER, ad, bolumler } from "../sosyal/video-bilgi.js";
const S = {
  tr: { s1: "Ayrıntılar", s2: "Bilim künyesi", s3: "Görünürlük", title: "Başlık", title_h: "Merak uyandır ama abartma; içinde ne olduğu anlaşılsın.", desc: "Açıklama", desc_h: "Videoda ne anlatıyorsun?",
    ch: "Bölüm eklemek için her satıra süre ve ad yaz. İlki 0:00 olmalı, en az 3 bölüm gerekir. Örnek:\n0:00 Giriş\n1:20 Deney\n4:05 Sonuç", ch_n: "{n} bölüm bulundu", ch_b: "Bölüm şablonu ekle",
    cover: "Kapak görseli", cover_h: "Videodan bir kare seç ya da kendi görselini yükle (16:9 en iyisi).", own: "Görsel yükle", own_h: "Kapağı değiştirmek için yeni bir görsel yükle (16:9 en iyisi).", cover_w: "Kareler video hazırlanınca çıkar.", cat: "Kategori", tags: "Etiketler", tags_h: "Yazıp Enter'a bas. En fazla 12 etiket.", tags_p: "ör. kara delik",
    sci_h: "İzleyen, bilginin nereden geldiğini görsün. Bu adımın hepsi isteğe bağlı.", src: "Kaynaklar", src_h: "Makale, haber, kitap ya da resmî sayfa. Videonun altında listelenir.", src_ad: "Kaynağın adı", src_add: "Kaynak ekle", src_bad: "Kaynak bağlantısı http ile başlamalı.",
    sim: "İlgili deney", sim_h: "Videonun altına, izleyenin hemen deneyebileceği simülasyon eklenir.", sim0: "Deney ekleme", level: "Kimin için?", lang: "Videonun dili", syn: "Yapay zekâ ya da gerçekçi canlandırma içeriyor", syn_h: "Gerçek sanılabilecek yapay görüntü ya da ses varsa işaretle; izleyene not olarak gösterilir.",
    vis: "Kim izleyebilir?", vis_d: ["Herkes bulabilir ve izleyebilir.", "Yalnızca seni takip edenler görür.", "Yalnızca karşılıklı arkadaş olduğun kişiler görür.", "Yalnızca yakın arkadaş listene eklediklerin görür.", "Yalnızca sen görürsün. Taslak gibi saklayabilirsin."], sec: "Hangi bölümde çıksın?", com: "Yorumlara izin ver", lic: "Lisans",
    next: "İleri", back: "Geri", need: "En az 2 harflik bir başlık yaz.", save: "Kaydet", saved: "Kaydedildi", edit_t: "Videoyu düzenle", edit: "Düzenle", studio: "Yeni video", other: "Başka video seç",
    src_t: "Kaynaklar", sim_t: "Bu videonun deneyi", sim_go: "Kendin dene", syn_t: "Bu videoda yapay zekâ ile üretilmiş ya da canlandırılmış görüntü olabilir.", ch_t: "Bölümler", com_off: "Bu videoda yorumlar kapalı.", ccby: "CC BY lisanslı", tagged: "Etiket" },
  en: { s1: "Details", s2: "Science notes", s3: "Visibility", title: "Title", title_h: "Spark curiosity without overselling; say what's inside.", desc: "Description", desc_h: "What is your video about?",
    ch: "To add chapters, write a time and a name on each line. Start at 0:00 and add at least 3. Example:\n0:00 Intro\n1:20 Experiment\n4:05 Result", ch_n: "{n} chapters found", ch_b: "Insert chapter template",
    cover: "Cover image", cover_h: "Pick a frame or upload your own image (16:9 works best).", own: "Upload image", own_h: "Upload a new image to replace the cover (16:9 works best).", cover_w: "Frames appear once the video is ready.", cat: "Category", tags: "Tags", tags_h: "Type and press Enter. Up to 12 tags.", tags_p: "e.g. black hole",
    sci_h: "Show viewers where the facts come from. Everything in this step is optional.", src: "Sources", src_h: "Papers, news, books or official pages. Listed under the video.", src_ad: "Source name", src_add: "Add source", src_bad: "Source links must start with http.",
    sim: "Related experiment", sim_h: "Adds a simulation under the video that viewers can try right away.", sim0: "No experiment", level: "Who is it for?", lang: "Video language", syn: "Contains AI or realistic re-creations", syn_h: "Tick this if artificial footage or audio could be mistaken for real; viewers will see a note.",
    vis: "Who can watch?", vis_d: ["Anyone can find and watch it.", "Only people who follow you.", "Only people you are friends with.", "Only people on your close friends list.", "Only you. Handy as a draft."], sec: "Which section?", com: "Allow comments", lic: "License",
    next: "Next", back: "Back", need: "Write a title of at least 2 letters.", save: "Save", saved: "Saved", edit_t: "Edit video", edit: "Edit", studio: "New video", other: "Choose another video",
    src_t: "Sources", sim_t: "Experiment for this video", sim_go: "Try it yourself", syn_t: "This video may contain AI-generated or re-created footage.", ch_t: "Chapters", com_off: "Comments are turned off for this video.", ccby: "CC BY licensed", tagged: "Tag" },
};
export const metin = (lang, k) => S[lang][k];
const URLR = /^https?:\/\/[^\s"'<>]{4,390}$/;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text, fn) => { const b = el("button", cls, text); b.type = "button"; b.onclick = fn; return b; };
const fmt = (s) => (s >= 3600 ? Math.floor(s / 3600) + ":" + String(Math.floor(s / 60) % 60).padStart(2, "0") : Math.floor(s / 60)) + ":" + String(s % 60).padStart(2, "0");
export async function gorselWebp(f) {
  const bm = await createImageBitmap(f); const sc = Math.min(1, 1280 / Math.max(bm.width, bm.height));
  const c = document.createElement("canvas"); c.width = Math.round(bm.width * sc); c.height = Math.round(bm.height * sc); c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height);
  const b = await new Promise((r) => c.toBlob(r, "image/webp", 0.86)); return b && b.type === "image/webp" ? b : null;
}
// o: { lang, v (düzenlenen video ya da null), sure, bolum: düğüm|null (Bilim/Genel seçimi), grup, son: düğüm (son adımın altı), bitir(form), bitirAd, simdiki: kapak adresi }
export function ayrintiFormu(o) {
  const lang = o.lang, T = S[lang], v = o.v || {}, root = el("div", "stu"); const i2 = lang === "tr" ? 1 : 2;
  const alan = (baslik, ipucu, ...n) => { const d = el("div", "alan"); d.append(el("div", "ab", baslik)); if (ipucu) d.append(el("p", "ip", ipucu)); d.append(...n); return d; };
  const sec = (liste, val) => { const s = el("select"); for (const k of liste) { const x = el("option", null, k[i2]); x.value = k[0]; s.append(x); } s.value = val; return s; };
  const say = (inp, max) => { const c = el("span", "say"); const f = () => (c.textContent = inp.value.length + " / " + max); inp.maxLength = max; inp.addEventListener("input", f); f(); return [c, f]; };
  const err = el("p", "err"); err.hidden = true; const hata = (m) => { err.textContent = m || ""; err.hidden = !m; };
  // 1) Ayrıntılar
  const title = el("input"); title.value = v.title || ""; title.setAttribute("aria-label", T.title); const [tc, tcf] = say(title, 120);
  const desc = el("textarea"); desc.value = v.description || ""; desc.rows = 7; desc.setAttribute("aria-label", T.desc); const [dc, dcf] = say(desc, 3000);
  const chn = el("span", "chn"); const chf = () => { const n = bolumler(desc.value, api.sure).length; chn.textContent = n ? T.ch_n.replace("{n}", n) : ""; };
  const chb = btn("ghost small", T.ch_b, () => { const y = "0:00 " + (lang === "tr" ? "Giriş\n0:30 Konu\n1:00 Sonuç" : "Intro\n0:30 Topic\n1:00 Result"); desc.value = (desc.value.trimEnd() + (desc.value.trim() ? "\n\n" : "") + y).slice(0, 3000); desc.dispatchEvent(new Event("input")); desc.focus(); });
  chb.title = T.ch; desc.addEventListener("input", chf);
  const drow = el("div", "satir"); drow.append(chb, chn, dc);
  const kap = el("div", "kapaklar"); let kapak = null, dokundu = false; const kin = el("input"); kin.type = "file"; kin.accept = "image/*"; kin.hidden = true;
  const own = btn("kown", T.own, () => (window.medyaSec ? window.medyaSec({ accept: "image/*", camera: true, onFiles: (fs) => fs[0] && kendi(fs[0]) }) : kin.click()));
  kin.onchange = () => kin.files[0] && kendi(kin.files[0]);
  const kare = (blob, url, secili) => { const b = btn("kare", null, () => { for (const x of kap.querySelectorAll(".kare")) x.classList.toggle("on", x === b); kapak = blob; dokundu = true; o.kapakDegisti?.(blob); }); const im = el("img"); im.alt = ""; im.src = url || URL.createObjectURL(blob); b.append(im); if (secili) b.classList.add("on"); return b; };
  async function kendi(f) { try { const b = await gorselWebp(f); if (!b) throw 0; const k = kare(b); kap.insertBefore(k, own); k.click(); } catch { hata("…"); } }
  const kbekle = el("span", "ip", T.cover_w); if (o.simdiki) kap.append(kare(null, o.simdiki, true)); else if (!o.v) kap.append(kbekle); kap.append(own, kin);
  const cat = sec(KAT, v.category || "fizik");
  let tags = [...(v.tags || [])]; const tbox = el("div", "etk"), tin = el("input"); tin.maxLength = 30; tin.placeholder = T.tags_p; tin.setAttribute("aria-label", T.tags);
  const tciz = () => { tbox.replaceChildren(...tags.map((x) => { const b = btn("et1", x + " ×", () => { tags = tags.filter((y) => y !== x); tciz(); }); return b; }), tin); };
  const tekle = () => { for (let x of tin.value.split(/[,#\n]/)) { x = x.replace(/[<>"]/g, "").trim().toLocaleLowerCase(lang); if (x.length >= 2 && !tags.includes(x) && tags.length < 12) tags.push(x.slice(0, 30)); } tin.value = ""; };
  tin.onkeydown = (e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); tekle(); tciz(); tin.focus(); } else if (e.key === "Backspace" && !tin.value && tags.length) { tags.pop(); tciz(); tin.focus(); } }; tin.onblur = () => { if (tin.value.trim()) { tekle(); setTimeout(tciz, 0); } }; tciz();
  const trow = el("div", "satir"); trow.append(tc); const p1 = el("section");
  p1.append(alan(T.title, T.title_h, title, trow), alan(T.desc, T.desc_h, desc, drow), alan(T.cover, o.v ? T.own_h : T.cover_h, kap), alan(T.cat, null, cat), alan(T.tags, T.tags_h, tbox));
  // 2) Bilim künyesi
  const slist = el("div", "kay"); const srow = (s = {}) => { const r = el("div", "ksat"), a = el("input"), u = el("input"); a.placeholder = T.src_ad; a.maxLength = 120; a.value = s.ad || ""; u.type = "url"; u.placeholder = "https://"; u.maxLength = 390; u.value = s.url || ""; r.append(a, u, btn("ghost", "×", () => r.remove())); r.get = () => ({ ad: a.value.trim(), url: u.value.trim() }); slist.append(r); };
  for (const s of v.sources || []) srow(s); if (!(v.sources || []).length) srow();
  const sadd = btn("small", T.src_add, () => slist.children.length < 10 && srow());
  const sim = sec([["", T.sim0, T.sim0], ...SIMLER], v.sim || ""), lev = sec(DUZEY, v.level || "herkes"), dil = sec(DIL, v.lang || lang);
  const kutu = (txt, ip, on) => { const l = el("label", "chk"), c = el("input"), w = el("span"); c.type = "checkbox"; c.checked = on; w.append(el("b", null, txt)); if (ip) w.append(el("span", "ip", ip)); l.append(c, w); l.c = c; return l; };
  const syn = kutu(T.syn, T.syn_h, !!v.synthetic); const iki = el("div", "iki"); iki.append(alan(T.level, null, lev), alan(T.lang, null, dil));
  const p2 = el("section"); p2.append(el("p", "ip", T.sci_h), alan(T.src, T.src_h, slist, sadd), alan(T.sim, T.sim_h, sim), iki, syn);
  // 3) Görünürlük
  const vis = el("div", "vis"); GOR.forEach((g, i) => { const l = el("label"), r = el("input"), w = el("span"); r.type = "radio"; r.name = "gorunum"; r.value = g[0]; r.checked = (v.visibility || "public") === g[0]; w.append(el("b", null, g[i2]), el("span", "ip", T.vis_d[i])); l.append(r, w); vis.append(l); });
  const com = kutu(T.com, null, v.comments_on !== false), lic = sec(LIS, v.license || "standart"); const p3 = el("section");
  if (!o.grup) p3.append(alan(T.vis, null, vis)); if (o.bolum) p3.append(alan(T.sec, null, o.bolum)); p3.append(alan(T.lic, null, lic), com); if (o.son) p3.append(o.son);
  // Adımlar
  const P = [p1, p2, p3], nav = el("div", "adim"), alt = el("div", "altd"); let ad0 = 0;
  const gb = btn("", T.back, () => git(ad0 - 1)), nb = btn("primary", T.next, () => git(ad0 + 1)), fb = btn("primary", o.bitirAd, () => { if (kontrol()) o.bitir(api); });
  const nbs = [T.s1, T.s2, T.s3].map((x, i) => { const b = btn("", null, () => git(i)); b.append(el("i", null, String(i + 1)), el("span", null, x)); nav.append(b); return b; });
  function kontrol() { tekle(); tciz(); if (title.value.trim().length < 2) { goster(0); hata(T.need); title.focus(); return false; } if ([...slist.children].some((r) => { const g = r.get(); return (g.url || g.ad) && !URLR.test(g.url); })) { goster(1); hata(T.src_bad); return false; } hata(""); return true; }
  function goster(i) { ad0 = i; P.forEach((p, k) => (p.hidden = k !== i)); nbs.forEach((b, k) => { b.classList.toggle("on", k === i); b.classList.toggle("tm", k < i); if (k === i) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); }); gb.hidden = i === 0; nb.hidden = i === 2; fb.hidden = i !== 2 && !o.v; }
  function git(i) { if (i > ad0 && !kontrol()) return; hata(""); goster(i); root.scrollIntoView({ block: "start", behavior: "smooth" }); }
  alt.append(gb, el("span", "grow"), nb, fb); root.append(nav, ...P, err, alt);
  const api = { node: root, sure: o.sure || v.duration || 0, hata, bitirB: fb,
    baslik(s) { if (!title.value) { title.value = s.slice(0, 120); tcf(); } },
    kareler(bs) { if (dokundu || o.simdiki) { for (const b of bs) kap.insertBefore(kare(b), own); return; } kbekle.remove(); bs.forEach((b, i) => kap.insertBefore(kare(b, null, i === 0), own)); kapak = bs[0] || null; },
    kapak: () => kapak,
    deger: () => ({ title: title.value.trim(), description: desc.value.trim(), category: cat.value, tags, sources: [...slist.children].map((r) => r.get()).filter((g) => URLR.test(g.url)), sim: sim.value || null, level: lev.value, lang: dil.value, synthetic: syn.c.checked, visibility: o.grup ? "public" : vis.querySelector("input:checked").value, comments_on: com.c.checked, license: lic.value }) };
  goster(0); chf(); dcf(); return api;
}
// İzleme sayfası: bölümler, deney, kaynaklar, etiketler
export function kunye(v, lang, git, sar) {
  const T = S[lang], r = el("div", "kunye");
  if (v.synthetic) r.append(el("p", "synn", T.syn_t));
  const bs = bolumler(v.description, v.duration);
  if (bs.length) { const d = el("div", "bol"); for (const b of bs) { const x = btn("", null, () => sar(b.s)); x.append(el("i", null, fmt(b.s)), el("span", null, b.ad)); d.append(x); } r.append(el("h3", null, T.ch_t), d); }
  if (v.sim && ad(SIMLER, v.sim, lang)) { const a = el("a", "simk"); a.href = `/${v.sim}/?lang=${lang}`; const w = el("span"); w.append(el("small", null, T.sim_t), el("b", null, ad(SIMLER, v.sim, lang))); a.append(w, el("em", null, T.sim_go)); r.append(a); }
  if ((v.sources || []).length) { const ol = el("ol", "kaynak"); for (const s of v.sources) { if (!URLR.test(s.url)) continue; const li = el("li"), a = el("a", null, s.ad || s.url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 70)); a.href = s.url; a.target = "_blank"; a.rel = "noopener noreferrer nofollow ugc"; li.append(a); try { li.append(el("small", null, new URL(s.url).hostname.replace(/^www\./, ""))); } catch {} ol.append(li); } r.append(el("h3", null, T.src_t), ol); }
  const k = el("div", "etk2"); k.append(btn("et1", ad(KAT, v.category, lang), () => git({ kat: v.category }))); if (v.level !== "herkes") k.append(el("span", "et0", ad(DUZEY, v.level, lang))); k.append(el("span", "et0", ad(DIL, v.lang, lang))); if (v.license === "ccby") k.append(el("span", "et0", T.ccby)); if (v.license === "kamu") k.append(el("span", "et0", lang === "tr" ? "Kamu malı" : "Public domain"));
  for (const x of v.tags || []) k.append(btn("et1", "#" + x, () => git({ etiket: x }))); r.append(k); return r;
}
export const STIL = `
.stuw{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:24px;max-width:1120px;margin:0 auto;align-items:start}.stuy{position:sticky;top:80px;display:grid;gap:12px;min-width:0}.stuy .prev video{max-height:44vh;width:100%}
.stu{display:grid;gap:18px;scroll-margin-top:120px;min-width:0}.stu section{display:grid;gap:22px;min-width:0}.stu .alan{display:grid;gap:8px;min-width:0}.stu .ab{font-weight:600}.ip{color:var(--muted);font-size:13px;line-height:1.45;margin:0;font-weight:400}.stu label .ip{display:block;margin-top:3px}
.adim{display:flex;border-bottom:1px solid var(--border);overflow-x:auto}.adim button{border:0;background:none;border-radius:0;padding:12px 16px 12px 0;margin-right:10px;color:var(--muted);display:flex;gap:9px;align-items:center;border-bottom:2px solid transparent;white-space:nowrap}.adim i{font:600 11px/20px var(--mono,monospace);width:20px;height:20px;border:1px solid var(--border);border-radius:50%;text-align:center}.adim .on{color:var(--text);border-bottom-color:var(--accent)}.adim .on i,.adim .tm i{border-color:var(--accent);color:var(--accent)}
.satir{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.say{margin-left:auto;color:var(--muted);font:12px var(--mono,monospace)}.chn{color:var(--green);font-size:13px}.altd{display:flex;gap:10px;align-items:center;border-top:1px solid var(--border);padding-top:16px}
.kapaklar{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px;align-items:center}.kare,.kown{aspect-ratio:16/9;padding:0;overflow:hidden;border-radius:8px;border:2px solid transparent;background:#000}.kare img{width:100%;height:100%;object-fit:contain;display:block}.kare.on{border-color:var(--accent)}.kown{border:1px dashed var(--border);background:none;color:var(--muted);font-size:13px}
.etk{display:flex;flex-wrap:wrap;gap:6px;border:1px solid var(--border);border-radius:9px;padding:7px}.etk input{flex:1;min-width:120px;width:auto;border:0;background:none;padding:4px}.et1,.et0{font-size:13px;padding:4px 10px;border-radius:6px;border:1px solid var(--border);background:none;color:var(--muted)}.et1:hover{color:var(--text)}.etk2{display:flex;flex-wrap:wrap;gap:6px}
.kay{display:grid;gap:8px}.ksat{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr) auto;gap:8px}.iki{display:grid;grid-template-columns:1fr 1fr;gap:16px}.vis{display:grid;gap:8px}.vis label{display:flex;gap:11px;border:1px solid var(--border);border-radius:10px;padding:12px;cursor:pointer}.vis input{width:auto;margin-top:4px;align-self:start}.vis label:has(:checked){border-color:var(--accent)}
.kunye{display:grid;gap:12px;margin-top:16px}.kunye h3{margin:6px 0 0;font-size:16px}.synn{margin:0;border-left:2px solid var(--accent);padding:4px 12px;color:var(--muted);font-size:13.5px}.bol{display:grid;gap:2px}.bol button{display:flex;justify-content:flex-start;gap:12px;border:0;background:none;text-align:left;padding:7px 4px;border-radius:6px}.bol button:hover{background:var(--panel2)}.bol i{font:13px/20px var(--mono,monospace);color:var(--accent);min-width:46px}
.simk{display:flex;align-items:center;justify-content:space-between;gap:12px;border:1px solid var(--border);border-radius:10px;padding:13px 15px;text-decoration:none;color:inherit}.simk small,.kaynak small{display:block;color:var(--muted);font-size:12px}.simk em{font-style:normal;color:var(--accent);font-size:14px;white-space:nowrap}.kaynak{margin:0;padding-left:22px;display:grid;gap:8px;overflow-wrap:anywhere}.katl{display:flex;gap:7px;overflow-x:auto;padding:2px 0 14px;scrollbar-width:none}.katl button{white-space:nowrap;flex:none;font-size:13px;padding:5px 12px;border-radius:7px}.kilit{position:absolute;left:6px;top:6px;background:rgba(0,0,0,.8);font-size:11px;padding:1px 7px;border-radius:5px}
@media(max-width:900px){.stuw{grid-template-columns:minmax(0,1fr)}.stuy{position:static;order:-1}}@media(max-width:560px){.iki{grid-template-columns:1fr}.ksat{grid-template-columns:minmax(0,1fr) auto}.ksat input:first-child{grid-column:1/-1}.adim button{padding-right:4px;font-size:13px}}`;
