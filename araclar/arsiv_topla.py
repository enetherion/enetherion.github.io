"""Büyük bilim arşivi: her alt bilim dalı ve her dönem için en çok atıf alan çalışmalar (veri/arsiv/).

Kaynak: OpenAlex (CC0). GitHub Actions her gün çalıştırır (.github/workflows/arsiv.yml); her çalışmada
kaldığı yerden devam eder, hedefe ulaşınca yalnızca son dönemi ayda bir tazeler.

  python -I araclar/arsiv_topla.py [istek sayısı] [bırakılacak günlük hak]

Dosyalar:
  dizin.json            özet: dosya listesi, alt dallar, dönemler
  d/<dal>-<dönem>-<n>.json   en çok 200 kayıt: [başlık, yazarlar, yıl, atıf, dergi, doi ya da W-kimliği]
  ust/<alan>.json       alanın en çok atıf alan 200 çalışması
  ara/<ön ek>.json      arama dizini: kelime -> [dosya no * 200 + sıra], atıfa göre sıralı
"""
import html
import json
import os
import re
import shutil
import sys
import threading
import time
import unicodedata
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
YER = os.path.join(KOK, "veri", "arsiv")
UA = "EnetherionArchive/1.0 (+https://enetherion.github.io)"
SAYFA = 200
HEDEF = 400_000          # bu sayıya ulaşınca büyüme durur (site boyutu sınırda kalsın)
TAZELE_GUN = 30
DONEMLER = [(1500, 1949), (1950, 1979), (1980, 1999), (2000, 2009), (2010, 2019), (2020, 2100)]
SIRA = [4, 3, 5, 2, 1, 0]   # önce hangi dönemler toplansın

