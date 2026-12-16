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
        <p className="mt-1 text-xs text-muted-foreground">Kuchga kirgan sana: 2026-yil 16-dekabr · Daywork (kunlik ish platformasi: sayt va Android ilova)</p>

        <S t="1. Biz kimmiz">
          <p>Daywork kunlik ish beruvchilar va ishchilarni bog‘laydigan platforma. Ilova 18 yoshdan 40 yoshgacha bo‘lgan foydalanuvchilar uchun mo‘ljallangan.</p>
        </S>
        <S t="2. Qanday ma’lumotlarni yig‘amiz">
          <ul className="list-disc space-y-1 pl-5">
            <li><b>Hisob:</b> ism-familiya, telefon raqam (Telegram bot yoki SMS orqali tasdiqlanadi), tug‘ilgan sana (yosh tekshiruvi uchun), viloyat va tuman, parol (serverda shifrlangan holda saqlanadi, biz uni ko‘ra olmaymiz).</li>
            <li><b>Faoliyat:</b> e’lon qilingan zayavkalar, qabul qilingan ishlar, chat xabarlari, baholar, shikoyat va murojaatlar, balans va xizmat haqi (har bir qabul uchun) yozuvlari.</li>
            <li><b>Telegram:</b> kod yuborish uchun telefon raqamingiz bilan bog‘langan Telegram chat identifikatori.</li>
            <li><b>Bildirishnomalar:</b> push xabar yoqsangiz, qurilmangizning bildirishnoma manzili saqlanadi.</li>
            <li><b>Joylashuv:</b> hozirgi versiyada ilova qurilma joylashuvini yig‘maydi. Ish joyi sifatida faqat viloyat va tuman matni saqlanadi.</li>
          </ul>
        </S>
        <S t="3. Nima uchun ishlatamiz">
          <p>Hisobni tasdiqlash, zayavkalarni ko‘rsatish, ish beruvchi va ishchini bog‘lash va ular o‘rtasida chat ochish, yangi ish haqida bildirishnoma yuborish, xizmat haqini hisoblash va firibgarlikdan himoya qilish uchun. Ma’lumotlaringizni reklama uchun sotmaymiz va reklama xizmatlariga bermaymiz.</p>
        </S>
        <S t="4. Kimlar ko‘radi">
          <p>Ishni qabul qilgandan keyin ish beruvchi va ishchi bir-biriga ism, telefon raqam va chat xabarlarini ko‘radi. Boshqa foydalanuvchilarga faqat ism, ID kod, hudud, reyting va e’lon ma’lumotlari ko‘rinadi. Administratorlar shikoyat va murojaatlarni ko‘rib chiqish uchun ma’lumotlarga kira oladi.</p>
        </S>
        <S t="5. Uchinchi tomon xizmatlar">
          <ul className="list-disc space-y-1 pl-5">
            <li><b>Supabase</b> — ma’lumotlar bazasi, kirish va server funksiyalari.</li>
            <li><b>Telegram</b> — tasdiqlash kodini yuborish.</li>
            <li><b>SMS xizmati (Eskiz.uz)</b> — Telegram ulanmagan bo‘lsa, kodni SMS orqali yuborish (yoqilgan bo‘lsa).</li>
          </ul>
        </S>
        <S t="6. Qancha saqlaymiz va qanday o‘chirasiz">
          <p>Ma’lumotlar hisobingiz mavjud ekan saqlanadi. Hisobni istalgan vaqtda <Link to="/profil" className="underline">Profil → Hisobni o‘chirish</Link> orqali o‘chirishingiz mumkin: ismingiz, telefoningiz, tug‘ilgan sanangiz, Telegram bog‘lanishingiz, bildirishnomalaringiz va murojaatlaringiz o‘chiriladi, kirish yopiladi, balans yo‘qoladi. Boshqa foydalanuvchi bilan bo‘lgan eski chat va bitimlar “O‘chirilgan foydalanuvchi” nomi bilan qoladi.</p>
          <p>Hisobingizga kira olmasangiz, <Link to="/yordam" className="underline">Yordam</Link> bo‘limi orqali o‘chirishni so‘rashingiz mumkin.</p>
        </S>
        <S t="7. Ruxsatlar (Android)">
          <p><b>Internet</b> — server bilan aloqa uchun. <b>Bildirishnomalar</b> — yangi ish va chat xabarlari haqida ogohlantirish uchun (istalgan vaqtda telefon sozlamalarida o‘chirish mumkin).</p>
        </S>
        <S t="8. Aloqa">
          <p>Savol va so‘rovlar uchun ilovadagi <Link to="/yordam" className="underline">Yordam</Link> bo‘limiga murojaat qiling. Siyosat o‘zgarsa, shu sahifada yangi sana bilan e’lon qilinadi.</p>
        </S>
      </main>
    </div>
  );
}
