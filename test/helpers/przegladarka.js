/* Wspólne dla testów w przeglądarce: uruchomienie Chromium i otwarcie appki z pliku. */
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const {ROOT} = require('./load');

const APP = pathToFileURL(path.join(ROOT, 'index.html')).href;
const TELEFON = {viewport: {width: 390, height: 844}, deviceScaleFactor: 2, isMobile: true, hasTouch: true};

function uruchom(){
  // w środowiskach z gotowym Chromium (np. /opt/pw-browsers) nie ściągamy przeglądarki
  const pre = process.env.PLAYWRIGHT_BROWSERS_PATH && path.join(process.env.PLAYWRIGHT_BROWSERS_PATH, 'chromium');
  return chromium.launch(pre && fs.existsSync(pre) ? {executablePath: fs.realpathSync(pre)} : {});
}
/* Nowa, czysta przeglądarka. opcje: ustawienia kontekstu (np. TELEFON), pamiec: startowe ustawienia
   appki, adres. page.pytania zbiera treść okienek confirm(), a page.odpowiedz mówi, co klikamy. */
async function otworz(browser, hash = '', {pamiec = {}, adres = APP, ...opcje} = {}){
  const context = await browser.newContext(opcje);
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.pytania = []; page.odpowiedz = true;
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if(m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('dialog', d => { page.pytania.push(d.message()); return page.odpowiedz ? d.accept() : d.dismiss(); });
  await context.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  if(Object.keys(pamiec).length) await page.addInitScript(p => {
    if(sessionStorage.gotowe) return;       // tylko raz, żeby przeładowanie nie cofało zmian
    sessionStorage.gotowe = '1';
    for(const [k, v] of Object.entries(p)) localStorage.setItem('harmonia.' + k, v);
  }, pamiec);
  await page.goto(adres + hash, {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => document.querySelector('#view > div')?.children.length > 0);
  return {page, errors, context, close: () => context.close()};
}
/* Zmiana zakładki przez adres; czeka, aż widok się narysuje. */
async function idz(page, hash){
  await page.evaluate(x => {
    document.querySelector('#view > div')?.setAttribute('data-stary', '');
    if(location.hash === x) route(); else location.hash = x;
  }, hash);
  await page.waitForFunction(() => { const r = document.querySelector('#view > div'); return r && !r.hasAttribute('data-stary') && r.children.length > 0; });
}
module.exports = {APP, ROOT, TELEFON, uruchom, otworz, idz};
