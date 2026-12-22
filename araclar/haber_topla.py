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
TUT = 1400         # dosyada tutulacak en fazla kayıt (tüm bilim alanları)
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
    ("kek", "KEK (Japan)", "haber", "https://www.kek.jp/en/feed/", "ozet", "KEK", True),
    ("icrar", "ICRAR (Australia)", "haber", "https://www.icrar.org/feed/", "ozet", "ICRAR", True),
    ("alma", "ALMA (Chile)", "haber", "https://www.almaobservatory.org/en/feed/", "ozet", "ALMA (ESO/NAOJ/NRAO)", True),
    ("saao", "SAAO (South Africa)", "haber", "https://www.saao.ac.za/feed/", "ozet", "SAAO", True),
    ("ras", "Royal Astronomical Society (UK)", "haber", "https://www.ras.ac.uk/rss.xml", "ozet", "RAS", True),
    ("arxiv-astro", "arXiv · Astrophysics", "makale", ARXIV.format(q="cat:astro-ph.*", n=25), "ozet", "arXiv (CC0 metadata)", False),
    ("arxiv-quant", "arXiv · Quantum", "makale", ARXIV.format(q="cat:quant-ph", n=15), "ozet", "arXiv (CC0 metadata)", False),
    ("arxiv-gr", "arXiv · Gravity & Cosmology", "makale", ARXIV.format(q="cat:gr-qc", n=15), "ozet", "arXiv (CC0 metadata)", False),
    ("arxiv-matter", "arXiv · Matter", "makale", ARXIV.format(q="cat:cond-mat.supr-con+OR+cat:cond-mat.mes-hall+OR+cat:cond-mat.stat-mech", n=15), "ozet", "arXiv (CC0 metadata)", False),
    ("arxiv-particle", "arXiv · Particles & Nuclei", "makale", ARXIV.format(q="cat:hep-ex+OR+cat:hep-ph+OR+cat:nucl-ex", n=15), "ozet", "arXiv (CC0 metadata)", False),
    ("arxiv-phys", "arXiv · Physics", "makale", ARXIV.format(q="cat:physics.pop-ph+OR+cat:physics.flu-dyn+OR+cat:physics.optics", n=15), "ozet", "arXiv (CC0 metadata)", False),
    # --- Fizik ve uzay dışındaki bütün bilim alanları ---
    # Ticari haber siteleri: yalnızca başlık + bağlantı (metin onların telifinde)
    ("sd-health", "ScienceDaily · Health", "haber", "https://www.sciencedaily.com/rss/health_medicine.xml", "baslik", "ScienceDaily", False),
    ("sd-life", "ScienceDaily · Plants & Animals", "haber", "https://www.sciencedaily.com/rss/plants_animals.xml", "baslik", "ScienceDaily", False),
    ("sd-earth", "ScienceDaily · Earth & Climate", "haber", "https://www.sciencedaily.com/rss/earth_climate.xml", "baslik", "ScienceDaily", False),
    ("sd-mind", "ScienceDaily · Mind & Brain", "haber", "https://www.sciencedaily.com/rss/mind_brain.xml", "baslik", "ScienceDaily", False),
    ("sd-tech", "ScienceDaily · Computers & Math", "haber", "https://www.sciencedaily.com/rss/computers_math.xml", "baslik", "ScienceDaily", False),
    ("sd-fossil", "ScienceDaily · Fossils & Ruins", "haber", "https://www.sciencedaily.com/rss/fossils_ruins.xml", "baslik", "ScienceDaily", False),
    ("sd-matter", "ScienceDaily · Matter & Energy", "haber", "https://www.sciencedaily.com/rss/matter_energy.xml", "baslik", "ScienceDaily", False),
    ("physorg-bio", "Phys.org · Biology", "haber", "https://phys.org/rss-feed/biology-news/", "baslik", "Phys.org", False),
    ("physorg-chem", "Phys.org · Chemistry", "haber", "https://phys.org/rss-feed/chemistry-news/", "baslik", "Phys.org", False),
    ("physorg-earth", "Phys.org · Earth", "haber", "https://phys.org/rss-feed/earth-news/", "baslik", "Phys.org", False),
    ("medxpress", "Medical Xpress", "haber", "https://medicalxpress.com/rss-feed/", "baslik", "Medical Xpress", False),
    ("quanta", "Quanta Magazine", "haber", "https://www.quantamagazine.org/feed/", "baslik", "Quanta Magazine", False),
    ("noaa", "NOAA", "haber", "https://www.noaa.gov/rss.xml", "ozet", "NOAA", False),
    # Açık erişimli dergiler (CC BY 4.0): özet gösterilebilir
    ("elife", "eLife", "makale", "https://elifesciences.org/rss/recent.xml", "ozet", "eLife (CC BY 4.0)", False),
    ("plos-bio", "PLOS Biology", "makale", "https://journals.plos.org/plosbiology/feed/atom", "ozet", "PLOS (CC BY 4.0)", False),
    ("plos-med", "PLOS Medicine", "makale", "https://journals.plos.org/plosmedicine/feed/atom", "ozet", "PLOS (CC BY 4.0)", False),
    ("plos-comp", "PLOS Computational Biology", "makale", "https://journals.plos.org/ploscompbiol/feed/atom", "ozet", "PLOS (CC BY 4.0)", False),
    ("plos-climate", "PLOS Climate", "makale", "https://journals.plos.org/climate/feed/atom", "ozet", "PLOS (CC BY 4.0)", False),
    ("arxiv-ai", "arXiv · AI & Machine Learning", "makale", ARXIV.format(q="cat:cs.AI+OR+cat:cs.LG", n=15), "ozet", "arXiv (CC0 metadata)", False),
    ("arxiv-math", "arXiv · Mathematics", "makale", ARXIV.format(q="cat:math.HO+OR+cat:math.PR+OR+cat:math.NT+OR+cat:math.DS", n=15), "ozet", "arXiv (CC0 metadata)", False),
    ("arxiv-bio", "arXiv · Quantitative Biology", "makale", ARXIV.format(q="cat:q-bio.*", n=15), "ozet", "arXiv (CC0 metadata)", False),
    ("arxiv-earth", "arXiv · Atmosphere & Geophysics", "makale", ARXIV.format(q="cat:physics.ao-ph+OR+cat:physics.geo-ph", n=12), "ozet", "arXiv (CC0 metadata)", False),
    ("arxiv-mat", "arXiv · Materials", "makale", ARXIV.format(q="cat:cond-mat.mtrl-sci+OR+cat:physics.chem-ph", n=12), "ozet", "arXiv (CC0 metadata)", False),
]

