// Daywork ommaviy ofertasi. Matn o'zgarsa OFFER_VERSION ni oshiring: admin bazasida
// har bir foydalanuvchi qaysi tahrirga rozilik bergani saqlanadi.
export const OFFER_VERSION = "1.0";
export const OFFER_DATE = "2026-yil 18-dekabr";
/** Platforma egasi. Rasmiy nomi (MChJ yoki YaTT), STIR va manzil bilan almashtiring. */
export const OPERATOR = "Daywork platformasi ma’muriyati";

export type OfferSection = { title: string; items: string[] };

export const OFFER_INTRO =
  `Ushbu hujjat ${OPERATOR} (keyingi o‘rinlarda — «Platforma») tomonidan Daywork mobil ilovasi va veb-saytidan ` +
  "(keyingi o‘rinlarda — «Ilova») foydalanish shartlari bo‘yicha har qanday jismoniy shaxsga qaratilgan rasmiy taklif — " +
  "ommaviy oferta hisoblanadi (O‘zbekiston Respublikasi Fuqarolik kodeksining 367-moddasi va 369-moddasi ikkinchi qismi).";

export const OFFER_SECTIONS: OfferSection[] = [
  {
    title: "1. Ofertani qabul qilish (aksept)",
    items: [
      "Foydalanuvchi ro‘yxatdan o‘tish jarayonida «Ofertani o‘qidim va to‘liq qabul qilaman» belgisini qo‘yib, «Qabul qilaman» tugmasini bosgan paytdan boshlab oferta qabul qilingan (akseptlangan) hisoblanadi. Bu ushbu shartlarda shartnoma tuzishga tengdir (Fuqarolik kodeksining 370-moddasi).",
      "Aksept ofertaning barcha shartlarini istisnosiz va so‘zsiz qabul qilishni anglatadi. Shartlarga rozi bo‘lmagan shaxs Ilovada ro‘yxatdan o‘tmasligi kerak.",
      "Qaysi tahrirga, qachon rozilik berilgani Platformaning ma’lumotlar bazasida qayd etiladi.",
    ],
  },
  {
    title: "2. Atamalar",
    items: [
      "Foydalanuvchi — Ilovada ro‘yxatdan o‘tgan, 18 yoshdan 40 yoshgacha bo‘lgan jismoniy shaxs.",
      "Ish beruvchi — Ilovada kunlik ish bo‘yicha zayavka joylagan Foydalanuvchi.",
      "Ishchi — zayavkani «Qabul qilish» tugmasi orqali qabul qilgan Foydalanuvchi.",
      "Zayavka — ish turi, joyi, sanasi, haqi va ishchilar soni ko‘rsatilgan e’lon.",
    ],
  },
  {
    title: "3. Oferta predmeti",
    items: [
      "Platforma Foydalanuvchilarga Ilova orqali bir-birini topish, zayavka joylash, uni qabul qilish, chat orqali muloqot qilish va o‘zaro baho qoldirish imkonini beradi.",
      "Platforma ish beruvchi ham, ishchi ham, xususiy bandlik agentligi ham emas. Ish beruvchi va ishchi o‘rtasidagi kelishuv (ish hajmi, haqi, vaqti, xavfsizlik) ularning o‘zaro munosabati bo‘lib, Platforma unda tomon hisoblanmaydi.",
      "Ishchiga ish haqini Ish beruvchi to‘g‘ridan-to‘g‘ri to‘laydi. Platforma bu pullarni qabul qilmaydi va saqlamaydi.",
    ],
  },
  {
    title: "4. Ro‘yxatdan o‘tish va yuzni tasdiqlash",
    items: [
      "Foydalanuvchi o‘zi haqidagi haqiqiy ma’lumotlarni kiritadi: ism-familiya, telefon raqami yoki email, tug‘ilgan sana, viloyat va tuman. Bir shaxs bitta hisob ochadi va uni boshqalarga bermaydi.",
      "Ish beruvchi har bir e’lonni joylashdan oldin, ishchi esa har bir ishni qabul qilishdan oldin yuzni tasdiqlashdan o‘tadi: telefon kamerasi orqali ilova kadrda tirik inson borligini tekshiradi (bosh harakati topshirig‘i).",
      "Yuz tekshiruvi to‘liq telefonning o‘zida bajariladi. Yuz tasviri va yuz o‘lchamlari serverga yuborilmaydi va saqlanmaydi; serverga faqat oxirgi tekshiruv o‘tgani, vaqti va usuli yoziladi.",
      "Yuz tekshiruvi davlat identifikatsiya tizimi orqali shaxsni tasdiqlash emas. Platforma kelgusida qonunchilikka muvofiq qo‘shimcha tasdiqlashni joriy qilishi mumkin.",
    ],
  },
  {
    title: "5. Shaxsga doir ma’lumotlar",
    items: [
      "Ofertani qabul qilib, Foydalanuvchi «Shaxsga doir ma’lumotlar to‘g‘risida»gi O‘zbekiston Respublikasi Qonuniga (O‘RQ-547, 2019-yil 2-iyul) muvofiq o‘z shaxsga doir ma’lumotlariga ishlov berilishiga rozilik beradi.",
      "Ishlov beriladigan ma’lumotlar: ism-familiya, telefon raqami yoki email, tug‘ilgan sana, viloyat va tuman, xaritadagi joylashuv (faqat ish jarayonida), zayavkalar, chat xabarlari, baholar, yuz tekshiruvi natijasi va oferta roziligi.",
      "Maqsad: hisobni yuritish, ish beruvchi va ishchini bog‘lash, xizmat haqini hisoblash, firibgarlik va qoidabuzarliklarning oldini olish, qonunda belgilangan talablarni bajarish.",
      "Ma’lumotlar faqat Platformaning vakolatli xodimlari (administratorlar) uchun ochiq bo‘ladi. Uchinchi shaxslarga faqat Foydalanuvchi roziligi bilan yoki qonunda belgilangan hollarda vakolatli davlat organlarining so‘roviga ko‘ra beriladi.",
      "Foydalanuvchi o‘z ma’lumotlari bilan tanishish, ularni tuzatish va «Profil → Hisobni o‘chirish» orqali hisobi va ma’lumotlarini o‘chirishni talab qilish huquqiga ega.",
    ],
  },
  {
    title: "6. Xizmat haqi",
    items: [
      "Ishchi zayavkani qabul qilganda uning balansidan 2 000 so‘m xizmat haqi yechiladi. Bitta zayavkada bir nechta ishchi qabul qilinsa, har biridan alohida yechiladi.",
      "Ishchi qabul qilganidan keyin 10 daqiqa ichida bekor qilishi mumkin. Ish beruvchi bekor qilsa, xizmat haqi ishchiga qaytariladi.",
      "Platforma xizmat haqi miqdorini Ilovada oldindan e’lon qilgan holda o‘zgartirishi mumkin.",
    ],
  },
  {
    title: "7. Kiberxavfsizlik va kiberetika qoidalari",
    items: [
      "Foydalanuvchi «Kiberxavfsizlik to‘g‘risida»gi (O‘RQ-764, 2022-yil 15-aprel) va axborotlashtirish sohasidagi boshqa qonun hujjatlari talablariga rioya qiladi.",
      "Taqiqlanadi: soxta yoki birovning nomidan hisob ochish; boshqa shaxsning telefoni, kodi, paroli yoki qurilmasidan ruxsatsiz foydalanish; Ilova, server yoki boshqa foydalanuvchilar hisoblariga ruxsatsiz kirishga urinish; zararli dastur, havola yoki fayl tarqatish; avtomatlashtirilgan vositalar (bot, skript) bilan Ilovaga yuklama berish.",
      "Taqiqlanadi: firibgarlik, oldindan pul so‘rash, yolg‘on zayavka joylash, spam va reklama tarqatish; boshqa shaxslarning shaxsga doir ma’lumotlari, rasmlari yoki yozishmalarini ularning roziligisiz tarqatish.",
      "Taqiqlanadi: haqorat, tahdid, kamsitish (jinsi, millati, dini, yoshi va boshqa belgilar bo‘yicha), tazyiq va shilqimlik; zo‘ravonlik, ekstremizm, terrorizmni targ‘ib qiluvchi yoki odob-axloqqa zid materiallar.",
      "Taqiqlanadi: qonunga zid ishlarga, majburiy mehnatga yoki voyaga yetmaganlar mehnatiga jalb qiluvchi zayavkalar; inson hayoti va sog‘lig‘iga xavf soluvchi ishni xavfsizlik choralarisiz taklif qilish.",
      "Foydalanuvchi boshqalar bilan hurmat bilan muloqot qiladi, kelishilgan vaqt va shartlarga amal qiladi, Ilovadagi zaiflik yoki qoidabuzarlikni ko‘rsa, «Yordam» bo‘limi orqali xabar beradi va undan o‘z manfaati uchun foydalanmaydi.",
    ],
  },
  {
    title: "8. Platformaning huquqlari",
    items: [
      "Qoidalar buzilganda Platforma ogohlantirish berishi, zayavka yoki xabarni o‘chirishi, hisobni vaqtincha yoki butunlay bloklashi mumkin.",
      "Qonunbuzarlik alomatlari aniqlansa, Platforma tegishli ma’lumotlarni saqlab qo‘yishi va qonunda belgilangan tartibda vakolatli organlarga taqdim etishi mumkin.",
      "Platforma Ilovaga texnik xizmat ko‘rsatish va yangilash uchun uning ishlashini qisqa muddatga to‘xtatishi mumkin.",
    ],
  },
  {
    title: "9. Javobgarlikning chegaralanishi",
    items: [
      "Platforma Foydalanuvchilar kiritgan ma’lumotlarning to‘g‘riligi, ish sifati, ish haqi to‘lanishi va tomonlarning o‘zaro kelishuvi bajarilishi uchun javob bermaydi.",
      "Ish jarayonida yetkazilgan zarar uchun uni yetkazgan tomon qonunchilikka muvofiq javob beradi.",
      "Platforma internet, aloqa operatori yoki qurilma nosozligi tufayli yuzaga kelgan uzilishlar uchun javob bermaydi.",
    ],
  },
  {
    title: "10. Nizolarni hal qilish va yakuniy qoidalar",
    items: [
      "Nizolar avvalo «Yordam» bo‘limi orqali muzokara yo‘li bilan hal etiladi. Kelishuvga erishilmasa, O‘zbekiston Respublikasi qonunchiligiga muvofiq sudda ko‘rib chiqiladi.",
      "Platforma ofertani o‘zgartirishi mumkin. Yangi tahrir Ilovada e’lon qilingan kundan kuchga kiradi; muhim o‘zgarishlarda Foydalanuvchidan qayta rozilik so‘raladi.",
      "Oferta Foydalanuvchi hisobini o‘chirgunga qadar amal qiladi.",
    ],
  },
];

export const OFFER_WARNING_TITLE = "Muhim ogohlantirish";
export const OFFER_WARNING = [
  "Daywork ilovasi foydalanuvchilar o‘rtasida bog‘lanishni tashkil qilib beruvchi vosita (axborot vositachisi) hisoblanadi. Ilova ish beruvchi ham, ishchi ham emas va foydalanuvchilarning o‘zaro kelishuvlarida ishtirok etmaydi.",
  "Har bir foydalanuvchi o‘z harakatlari, joylagan e’lonlari va yozgan xabarlari uchun shaxsan javobgardir.",
  "Ilovadagi har bir foydalanuvchi axloq qoidalarini, ushbu oferta shartlarini yoki qonunchilikni buzgan holatda, unga nisbatan O‘zbekiston Respublikasi qonunchiligida belgilangan tegishli choralar, jumladan ma’muriy va jinoiy javobgarlik choralari qo‘llaniladi.",
];
