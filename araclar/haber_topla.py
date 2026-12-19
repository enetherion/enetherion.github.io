"""Bilim haberlerini ve yeni makaleleri toplayıp veri/kesifler.json dosyasına yazar.

GitHub Actions her saat çalıştırır (.github/workflows/kesifler.yml). Yalnızca Python'un
kendi kütüphanelerini kullanır, ek kurulum gerekmez.

Telif kuralları (kaynak başına "izin" alanı):
  - "tam":    açık lisans (CC BY 4.0 / kamu malı / CC0): başlık + özet + görsel (kredisiyle)
  - "ozet":   başlık + kısa özet, görsel yok
  - "baslik": yalnızca başlık + link (metin ve görsel kaynağın sitesinde kalır)
"""
import html
import json
import os
import re
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CIKTI = os.path.join(KOK, "veri", "kesifler.json")
UA = "PhysicsPlaygroundFeed/1.0 (+https://enetherion.github.io)"
TUT = 400          # dosyada tutulacak en fazla kayıt
OZET_UZUNLUK = 320
KAYNAK_BASI = 20   # bir haber kaynağından en fazla kayıt

ARXIV = ("https://export.arxiv.org/api/query?search_query={q}"
         "&sortBy=submittedDate&sortOrder=descending&max_results={n}")

KAYNAKLAR = [
    # kimlik, ad, tür, url, izin, kredi, filtre (True: yalnızca bir simülasyon konusuna uyanlar)
    ("nasa", "NASA", "haber", "https://www.nasa.gov/news-release/feed/", "ozet", "NASA", True),
    ("stsci", "STScI (Hubble/Webb)", "haber", "https://www.stsci.edu/contents/news-releases.rss", "ozet", "NASA/STScI", False),
    ("eso", "ESO", "haber", "https://www.eso.org/public/news/feed/", "tam", "ESO (CC BY 4.0)", False),
    ("webb", "ESA/Webb", "haber", "https://esawebb.org/news/feed/", "tam", "ESA/Webb (CC BY 4.0)", False),
    ("hubble", "ESA/Hubble", "haber", "https://esahubble.org/news/feed/", "tam", "ESA/Hubble (CC BY 4.0)", False),
    ("noirlab", "NOIRLab", "haber", "https://noirlab.edu/public/news/feed/", "tam", "NOIRLab/NSF/AURA (CC BY 4.0)", False),
    ("esa", "ESA", "haber", "https://www.esa.int/rssfeed/Our_Activities/Space_Science", "baslik", "ESA", False),
    ("aps", "APS Physics", "haber", "https://feeds.aps.org/rss/recent/physics.xml", "ozet", "APS Physics", False),
    ("fnal", "Fermilab", "haber", "https://news.fnal.gov/feed/", "ozet", "Fermilab", True),
    ("nist", "NIST", "haber", "https://www.nist.gov/news-events/news/rss.xml", "ozet", "NIST", True),
    ("nsf", "NSF", "haber", "https://www.nsf.gov/rss/rss_www_news.xml", "ozet", "NSF", True),
    ("arxiv-astro", "arXiv · Astrophysics", "makale", ARXIV.format(q="cat:astro-ph.*", n=25), "ozet", "arXiv (CC0 metadata)", False),
    ("arxiv-quant", "arXiv · Quantum", "makale", ARXIV.format(q="cat:quant-ph", n=15), "ozet", "arXiv (CC0 metadata)", False),
    ("arxiv-gr", "arXiv · Gravity & Cosmology", "makale", ARXIV.format(q="cat:gr-qc", n=15), "ozet", "arXiv (CC0 metadata)", False),
    ("arxiv-matter", "arXiv · Matter", "makale", ARXIV.format(q="cat:cond-mat.supr-con+OR+cat:cond-mat.mes-hall+OR+cat:cond-mat.stat-mech", n=15), "ozet", "arXiv (CC0 metadata)", False),
    ("arxiv-particle", "arXiv · Particles & Nuclei", "makale", ARXIV.format(q="cat:hep-ex+OR+cat:hep-ph+OR+cat:nucl-ex", n=15), "ozet", "arXiv (CC0 metadata)", False),
    ("arxiv-phys", "arXiv · Physics", "makale", ARXIV.format(q="cat:physics.pop-ph+OR+cat:physics.flu-dyn+OR+cat:physics.optics", n=15), "ozet", "arXiv (CC0 metadata)", False),
]

