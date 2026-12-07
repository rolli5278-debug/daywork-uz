// Generates Play Store phone screenshots (1080x1920) from the built web app, with a mocked server.
// Usage: (cd daywork-uz && npx vite preview --port 4173 &) ; NODE_PATH=<playwright> node store/tools/make-screenshots.js
const { chromium } = require('playwright');
const path = require('path');
const BASE = 'http://127.0.0.1:4173', OUT = path.join(__dirname, '..', 'screenshots');
const h = 3600e3, day = (n) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10);
const jobs = [
  ['Yuk tashuvchi', 'Mebel ko‘chirishga 3 kishi', 150000, 'Chilonzor', 3, 1, 'Dilshod A.', 1],
  ['Bo‘yoqchi', '2 xonali kvartira devorlarini bo‘yash', 400000, 'Yunusobod', 1, 0, 'Malika R.', 3],
  ['Tozalash', 'Ta’mirdan keyin uy tozalash', 200000, 'Chilonzor', 2, 0, 'Sardor K.', 5],
  ['Santexnik', 'Hammomda quvur almashtirish', 350000, 'Mirzo Ulug‘bek', 1, 0, 'Aziza T.', 8],
  ['Qurilish ishchisi', 'Beton quyishga yordamchi', 220000, 'Sergeli', 4, 2, 'Jasur M.', 26],
].map(([type, title, pay, district, slots, taken, employer, ago], i) => ({ id: 'demo' + i, type, title, description: 'Ish haqida qisqa tavsif. Asbob-uskunalar bor, tushlik beriladi.', pay, date: day(1 + (i % 3)), region: 'Toshkent shahri', district, slots, taken, employer, createdAt: Date.now() - ago * h, employerId: 'demoE' + i, location: { lat: 41.3, lng: 69.25 } }));
(async () => {
  const b = await chromium.launch();
  const mk = async (loggedIn) => {
    const ctx = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await ctx.route('**/functions/v1/**', (r) => {
      const hdr = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: hdr });
      const a = (r.request().postDataJSON() || {}).action;
      const body = a === 'feed' ? { ok: true, jobs } : a === 'mine' ? { ok: true, posted: [], taken: [] } : { ok: true };
      return r.fulfill({ status: 200, headers: hdr, body: JSON.stringify(body) });
    });
    const p = await ctx.newPage();
    await p.goto(BASE + '/?ui=mobile'); await p.waitForTimeout(1200);
    if (loggedIn) await p.evaluate(() => {
      const pw = { alg: 'PBKDF2-SHA256', iter: 1, salt: 'x', hash: 'x' };
      localStorage.setItem('mk_users', JSON.stringify([{ id: 'MKDEMO1', phone: '+998901234567', name: 'Vali Karimov', role: 'user', pw, failed: 0, lockUntil: 0, createdAt: Date.now(), completed: 3, balance: 48000, region: 'Toshkent shahri', district: 'Chilonzor', location: { lat: 41.28, lng: 69.2 } }]));
      localStorage.setItem('mk_session', JSON.stringify('MKDEMO1'));
    });
    return p;
  };
  const shot = async (p, url, name, act) => { await p.goto(BASE + url); await p.waitForTimeout(1800); if (act) await act(p); await p.screenshot({ path: path.join(OUT, name + '.png') }); };
  const out = await mk(false);
  await shot(out, '/', '1-bosh');
  const p = await mk(true);
  await shot(p, '/', '2-bosh-kirgan');
  await shot(p, '/zayavkalar', '3-zayavkalar');
  await shot(p, '/zayavkalar', '4-zayavka-tafsiloti', async (pg) => { await pg.getByText('Mebel ko‘chirishga 3 kishi').first().click(); await pg.waitForTimeout(700); });
  await shot(p, '/balans', '5-balans');
  await shot(p, '/profil', '6-profil');
  await b.close();
})();