# Her kaynağın varsayılan bilim alanı (None: başlığa bakarak bulunur)
KAYNAK_ALAN = {
    "nasa": "uzay", "stsci": "uzay", "eso": "uzay", "webb": "uzay", "hubble": "uzay", "noirlab": "uzay", "esa": "uzay",
    "icrar": "uzay", "alma": "uzay", "saao": "uzay", "ras": "uzay", "arxiv-astro": "uzay", "arxiv-gr": "uzay",
    "aps": "fizik", "fnal": "fizik", "kek": "fizik", "arxiv-quant": "fizik", "arxiv-matter": "fizik", "arxiv-particle": "fizik", "arxiv-phys": "fizik",
    "sd-health": "tip", "medxpress": "tip", "plos-med": "tip", "sd-life": "biyoloji", "physorg-bio": "biyoloji", "plos-bio": "biyoloji",
    "arxiv-bio": "biyoloji", "plos-comp": "biyoloji", "elife": "biyoloji", "sd-earth": "yer", "physorg-earth": "yer", "noaa": "yer",
    "plos-climate": "yer", "arxiv-earth": "yer", "sd-mind": "beyin", "sd-tech": "teknoloji", "arxiv-ai": "teknoloji",
    "arxiv-math": "matematik", "sd-fossil": "tarih", "sd-matter": "kimya", "physorg-chem": "kimya", "arxiv-mat": "kimya",
}
# Başlık/özetten alan bulma (ilk eşleşen kazanır). Varsayılanı olmayan ya da karma kaynaklar için.
ALAN_ESLES = [
    ("tarih", r"fossils?|dinosaurs?|archaeolog\w*|ancient|neanderthal\w*|paleo\w*|prehistoric|mummy|ruins"),
    ("beyin", r"brain|neuro\w*|cognit\w*|psycholog\w*|mental|memory|alzheimer\w*|dementia|sleep|autism|depression"),
    ("tip", r"cancer|tumou?rs?|vaccines?|patients?|clinical|disease|virus\w*|infection\w*|drugs?|therap\w*|health|medic\w*|heart|diabetes|obesity"),
    ("biyoloji", r"genes?|genom\w*|dna|rna|cells?|protein\w*|species|evolution\w*|bacteri\w*|plants?|animals?|ecolog\w*|microb\w*|insects?|birds?|fish"),
    ("yer", r"climate|earthquakes?|volcan\w*|ocean\w*|weather|glacier\w*|ice sheet|drought|floods?|hurricanes?|wildfires?|geolog\w*|seismic|carbon"),
    ("teknoloji", r"artificial intelligence|\bai\b|machine learning|neural network|robot\w*|computer\w*|algorithm\w*|software|chips?|internet"),
    ("matematik", r"mathemat\w*|theorem|equations?|geometry|prime numbers?|topolog\w*|proofs?"),
    ("kimya", r"chemi\w*|molecul\w*|catalys\w*|materials?|polymer\w*|batter(y|ies)|alloys?|crystals?"),
    ("uzay", r"galax\w*|stars?|planets?|telescope|nebula\w*|black holes?|universe|cosmic|asteroids?|moon|mars|nasa|esa"),
    ("fizik", r"physic\w*|quantum|particles?|lasers?|photons?|superconduct\w*|magnet\w*|relativ\w*"),
]
# OpenAlex "field" kimliği -> sitedeki alan
OA_ALAN = {27: "tip", 36: "tip", 30: "tip", 24: "tip", 13: "biyoloji", 11: "biyoloji", 28: "beyin", 32: "beyin",
           16: "kimya", 25: "kimya", 15: "kimya", 19: "yer", 23: "yer", 17: "teknoloji", 22: "teknoloji", 21: "teknoloji",
           26: "matematik", 31: "fizik"}