# Habere en uygun simülasyon (ilk eşleşen kazanır)
SIM_ESLES = [
    ("karadelik", r"black holes?|event horizon|gravitational lens|einstein ring|quasars?|sgr a|m87"),
    ("gorelilik", r"relativ\w*|gravitational waves?|time dilation|spacetime|ligo|virgo|kagra"),
    ("roket", r"rockets?|launch\w*|artemis|moon|lunar|spacecraft|starship|falcon|space station|iss|crew|astronauts?"),
    ("yorunge", r"exoplanets?|planets?|planetary|orbits?|orbital|asteroids?|comets?|solar system|jupiter|saturn|mars|kuiper"),
    ("manyetizma", r"magnet\w*|auroras?|solar wind|magnetosphere|solar flares?|coronal mass|sunspots?"),
    ("kuantum", r"quantum|qubits?|entangle\w*|tunnel\w*"),
    ("gaz", r"gas|gases|thermal|plasma|nebula\w*|molecul\w*|entropy|thermodynamic\w*"),
    ("ruzgar", r"fluids?|turbulen\w*|winds?|vorti\w*|vortex|atmospher\w*|aerodynamic\w*"),
    ("optik", r"optics?|optical|lasers?|lens(es)?|spectr\w*|photons?|mirrors?|interferomet\w*"),
    ("dalgalar", r"waves?|interferen\w*|diffract\w*|oscillat\w*"),
    ("devre", r"circuits?|electronics?|batter(y|ies)|semiconductor\w*|superconduct\w*"),
    ("elektrik", r"electric\w*|charged|lightning|ions?|electrons?"),
    ("ses", r"sound|acoustic\w*|vibrat\w*|sonification|music"),
    ("cift-sarkac", r"chao\w*|pendulums?|nonlinear"),
]


def indir(url, deneme=3):
    for i in range(deneme):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8", errors="replace")
        except Exception as e:  # ağ hatası: biraz bekle, tekrar dene
            hata = e
            time.sleep(3 * (i + 1))
    print(f"  ! indirilemedi: {url} ({hata})", file=sys.stderr)
    return None


def temiz_metin(s):
    s = re.sub(r"<script.*?</script>|<style.*?</style>", " ", s or "", flags=re.S | re.I)
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(s)
    s = re.sub(r"The post .*? appeared first on .*?\.?$", "", s)   # WordPress kuyruğu
    return re.sub(r"\s+", " ", s).strip()


def kisalt(s, n=OZET_UZUNLUK):
    if len(s) <= n:
        return s
    kes = s[:n].rsplit(" ", 1)[0]
    return kes.rstrip(",;:") + "…"


def tarih(s):
    if not s:
        return None
    try:
        d = parsedate_to_datetime(s)
    except Exception:
        try:
            d = datetime.fromisoformat(s.replace("Z", "+00:00"))
        except Exception:
            return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return d.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def sim_bul(metin):
    m = metin.lower()
    for sim, desen in SIM_ESLES:
        if re.search(r"\b(" + desen + r")\b", m):
            return sim
    return None


def ayristir(xml_metni):
    # NASA beslemesinde bir xmlns'den önce boşluk eksik: tolere et
    xml_metni = re.sub(r'"(xmlns:)', r'" \1', xml_metni.lstrip("\ufeff \t\r\n"))
    return ET.fromstring(xml_metni)


A = "{http://www.w3.org/2005/Atom}"


def rss_oku(kimlik, ad, tur, url, izin, kredi, filtre=False):
    metin = indir(url)
    if not metin:
        return []
    try:
        kok = ayristir(metin)
    except ET.ParseError:
        # Bozuk besleme (ör. STScI içinde iç içe ikinci bir RSS var): <item> bloklarını tek tek kurtar
        bloklar = re.findall(r"<item\b.*?</item>", metin, flags=re.S)
        kok = ET.Element("rss")
        for blk in bloklar:
            try:
                kok.append(ET.fromstring(blk.replace("<dc:", "<dc_").replace("</dc:", "</dc_")))
            except ET.ParseError:
                pass
        if not len(kok):
            print(f"  ! ayrıştırılamadı: {ad}", file=sys.stderr)
            return []
    out = []
    R1 = "{http://purl.org/rss/1.0/}"            # RSS 1.0 (RDF) beslemeleri, ör. APS
    DC = "{http://purl.org/dc/elements/1.1/}"
    ogeler = list(kok.iter("item")) or list(kok.iter(R1 + "item"))
    for it in ogeler:
        bul = lambda k: it.findtext(k) if it.find(k) is not None else it.findtext(R1 + k)
        baslik = temiz_metin(bul("title"))
        baslik = re.sub(r"^(Science|Photo|Organization|Image|Video|Announcement) Release:\s*", "", baslik)
        link = (bul("link") or "").strip()
        if not baslik or not link.startswith("http"):
            continue
        aciklama = bul("description") or ""
        aciklama = re.sub(r"^\s*Author\(s\):\s*[^<\n]*?(?=<|\n|$)", "", aciklama)   # APS: yazar satırı
        gorsel = None
        enc = it.find("enclosure")
        if enc is not None and (enc.get("type") or "").startswith("image"):
            gorsel = enc.get("url")
        if not gorsel:
            m = re.search(r'<img[^>]+src="([^"]+)"', aciklama)
            gorsel = m.group(1) if m else None
        ozet = kisalt(temiz_metin(aciklama))
        kayit = {
            "id": kimlik + ":" + link,
            "kaynak": kimlik, "kaynak_ad": ad, "tur": tur,
            "baslik": baslik, "link": link,
            "tarih": tarih(it.findtext("pubDate") or it.findtext(DC + "date") or it.findtext("dc_date")),
            "kredi": kredi,
        }
        # APOD açıklamasında sayfa menüsü var; günün görseli de çoğu zaman fotoğrafçının telifinde
        if baslik.startswith("APOD"):
            ozet = ""
        if izin in ("tam", "ozet") and ozet:
            kayit["ozet"] = ozet
        if izin == "tam" and gorsel and gorsel.startswith("https://"):
            kayit["gorsel"] = gorsel
        kayit["sim"] = sim_bul(baslik + " " + (ozet or ""))
        # NASA akışında idari duyurular da var (ihale, ödül, kadro): yalnızca bilimle ilgili olanları al
        if filtre and not kayit["sim"] and not baslik.startswith("APOD"):
            continue
        out.append(kayit)
    # Her kaynaktan yalnızca en yeni KAYNAK_BASI kayıt (bazı beslemeler tüm arşivini veriyor)
    out.sort(key=lambda o: o.get("tarih") or "", reverse=True)
    return out[:KAYNAK_BASI]


