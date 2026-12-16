// Daywork domain rules and shared types. Data lives in Supabase (see supabase.ts / session.tsx).
export const MIN_AGE = 18;
export const MAX_AGE = 40;
export const DEFAULT_ACCEPT_FEE = 2000; // real value comes from the server (dw_public_settings)

export function ageOn(birth: Date, today = new Date()): number {
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}
export const isAllowedAge = (birth: Date, today = new Date()) => {
  const a = ageOn(birth, today);
  return a >= MIN_AGE && a <= MAX_AGE;
};
export const isValidUzPhone = (digits: string) => /^\d{9}$/.test(digits);
export const formatSum = (n: number) => n.toLocaleString("ru-RU").replace(/[,\u00a0\u202f]/g, " ") + " so‘m";
export const formatPhone = (p: string) => p.replace(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/, "+998 $1 $2 $3 $4");
export const fmtDate = (d: string | number) => new Date(d).toLocaleDateString("ru-RU");
export const fmtDateTime = (d: string | number) => new Date(d).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export const REGIONS: Record<string, string[]> = {
  "Qoraqalpog‘iston Respublikasi": ["Nukus sh.", "Amudaryo", "Beruniy", "Bo‘zatov", "Chimboy", "Ellikqal’a", "Kegeyli", "Mo‘ynoq", "Qanliko‘l", "Qo‘ng‘irot", "Qorao‘zak", "Shumanay", "Taxtako‘prik", "To‘rtko‘l", "Xo‘jayli", "Taxiatosh"],
  "Andijon viloyati": ["Andijon sh.", "Andijon tumani", "Asaka", "Baliqchi", "Bo‘z", "Buloqboshi", "Izboskan", "Jalolquduq", "Marhamat", "Oltinko‘l", "Paxtaobod", "Qo‘rg‘ontepa", "Shahrixon", "Ulug‘nor", "Xo‘jaobod"],
  "Buxoro viloyati": ["Buxoro sh.", "Buxoro tumani", "Vobkent", "G‘ijduvon", "Jondor", "Kogon sh.", "Kogon tumani", "Olot", "Peshku", "Qorako‘l", "Qorovulbozor", "Romitan", "Shofirkon"],
  "Farg‘ona viloyati": ["Farg‘ona sh.", "Farg‘ona tumani", "Beshariq", "Bog‘dod", "Buvayda", "Dang‘ara", "Furqat", "Marg‘ilon sh.", "Oltiariq", "Qo‘qon sh.", "Qushtepa", "Quva", "Quvasoy sh.", "Rishton", "So‘x", "Toshloq", "Uchko‘prik", "Yozyovon"],
  "Jizzax viloyati": ["Jizzax sh.", "Arnasoy", "Baxmal", "Do‘stlik", "Forish", "G‘allaorol", "Mirzacho‘l", "Paxtakor", "Sharof Rashidov", "Yangiobod", "Zafarobod", "Zarbdor", "Zomin"],
  "Xorazm viloyati": ["Urganch sh.", "Urganch tumani", "Bog‘ot", "Gurlan", "Hazorasp", "Xiva sh.", "Xonqa", "Qo‘shko‘pir", "Shovot", "Tuproqqal’a", "Yangiariq", "Yangibozor"],
  "Namangan viloyati": ["Namangan sh.", "Namangan tumani", "Chortoq", "Chust", "Kosonsoy", "Mingbuloq", "Norin", "Pop", "To‘raqo‘rg‘on", "Uchqo‘rg‘on", "Uychi", "Yangiqo‘rg‘on"],
  "Navoiy viloyati": ["Navoiy sh.", "Zarafshon sh.", "G‘ozg‘on", "Karmana", "Konimex", "Navbahor", "Nurota", "Qiziltepa", "Tomdi", "Uchquduq", "Xatirchi"],
  "Qashqadaryo viloyati": ["Qarshi sh.", "Qarshi tumani", "Chiroqchi", "Dehqonobod", "G‘uzor", "Qamashi", "Kasbi", "Kitob", "Koson", "Ko‘kdala", "Mirishkor", "Muborak", "Nishon", "Shahrisabz sh.", "Yakkabog‘"],
  "Samarqand viloyati": ["Samarqand sh.", "Samarqand tumani", "Bulung‘ur", "Ishtixon", "Jomboy", "Kattaqo‘rg‘on sh.", "Kattaqo‘rg‘on tumani", "Narpay", "Nurobod", "Oqdaryo", "Paxtachi", "Pastdarg‘om", "Qo‘shrabot", "Toyloq", "Urgut"],
  "Sirdaryo viloyati": ["Guliston sh.", "Guliston tumani", "Shirin sh.", "Yangiyer sh.", "Boyovut", "Mirzaobod", "Oqoltin", "Sardoba", "Sayxunobod", "Sirdaryo tumani", "Xovos"],
  "Surxondaryo viloyati": ["Termiz sh.", "Termiz tumani", "Angor", "Bandixon", "Boysun", "Denov", "Jarqo‘rg‘on", "Muzrabot", "Oltinsoy", "Qiziriq", "Qumqo‘rg‘on", "Sariosiyo", "Sherobod", "Sho‘rchi", "Uzun"],
  "Toshkent viloyati": ["Nurafshon sh.", "Angren sh.", "Bekobod sh.", "Chirchiq sh.", "Olmaliq sh.", "Ohangaron sh.", "Yangiyo‘l sh.", "Bekobod tumani", "Bo‘ka", "Bo‘stonliq", "Chinoz", "Ohangaron tumani", "Oqqo‘rg‘on", "O‘rtachirchiq", "Parkent", "Piskent", "Qibray", "Quyichirchiq", "Toshkent tumani", "Yuqorichirchiq", "Zangiota"],
  "Toshkent shahri": ["Bektemir", "Chilonzor", "Mirobod", "Mirzo Ulug‘bek", "Olmazor", "Sergeli", "Shayxontohur", "Uchtepa", "Yakkasaroy", "Yashnobod", "Yangihayot", "Yunusobod"],
};

export const JOB_TYPES = [
  "Qurilish ishchisi", "Elektrik", "Santexnik", "Bo‘yoqchi", "Payvandchi", "Duradgor",
  "Yuk tashuvchi", "Ko‘chirish", "Tozalash", "Bog‘bon", "Qishloq xo‘jaligi", "Haydovchi",
  "Ombor ishchisi", "Oshxona yordamchisi", "Boshqa",
];

export type Job = {
  id: string; employer_id: string; type: string; title: string; description: string; pay: number;
  date: string; region: string; district: string; slots: number; taken: number;
  status: "open" | "closed" | "cancelled"; created_at: string;
};

export type Role = "user" | "admin";
export type NotifyScope = "district" | "region" | "off";
/** The signed-in user's own row (dw_profiles). */
export type Profile = {
  id: string; code: string; phone: string; name: string; birth: string | null; region: string; district: string;
  role: Role; admin_title: string | null; balance: number; completed: number; blocked: boolean;
  must_change_pw: boolean; referral_used: boolean; notify_scope: NotifyScope; failed: number;
  lock_until: string | null; created_at: string;
};

export type Acceptance = {
  id: string; job_id: string; worker_id: string; employer_id: string; fee: number;
  worker_done: boolean; employer_done: boolean; status: "active" | "done"; created_at: string; done_at: string | null;
};

export type Tx = { id: number; user_id: string; kind: "fee" | "topup" | "referral" | "admin"; amount: number; note: string; created_at: string };