# alt dal kimliği: (Türkçe, İngilizce)
DALLAR = {
    "uzay": {3103: ("Astronomi ve astrofizik", "Astronomy & astrophysics"), 1912: ("Uzay ve gezegen bilimi", "Space & planetary science")},
    "fizik": {3107: ("Atom, molekül ve optik", "Atomic, molecular & optical"), 3106: ("Nükleer ve yüksek enerji", "Nuclear & high energy"),
              3104: ("Yoğun madde", "Condensed matter"), 3109: ("İstatistiksel fizik ve kaos", "Statistical physics & chaos"),
              3108: ("Radyasyon", "Radiation"), 3105: ("Ölçüm aletleri", "Instrumentation"), 3102: ("Akustik", "Acoustics")},
    "biyoloji": {1110: ("Bitki bilimi", "Plant science"), 1105: ("Ekoloji ve evrim", "Ecology & evolution"), 1109: ("Böcek bilimi", "Insect science"),
                 1103: ("Hayvan bilimi ve zooloji", "Animal science & zoology"), 1106: ("Gıda bilimi", "Food science"), 1111: ("Toprak bilimi", "Soil science"),
                 1107: ("Ormancılık", "Forestry"), 1102: ("Tarım bilimi", "Agronomy"), 1104: ("Su canlıları", "Aquatic science"),
                 1100: ("Genel biyoloji", "General biology"), 1108: ("Bahçe bitkileri", "Horticulture"), 1312: ("Moleküler biyoloji", "Molecular biology"),
                 1311: ("Genetik", "Genetics"), 1306: ("Kanser biyolojisi", "Cancer research"), 1307: ("Hücre biyolojisi", "Cell biology"),
                 1303: ("Biyokimya", "Biochemistry"), 1304: ("Biyofizik", "Biophysics"), 1305: ("Biyoteknoloji", "Biotechnology"),
                 1315: ("Yapısal biyoloji", "Structural biology"), 1310: ("Hormon biyolojisi", "Endocrinology (cells)"), 1308: ("Klinik biyokimya", "Clinical biochemistry"),
                 1314: ("Fizyoloji", "Physiology"), 1302: ("Yaşlanma", "Aging"), 1309: ("Gelişim biyolojisi", "Developmental biology"),
                 1313: ("Moleküler tıp", "Molecular medicine"), 2404: ("Mikrobiyoloji", "Microbiology"), 2402: ("Uygulamalı mikrobiyoloji", "Applied microbiology"),
                 2405: ("Parazit bilimi", "Parasitology"), 2406: ("Virüs bilimi", "Virology")},
    "tip": {2403: ("Bağışıklık bilimi", "Immunology"), 2739: ("Halk sağlığı", "Public health"), 2746: ("Cerrahi", "Surgery"), 2705: ("Kalp ve damar", "Cardiology"),
            2730: ("Kanser (onkoloji)", "Oncology"), 2725: ("Bulaşıcı hastalıklar", "Infectious diseases"), 2728: ("Klinik nöroloji", "Clinical neurology"),
            2740: ("Göğüs hastalıkları", "Pulmonary medicine"), 2712: ("Diyabet ve metabolizma", "Diabetes & metabolism"), 2713: ("Salgın bilimi", "Epidemiology"),
            2720: ("Kan hastalıkları", "Hematology"), 2731: ("Göz hastalıkları", "Ophthalmology"), 2741: ("Radyoloji ve görüntüleme", "Radiology & imaging"),
            2735: ("Çocuk sağlığı", "Pediatrics"), 2738: ("Psikiyatri", "Psychiatry"), 2732: ("Ortopedi ve spor hekimliği", "Orthopedics & sports medicine"),
            2715: ("Sindirim sistemi", "Gastroenterology"), 2737: ("Tıbbi fizyoloji", "Medical physiology"), 2708: ("Deri hastalıkları", "Dermatology"),
            2729: ("Kadın hastalıkları ve doğum", "Obstetrics & gynecology"), 2727: ("Böbrek hastalıkları", "Nephrology"), 2745: ("Romatoloji", "Rheumatology"),
            2748: ("Üroloji", "Urology"), 2707: ("Tamamlayıcı tıp", "Complementary medicine"), 2721: ("Karaciğer hastalıkları", "Hepatology"),
            2736: ("Tıbbi farmakoloji", "Medical pharmacology"), 2743: ("Üreme sağlığı", "Reproductive medicine"), 2703: ("Anestezi ve ağrı", "Anesthesiology & pain"),
            2734: ("Patoloji ve adli tıp", "Pathology & forensics"), 2706: ("Yoğun bakım", "Critical care"), 2711: ("Acil tıp", "Emergency medicine"),
            2724: ("İç hastalıkları", "Internal medicine"), 2733: ("Kulak burun boğaz", "Otorhinolaryngology"), 2717: ("Yaşlı sağlığı", "Geriatrics"),
            2726: ("Tıbbi mikrobiyoloji", "Medical microbiology"), 2723: ("Alerji", "Immunology & allergy"), 2716: ("Tıbbi genetik", "Clinical genetics"),
            2702: ("Anatomi", "Anatomy"), 2742: ("Rehabilitasyon", "Rehabilitation"), 2704: ("Tıbbi biyokimya", "Medical biochemistry"),
            2714: ("Aile hekimliği", "Family practice"), 2718: ("Sağlık bilişimi", "Health informatics"), 2747: ("Organ nakli", "Transplantation"),
            2916: ("Beslenme", "Nutrition"), 3004: ("Farmakoloji", "Pharmacology"), 3005: ("Zehir bilimi", "Toxicology"), 3003: ("Eczacılık bilimi", "Pharmaceutical science"),
            3002: ("İlaç keşfi", "Drug discovery"), 3404: ("Veteriner hekimlik", "Veterinary medicine"), 3402: ("At sağlığı", "Equine medicine"),
            3500: ("Diş hekimliği", "Dentistry"), 3504: ("Ağız cerrahisi", "Oral surgery"), 3506: ("Diş eti hastalıkları", "Periodontics"), 3505: ("Ortodonti", "Orthodontics"),
            3600: ("Sağlık hizmetleri", "Health professions"), 3612: ("Fizik tedavi", "Physical therapy"), 3616: ("Konuşma ve işitme", "Speech & hearing")},
    "beyin": {2805: ("Bilişsel sinirbilim", "Cognitive neuroscience"), 2804: ("Hücresel sinirbilim", "Cellular neuroscience"), 2808: ("Nöroloji", "Neurology"),
              2807: ("Hormonlar ve sinir sistemi", "Endocrine & autonomic systems"), 2809: ("Duyu sistemleri", "Sensory systems"),
              2806: ("Gelişimsel sinirbilim", "Developmental neuroscience"), 2802: ("Davranış sinirbilimi", "Behavioral neuroscience"),
              2803: ("Biyolojik psikiyatri", "Biological psychiatry"), 3203: ("Klinik psikoloji", "Clinical psychology"),
              3204: ("Gelişim ve eğitim psikolojisi", "Developmental psychology"), 3207: ("Sosyal psikoloji", "Social psychology"),
              3205: ("Deneysel psikoloji", "Experimental psychology"), 3202: ("Uygulamalı psikoloji", "Applied psychology"), 3200: ("Genel psikoloji", "General psychology"),
              3206: ("Nöropsikoloji", "Neuropsychology")},
    "kimya": {1605: ("Organik kimya", "Organic chemistry"), 1604: ("İnorganik kimya", "Inorganic chemistry"), 1602: ("Analitik kimya", "Analytical chemistry"),
              1606: ("Fiziksel ve kuramsal kimya", "Physical & theoretical chemistry"), 1607: ("Spektroskopi", "Spectroscopy"), 1603: ("Elektrokimya", "Electrochemistry"),
              1507: ("Akışkan ve taşınım", "Fluid flow & transfer"), 1506: ("Süzme ve ayırma", "Filtration & separation"), 1503: ("Kataliz", "Catalysis"),
              1508: ("Süreç kimyası", "Process chemistry"), 1504: ("Kimyasal güvenlik", "Chemical safety"), 2505: ("Malzeme kimyası", "Materials chemistry"),
              2504: ("Elektronik ve manyetik malzemeler", "Electronic & magnetic materials"), 2507: ("Polimerler", "Polymers"), 2506: ("Metaller ve alaşımlar", "Metals & alloys"),
              2502: ("Biyomalzemeler", "Biomaterials"), 2508: ("Yüzey ve kaplama", "Surfaces & coatings"), 2503: ("Seramik ve kompozit", "Ceramics & composites"),
              2500: ("Genel malzeme bilimi", "General materials science")},
    "yer": {1910: ("Okyanus bilimi", "Oceanography"), 1902: ("Atmosfer bilimi", "Atmospheric science"), 1906: ("Jeokimya", "Geochemistry"), 1908: ("Jeofizik ve deprem", "Geophysics"),
            1904: ("Yeryüzü süreçleri", "Earth-surface processes"), 1907: ("Jeoloji", "Geology"), 2303: ("Çevre ekolojisi", "Ecology"), 2312: ("Su bilimi", "Water science"),
            2302: ("Ekolojik modelleme", "Ecological modeling"), 2306: ("Küresel değişim ve iklim", "Global & climate change"), 2308: ("Çevre yönetimi", "Environmental management"),
            2307: ("Çevre sağlığı", "Environmental health"), 2305: ("Çevre mühendisliği", "Environmental engineering"), 2310: ("Kirlilik", "Pollution"),
            2309: ("Doğa koruma", "Nature conservation"), 2311: ("Atık yönetimi", "Waste management"), 2304: ("Çevre kimyası", "Environmental chemistry"),
            3305: ("Coğrafya", "Geography")},
    "teknoloji": {1702: ("Yapay zeka", "Artificial intelligence"), 1710: ("Bilgi sistemleri", "Information systems"), 1707: ("Bilgisayarlı görü", "Computer vision"),
                  1705: ("Ağlar ve iletişim", "Networks & communications"), 1712: ("Yazılım", "Software"), 1708: ("Donanım", "Hardware & architecture"),
                  1711: ("Sinyal işleme", "Signal processing"), 1704: ("Bilgisayar grafikleri", "Computer graphics"), 1709: ("İnsan bilgisayar etkileşimi", "Human-computer interaction"),
                  1706: ("Bilgisayar uygulamaları", "Computer applications"), 2105: ("Yenilenebilir enerji", "Renewable energy"), 2103: ("Yakıt teknolojisi", "Fuel technology"),
                  2104: ("Nükleer enerji", "Nuclear energy"), 2102: ("Enerji mühendisliği", "Energy engineering"), 2100: ("Genel enerji", "General energy"),
                  2208: ("Elektrik ve elektronik", "Electrical & electronic"), 2210: ("Makine mühendisliği", "Mechanical engineering"), 2205: ("İnşaat mühendisliği", "Civil engineering"),
                  2207: ("Kontrol ve robotik", "Control & systems"), 2202: ("Havacılık ve uzay", "Aerospace engineering"), 2209: ("Endüstri ve üretim", "Industrial & manufacturing"),
                  2204: ("Biyomedikal mühendislik", "Biomedical engineering"), 2211: ("Malzeme mekaniği", "Mechanics of materials"), 2215: ("Yapı ve inşaat", "Building & construction"),
                  2206: ("Hesaplamalı mekanik", "Computational mechanics"), 2216: ("Mimarlık", "Architecture"), 2213: ("Güvenlik ve risk", "Safety & reliability"),
                  2203: ("Otomotiv", "Automotive engineering"), 2212: ("Okyanus mühendisliği", "Ocean engineering"), 2214: ("Medya teknolojisi", "Media technology")},
    "matematik": {2604: ("Uygulamalı matematik", "Applied mathematics"), 2613: ("İstatistik ve olasılık", "Statistics & probability"), 2608: ("Geometri ve topoloji", "Geometry & topology"),
                  2610: ("Matematiksel fizik", "Mathematical physics"), 2602: ("Cebir ve sayılar kuramı", "Algebra & number theory"), 2607: ("Ayrık matematik", "Discrete mathematics"),
                  2611: ("Modelleme ve simülasyon", "Modeling & simulation"), 2612: ("Sayısal analiz", "Numerical analysis"), 2614: ("Kuramsal bilgisayar bilimi", "Theoretical computer science"),
                  2605: ("Hesaplamalı matematik", "Computational mathematics"), 1703: ("Hesaplama kuramı", "Computational theory"), 1803: ("Yöneylem araştırması", "Operations research"),
                  1804: ("İstatistik ve belirsizlik", "Statistics & uncertainty")},
    "tarih": {1911: ("Fosil bilimi", "Paleontology"), 1204: ("Arkeoloji", "Archeology"), 3302: ("Arkeoloji (bilimsel yöntem)", "Archeological science"),
              3314: ("Antropoloji", "Anthropology"), 1207: ("Bilim tarihi ve felsefesi", "History & philosophy of science")},
    "toplum": {2002: ("Ekonomi", "Economics"), 2003: ("Finans", "Finance"), 3304: ("Eğitim", "Education"), 3312: ("Sosyoloji", "Sociology"),
               3320: ("Siyaset bilimi", "Political science"), 3308: ("Hukuk", "Law"), 3316: ("Kültür araştırmaları", "Cultural studies"), 3315: ("İletişim", "Communication"),
               3310: ("Dil bilimi", "Linguistics"), 3317: ("Nüfus bilimi", "Demography"), 3322: ("Şehir araştırmaları", "Urban studies"), 3313: ("Ulaşım", "Transportation"),
               3309: ("Bilgi ve belge", "Library & information"), 1408: ("İşletme ve strateji", "Management"), 1211: ("Felsefe", "Philosophy"), 1202: ("Tarih", "History")},
}
ALAN = {d: a for a, x in DALLAR.items() for d in x}
BOS = set("""the and for with from that this are was were has have its into onto over under between among using use used based via
 their our can new not but which than these those also other more most some such per des der die und les une del las los von pour dans sur
 study studies analysis approach effect effects case""".split())


