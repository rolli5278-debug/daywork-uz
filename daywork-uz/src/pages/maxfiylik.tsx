import { Link } from "react-router-dom";
import { useHead } from "@/lib/head";
import { AppHeader } from "@/components/mardikor/AppHeader";

const S = ({ t, children }: { t: string; children: React.ReactNode }) => (
  <section className="mt-6"><h2 className="text-lg font-bold">{t}</h2><div className="mt-2 space-y-2 text-sm leading-relaxed text-muted-foreground">{children}</div></section>
);

export default function Maxfiylik() {
  useHead("Maxfiylik siyosati — Daywork", "Daywork qanday ma’lumotlarni yig‘adi, nima uchun ishlatadi va ularni qanday o‘chirish mumkin.");
  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="text-3xl font-bold">Maxfiylik siyosati</h1>
        <p className="mt-1 text-xs text-muted-foreground">Kuchga kirgan sana: 2026-yil 7-dekabr · Daywork (kunlik ish platformasi)</p>

        <S t="1. Biz kimmiz">
          <p>Daywork kunlik ish beruvchilar va ishchilarni bog‘laydigan platforma (sayt va Android ilova). Ilova 18 yoshdan 40 yoshgacha bo‘lgan foydalanuvchilar uchun mo‘ljallangan.</p>
        </S>
        <S t="2. Qanday ma’lumotlarni yig‘amiz">
          <ul className="list-disc space-y-1 pl-5">
            <li><b>Hisob:</b> ism-familiya, telefon raqam (Telegram bot orqali tasdiqlanadi) yoki email, viloyat va tuman.</li>
            <li><b>Joylashuv:</b> ro‘yxatdan o‘tishda va profilda belgilagan nuqtangiz; ish e’lon qilganda ish joyi; ish qabul qilganda joylashuvingiz. Siz “Jonli joylashuv”ni yoqsangiz, qurilmangizning aniq joylashuvi har ~15 soniyada yuboriladi (faqat ilova ochiq turganda). To‘xtatsangiz, serverdagi nuqta o‘chiriladi.</li>
            <li><b>Faoliyat:</b> e’lon qilingan zayavkalar, qabul qilingan ishlar, bekor qilishlar va xizmat haqi (har bir qabul uchun 2 000 so‘m), chat xabarlari, bildirishnomalar yozuvlari.</li>
            <li><b>Telegram:</b> kod yuborish uchun telefon raqamingiz bilan bog‘langan Telegram chat identifikatori.</li>
            <li><b>Qurilmada saqlanadi:</b> parol (shifrlangan ko‘rinishda), balans va tranzaksiyalar tarixi, baholar va murojaatlar. Bu ma’lumotlar telefoningiz xotirasida turadi.</li>
          </ul>
        </S>
        <S t="3. Nima uchun ishlatamiz">
          <p>Hisobingizni tasdiqlash, zayavkalarni ko‘rsatish, ish beruvchi va ishchini bog‘lash, ish joyini xaritada ko‘rsatish, xizmat haqini hisoblash va firibgarlikdan himoya qilish uchun. Ma’lumotlaringizni reklama uchun sotmaymiz va reklama xizmatlariga bermaymiz.</p>
        </S>
        <S t="4. Kimlar ko‘radi">
          <p>Zayavkani qabul qilgandan keyin faqat shu ishning ikkinchi tomoni sizning telefoningiz va joylashuvingizni ko‘radi. Boshqa foydalanuvchilarga faqat ish turi, viloyat/tuman, sana va to‘lov ko‘rinadi.</p>
        </S>
        <S t="5. Uchinchi tomon xizmatlar">
          <ul className="list-disc space-y-1 pl-5">
            <li><b>Supabase</b> — ma’lumotlar bazasi va server funksiyalari.</li>
            <li><b>Telegram</b> — tasdiqlash kodini yuborish.</li>
            <li><b>OpenStreetMap</b> — xarita plitkalari (xarita ochilganda IP manzilingiz ularning serveriga ko‘rinadi).</li>
            <li><b>Yandex Xaritalar / Google Maps</b> — faqat siz “yo‘nalish” tugmasini bosganingizda ochiladi.</li>
          </ul>
        </S>
        <S t="6. Qancha saqlaymiz va qanday o‘chirasiz">
          <p>Ma’lumotlar hisobingiz mavjud ekan saqlanadi. Hisobni istalgan vaqtda <Link to="/profil" className="underline">Profil → Hisobni o‘chirish</Link> orqali o‘chirishingiz mumkin: ismingiz, telefoningiz, joylashuvingiz va Telegram bog‘lanishingiz serverdan o‘chiriladi, faol ishlaringiz bekor qilinadi, boshqa foydalanuvchilarga ko‘rinadigan eski yozuvlar “O‘chirilgan foydalanuvchi” deb anonimlashtiriladi.</p>
          <p>Hisobingizga kira olmasangiz ham, <Link to="/yordam" className="underline">Yordam</Link> bo‘limi orqali o‘chirishni so‘rashingiz mumkin.</p>
        </S>
        <S t="7. Ruxsatlar (Android)">
          <p><b>Joylashuv</b> — ish joyini belgilash, sizning nuqtangizni ko‘rsatish va jonli joylashuv uchun. Ruxsatni istalgan vaqtda telefon sozlamalarida o‘chirishingiz mumkin. <b>Internet</b> — server bilan aloqa uchun.</p>
        </S>
        <S t="8. Aloqa">
          <p>Savol va so‘rovlar uchun ilovadagi <Link to="/yordam" className="underline">Yordam</Link> bo‘limiga murojaat qiling. Siyosat o‘zgarsa, shu sahifada yangi sana bilan e’lon qilinadi.</p>
        </S>
      </main>
    </div>
  );
}