# Fizik dışı alanlarda dünya çapında yeni makaleler (her alandan birkaç tane)
OPENALEX_ALANLAR = [
    ("oa-med", "Research · Medicine", 27), ("oa-gen", "Research · Genetics & Molecular Biology", 13),
    ("oa-neuro", "Research · Neuroscience", 28), ("oa-psy", "Research · Psychology", 32),
    ("oa-chem", "Research · Chemistry", 16), ("oa-mat", "Research · Materials", 25),
    ("oa-earth", "Research · Earth & Planetary", 19), ("oa-env", "Research · Environment & Climate", 23),
    ("oa-cs", "Research · Computer Science & AI", 17), ("oa-math", "Research · Mathematics", 26),
    ("oa-agbio", "Research · Biology & Ecology", 11), ("oa-immuno", "Research · Immunology & Microbiology", 24),
    ("oa-energy", "Research · Energy", 21), ("oa-eng", "Research · Engineering", 22),
]

# OpenAlex: arXiv'e yüklenmeyen, dünyanın her yerindeki dergilerden yeni fizik/astronomi makaleleri.
# Bölge başına ayrı sorgu: böylece ABD/Avrupa dışındaki çalışmalar da sitenin önüne düşer.
OPENALEX_BOLGELER = [
    # kimlik, ad, ülke kodları (ISO-3166)
    ("oa-tr", "Research · Türkiye", "TR"),
    ("oa-asia", "Research · Asia", "CN|JP|IN|KR|TW|SG|IR|PK|BD|VN|TH|MY|ID|PH|KZ|UZ|AZ"),
    ("oa-mideast", "Research · Middle East", "SA|AE|IL|QA|JO|EG|IQ|LB|OM|KW"),
    ("oa-africa", "Research · Africa", "ZA|NG|KE|MA|DZ|TN|ET|GH|TD|SN|CM|UG|TZ|SD|RW|BW|ZW|ZM|MZ|CI|NE|ML|BF"),
    ("oa-latam", "Research · Latin America", "BR|MX|AR|CL|CO|PE|UY|VE|EC|CR|CU|BO|PY"),
    ("oa-oceania", "Research · Oceania", "AU|NZ"),
    ("oa-europe", "Research · Europe", "DE|FR|GB|IT|ES|NL|PL|SE|CH|BE|AT|DK|FI|NO|PT|CZ|GR|HU|RO|UA|IE|RU"),
    ("oa-namerica", "Research · North America", "US|CA"),
]
OPENALEX_ADET = 6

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


