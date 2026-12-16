# Daywork

Kunlik ish platformasi: ish beruvchi zayavka joylaydi, ishchi qabul qiladi, ular ichki chatda kelishib oladi.

**Stack:** Vite 7 + React 19 + TypeScript + Tailwind CSS v4 + React Router 7 (frontend, Vercel) ·
Supabase (Postgres + RLS, Auth, Realtime, Edge Functions) (backend) · Web Push (PWA).

## Ishga tushirish

```bash
npm install
npm run dev
```

Production build: `npm run build` → `dist/`. Vercel (`vercel.json`) va Netlify (`netlify.toml`) sozlamalari tayyor.

Supabase manzili va ochiq (publishable) kalit `src/lib/supabase.ts` da standart qiymat sifatida yozilgan;
boshqa loyihaga ulash uchun `VITE_SUPABASE_URL` va `VITE_SUPABASE_KEY` muhit o‘zgaruvchilarini bering.

## Asosiy imkoniyatlar

| Imkoniyat | Qanday ishlaydi |
| --- | --- |
| Ro‘yxat / kirish | Telefon + tasdiqlash kodi (Telegram bot @DayWork_notify_bot, yoki Eskiz.uz SMS) + parol. 5 xato → 15 daqiqa qulf. Parol tekshiruvi serverda (`dw-auth`). |
| Zayavkalar | Ish beruvchi bepul joylaydi (bir vaqtda ko‘pi bilan 5 ta ochiq). Lenta viloyat/tuman bo‘yicha. |
| Qabul + chat | “Qabul qilish” bosilganda ishchi balansidan **2 000 so‘m** yechiladi va ish beruvchi bilan chat ochiladi (real vaqtda). Bir e’londa bir nechta ishchi bo‘lsa, har biridan alohida yechiladi. |
| Bildirishnomalar | Yangi ish (o‘z tumani/viloyati), qabul, chat xabari, murojaat javobi — ilova ichida (qo‘ng‘iroqcha) va telefonga push. |
| Ilova (PWA) | Nomi **Daywork**, D + W (quyosh chiqishi) logotipi. Telefonda “Ekranga qo‘shish” orqali o‘rnatiladi. |
| Yakunlash, baho, shikoyat | Ikkala tomon tasdiqlagach baho/izoh qoldiriladi; shikoyatni admin ko‘radi. |
| Support va FAQ | Adminga murojaat (tiket), admin profilida FAQ yaratish va ulashish. |
| Admin panel | Statistika, foydalanuvchilar (bloklash, admin qilish, qulfni olish, vaqtinchalik parol, **balansni to‘ldirish**), shikoyatlar, izohlar, murojaatlar. |

## Server (Supabase)

- `supabase/migrations/` — `dw_` jadvallar, RLS siyosatlari va `dw_*` funksiyalar (barcha pul va holat o‘zgarishlari server funksiyalari ichida, tranzaksiya bilan).
- `supabase/functions/dw-auth` — tasdiqlash kodi, ro‘yxat, kirish, parolni tiklash/o‘zgartirish.
  Kod yetkazish tartibi: raqam Telegram botga ulangan bo‘lsa → Telegram; aks holda Eskiz SMS (sozlangan bo‘lsa);
  ikkalasi ham bo‘lmasa foydalanuvchiga botni ulash so‘raladi.
- `supabase/functions/telegram-webhook` — bot: foydalanuvchi o‘z kontaktini yuborganda raqamni chat bilan bog‘laydi (`telegram_links`)
  va birinchi kodni yuboradi (`otp_codes`; `dw-auth` bu kodni ham qabul qiladi). `send-otp` / `verify-otp` — eski prototip funksiyalari, yangi sayt ishlatmaydi.
- `supabase/functions/dw-push` — navbatdagi bildirishnomalarni Web Push orqali yuboradi.

### Ishga tushirishdan oldin sozlash