class Bitti(Exception):
    pass


kilit = threading.Lock()
kalan_hak = [10 ** 9]


def getir(dal, donem, sayfa, birak):
    a, b = DONEMLER[donem]
    url = ("https://api.openalex.org/works?per-page=%d&page=%d&sort=cited_by_count:desc"
           "&select=id,doi,display_name,publication_year,cited_by_count,authorships,primary_location"
           "&filter=primary_topic.subfield.id:%d,publication_year:%d-%d,cited_by_count:%%3E4,is_retracted:false,is_paratext:false,"
           "type:article%%7Creview%%7Cpreprint%%7Cbook" % (SAYFA, sayfa, dal, a, b))
    for i in range(4):
        if kalan_hak[0] <= birak:
            raise Bitti
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=60) as r:
                kalan = r.headers.get("X-RateLimit-Remaining")
                if kalan is not None:
                    with kilit:
                        kalan_hak[0] = min(kalan_hak[0], int(float(kalan)))
                return json.loads(r.read())["results"]
        except urllib.error.HTTPError as e:
            if e.code == 429 and i == 3:
                raise Bitti
            time.sleep(4 * (i + 1))
        except Exception:
            time.sleep(4 * (i + 1))
    return None


def temiz(s):
    s = re.sub(r"<[^>]+>", "", html.unescape(html.unescape(s or "")))
    return re.sub(r"\s+", " ", s.replace("$$", "").replace("$", "")).strip()


