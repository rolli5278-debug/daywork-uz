# Daywork — Google Play'ga chiqarish yo‘riqnomasi

> Diqqat: quyidagi Play talablari menga ma’lum bo‘lgan holatga ko‘ra yozilgan. Google ularni o‘zgartirib turadi, shuning uchun topshirishdan oldin Play Console'dagi so‘nggi talablar bilan solishtiring.

## 1. Fayllar
| Fayl | Nima uchun |
|---|---|
| `Daywork-v1.4.0.aab` | **Play Market'ga yuklanadi** (Android App Bundle) |
| `Daywork-v1.4.0.apk` | Telegram/sayt orqali to‘g‘ridan-to‘g‘ri tarqatish, telefonda sinash |
| `store/icon-512.png` | Play ikonka (512×512) |
| `store/feature-graphic-1024x500.png` | Banner (1024×500) |
| `store/screenshots/*.png` | Telefon skrinshotlari (1080×1920) |

Ilova: `uz.daywork.app`, versiya 1.4.0 (versionCode 5), minSdk 24, **targetSdk 36**. Keyingi yangilanishda `versionCode` ni oshirish shart (`VERSION_CODE=6 python3 daywork-android/scripts/customize-android.py`).

## 2. Imzo kaliti (juda muhim)
AAB `daywork-release.keystore` bilan imzolangan. Bu kalit **yo‘qolsa, yangilanish chiqarib bo‘lmaydi** (Play App Signing yoqilgan bo‘lsa Google orqali tiklash mumkin). Kalit faylini va parolini xavfsiz joyga (parol menejer + 2 ta nusxa) saqlang. Hech qachon GitHub'ga yuklamang.

## 3. Qadamlar
1. **Google Play Developer hisobi** oching (bir martalik to‘lov bor; hozirgi narxni Play Console'da ko‘ring). Shaxsiy hisob uchun shaxsni tasdiqlash so‘raladi.
2. Play Console → *Create app*: nomi `Daywork`, til O‘zbek, *App*, *Free*.
3. **Play App Signing**'ni yoqing (standart). Birinchi AAB'ni yuklaganda imzo kalitimiz "upload key" bo‘ladi.
4. *Testing → Closed testing*: AAB'ni yuklang. Yangi shaxsiy hisoblar uchun production'dan oldin yopiq test (bir necha tester, bir necha kun) talab qilinishi mumkin. Aniq shartni Console'da tekshiring.
5. *Store listing*: matnlar pastda; ikonka, banner, skrinshotlarni yuklang. Aloqa emailini kiriting (Play shuni majburiy so‘raydi).
6. *App content* bo‘limlari (pastdagi javoblar):
   - **Privacy policy URL**: `https://<sayt-domeni>/maxfiylik`
   - **Data safety**: pastdagi jadval
   - **Account deletion**: ilovada Profil → *Hisobni o‘chirish*; veb havola: `https://<sayt-domeni>/maxfiylik` (6-band)
   - **Target audience**: 18+ (ilova 18–40 yoshlar uchun)
   - **Content rating** so‘rovnomasi: zo‘ravonlik, qimor va hokazo yo‘q; foydalanuvchilar o‘rtasida aloqa bor (telefon raqam ko‘rsatiladi).
   - **Location permissions** deklaratsiyasi: faqat ilova ochiq paytida; ish joyini belgilash, xaritada ko‘rsatish va "Jonli joylashuv" asosiy funksiya.
   - **Kamera**: e’lon joylash va ishni qabul qilishdan oldin yuzni tasdiqlash uchun (old kamera). Tekshiruv telefonda bajariladi, rasm serverga yuborilmaydi — Data safety bo‘limida kamera rasmi "to‘planmaydi" deb belgilanadi.
   - **Ads**: reklama yo‘q.
   - **Financial features**: hozirgi balans demo (haqiqiy pul yechilmaydi). Haqiqiy to‘lov (Click/Payme) ulanganda bu bo‘limni qayta ko‘rib chiqing.
7. *Production → Create release* → yuborish. Ko‘rib chiqish odatda bir necha kun oladi.

## 4. Data safety (taxminiy javoblar, Console'da o‘zingiz tasdiqlang)
| Ma’lumot | Yig‘iladi | Nima uchun | Ixtiyoriy |
|---|---|---|---|
| Ism, telefon (yoki email) | Ha | Hisob, ish beruvchi/ishchini bog‘lash | Majburiy |
| Aniq joylashuv | Ha | Ish joyi, jonli joylashuv, xarita | Jonli joylashuv ixtiyoriy |
| Ilova faoliyati (zayavkalar, qabullar) | Ha | Asosiy funksiya | Majburiy |
| Telegram chat ID | Ha | Kirish kodini yuborish | Majburiy (kirish uchun) |
- Uchinchi tomonga **sotilmaydi, reklama uchun berilmaydi**. Supabase xizmat ko‘rsatuvchi (server) sifatida ishlatiladi.
- Ma’lumot uzatishda shifrlanadi (HTTPS): ha.
- Foydalanuvchi o‘chirishni so‘rashi mumkin: ha (ilova ichida).

## 5. Do‘kon matnlari
**Nomi:** Daywork — kunlik ish

**Qisqa tavsif (80 belgigacha):** Kunlik ish yoki ishchi toping. Tez, sodda, xaritada.

**To‘liq tavsif (O‘zbek):**
Daywork — O‘zbekistonda kunlik ish beruvchilar va ishchilarni bog‘laydigan ilova.

Ish beruvchi uchun: ish turi, to‘lov, sana va joyni kiriting, zayavka darhol ro‘yxatda chiqadi.
Ishchi uchun: o‘z tumaningizdagi zayavkalarni ko‘ring, mosini tanlab qabul qiling. Qabul qilinganda ish beruvchining telefoni va ish joyi xaritada ochiladi.

Imkoniyatlar:
• Telegram orqali xavfsiz kirish kodi
• Tuman, ish turi va narx bo‘yicha qidiruv va filtr
• Xaritada ish joyi va "Jonli joylashuv"
• 10 daqiqa ichida bekor qilish imkoniyati
• Har bir qabul qilingan ish uchun atigi 2 000 so‘m, chat va bildirishnomalar
• Reyting va baholar
• Hisobni ilova ichida o‘chirish

Ilova 18–40 yoshdagi foydalanuvchilar uchun.

**Short description (EN):** Find day jobs or workers fast. Simple, map-based.

**Full description (EN):**
Daywork connects day-labour employers and workers in Uzbekistan. Employers post a job with type, pay, date and location; workers browse nearby jobs and accept the ones that fit. After acceptance the employer's phone number and the job location open on the map.
Features: Telegram login codes, filters by district/type/price, map and live location, 10-minute cancellation window, a flat 2,000 UZS fee per accepted job, in-app chat and notifications, ratings, in-app account deletion. For ages 18–40.

## 6. Ma’lum cheklovlar
- Ilova haqiqiy telefonda sinalmagan (bu muhitda emulyator yo‘q); faqat brauzerda telefon o‘lchamida va APK tuzilishi tekshirilgan. Yopiq testda albatta bir-ikki telefonda sinang.
- Balans va hisoblar telefon xotirasida saqlanadigan demo; xizmat haqi yozuvlari serverda.
- Maxfiylik siyosatida aloqa emaili yo‘q; Play va foydalanuvchilar uchun real email qo‘shing.
