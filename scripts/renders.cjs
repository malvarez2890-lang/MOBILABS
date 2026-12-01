/**
 * Genera la imagen 3D de cada mueble que se ve en el inicio (src/assets/furniture/<mueble>.webp).
 * Usa el visor de la propia app: abre cada mueble con sus medidas básicas y toma la foto isométrica.
 *
 * Uso (con la app construida y servida; necesita Playwright instalado):
 *   npm run build && npx vite preview --port 4195 &
 *   node scripts/renders.cjs [id ...]        (sin ids: todos)
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const URL = process.env.MOBILABS_URL || 'http://localhost:4195/';
const OUT = path.join(__dirname, '..', 'src', 'assets', 'furniture');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const only = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--no-sandbox'] });
  const pg = await b.newPage({ viewport: { width: 1300, height: 820 } });
  await pg.addInitScript(() => { try { localStorage.setItem('mobilabs-tour', '1'); } catch { /* sin almacenamiento */ } });
  await pg.goto(URL);
  await pg.waitForSelector('#bootgo.ready', { timeout: 30000 });
  await pg.click('#bootguest');
  await pg.waitForSelector('.fcard', { timeout: 15000 });
  const ids = await pg.$$eval('.fcard', (els) => els.map((e) => e.dataset.type));
  let n = 0;
  for (const id of ids) {
    if (only.length && !only.includes(id)) continue;
    if (n) { await pg.click('.brand'); await pg.waitForSelector('.fcard', { timeout: 10000 }); }
    await pg.click(`.fcard[data-type="${id}"]`);
    await pg.click('.hm-def');
    await pg.waitForTimeout(1800);
    const data = await pg.evaluate(async () => {
      const png = window.__mobilabsSnapshot(560, 420, {});
      if (!png) return null;
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = png; });
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      return c.toDataURL('image/webp', 0.86);
    });
    if (!data) { console.log('✘', id, 'sin imagen'); continue; }
    const buf = Buffer.from(data.split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT, `${id}.webp`), buf);
    console.log('✔', id.padEnd(14), Math.round(buf.length / 1024) + ' KB');
    n++;
  }
  await b.close();
})();