def duz(s):
    s = unicodedata.normalize("NFD", (s or "").replace("ı", "i").replace("İ", "i").lower())
    return "".join(c for c in s if not unicodedata.combining(c))


def kayitlar(sonuc, gorulen):
    out = []
    for w in sonuc:
        b = temiz(w.get("display_name"))
        k = re.sub(r"[^a-z0-9]+", "", duz(b)) or b
        if len(b) < 6 or k in gorulen:
            continue
        gorulen.add(k)
        ad = [temiz(a["author"]["display_name"]) for a in w.get("authorships") or [] if a.get("author") and a["author"].get("display_name")]
        yazar = ", ".join(ad[:2]) + (f" +{len(ad) - 2}" if len(ad) > 2 else "")
        dergi = temiz(((w.get("primary_location") or {}).get("source") or {}).get("display_name"))
        doi = re.sub(r"^https?://doi\.org/", "", w.get("doi") or "")
        out.append([b[:220], yazar[:90], w.get("publication_year") or 0, w.get("cited_by_count") or 0, dergi[:70], doi or w["id"].rsplit("/", 1)[-1]])
    return out


def oku(yol, yoksa=None):
    try:
        with open(os.path.join(YER, yol), encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return yoksa


def yaz(yol, veri):
    tam = os.path.join(YER, yol)
    os.makedirs(os.path.dirname(tam), exist_ok=True)
    with open(tam, "w", encoding="utf-8", newline="") as f:
        json.dump(veri, f, ensure_ascii=False, separators=(",", ":"))


def adi(d, p, n):
    return f"d/{d}-{p}-{n}.json"


def main():
    istek = int(sys.argv[1]) if len(sys.argv) > 1 else 300
    birak = int(sys.argv[2]) if len(sys.argv) > 2 else 100
    dizin = oku("dizin.json", {"dosya": []})
    dosya = dizin["dosya"]                      # [dal, dönem, sayfa, kayıt sayısı, alındığı gün]; sıra asla değişmez
    var = {(x[0], x[1], x[2]): i for i, x in enumerate(dosya)}
    toplam = sum(x[3] for x in dosya)
    bugun = int(time.time() // 86400)
    is_ = []
    for x in dosya:                             # son dönemin ilk sayfaları ayda bir tazelenir
        if x[1] == len(DONEMLER) - 1 and x[2] == 1 and bugun - x[4] >= TAZELE_GUN:
            is_.append((x[0], x[1], 1))
    if toplam < HEDEF:
        for sayfa in range(1, 6):
            for p in SIRA:
                for d in ALAN:
                    once = var.get((d, p, sayfa - 1))
                    if (d, p, sayfa) in var or (sayfa > 1 and (once is None or dosya[once][3] < SAYFA * 0.8)):
                        continue                # önceki sayfa yoksa ya da dolmamışsa devamı da yok
                    is_.append((d, p, sayfa))
    is_ = is_[:istek]
    if not is_:
        print("Yapılacak iş yok.")
        return 0

    def calis(g):
        try:
            return g, getir(*g, birak)
        except Bitti:
            return g, None
    alinan = 0
    with ThreadPoolExecutor(4) as h:
        for (d, p, n), sonuc in h.map(calis, is_):
            if sonuc is None:
                continue
            gorulen = set()
            for m in range(1, n):               # aynı çalışma iki sayfada çıkmasın
                for k in oku(adi(d, p, m), []):
                    gorulen.add(re.sub(r"[^a-z0-9]+", "", duz(k[0])) or k[0])
            ler = kayitlar(sonuc, gorulen)
            yaz(adi(d, p, n), ler)
            satir = [d, p, n, len(ler), bugun]
            if (d, p, n) in var:
                dosya[var[(d, p, n)]] = satir
            else:
                var[(d, p, n)] = len(dosya)
                dosya.append(satir)
            alinan += 1
    print(f"{alinan}/{len(is_)} istek tamam, kalan günlük hak {kalan_hak[0]}")
    if not alinan:
        return 0
    dizin_kur(dosya)
    return 0


def dizin_kur(dosya):
    hepsi = []                                  # (atıf, dosya no * SAYFA + sıra, kayıt, alan)
    for i, (d, p, n, _, _) in enumerate(dosya):
        for j, k in enumerate(oku(adi(d, p, n), [])):
            hepsi.append((k[3], i * SAYFA + j, k, ALAN.get(d, "")))
    hepsi.sort(key=lambda x: (-x[0], x[1]))
    ust = {}
    kelime = {}
    for atif, no, k, alan in hepsi:
        for a in (alan, "hepsi"):
            if len(ust.setdefault(a, [])) < 200:
                ust[a].append(k + [alan])
        soyad = " ".join(x.split()[-1] for x in re.sub(r"\+\d+$", "", k[1]).split(",") if x.split())
        for w in set(re.findall(r"[a-z0-9]{3,}", duz(k[0] + " " + soyad))):
            if w in BOS or w.isdigit():
                continue
            kelime.setdefault(w[:24], []).append(no)
    for ad in ("ust", "ara"):
        shutil.rmtree(os.path.join(YER, ad), ignore_errors=True)
    for a, x in ust.items():
        yaz(f"ust/{a}.json", x)
    iki = {}
    for w, x in kelime.items():
        iki.setdefault(w[:2], {})[w] = x[:4000]
    bol = []
    for on, x in sorted(iki.items()):
        if sum(8 * len(v) + len(w) for w, v in x.items()) < 160_000:
            yaz(f"ara/_{on}.json", x)           # "_": Windows'ta "con", "aux" gibi dosya adları yasak
            continue
        bol.append(on)
        uc = {}
        for w, v in x.items():
            uc.setdefault(w[:3], {})[w] = v
        for on3, y in uc.items():
            yaz(f"ara/_{on3}.json", y)
    dal = {}
    for d, p, n, s, _ in dosya:
        dal[d] = dal.get(d, 0) + s
    yaz("dizin.json", {
        "guncellendi": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "toplam": len(hepsi), "sayfa": SAYFA, "donem": DONEMLER,
        "alt": {a: [[d, tr, en, dal.get(d, 0)] for d, (tr, en) in x.items() if dal.get(d)] for a, x in DALLAR.items()},
        "bol": bol, "dosya": dosya,
    })
    print(f"Arşiv: {len(hepsi)} çalışma, {len(dosya)} dosya, {len(kelime)} kelime")


if __name__ == "__main__":
    sys.exit(main())
