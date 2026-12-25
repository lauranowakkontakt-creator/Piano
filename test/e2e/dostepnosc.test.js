/* Dostępność: automatyczny audyt axe-core (WCAG 2.2 A i AA) każdej zakładki we wszystkich motywach
   plus to, czego automat nie zobaczy: obsługa samą klawiaturą. */
const test = require('node:test');
const assert = require('node:assert/strict');
const {TELEFON, uruchom, otworz, idz} = require('../helpers/przegladarka');

let browser;
test.before(async () => { browser = await uruchom(); });
test.after(async () => { await browser?.close(); });

const STRONY = ['teoria', 'gamy', 'nuty', 'nuty/trener', 'trening', 'klawisze', 'piosenki/seed-blizej', 'piosenki/seed-blizej/graj',
  'setlista/s', 'setlista/s/graj/0', 'petla', 'wizualizacja', 'przejscia', 'glos', 'glos/emisja', 'glos/emocje', 'glos/piosenki', 'druk', 'zrodla'];
const SETLISTA = JSON.stringify([{id: 's', name: 'Próba', items: ['seed-blizej', 'seed-surrender'].map(songId => ({songId, shift: 0, przejscie: ''}))}]);

for(const motyw of ['kosc', 'noc', 'szalwia']) for(const [ekran, opcje] of [['komputer', {}], ['telefon', TELEFON]])
  test(`axe: motyw ${motyw}, ${ekran}`, async () => {
    const {page, close} = await otworz(browser, '#gamy', {...opcje, pamiec: {motyw: JSON.stringify(motyw), setlisty: SETLISTA}});
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), motyw);
    await page.addScriptTag({path: require.resolve('axe-core')});
    const bledy = [];
    for(const s of STRONY){
      await idz(page, '#' + s);
      await page.waitForTimeout(60);
      const r = await page.evaluate(() => axe.run(document, {runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'], resultTypes: ['violations']}));
      for(const v of r.violations) bledy.push(`#${s} ${v.id} (${v.nodes.length}): ${v.nodes[0].target} — ${v.nodes[0].any[0]?.message || v.help}`);
    }
    assert.deepEqual(bledy, []);
    await close();
  });

test('samą klawiaturą: „Przejdź do treści”, zmiana zakładki przenosi fokus, Escape zamyka menu', async () => {
  const {page, errors, close} = await otworz(browser, '#gamy');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'pomin');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'view');
  assert.equal(await page.evaluate(() => location.hash), '#gamy', 'adres (czyli zakładka) bez zmian');
  await page.focus('.tabs a[href="#teoria"]');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement.id === 'view');
  await page.click('.navbtn');
  await page.keyboard.press('Escape');
  assert.equal(await page.getAttribute('.navbtn', 'aria-expanded'), 'false');
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains('navbtn')), true);
  assert.deepEqual(errors, []);
  await close();
});
