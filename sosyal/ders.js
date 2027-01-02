// Ders sayfaları: soruyu yanıtlama, çalışma kâğıdı yazdırma, "sitene ekle" kodunu kopyalama, listede süzme.
(() => {
  const tr = document.documentElement.lang === "tr", $ = (s) => document.querySelector(s);
  const f = $("[data-soru]");
  if (f) { // Şıklar JavaScript yoksa düz liste, cevap <details> içinde kalır
    const d = +f.dataset.soru, c = f.querySelector(".cev"), dt = f.querySelector("details"); dt.remove();
    f.querySelectorAll(".sik").forEach((b, i, L) => { b.disabled = false; b.onclick = () => { L.forEach((x, j) => { x.disabled = true; if (j === d) x.classList.add("dogru"); }); if (i !== d) b.classList.add("yanlis");
      const s = document.createElement("b"); s.textContent = i === d ? (tr ? "Doğru. " : "Correct. ") : (tr ? "Doğru cevap: " : "The answer: ") + L[d].lastChild.textContent + ". "; c.replaceChildren(s, c.dataset.a); c.hidden = false; }; });
  }
  const y = $("#yazdir"); if (y) { y.hidden = false; y.onclick = () => print(); if (location.hash === "#yazdir") setTimeout(() => print(), 400); }
  const k = $("#kopya"); if (k) { k.hidden = false; k.onclick = async () => { const a = $(".kod"); try { await navigator.clipboard.writeText(a.value); } catch { a.select(); document.execCommand("copy"); } const e = k.textContent; k.textContent = tr ? "Kopyalandı" : "Copied"; setTimeout(() => (k.textContent = e), 1800); }; }
  const z = $(".suz"); if (z) {
    z.hidden = false; const q = z.querySelector("input"), [du, al] = z.querySelectorAll("select"), sade = (s) => s.toLocaleLowerCase(tr ? "tr" : "en").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i"), P = new URLSearchParams(location.search);
    const L = [...document.querySelectorAll(".lst li")].map((e) => [e, sade(e.textContent)]); if (P.get("du")) du.value = P.get("du"); if (P.get("al")) al.value = P.get("al");
    const suz = () => { const w = sade(q.value).split(/\s+/).filter(Boolean); let n = 0; for (const [e, m] of L) { const g = (!du.value || e.dataset.du === du.value) && (!al.value || e.dataset.al === al.value) && w.every((x) => m.includes(x)); e.hidden = !g; n += g; }
      for (const b of document.querySelectorAll("[data-bolum]")) b.hidden = !b.querySelector("li:not([hidden])"); $("#sayi").textContent = n ? n + (tr ? " ders" : n === 1 ? " lesson" : " lessons") : tr ? "Bu aramaya uyan ders yok." : "No lesson matches this search."; };
    q.oninput = du.onchange = al.onchange = suz; suz();
  }
})();