1. **Kod yuborish:** Supabase → Edge Functions → Secrets: Telegram uchun `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`
   (webhook’ni bir marta o‘rnatish: `.../functions/v1/telegram-webhook?key=<TELEGRAM_WEBHOOK_SECRET>`), ixtiyoriy SMS uchun
   `ESKIZ_EMAIL`, `ESKIZ_PASSWORD` (`ESKIZ_FROM`, `ESKIZ_TEXT`).
2. **Demo SMS rejimini o‘chirish** (yoqilgan bo‘lsa har qanday raqam `1234` kodi bilan ro‘yxatdan o‘tadi):
   ```sql
   update dw_settings set value = 'false' where key = 'sms_demo';
   ```
3. **Birinchi admin:** saytda oddiy ro‘yxatdan o‘ting, so‘ng SQL editor’da:
   ```sql
   update dw_profiles set role = 'admin', admin_title = 'Bosh administrator' where phone = '+998XXXXXXXXX';
   ```
4. **Push kalitlari (VAPID)** `dw_settings` jadvalida (`vapid_public`, `vapid_private`, `vapid_subject`). Maxfiy kalit gitda saqlanmaydi.

### Sozlamalar (`dw_settings`)

`accept_fee` (2000), `referral_bonus` (5000), `max_open_jobs` (5), `sms_demo`.

## To‘lov

Click/Payme avtomatik to‘lovi hali ulanmagan (merchant shartnomasi kerak). Hozircha foydalanuvchi “To‘lov va balans”
bo‘limida murojaat yuboradi, admin to‘lovni qabul qilgach Admin panel → Foydalanuvchilar → 💳 orqali balansni to‘ldiradi.

## Push xabarlar haqida

- Android/Chrome, kompyuter brauzerlari: saytda “Bildirishnomalarni yoqish”.
- iPhone/iPad: faqat ilova ekranga qo‘shilgandan keyin (Safari → Ulashish → “Ekranga qo‘shish”), iOS 16.4 va yangi versiyalarda.

## Telegram bot

Tugmalar standart holatda `https://t.me/DayWork_notify_bot` ni ochadi (`src/lib/telegram.ts`). Boshqa bot uchun
`VITE_TELEGRAM_BOT=bot_nomi`, demo oynaga qaytish uchun `VITE_TELEGRAM_BOT=off`.

## Android ilova (APK)

Android ilova Capacitor orqali yig‘iladi (`android/` papkasi). Sayt fayllari APK ichida bo‘ladi, ma’lumotlar
o‘sha Supabase serveridan keladi — ya’ni sayt va ilova bitta bazani ishlatadi.

Talablar: Node.js 24+, JDK 21, Android SDK (platform 37, build-tools).

```bash
npm install
npm run android:sync          # dist/ ni yig‘ib, android/ ga ko‘chiradi
cd android && ./gradlew assembleRelease
# natija: android/app/build/outputs/apk/release/app-release.apk
```

Imzolash: `android/keystore.properties` fayli (repoga qo‘shilmaydi):

```
storeFile=/to‘liq/yo‘l/daywork-release.jks
storePassword=...
keyAlias=daywork
keyPassword=...
```

Muhim: ilovani yangilash uchun **har doim o‘sha bir xil keystore** bilan imzolash kerak, aks holda telefondagi eski
versiya ustiga o‘rnatilmaydi. Keystore va parolni xavfsiz joyda saqlang.

Ilovadagi bildirishnomalar: ilova ochiq yoki fonda ishlab turganda yangi ish/xabar tizim bildirishnomasi bo‘lib
chiqadi. Ilova butunlay yopilganda ham keladigan push uchun Firebase Cloud Messaging (FCM) ulash kerak
(`google-services.json` + server tomonda FCM yuborish) — hozircha ulanmagan.

## Oddiy hostingga joylash (Apache / cPanel / Nginx)

`npm run build` → `dist/` papkasining **ichidagi** hamma narsani (`.htaccess` ham) hostingdagi `public_html/`
ga yuklang. Nginx uchun `deploy/nginx.conf` namunasi bor. Sayt HTTPS’da ishlashi shart (push va service worker uchun).
