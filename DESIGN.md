# Sifon Tasarım Sistemi

Banyo fayansı metaforu: zemin fayans ızgarası, her yüzey porselen bir parça ve derzin üstüne oturur. Tek gösterişli öğe sifon panelidir; geri kalan her şey sakin durur.

## Katmanlar

1. **Ham palet** (`tokens.css` üstü): `--mint-*`, `--petrol-*`, `--chrome-*`, `--duck-*`, `--red-*`. Bileşenler bunları doğrudan kullanmaz.
2. **Anlamsal token'lar**: `--bg`, `--surface`, `--surface-key`, `--text`, `--text-soft`, `--strong`, `--accent`, `--danger*`, `--elev-*`. Koyu tema yalnız bu katmanı değiştirir (`prefers-color-scheme: dark`).
3. **Bileşenler** (`components.css`): yalnız anlamsal token kullanır.

## Token'lar

| Grup | Değerler |
|---|---|
| Font | Display: Coiny (Türkçe harflerin hepsi var; Bagel Fat One ş, ğ, İ içermediği için bırakıldı) · Gövde: Outfit 400/500/600 |
| Yazı boyu | xs 13 · sm 14 · md 16 · lg 17 · xl 22 · 2xl 28 · 3xl 34 |
| Boşluk | 4pt ızgara: 4 · 8 · 12 · 16 · 20 · 24 · 32 |
| Köşe | Yalnız iki ölçü: dış bloklar `--r-block` 20, iç öğeler `--r-inner` 14 (+ hap şekli `--r-full`) |
| Yerleşim | Yan boşluk 16 · bloklar arası 16 · ızgara aralığı 12 · blok iç boşluğu 16 · kontrol yüksekliği 48 |
| Yükselti | "derz çıkıntısı": blur yok, aşağı doğru düz renkli gölge (`--elev-1/2/plate/key`) |
| Hareket | fast 120ms · ripple 700ms · `prefers-reduced-motion` saygılı |

## İkonlar

Tek set: **Phosphor Icons, duotone** (MIT, phosphoricons.com). `index.html` başındaki SVG sprite'ta durur, `<svg class="i"><use href="#i-ad"/></svg>` ile kullanılır.
Ana renk `currentColor`, ikinci ton `--icon-tone` ve `--icon-tone-opacity` ile ayarlanır.
Kullanılanlar: drop, toilet, door-open, hourglass-medium, toilet-paper, gear-six, dice-five, paper-plane-tilt, copy, bell-ringing.
Arayüzde emoji kullanılmaz; emoji yalnız ntfy bildirim metinlerinde kalır. Yeni ikon gerekirse aynı setin duotone sürümünden alınır.

## Bileşenler

- **card / card--lg**: porselen yüzey
- **plate**: çift sifonlu krom panel (`--metal`), içinde iki tuş
- **flush-key / flush-key--big**: sifon tuşları; ikon sol üstte, etiket sol altta, ikisi de 16 içeriden hizalı
- **presence**: 48'lik ikon kutusu (açık/kapalı kapı) + metin + durum çipi Boş/Dolu (`--vacant`, `--occupied`)
- **roll-wrap / roll / paper**: rulo blok genişliğinde, kağıt iki yandan eşit 16 içeride; satırlar 44 yüksekliğinde, yırtma çizgisiyle ayrılır
- **toast**: geri bildirim ekranın altında belirir, akışı itmez
- **lock**: senin kapın; gerçek kapı kilidi gibi kaydırmalı Boş (yeşil) / Dolu (kırmızı). Yalnız kaydırınca karar verir, dokunmak bildirim göndermez
- **sheet**: arşivde her gün bir kağıt yaprağı; rulodaki kağıtla aynı doku ve renk
- **week-chart**: haftalık sütunlar; alt kısım birinci kişi (`--strong`), üstü ikinci kişi (`--accent`). Yükseklik veriden `--v`/`--max` özel özellikleriyle gelir; satır içi stil yalnız bu veri değeri için kullanılır
- **btn / btn--ghost / btn--sm**, **icon-btn**, **input**, **segmented**, **banner**, **status**, **log**, **code**

## Kurallar

- **Düzen:** Ekranlar `.screen` ile kurulur, bloklar arası boşluğu yalnız `gap` belirler. Bileşenler dışa margin vermez, HTML'de satır içi stil yok.
- **Hiza:** Her dış blok aynı sol ve sağ kenarda başlar ve biter. Teslimden önce kenarlar ve boşluklar tarayıcıda ölçülür.
- **İkon tonu:** Duotone katmanı sprite içinde inline stil ile `--icon-tone` ve `--icon-tone-opacity` okur. `<use>` gölge ağacına CSS seçici ulaşmaz.

- Her bileşen banyoda gerçekten var olan bir nesneye dayanır (fayans, krom panel, kilit, rulo). Yeni bileşen de böyle seçilir.
- Duvar fayanslarında ve küçük tuşlarda sır parlaması (`--glaze`) bulunur.
- Sarı (`--accent`) yalnız "meşgul" ve "dikkat" anlamında kullanılır.
- Kırmızı yalnız DOLU kilidi, acil durum (kağıt bitti) ve hata içindir.
- Yeni bileşen yeni renk getirmez; gerekirse önce anlamsal token eklenir, sonra iki temada da tanımlanır.
