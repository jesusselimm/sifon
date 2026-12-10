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
| Köşe | sm 8 · md 14 · lg 22 · xl 26 · plate 34 |
| Yükselti | "derz çıkıntısı": blur yok, aşağı doğru düz renkli gölge (`--elev-1/2/plate/key`) |
| Hareket | fast 120ms · ripple 700ms · `prefers-reduced-motion` saygılı |

## İkonlar

Tek set: **Phosphor Icons, duotone** (MIT, phosphoricons.com). `index.html` başındaki SVG sprite'ta durur, `<svg class="i"><use href="#i-ad"/></svg>` ile kullanılır.
Ana renk `currentColor`, ikinci ton `--icon-tone` ve `--icon-tone-opacity` ile ayarlanır.
Kullanılanlar: drop, toilet, door-open, hourglass-medium, toilet-paper, gear-six, dice-five, paper-plane-tilt, copy, bell-ringing.
Arayüzde emoji kullanılmaz; emoji yalnız ntfy bildirim metinlerinde kalır. Yeni ikon gerekirse aynı setin duotone sürümünden alınır.

## Bileşenler

- **card / card--lg**: porselen yüzey
- **plate**: çift sifonlu krom duvar paneli, köşelerde vida (`--metal`, `--screw`)
- **flush-key / flush-key--big**: sifon tuşları; tek damla / çift damla sembolü, basınca 5px iner, dönen su girdabı
- **lock**: umumi tuvalet kapı kilidi, yeşil BOŞ / kırmızı DOLU (`--vacant`, `--occupied`)
- **roll-wrap / roll / paper**: tuvalet kağıdı rulosu; geçmiş kağıda yazılır, satırlar yırtma çizgisiyle ayrılır, alt kenar yırtık
- **tile / tile--danger**: küçük fayans aksiyonlar
- **presence**: kilit + karşı tarafın durumu, meşgulken `is-busy`
- **btn / btn--ghost / btn--sm**, **icon-btn**, **input**, **segmented**, **banner**, **status**, **log**, **code**

## Kurallar

- Her bileşen banyoda gerçekten var olan bir nesneye dayanır (fayans, krom panel, kilit, rulo). Yeni bileşen de böyle seçilir.
- Duvar fayanslarında ve küçük tuşlarda sır parlaması (`--glaze`) bulunur.
- Sarı (`--accent`) yalnız "meşgul" ve "dikkat" anlamında kullanılır.
- Kırmızı yalnız DOLU kilidi, acil durum (kağıt bitti) ve hata içindir.
- Yeni bileşen yeni renk getirmez; gerekirse önce anlamsal token eklenir, sonra iki temada da tanımlanır.
