// Site haritasındaki adresleri IndexNow'a (Bing, Yandex ve ortakları) bildirir. Anahtar dosyası sitede herkese açıktır, gizli değildir.
// Kullanım: node araclar/indexnow.mjs [yalnız şunu içeren adresler]
import fs from 'node:fs';
const key = fs.readdirSync('.').find((f) => /^[0-9a-f]{32}\.txt$/.test(f)).slice(0, -4), suz = process.argv[2] || '';
const urlList = [...fs.readFileSync('sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&')).filter((u) => u.includes(suz));
const r = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify({ host: 'enetherion.com', key, keyLocation: `https://enetherion.com/${key}.txt`, urlList }) });
console.log(urlList.length, 'adres ·', r.status, (await r.text()).slice(0, 200));
