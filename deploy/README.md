# Daywork.uz — o‘z serveringizga joylash

Bu papka saytni (va APK yuklab olish sahifasini) o‘z VPS/serveringizda ishga tushirish uchun.

## Kerak bo‘ladi
- Linux server (Ubuntu), Docker va Docker Compose o‘rnatilgan
- Domen (masalan `daywork.uz`), A-yozuvi server IP manziliga qaratilgan
- 80 va 443 portlar ochiq

## Qadamlar
1. Loyiha papkasini serverga yuklang (git clone yoki zip).
2. `deploy/Caddyfile` ichidagi `daywork.example.uz` ni o‘z domeningizga almashtiring.
3. Loyiha ildizidan ishga tushiring:
   `docker compose -f deploy/docker-compose.yml up -d --build`
4. Brauzerda `https://sizning-domen` ni oching. HTTPS sertifikat avtomatik olinadi.
5. APK tarqatmoqchi bo‘lsangiz, faylni `deploy/downloads/Daywork-uz.apk` ga qo‘ying, havola: `https://sizning-domen/downloads/Daywork-uz.apk`.

## Yangilash
Kodni yangilab, 3-qadamdagi buyruqni qayta ishga tushiring.

## Muhim
- Ma’lumotlar bazasi va server funksiyalari **Supabase**'da qoladi (loyiha `udupfvuoozzkcpgmagdl`). Server manzillari kodga yozilgan: `src/lib/market.ts`, `src/lib/telegram-otp.ts` (Telegram kod). Bazani ham boshqa joyga ko‘chirmoqchi bo‘lsangiz, bu alohida ish (funksiyalarni qayta yozish kerak).
- Buyruqlar bu muhitda sinab ko‘rilmadi (Docker mavjud emas edi), shuning uchun birinchi ishga tushirishda xato chiqsa, xato matnini yuboring.
- Maxfiylik siyosati sahifasi: `https://sizning-domen/maxfiylik` (Play Market shu havolani so‘raydi).
