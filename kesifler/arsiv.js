// Enetherion · büyük arşiv (veri/arsiv/): dizini, dosyaları ve arama sözlüğünü parça parça yükler.
// Veriyi araclar/arsiv_topla.py üretir. Kayıt: [başlık, yazarlar, yıl, atıf, dergi, doi ya da W-kimliği]
window.Arsiv = (() => {
  const KOK = "../veri/arsiv/";
  const depo = new Map();
  let dizin = null, surum = "";
  function al(yol) {
    if (!depo.has(yol)) {
      const p = fetch(KOK + yol + "?v=" + surum).then((r) => { if (r.status === 404) return null; if (!r.ok) throw new Error(r.status); return r.json(); });
      p.catch(() => depo.delete(yol));
      depo.set(yol, p);
    }
    return depo.get(yol);
  }
  async function hazirla() {
    if (dizin) return dizin;
    const r = await fetch(KOK + "dizin.json?v=" + Math.floor(Date.now() / 3600000));
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    d.alan = {};
    for (const [a, ler] of Object.entries(d.alt)) for (const x of ler) d.alan[x[0]] = a;
    surum = d.guncellendi.replace(/\D/g, "");
    return (dizin = d);
  }
  const dosyaAdi = (x) => `d/${x[0]}-${x[1]}-${x[2]}.json`;
  const nesne = (k) => ({ tur: "arsiv", kaynak: "arsiv", baslik: k[0], yazar: k[1], yil: k[2], atif: k[3], yer: k[4], kimlik: k[5],
    link: /^W\d+$/.test(k[5]) ? "https://openalex.org/" + k[5] : "https://doi.org/" + encodeURI(k[5]).replace(/#/g, "%23").replace(/\?/g, "%3F") });

  // Gezinme: dal seçiliyse o dalın dosyaları sayfa sayfa, değilse alanın en çok atıf alanları
  async function gez({ alan, dal, donem }, sayfa) {
    if (!dal) return sayfa > 1 ? [] : ((await al(`ust/${alan || "hepsi"}.json`)) || []).map(nesne);
    const ler = dizin.dosya.filter((x) => x[0] === dal && (donem == null || x[1] === donem) && x[2] === sayfa);
    return (await Promise.all(ler.map((x) => al(dosyaAdi(x))))).flatMap((x) => x || []).sort((a, b) => b[3] - a[3]).map(nesne);
  }

  // Bir kelimenin geçtiği kayıtlar (atıfa göre sıralı); 4 harften uzunsa kelime başı da eşleşir
  async function kelime(w) {
    const on = dizin.bol.includes(w.slice(0, 2)) ? w.slice(0, 3) : w.slice(0, 2);
    const s = (await al(`ara/_${on}.json`)) || {};
    const tam = Object.hasOwn(s, w) ? s[w] : [];
    if (w.length < 4) return tam;
    const diger = Object.keys(s).filter((k) => k !== w && k.startsWith(w)).map((k) => s[k]);
    const out = new Set(tam);
    for (let i = 0, en = Math.max(0, ...diger.map((x) => x.length)); i < en; i++) for (const x of diger) if (i < x.length) out.add(x[i]);
    return [...out];
  }
  const kesis = (a, b) => { const s = new Set(b); return a.filter((x) => s.has(x)); };
  // gruplar: [["kara delik", "black hole"], ["einstein"]]: her gruptan en az bir karşılık geçmeli
  async function ara(gruplar, { alan, dal, donem }) {
    let sonuc = null;
    for (const g of gruplar) {
      const birlesik = new Set();
      for (const sec of [...g].reverse()) {
        const ks = sec.split(/[^a-z0-9]+/).filter((w) => w.length > 2);
        if (!ks.length) continue;
        let l = null;
        for (const x of await Promise.all(ks.map(kelime))) l = l ? kesis(l, x) : x;
        for (const x of l) birlesik.add(x);
      }
      sonuc = sonuc ? kesis(sonuc, [...birlesik]) : [...birlesik];
      if (!sonuc.length) break;
    }
    return (sonuc || []).filter((n) => { const f = dizin.dosya[Math.floor(n / dizin.sayfa)]; return f && (!alan || dizin.alan[f[0]] === alan) && (!dal || f[0] === dal) && (donem == null || f[1] === donem); });
  }
  async function getir(nolar) {
    const ler = await Promise.all(nolar.map(async (n) => { const f = await al(dosyaAdi(dizin.dosya[Math.floor(n / dizin.sayfa)])); return f && f[n % dizin.sayfa]; }));
    return ler.filter(Boolean).sort((a, b) => b[3] - a[3]).map(nesne);
  }
  return { hazirla, gez, ara, getir };
})();