def alan_bul(metin, varsayilan=None):
    if varsayilan:
        return varsayilan
    m = metin.lower()
    for alan, desen in ALAN_ESLES:
        if re.search(r"\b(" + desen + r")\b", m):
            return alan
    return None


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
    if not ogeler and kok.tag == A + "feed":   # Atom beslemesi (ör. PLOS)
        for e in kok.iter(A + "entry"):
            baslik = temiz_metin(e.findtext(A + "title"))
            link = ""
            for l in e.findall(A + "link"):
                if l.get("rel", "alternate") == "alternate":
                    link = l.get("href", ""); break
            if not baslik or not link.startswith("http"):
                continue
            ozet = kisalt(temiz_metin(e.findtext(A + "summary") or e.findtext(A + "content") or ""))
            yazarlar = [temiz_metin(a.findtext(A + "name")) for a in e.findall(A + "author")]
            kayit = {"id": kimlik + ":" + link, "kaynak": kimlik, "kaynak_ad": ad, "tur": tur, "baslik": baslik, "link": link,
                     "tarih": tarih(e.findtext(A + "published") or e.findtext(A + "updated")), "kredi": kredi}
            if yazarlar:
                kayit["yazar"] = ", ".join(yazarlar[:3]) + (f" +{len(yazarlar) - 3}" if len(yazarlar) > 3 else "")
            if izin in ("tam", "ozet") and ozet:
                kayit["ozet"] = ozet
            kayit["sim"] = sim_bul(baslik + " " + ozet)
            kayit["alan"] = alan_bul(baslik + " " + ozet, KAYNAK_ALAN.get(kimlik))
            out.append(kayit)
        out.sort(key=lambda o: o.get("tarih") or "", reverse=True)
        return out[:KAYNAK_BASI]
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
        kayit["alan"] = alan_bul(baslik + " " + (ozet or ""), KAYNAK_ALAN.get(kimlik))
        # NASA akışında idari duyurular da var (ihale, ödül, kadro): yalnızca bilimle ilgili olanları al
        if filtre and not kayit["sim"] and not alan_bul(baslik + " " + (ozet or "")) and not baslik.startswith("APOD"):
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
            "alan": alan_bul(baslik + " " + ozet, KAYNAK_ALAN.get(kimlik)),
        })
    return out


