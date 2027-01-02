// Enetherion içinde paylaşma: video, grup, gönderi, kişi, deney ve dış bağlantı.
// Paylaşılan şey düz bir adrestir; bu dosya onu yazının içinde tıklanır yapar ve Enetherion adreslerini karta çevirir.
// Sayfa bir kez BAG.kur({ sb, me, lang, toast }) çağırır (hepsi değer döndüren fonksiyon; toast hariç).
(() => {
  const TR = { baslik: "Paylaş", gonderi: "Gönderi olarak paylaş", kopya: "Bağlantıyı kopyala", kopyalandi: "Bağlantı kopyalandı", diger: "Diğer uygulamalar", mesaj: "Mesajla gönder", ara: "Kişi ya da sohbet ara", yolla: "Gönder", gitti: "Gönderildi", hata: "Olmadı, tekrar dene", yok: "Bu içerik artık yok ya da sana açık değil.", bos: "Sonuç yok.", giris: "Mesajla göndermek için giriş yap.", kapat: "Kapat",
    video: "Video", grup: "Grup", post: "Gönderi", kisi: "Kişi", link: "Bağlantı", uye: "üye", gizli: "Gizli grup", acik: "Açık grup", davet: "Grup daveti", ekle: "Ekle", sec: "Ne paylaşmak istiyorsun?", vara: "Video ara", gara: "Grup ara", adres: "https:// ile başlayan adres", kotu: "Geçerli bir adres yapıştır.", benim: "Gruplarım" };
  const EN = { baslik: "Share", gonderi: "Share as a post", kopya: "Copy link", kopyalandi: "Link copied", diger: "Other apps", mesaj: "Send in a message", ara: "Search people or chats", yolla: "Send", gitti: "Sent", hata: "That didn't work, try again", yok: "This is no longer available, or you can't see it.", bos: "No results.", giris: "Sign in to send it in a message.", kapat: "Close",
    video: "Video", grup: "Group", post: "Post", kisi: "Person", link: "Link", uye: "members", gizli: "Private group", acik: "Open group", davet: "Group invite", ekle: "Add", sec: "What do you want to share?", vara: "Search videos", gara: "Search groups", adres: "Address starting with https://", kotu: "Paste a valid address.", benim: "My groups" };
  let o = null; const t = (k) => (o && o.lang() === "tr" ? TR : EN)[k];
  const el = (g, c, m) => { const e = document.createElement(g); if (c) e.className = c; if (m != null) e.textContent = m; return e; };
  const ALAN = "https://enetherion.com", HOST = new Set(["enetherion.com", "www.enetherion.com", "enetherion.github.io", location.host]);
  const kirp = (u) => { u = u.replace(/[.,;:!?…'"]+$/, ""); while (/[)\]]$/.test(u) && u.split(/[([]/).length < u.split(/[)\]]/).length) u = u.slice(0, -1).replace(/[.,;:!?…]+$/, ""); return u; };
  // Adres bizimse neyi gösterdiğini söyler; değilse null
  function coz(u) {
    let x; try { x = new URL(u); } catch { return null; }
    if (!HOST.has(x.host)) return null; const q = x.searchParams, y = x.pathname.replace(/index\.html$/, ""), id = (k) => (/^\d{1,12}$/.test(q.get(k) || "") ? +q.get(k) : 0);
    if (y === "/videolar/") { const v = id("v") || id("akis"); return v ? { tur: "video", v, yol: "/videolar/?v=" + v } : null; }
    if (y === "/topluluk/") {
      const g = q.get("g"), d = q.get("davet"), p = id("p"), u2 = q.get("u");
      if (/^[a-z0-9-]{3,30}$/.test(g || "")) return { tur: "grup", v: g, davet: !!d, yol: "/topluluk/?g=" + g + (/^[A-Za-z0-9_-]{4,80}$/.test(d || "") ? "&davet=" + d : "") };
      if (p) return { tur: "post", v: p, yol: "/topluluk/?p=" + p };
      if (/^[a-z0-9_.]{2,30}$/i.test(u2 || "")) return { tur: "kisi", v: u2, yol: "/topluluk/?u=" + u2 };
      return null;
    }
    const s = y.match(/^\/(?:ders\/)?([a-z][a-z-]{1,39})\/$/), dn = s && (window.DENEYLER || []).find((z) => z.id === s[1]);
    return dn ? { tur: "sim", v: dn.id, ad: dn.ad, yol: y + x.search } : null;
  }
  const bul = (m) => [...String(m || "").matchAll(/https?:\/\/[^\s<>"']+/g)].map((z) => ({ i: z.index, u: kirp(z[0]) })).filter((z) => { try { return !!new URL(z.u).hostname; } catch { return false; } });
  // Yazıyı güvenle yazar (yalnızca metin düğümü ve bağlantı); varsa kartı döndürür. Karta dönüşen adres yazının sonundaysa tekrar gösterilmez.
  function yaz(kutu, metin) {
    metin = String(metin || ""); const l = bul(metin), b = l.find((z) => coz(z.u)); let son = metin.length;
    if (b && !metin.slice(b.i + b.u.length).trim()) son = b.i;
    let k = 0; const m = metin.slice(0, son).trimEnd();
    for (const z of l) { if (z.i >= m.length) break; kutu.append(m.slice(k, z.i)); const a = el("a", "bagl", z.u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "").slice(0, 60) + (z.u.length > 72 ? "…" : "")), c = coz(z.u); a.title = z.u; if (c) baglan(a, c); else { a.href = z.u; a.target = "_blank"; a.rel = "noopener noreferrer nofollow ugc"; } kutu.append(a); k = z.i + z.u.length; }
    kutu.append(m.slice(k)); kutu.hidden = !m;
    return b ? kart(coz(b.u)) : null;
  }
  // Aynı sayfadaki hedefe yenilemeden geç
  function baglan(a, c) {
    a.href = c.yol + (c.yol.includes("?") ? "&" : "?") + "lang=" + o.lang();
    a.addEventListener("click", (e) => { const u = new URL(a.href); if (e.ctrlKey || e.metaKey || e.shiftKey || u.pathname !== location.pathname || typeof window.spaGo !== "function") return; e.preventDefault(); document.querySelectorAll("dialog[open]").forEach((d) => d.close()); window.spaGo(Object.fromEntries(u.searchParams)); });
  }
  const bilgi = new Map();   // aynı içerik bir kez sorulur
  function getir(c) {
    const a = c.tur + c.v; if (!bilgi.has(a)) { const s = sor(c).catch(() => undefined); bilgi.set(a, s); s.then((x) => { if (x === undefined) bilgi.delete(a); }); } return bilgi.get(a);
  }
  const sure = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
  async function sor(c) {
    const sb = o.sb(), al = async (q) => { const { data, error } = await q; if (error) throw error; return data; };
    if (c.tur === "sim") return { ust: "", ad: c.ad[o.lang() === "tr" ? 0 : 1], im: "/kapak/" + c.v + ".webp" };
    if (c.tur === "video") { const v = await al(sb.from("videos").select("id,title,duration,profiles!videos_user_id_fkey(display_name)").eq("id", c.v).eq("hidden", false).maybeSingle()); return v && { ust: t("video"), ad: v.title, alt: v.profiles?.display_name || "", sure: sure(v.duration), im: (await kapaklar([v.id]))[v.id] || "", buyuk: true }; }
    if (c.tur === "grup") { const g = await al(sb.from("groups").select("name,emoji,privacy,member_count").eq("slug", c.v).eq("hidden", false).maybeSingle()); return g && { ust: t(g.privacy === "private" ? "gizli" : "acik"), ad: g.name, alt: g.member_count + " " + t("uye"), em: g.emoji }; }
    if (c.tur === "post") { const p = await al(sb.from("posts").select("body,sim,profiles!posts_user_id_fkey(display_name)").eq("id", c.v).eq("hidden", false).maybeSingle()); return p && { ust: t("post"), ad: p.profiles?.display_name || "", alt: ozet(p.body).slice(0, 140), im: p.sim ? "/kapak/" + p.sim + ".webp" : "" }; }
    const k = await al(sb.from("profiles").select("username,display_name").ilike("username", c.v.replace(/_/g, "\\_")).maybeSingle()); return k && { ust: t("kisi"), ad: k.display_name, alt: "@" + k.username };
  }
  async function kapaklar(ids) {
    const { data } = await o.sb().functions.invoke("video", { body: { a: "urls", ids, full: [] } }).catch(() => ({})); const r = {};
    for (const [k, v] of Object.entries((data && data.urls) || {})) if (/^https:\/\/[a-z0-9.-]+\.(backblazeb2\.com|r2\.cloudflarestorage\.com)\/[^\s"'<>]+$/.test(v.t || "")) r[k] = v.t; return r;
  }
  function kart(c, dur) {
    const a = el(dur ? "div" : "a", "bagk"); if (!dur) baglan(a, c); a.append(el("span", "bagb"));
    getir(c).then((b) => {
      a.replaceChildren(); if (!b) { a.append(el("span", "bagy", b === null ? t("yok") : t("hata"))); a.removeAttribute("href"); return; }
      if (b.buyuk || c.tur === "sim") a.classList.add("buyuk");
      if (b.im) { const g = el("span", "bagi"), i = el("img"); i.src = b.im; i.alt = ""; i.loading = "lazy"; i.onerror = () => g.remove(); g.append(i); if (b.sure) g.append(el("i", null, b.sure)); a.append(g); } else if (b.em) a.append(el("span", "bage", b.em));
      const m = el("span", "bagm"), ust = c.davet ? t("davet") : b.ust; if (ust) m.append(el("small", null, ust)); m.append(el("b", null, b.ad)); if (b.alt) m.append(el("span", null, b.alt)); a.append(m);
    });
    return a;
  }
  // Sohbet listesindeki tek satırlık özet: uzun adres yerine türü
  const ozet = (m) => { m = String(m || ""); let k = 0, r = ""; for (const z of bul(m)) { const c = coz(z.u); r += m.slice(k, z.i) + (c ? (c.tur === "sim" ? c.ad[o.lang() === "tr" ? 0 : 1] : t(c.tur)) : z.u); k = z.i + z.u.length; } return r + m.slice(k); };
  function pencere(baslik) {
    const d = el("dialog", "bagd"), h = el("div", "bagh"), x = el("button", "ghost", "✕"); x.type = "button"; x.setAttribute("aria-label", t("kapat")); x.onclick = () => d.close();
    h.append(el("h2", null, baslik), x); d.append(h); d.onclose = () => d.remove(); d.onclick = (e) => { if (e.target === d) d.close(); }; document.body.append(d); d.showModal(); return d;
  }
  const tam = (yol) => ALAN + yol;
  function paylas(yol, ad) {
    const u = tam(yol), sb = o.sb(), me = o.me(), d = pencere(t("baslik")), c = coz(u); d.append(kart(c, true));
    const ds = el("div", "bags"), dg = (m, f, ana) => { const b = el("button", ana ? "primary" : "", m); b.type = "button"; b.onclick = f; ds.append(b); return b; };
    dg(t("gonderi"), () => { sessionStorage.setItem("paylasim", JSON.stringify({ link: u })); d.close(); if (location.pathname === "/topluluk/" && window.spaGo) window.spaGo({ yeni: 1 }); else location.href = "/topluluk/?yeni=1&lang=" + o.lang(); }, true);
    dg(t("kopya"), async () => { try { await navigator.clipboard.writeText(u); o.toast(t("kopyalandi")); d.close(); } catch { const i = el("input"); i.value = u; i.readOnly = true; ds.after(i); i.select(); } });
    if (navigator.share) dg(t("diger"), () => navigator.share({ title: ad || "Enetherion", url: u }).catch(() => {}));
    d.append(ds, el("h3", null, t("mesaj")));
    if (!me) { d.append(el("p", "muted small", t("giris"))); return; }
    const ara = el("input"), l = el("div", "bagl2"); ara.type = "search"; ara.placeholder = ara.ariaLabel = t("ara"); ara.maxLength = 40; d.append(ara, l); let soh = [], no = 0;
    const satir = (r) => {
      const s = el("div", "bagr"), m = el("div", "grow"), b = el("button", "", t("yolla")); b.type = "button"; m.append(el("b", null, r.ad), el("small", null, r.alt)); if (r.em) s.append(el("span", "bage", r.em)); s.append(m, b);
      b.onclick = async () => { b.disabled = true; try { if (!r.id) { const z = await sb.rpc("start_conversation", { target: r.kisi }); if (z.error) throw z.error; r.id = z.data; } const z = await sb.from("messages").insert({ conv_id: r.id, sender: me.id, kind: "text", body: u }); if (z.error) throw z.error; b.textContent = t("gitti"); } catch (e) { b.disabled = false; o.toast(e && e.code === "P0001" ? e.message : t("hata")); } };
      return s;
    };
    async function ciz() {
      const my = ++no, q = ara.value.trim().toLocaleLowerCase("tr"), s = soh.filter((r) => !q || (r.ad + " " + r.alt).toLocaleLowerCase("tr").includes(q)); l.replaceChildren(...s.slice(0, q ? 30 : 12).map(satir));
      const k = q.replace(/[^\p{L}\p{N}_. -]/gu, ""); if (k.length >= 2) { const { data } = await sb.from("profiles").select("id,username,display_name").or(`username.ilike."%${k.replace(/_/g, "\\_")}%",display_name.ilike."%${k.replace(/_/g, "\\_")}%"`).neq("id", me.id).limit(12); if (my !== no) return; const v = new Set(soh.map((r) => r.kisi)); l.append(...(data || []).filter((p) => !v.has(p.id)).map((p) => satir({ kisi: p.id, ad: p.display_name, alt: "@" + p.username }))); }
      if (!l.children.length) l.append(el("p", "muted small", t(q ? "bos" : "ara")));
    }
    let z; ara.oninput = () => { clearTimeout(z); z = setTimeout(ciz, 250); };
    const P = "id,username,display_name"; sb.from("conversations").select(`id,a,b,pa:profiles!conversations_a_fkey(${P}),pb:profiles!conversations_b_fkey(${P}),grp:groups!conversations_group_id_fkey(name,emoji)`).neq("last_body", "").order("last_at", { ascending: false }).limit(60).then(({ data }) => { soh = (data || []).map((k) => { const p = k.a === me.id ? k.pb : k.pa; return k.grp ? { id: k.id, ad: k.grp.name, alt: t("grup"), em: k.grp.emoji } : p && { id: k.id, kisi: p.id, ad: p.display_name, alt: "@" + p.username }; }).filter(Boolean); ciz(); });
  }
  // Gönderi ve mesaja eklemek için seçici: Video · Grup · Bağlantı. cb(tam adres)
  function sec(cb) {
    const sb = o.sb(), me = o.me(), d = pencere(t("sec")), sk = el("div", "bagt"), g = el("div"); d.append(sk, g); const bitir = (u) => { d.close(); cb(u); };
    const satir = (r) => { const b = el("button", "bagr"); b.type = "button"; const im = el("span", r.em ? "bage" : "bagi", r.em || null); if (r.vid) im.dataset.v = r.vid; const m = el("span", "grow"); m.append(el("b", null, r.ad), el("small", null, r.alt)); b.append(im, m); b.onclick = () => bitir(tam(r.yol)); return b; };
    const T = {
      video() { liste("vara", async (q) => { let s = sb.from("videos").select("id,title,duration,profiles!videos_user_id_fkey(display_name)").eq("hidden", false).eq("visibility", "public").is("group_id", null).order("created_at", { ascending: false }).limit(30); if (q) s = s.ilike("title", `%${q}%`); const { data } = await s; return (data || []).map((v) => ({ vid: v.id, ad: v.title, alt: (v.profiles?.display_name || "") + " · " + sure(v.duration), yol: "/videolar/?v=" + v.id })); }); },
      grup() { liste("gara", async (q) => { const S = "id,slug,name,emoji,member_count,privacy"; let s = sb.from("groups").select(S).eq("hidden", false).order("member_count", { ascending: false }).limit(30); if (q) s = s.ilike("name", `%${q}%`); const [a, b] = await Promise.all([s, me && !q ? sb.from("group_members").select(`groups!inner(${S})`).eq("user_id", me.id).limit(50) : { data: [] }]); const v = new Set(); return [...(b.data || []).map((x) => x.groups), ...(a.data || [])].filter((x) => !v.has(x.id) && v.add(x.id)).map((x) => ({ em: x.emoji, ad: x.name, alt: `${x.member_count} ${t("uye")} · ${t(x.privacy === "private" ? "gizli" : "acik")}`, yol: "/topluluk/?g=" + x.slug })); }); },
      link() { const f = el("form", "bags"), i = el("input"), b = el("button", "primary", t("ekle")), h = el("p", "err small"); h.hidden = true; i.placeholder = i.ariaLabel = t("adres"); i.inputMode = "url"; i.autocapitalize = "none"; i.maxLength = 400; f.append(i, b); f.onsubmit = (e) => { e.preventDefault(); let u = i.value.trim(); if (!/^https?:\/\//i.test(u)) u = "https://" + u; let ok = false; try { ok = /\.[a-z]{2,}$/i.test(new URL(u).hostname) && !/\s/.test(u); } catch {} if (!ok) { h.textContent = t("kotu"); h.hidden = false; return; } bitir(u); }; g.replaceChildren(f, h); i.focus(); },
    };
    function liste(yer, cek) {
      const a = el("input"), l = el("div", "bagl2"); a.type = "search"; a.placeholder = a.ariaLabel = t(yer); a.maxLength = 40; g.replaceChildren(a, l); let n = 0, z;
      const ciz = async () => { const my = ++n, r = await cek(a.value.trim().replace(/[%_\\,()"]/g, " ").trim()).catch(() => []); if (my !== n || !l.isConnected) return; l.replaceChildren(...r.map(satir)); if (!r.length) l.append(el("p", "muted small", t("bos"))); const v = r.map((x) => x.vid).filter(Boolean); if (v.length) { const k = await kapaklar(v); for (const s of l.querySelectorAll("[data-v]")) if (k[s.dataset.v]) { const i = el("img"); i.src = k[s.dataset.v]; i.alt = ""; s.replaceChildren(i); } } };
      a.oninput = () => { clearTimeout(z); z = setTimeout(ciz, 300); }; ciz();
    }
    for (const k of ["video", "grup", "link"]) { const b = el("button", "", t(k)); b.type = "button"; b.onclick = () => { for (const x of sk.children) x.setAttribute("aria-pressed", String(x === b)); T[k](); }; sk.append(b); } sk.children[0].click();
  }
  const st = el("style"); st.textContent = `.bagl{color:var(--accent);text-decoration:underline;text-decoration-color:rgba(233,180,90,.35);text-underline-offset:3px;overflow-wrap:anywhere}
.bagk{display:flex;align-items:center;gap:12px;margin-top:10px;border:1px solid var(--line,var(--border));border-radius:10px;overflow:hidden;color:var(--text);text-decoration:none;background:rgba(0,0,0,.22);padding:11px 12px;min-height:44px}.bagk[href]:hover{border-color:var(--line2,var(--muted))}
.bagk.buyuk{display:block;padding:0}.bagk.buyuk .bagi{display:block;width:100%;aspect-ratio:16/9;border-radius:0}.bagk.buyuk .bagm{padding:10px 12px}
.bagi{position:relative;flex:none;width:80px;aspect-ratio:1.6;border-radius:6px;overflow:hidden;background:#000}.bagi img{width:100%;height:100%;object-fit:cover;display:block;border:0;margin:0;max-height:none;border-radius:0}.bagi i{position:absolute;right:6px;bottom:6px;font:500 11.5px var(--mono);background:rgba(0,0,0,.75);color:#fff;border-radius:4px;padding:2px 5px}
.bage{flex:none;width:44px;height:44px;border-radius:10px;background:var(--panel2,#17191d);display:grid;place-items:center;font-size:23px}
.bagm{display:block;min-width:0;flex:1}.bagm small{display:block;color:var(--muted);font-size:12px;margin-bottom:2px}.bagm b{display:block;font-weight:600;font-size:14.5px;line-height:1.35;overflow-wrap:anywhere}.bagm>span{display:block;color:var(--muted);font-size:13px;line-height:1.4;margin-top:2px;overflow-wrap:anywhere}
.bagy{color:var(--muted);font-size:13.5px}.bagb{height:20px;flex:1}.bub .bagk{width:min(280px,62vw);margin:4px 0 2px;text-align:left}
dialog.bagd{width:min(460px,94vw);max-width:none;max-height:min(680px,88dvh);overflow-y:auto;padding:18px}.bagh{display:flex;align-items:center;justify-content:space-between;gap:10px}.bagh h2{margin:0;font-size:19px}.bagd h3{margin:20px 0 10px;font-size:15px}.bags{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}.bags input{flex:1;min-width:0}.bagd input{width:100%;box-sizing:border-box}
.bagl2{margin-top:8px}.bagr{display:flex;align-items:center;gap:12px;width:100%;padding:9px 0;border:0;border-bottom:1px solid var(--line,var(--border));background:none;color:var(--text);text-align:left;border-radius:0}.bagr .grow{flex:1;min-width:0}.bagr b{display:block;font-weight:500;font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bagr small{display:block;color:var(--muted);font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bagt{display:flex;gap:6px;margin:14px 0 12px}.bagt button[aria-pressed=true]{border-color:var(--accent);color:var(--accent)}`; document.head.append(st);
  window.BAG = { kur: (x) => { o = x; }, coz, yaz, kart, ozet, paylas, sec };
})();
