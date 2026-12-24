// Günün deneyi: katalogdan her gün sırayla biri. Uygulamadaki karşılığı: src/lib/gunun.tsx (aynı hesap).
window.gununDeneyi = (g = new Date()) => {
  const L = [...DENEYLER].sort((a, b) => (a.id < b.id ? -1 : 1)), n = Math.floor(Date.UTC(g.getFullYear(), g.getMonth(), g.getDate()) / 864e5);
  let k = 29; const obeb = (a, b) => (b ? obeb(b, a % b) : a); while (obeb(k, L.length) !== 1) k++;
  return L[(n * k) % L.length];
};