def openalex_oku(kimlik, ad, ulkeler=None, alan_id=31):
    from datetime import timedelta
    bugun = datetime.now(timezone.utc).date()
    filtre = ",".join(([("authorships.institutions.country_code:" + ulkeler)] if ulkeler else []) + [
        f"primary_topic.field.id:{alan_id}",               # 31 = Fizik ve Astronomi
        f"from_publication_date:{bugun - timedelta(days=14)}",
        f"to_publication_date:{bugun}",                    # ileri tarihli kayıtları dışarıda bırak
        "has_abstract:true", "type:article|preprint",
    ])
    url = ("https://api.openalex.org/works?filter=" + filtre +
           f"&sort=publication_date:desc&per-page={OPENALEX_ADET * 3}" +
           "&select=id,doi,display_name,publication_date,authorships,primary_location,open_access,abstract_inverted_index,primary_topic")
    metin = indir(url)
    if not metin:
        return []
    try:
        veri = json.loads(metin)
    except ValueError:
        return []
    out, goruldu = [], set()
    for w in veri.get("results", []):
        baslik = temiz_metin(w.get("display_name")).replace("$$", "").replace("$", "")
        if not baslik or baslik.lower() in goruldu or len(baslik) < 15:
            continue
        goruldu.add(baslik.lower())
        # Özeti "ters dizin"den geri kur
        kelimeler = {}
        for k, yerler in (w.get("abstract_inverted_index") or {}).items():
            for y in yerler:
                kelimeler[y] = k
        ozet = temiz_metin(" ".join(kelimeler[i] for i in sorted(kelimeler)))
        if len(ozet) < 80:
            continue
        isimler = [a["author"]["display_name"] for a in w.get("authorships", []) if a.get("author")]
        yazar = ", ".join(isimler[:3]) + (f" +{len(isimler) - 3}" if len(isimler) > 3 else "")
        ulke = sorted({i.get("country_code") for a in w.get("authorships", []) for i in a.get("institutions", [])} - {None})
        yer = ((w.get("primary_location") or {}).get("source") or {}).get("display_name") or ""
        link = (w.get("doi") or "").replace("http://", "https://") or w.get("id", "")
        oa = (w.get("open_access") or {}).get("oa_url") or ""
        kayit = {
            "id": "openalex:" + w.get("id", "").rsplit("/", 1)[-1],
            "kaynak": kimlik, "kaynak_ad": ad, "tur": "makale",
            "baslik": baslik, "link": link, "yazar": yazar,
            "tarih": tarih(w.get("publication_date")),
            "ozet": kisalt(ozet), "kredi": "OpenAlex (CC0 metadata)",
            "ulkeler": ulke, "yer": yer,
            "sim": sim_bul(baslik + " " + ozet),
        }
        fid = (((w.get("primary_topic") or {}).get("field") or {}).get("id") or "").rsplit("/", 1)[-1]
        kayit["alan"] = OA_ALAN.get(int(fid)) if fid.isdigit() else None
        if kayit["alan"] == "fizik" and alan_bul(baslik + " " + ozet) == "uzay":
            kayit["alan"] = "uzay"
        if oa.startswith("https://") and oa != link:
            kayit["oa"] = oa
        out.append(kayit)
        if len(out) >= OPENALEX_ADET:
            break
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
    for kimlik, ad, ulkeler in OPENALEX_BOLGELER:
        alinan = {o["id"] for o in yeni}
        ogeler = [o for o in openalex_oku(kimlik, ad, ulkeler) if o["id"] not in alinan]   # ilk bölge kalsın
        durum[kimlik] = len(ogeler)
        print(f"{ad:32s} {len(ogeler):3d}")
        yeni.extend(ogeler)
        time.sleep(1)
    for kimlik, ad, alan_id in OPENALEX_ALANLAR:
        alinan = {o["id"] for o in yeni}
        ogeler = [o for o in openalex_oku(kimlik, ad, None, alan_id) if o["id"] not in alinan]
        durum[kimlik] = len(ogeler)
        print(f"{ad:32s} {len(ogeler):3d}")
        yeni.extend(ogeler)
        time.sleep(1)
    # Yeni gelenler eskileri günceller; eskiler, beslemeden düşse de saklanır
    birlesik = {o["id"]: o for o in eski}
    for o in yeni:
        birlesik[o["id"]] = o
    for o in birlesik.values():   # eski kayıtlara da alan ekle
        if not o.get("alan"):
            vars_ = KAYNAK_ALAN.get(o["kaynak"]) or ("fizik" if o["kaynak"].startswith("oa-") and o["kaynak"] in {b[0] for b in OPENALEX_BOLGELER} else None)
            bulunan = alan_bul(o["baslik"] + " " + (o.get("ozet") or ""))
            o["alan"] = "uzay" if vars_ == "fizik" and bulunan == "uzay" else (vars_ or bulunan)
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
