# Share Quran Hadith

Ayet ve hadislerden paylaşılabilir görseller yapan, internetsiz de çalışan küçük bir site ve terminal aracı.
A small site and command line tool that turns Quran verses and hadiths into shareable cards. Turkish and English.

- Arapça, okunuş ve meal; her biri kapatılabilir
- Sahîh-i Buhârî: numarayla, kelimeyle ya da bölümle arama
- QR kod (kapatılabilir): okutunca o ayet ya da hadis sitede açılır
- Okuma modu, kaldığın yerden devam, linkle paylaşma (`/2/6018?lang=tr`, `/1/14/31-45?lang=en`)
- Kendi arka plan resmin; resim cihazından çıkmaz

## Kullanım

`index.html` dosyasını tarayıcıda aç. Kurulum gerekmez.

Terminalden:

```sh
npm install && npm link
ayet 14 31-45
hadis 6018
ayet --help
```

Yayına alma: `npm run yayinla` (Cloudflare Workers).

## Hata olabilir

Metinler ve çeviriler açık kaynaklardan alınıp otomatik işlendi; eksik, yanlış ya da kaymış yerler bulunabilir. Paylaşmadan veya dini bir konuda dayanak almadan önce güvenilir bir kaynaktan doğrulayın. Hata bildirmek için: zaferr@protonmail.com

Texts and translations were processed automatically and can contain mistakes. Check a trusted source before relying on them.

## Kaynaklar

| Metin | Kaynak |
|---|---|
| Kur'an metni, Türkçe okunuş, Diyanet İşleri, Diyanet Vakfı ve Elmalılı mealleri | [alquran.cloud](https://alquran.cloud/api) |
| Saheeh International çevirisi | [quran.com](https://quran.com) |
| İngilizce okunuş | [fawazahmed0/quran-api](https://github.com/fawazahmed0/quran-api) |
| İngilizce sure adları | [quran-json](https://github.com/risan/quran-json) |
| Sahîh-i Buhârî (Arapça, Türkçe, İngilizce) | [fawazahmed0/hadith-api](https://github.com/fawazahmed0/hadith-api) |
| Amiri, Amiri Quran ve Aleo yazı tipleri | SIL Open Font License, `fonts/LICENSES.txt` |

Çevirilerin hakları kendi sahiplerine aittir. Hak sahibiyseniz ve kaldırılmasını istiyorsanız yukarıdaki adrese yazın.
The translations belong to their respective owners. If you hold the rights and want one removed, please write to the address above.
