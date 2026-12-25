/* Appka ze strony WWW działa też bez zasięgu (sw.js). Stawiamy mały serwer z tym samym
   zestawem plików, co publikacja (razem z dopiskiem wersji), a potem go wyłączamy. */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {ROOT, uruchom, otworz} = require('../helpers/przegladarka');

const TYPY = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json'};
let browser, site, serwer, adres;
const wersja = () => execFileSync(process.execPath, [path.join(ROOT, 'scripts/wersja.js'), site]);

test.before(async () => {
  site = fs.mkdtempSync(path.join(os.tmpdir(), 'harmonia-'));
  // dokładnie to, co kopiuje workflow publikacji
  const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/pages.yml'), 'utf8');
  for(const f of yml.match(/cp -r (.+) _site\//)[1].split(' ')) fs.cpSync(path.join(ROOT, f), path.join(site, f), {recursive: true});
  wersja();
  serwer = http.createServer((q, r) => {
    const f = path.join(site, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/Piano\//, '').replace(/\/$/, '') || 'index.html');
    if(!f.startsWith(site) || !fs.existsSync(f) || fs.statSync(f).isDirectory()){ r.writeHead(404).end(); return; }
    r.writeHead(200, {'content-type': TYPY[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
  });
  await new Promise(ok => serwer.listen(0, '127.0.0.1', ok));
  adres = `http://127.0.0.1:${serwer.address().port}/Piano/`;
  browser = await uruchom();
});
test.after(async () => { await browser?.close(); serwer?.close(); if(site) fs.rmSync(site, {recursive: true, force: true}); });

test('po pierwszej wizycie appka otwiera się bez internetu, a po publikacji bierze nową wersję', async () => {
  const {page, errors, context, close} = await otworz(browser, '#piosenki', {adres});
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);

  await context.setOffline(true);
  await page.goto(adres + '#gamy');
  await page.reload();
  await page.waitForSelector('.group .node');
  await page.click('.tabs a[href="#piosenki"]');
  await page.waitForSelector('.song-list .item');
  assert.deepEqual(errors, []);

  // nowa wersja na serwerze: przy następnym otwarciu z internetem przychodzi od razu, a stare pliki znikają z pamięci
  await context.setOffline(false);
  fs.appendFileSync(path.join(site, 'js/theory.js'), '\nconst NOWA_WERSJA = true;\n');
  wersja();
  await page.reload();
  assert.equal(await page.evaluate(() => typeof NOWA_WERSJA), 'boolean');
  const wersje = () => page.evaluate(async () => [...new Set((await (await caches.open('harmonia-appka')).keys()).map(r => new URL(r.url).searchParams.get('v')).filter(Boolean))]);
  const t0 = Date.now(); let w;
  do{ w = await wersje(); if(w.length === 1) break; await page.waitForTimeout(50); }while(Date.now() - t0 < 5000);
  assert.deepEqual(w, [await page.getAttribute('meta[name="harmonia-wersja"]', 'content')]);
  await context.setOffline(true);
  await page.reload();
  assert.equal(await page.evaluate(() => typeof NOWA_WERSJA), 'boolean', 'nowa wersja też działa bez internetu');
  await close();
});
