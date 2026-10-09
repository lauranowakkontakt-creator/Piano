/* ============================================================
   Appka żyje głównie na telefonie, przy pianinie — te testy pilnują,
   żeby się tam nie zepsuła. Chromium udaje iPhone'a (390×844, dotyk).
   Sprawdzamy rzeczy, które realnie bolą w ręce, a na dużym ekranie
   są niewidoczne: zoom Safari przy kliknięciu w pole, cele za małe
   na opuszkę, zawartość uciętą poza ekran i strona jadąca w bok.
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const fs = require('node:fs');
const {chromium} = require('playwright');
const {ROOT} = require('../helpers/load');

const APP = pathToFileURL(path.join(ROOT, 'index.html')).href;
const TELEFON = {viewport: {width: 390, height: 844}, deviceScaleFactor: 2, isMobile: true, hasTouch: true};

function launchOpts(){
  const pre = process.env.PLAYWRIGHT_BROWSERS_PATH && path.join(process.env.PLAYWRIGHT_BROWSERS_PATH, 'chromium');
  return pre && fs.existsSync(pre) ? {executablePath: fs.realpathSync(pre)} : {};
}

let browser;
test.before(async () => { browser = await chromium.launch(launchOpts()); });
test.after(async () => { await browser?.close(); });

async function open(hash = ''){
  const context = await browser.newContext(TELEFON);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if(m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  // 'load' czekałoby też na kroje z internetu, których w testach nie ma — appka działa bez nich
  await page.goto(APP + hash, {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => document.getElementById('view')?.children.length > 0);
  return {page, errors, close: () => context.close()};
}
const go = async (page, hash) => {
  await page.evaluate(h => { location.hash = h; }, hash);
  await page.waitForFunction(() => document.getElementById('view').children.length > 0);
  await page.waitForTimeout(250);
};
// wszystkie zakładki plus kilka podstron, na których najczęściej siedzi Laura
const STRONY = ['teoria', 'gamy', 'nuty', 'trening', 'klawisze', 'piosenki', 'setlista', 'wizualizacja',
  'petla', 'przejscia', 'glos', 'druk', 'zrodla', 'piosenki/seed-blizej', 'teoria/stopnie', 'druk/song/seed-blizej'];

test('żadna zakładka nie jedzie w bok — na telefonie to znaczy, że coś wystaje poza ekran', async () => {
  const {page, errors, close} = await open('#piosenki');
  for(const s of STRONY){
    await go(page, '#' + s);
    const w = await page.evaluate(() => ({de: document.documentElement.scrollWidth, ekran: document.documentElement.clientWidth}));
    assert.ok(w.de <= w.ekran + 1, `#${s}: strona szeroka na ${w.de} px przy ekranie ${w.ekran} px`);
  }
  assert.deepEqual(errors, []);
  await close();
});

test('pola tekstowe mają 16 px — przy mniejszym Safari zoomuje stronę przy kliknięciu', async () => {
  const {page, errors, close} = await open('#piosenki/seed-blizej');
  await page.waitForSelector('.lyr-line');
  for(const s of STRONY){
    await go(page, '#' + s);
    const male = await page.evaluate(() => [...document.querySelectorAll('input,select,textarea')]
      .filter(el => el.type !== 'checkbox' && el.type !== 'radio' && el.type !== 'range' && el.offsetParent !== null)
      .filter(el => parseFloat(getComputedStyle(el).fontSize) < 16)
      .map(el => el.tagName.toLowerCase() + ' ' + getComputedStyle(el).fontSize));
    assert.deepEqual(male, [], `#${s}: pola, przez które Safari zoomuje stronę`);
  }
  assert.deepEqual(errors, []);
  await close();
});

test('to, co się klika, da się trafić palcem (44 px; w prozie i w tabelce łagodniej)', async () => {
  const {page, errors, close} = await open('#piosenki');
  // Odnośnik w środku zdania jest wysoki na linijkę tekstu i nic na to nie poradzimy
  // bez rozpychania akapitu — takie pomijamy. Reszcie drobiazgów (✕ przy akordzie,
  // „posłuchaj", kratki wyboru, akordy w tabelce) wystarczy 24 px, bo stoją gęsto w treści.
  const W_TEKSCIE = '.listen, .rm, .baza-link, input[type=checkbox], input[type=radio], .dbc, .neigh .shared button, .nx .chord-chip';
  for(const s of STRONY){
    await go(page, '#' + s);
    const male = await page.evaluate(wTekscie => {
      const opis = el => `${el.tagName.toLowerCase()}.${(el.className || '').toString().split(' ')[0]} "${(el.textContent || '').trim().slice(0, 14)}"`;
      return [...document.querySelectorAll('#view button, #view a, #view select, #view input, #view label.btn')]
        .filter(el => el.getBoundingClientRect().width > 0)
        .filter(el => !(el.tagName === 'A' && getComputedStyle(el).display === 'inline'))
        .map(el => ({el, r: el.getBoundingClientRect(), prog: el.matches(wTekscie) ? 24 : 44}))
        .filter(({r, prog}) => r.height < prog)
        .map(({el, r, prog}) => `${opis(el)} ${Math.round(r.width)}×${Math.round(r.height)} (min ${prog})`);
    }, W_TEKSCIE);
    assert.deepEqual(male, [], `#${s}: cele za małe na palec`);
  }
  assert.deepEqual(errors, []);
  await close();
});

test('Klawisze: pasek tonacji się przewija zamiast urywać, a pianino ma szerokie klawisze', async () => {
  const {page, errors, close} = await open('#klawisze');
  await page.waitForSelector('.kl-kbd .kbd');
  // dawniej .seg miał overflow:hidden — E♭, B♭ i F po prostu znikały i nie dało się ich wybrać
  const seg = await page.evaluate(() => {
    const el = document.querySelector('.seg');
    return {ovf: getComputedStyle(el).overflowX, scroll: el.scrollWidth, widok: el.clientWidth,
      tonacje: [...el.querySelectorAll('button')].map(b => b.textContent.trim())};
  });
  assert.equal(seg.ovf, 'auto', 'pasek tonacji musi się przewijać, nie ucinać');
  assert.ok(seg.scroll > seg.widok, 'na 390 px pasek faktycznie nie mieści się w całości');
  for(const t of ['E♭', 'B♭', 'F']) assert.ok(seg.tonacje.includes(t), `brakuje tonacji ${t}`);
  // każda tonacja da się kliknąć po przewinięciu
  const ostatnia = page.locator('.seg button').last();
  await ostatnia.scrollIntoViewIfNeeded();
  await ostatnia.click();
  assert.equal(await ostatnia.getAttribute('aria-pressed'), 'true');

  // biały klawisz szerszy niż opuszka palca (myszka trafi w 30 px, palec nie)
  const klawisz = await page.evaluate(() => {
    const w = [...document.querySelectorAll('.kl-kbd .kbd .w')];
    const b = w[0].getBoundingClientRect();
    return {ile: w.length, szer: b.width, wys: b.height};
  });
  assert.ok(klawisz.szer >= 40, `biały klawisz ma tylko ${Math.round(klawisz.szer)} px szerokości`);
  // skoro klawiatura nie mieści się na ekranie, musi być widać, że jedzie dalej
  assert.ok(await page.locator('.kl-kbd.przewijalne').count() === 1, 'brak znaku, że klawiaturę da się przewinąć');
  assert.deepEqual(errors, []);
  await close();
});

test('Klawisze: pod palcem appka nie opowiada o myszce ani o klawiaturze komputera', async () => {
  const {page, errors, close} = await open('#klawisze');
  await page.waitForSelector('.kl-kbd');
  const tekst = await page.textContent('#view');
  assert.match(tekst, /Dotykaj klawiszy palcem/);
  assert.ok(!/dolny rząd/.test(tekst), 'wskazówka o klawiaturze komputera nie ma sensu na telefonie');
  assert.ok(!/Klawiatura komputera:/.test(tekst));
  assert.deepEqual(errors, []);
  await close();
});

test('znak „przewiń mnie" pojawia się tylko tam, gdzie jest co przewijać, i znika na końcu', async () => {
  const {page, errors, close} = await open('#petla');
  await page.waitForSelector('.chorddb');
  const db = page.locator('.chorddb');
  assert.equal(await page.locator('.chorddb.przewijalne').count(), 1, 'tabela akordów nie mieści się — ma to pokazać');
  assert.equal(await page.locator('.chorddb.na-koncu').count(), 0, 'na starcie jesteśmy na początku');
  await db.evaluate(el => { el.scrollLeft = el.scrollWidth; });
  await page.waitForTimeout(120);
  assert.equal(await page.locator('.chorddb.na-koncu').count(), 1, 'na końcu znak znika');
  assert.deepEqual(errors, []);
  await close();
});