def arxiv_oku(kimlik, ad, tur, url, izin, kredi, filtre=False):
    metin = indir(url)
    if not metin:
        return []
    try:
        kok = ET.fromstring(metin)
    except ET.ParseError as e:
        print(f"  ! ayrıştırılamadı: {ad} ({e})", file=sys.stderr)
        return []
    out = []
    for e in kok.iter(A + "entry"):
        baslik = temiz_metin(e.findtext(A + "title"))
        link = ""
        for l in e.findall(A + "link"):
            if l.get("rel") == "alternate":
                link = l.get("href", "")
        link = re.sub(r"v\d+$", "", link).replace("http://", "https://")   # her zaman son sürüm
        if not baslik or not link:
            continue
        yazarlar = [temiz_metin(a.findtext(A + "name")) for a in e.findall(A + "author")]
        yazar = ", ".join(yazarlar[:3]) + (f" +{len(yazarlar) - 3}" if len(yazarlar) > 3 else "")
        ozet = temiz_metin(e.findtext(A + "summary"))
        ozet = kisalt(re.sub(r"\\(mathrm|text|rm|it|bf)\{([^}]*)\}", r"\2", ozet).replace("$", "").replace("\\", ""))
        out.append({
            "id": "arxiv:" + link.rsplit("/", 1)[-1],
            "kaynak": kimlik, "kaynak_ad": ad, "tur": tur,
            "baslik": baslik, "link": link, "yazar": yazar,
            "tarih": tarih(e.findtext(A + "published")),
            "ozet": ozet, "kredi": kredi,
            "sim": sim_bul(baslik + " " + ozet),
        })
    return out


def main():
    eski = []
    if os.path.exists(CIKTI):
        with open(CIKTI, encoding="utf-8") as f:
            eski = json.load(f).get("ogeler", [])
    yeni, durum = [], {}
    for k in KAYNAKLAR:
        okuyucu = arxiv_oku if "arxiv.org" in k[3] else rss_oku
        ogeler = okuyucu(*k)
        durum[k[0]] = len(ogeler)
        print(f"{k[1]:32s} {len(ogeler):3d}")
        yeni.extend(ogeler)
        time.sleep(3 if "arxiv.org" in k[3] else 0.5)   # arXiv: istekler arası en az 3 sn
    # Yeni gelenler eskileri günceller; eskiler, beslemeden düşse de saklanır
    birlesik = {o["id"]: o for o in eski}
    for o in yeni:
        birlesik[o["id"]] = o
    ogeler = sorted(birlesik.values(), key=lambda o: o.get("tarih") or "", reverse=True)
    # Saklananlarda da kaynak başına sınır: hiçbir kaynak listeyi ele geçirmesin
    sayac = {}
    def sigar(o):
        sayac[o["kaynak"]] = sayac.get(o["kaynak"], 0) + 1
        return sayac[o["kaynak"]] <= KAYNAK_BASI * 2
    ogeler = [o for o in ogeler if sigar(o)]
    # Her kaynaktan dengeli tut: haber ağırlıklı, makale sayısı sınırlı
    haber = [o for o in ogeler if o["tur"] == "haber"][:TUT // 2]
    makale = [o for o in ogeler if o["tur"] == "makale"][:TUT // 2]
    ogeler = sorted(haber + makale, key=lambda o: o.get("tarih") or "", reverse=True)
    if not yeni:
        print("Hiç öğe alınamadı; dosya değiştirilmedi.", file=sys.stderr)
        return 1
    veri = {
        "guncellendi": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "kaynak_durumu": durum,
        "ogeler": ogeler,
    }
    os.makedirs(os.path.dirname(CIKTI), exist_ok=True)
    # İçerik değişmediyse dosyaya dokunma (gereksiz commit olmasın)
    eski_icerik = None
    if os.path.exists(CIKTI):
        with open(CIKTI, encoding="utf-8") as f:
            eski_icerik = json.load(f)
    if eski_icerik and eski_icerik.get("ogeler") == ogeler:
        print("Değişiklik yok.")
        return 0
    with open(CIKTI, "w", encoding="utf-8") as f:
        json.dump(veri, f, ensure_ascii=False, indent=0)
    print(f"Yazıldı: {len(ogeler)} öğe ({len(haber)} haber, {len(makale)} makale)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
