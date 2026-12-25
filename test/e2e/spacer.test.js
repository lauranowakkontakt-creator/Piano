/* Spacer po appce — tak, jak chodzi po niej człowiek: otwiera, klika, pisze, gra, wraca, kasuje.
   Każdy test to jedna historia od początku do końca. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {TELEFON, uruchom, otworz, idz} = require('../helpers/przegladarka');

let browser;
test.before(async () => { browser = await uruchom(); });
test.after(async () => { await browser?.close(); });
const historia = (nazwa, start, opcje, fn) => test(nazwa, async () => {
  const {page, errors, context, close} = await otworz(browser, start, opcje);
  try{ await fn(page, context); assert.deepEqual(errors, [], 'błędy w konsoli'); }
  finally{ await close(); }
});
const akordy = page => page.locator('.lyr-ch[data-c]').allTextContents();
const zapisana = (page, id) => page.evaluate(i => DB.getSong(i), id);
const komunikat = (page, tekst) => page.waitForSelector(`.komunikat.widac:has-text("${tekst}")`);

/* ================= droga przez całą appkę ================= */
historia('pierwszy dzień: menu, każda zakładka, powrót — tylko klikaniem, bez błędów', '', {}, async page => {
  const zakladki = await page.locator('.tabs a').evaluateAll(els => els.map(a => a.getAttribute('href')));
  assert.equal(zakladki.length, 11);
  for(const href of zakladki){
    await page.click(`.tabs a[href="${href}"]`);
    await page.waitForSelector(`.tabs a[href="${href}"][aria-current="page"]`);
    await page.waitForSelector('#view h1');
    assert.doesNotMatch(await page.textContent('#view'), /Coś poszło nie tak|undefined|NaN|\[object/, href);
  }
  await page.goBack();
  await page.waitForSelector('.tabs a[href="#wizualizacja"][aria-current="page"]');
});

historia('własna piosenka: wklejka ze śpiewnika → tempo → tonacja → granie → usunięcie i cofnięcie', '#piosenki', {}, async page => {
  await page.click('text=+ Nowa piosenka');
  await page.fill('input[aria-label="Tytuł"]', 'Pieśń próbna');
  await page.fill('input[aria-label="Wykonawca"]', 'Zespół');
  await page.fill('textarea', 'Zwrotka:\nC        G\nPierwsza linia\nAm     F\nDruga linia');
  await page.click('button:has-text("Ustaw akordy nad słowami")');
  assert.equal(await page.inputValue('textarea'), '[Zwrotka]\n[C]Pierwsza [G]linia\n[Am]Druga l[F]inia');
  assert.deepEqual(await akordy(page), ['C', 'G', 'Am', 'F']);
  assert.equal(await page.locator('button:has-text("Ustaw akordy nad słowami")').isVisible(), false);

  // tempo: wystukane w rytmie co 500 ms to ok. 120
  await page.evaluate(async () => {
    const b = document.querySelector('.bpm-pole button');
    for(let i = 0; i < 5; i++){ b.click(); await new Promise(r => setTimeout(r, 500)); }
  });
  const bpm = +await page.inputValue('.bpm-pole input');
  assert.ok(bpm >= 105 && bpm <= 125, 'wystukane tempo: ' + bpm);

  await page.selectOption('select[aria-label="Tonacja"]', 'E');
  assert.deepEqual(await akordy(page), ['E', 'B', 'C♯m', 'A']);

  // wyjście zaraz po zmianie nie gubi zapisu (opóźnionego o 400 ms)
  await page.fill('input[aria-label="Tytuł"]', 'Pieśń gotowa');
  const id = await page.evaluate(() => location.hash.split('/')[1]);
  await page.click('text=Tryb grania');
  await page.waitForSelector('.sl-scena h1:has-text("Pieśń gotowa")');
  assert.equal((await zapisana(page, id)).title, 'Pieśń gotowa');
  await page.click('.lyr-ch >> nth=0');
  assert.equal(await page.evaluate(() => ctx.state), 'running', 'akord zagrał');
  await page.click('text=✎ Edytuj');

  await page.click('text=Usuń piosenkę');
  assert.match(page.pytania.at(-1), /Pieśń gotowa/, 'przed usunięciem appka pyta');
  await komunikat(page, 'Usunięto');
  assert.equal(await zapisana(page, id), undefined);
  await page.click('.komunikat button:has-text("Cofnij")');
  await page.waitForSelector('.song-list .item:has-text("Pieśń gotowa")');
  await page.reload();
  await page.waitForSelector('.song-list .item:has-text("Pieśń gotowa")');
  assert.equal((await zapisana(page, id)).lyrics.includes('[C#m]'), true);
});

historia('odmowa przy usuwaniu niczego nie kasuje', '#piosenki/seed-blizej', {}, async page => {
  page.odpowiedz = false;
  await page.click('text=Usuń piosenkę');
  assert.equal(page.pytania.length, 1);
  assert.equal((await zapisana(page, 'seed-blizej')).id, 'seed-blizej');
  assert.equal(await page.inputValue('input[aria-label="Tytuł"]'), 'Bliżej (Closer)');
});

historia('szukanie piosenki po słowach bez ogonków; brak wyników mówi, czego nie ma', '#piosenki', {}, async page => {
  await page.fill('.song-szukaj', 'niedoscigniony');
  assert.deepEqual(await page.locator('.song-list .item').evaluateAll(e => e.map(x => x.firstChild.textContent)), ['Kto jest jak Ty (No One)']);
  await page.fill('.song-szukaj', 'xyz');
  assert.match(await page.textContent('.song-list'), /Nie ma piosenki, w której jest „xyz”/);
  await page.fill('.song-szukaj', '');
  assert.equal(await page.locator('.song-list .item').count(), 15);
});

historia('kopia zapasowa: zapis do pliku, nowy telefon, wczytanie — piosenki, setlisty i postępy wracają', '#setlista',
  {pamiec: {'teoria.done': '{"klawiatura":true}'}}, async (page, context) => {
    await page.selectOption('select[aria-label="Piosenka do dodania"]', 'seed-blizej');
    await page.click('text=+ Dodaj do setlisty');
    await page.fill('.sl-nazwa', 'Niedziela');
    await idz(page, '#piosenki/seed-surrender');
    await page.fill('input[aria-label="Tytuł"]', 'Moja wersja');
    const [plik] = await Promise.all([page.waitForEvent('download'), page.click('.songs-layout >> text=Kopia zapasowa')]);
    const tresc = fs.readFileSync(await plik.path());

    const nowy = await otworz(browser, '#piosenki', {});
    const wczytaj = p => p.setInputFiles('input[type=file]', {name: 'k.json', mimeType: 'application/json', buffer: tresc});
    // „Anuluj" zostawia swoje wersje piosenek, a reszta i tak się dokłada
    nowy.page.odpowiedz = false;
    await wczytaj(nowy.page);
    await komunikat(nowy.page, 'Wczytano kopię');
    assert.match(nowy.page.pytania[0], /1 piosenka z kopii różni się[\s\S]*Moja wersja/);
    assert.equal((await zapisana(nowy.page, 'seed-surrender')).title, 'Ulegam (I Surrender)');
    nowy.page.odpowiedz = true;
    await wczytaj(nowy.page);
    await nowy.page.waitForSelector('.song-list .item:has-text("Moja wersja")');
    await idz(nowy.page, '#setlista');
    assert.equal(await nowy.page.locator('.sl-item:has-text("Bliżej")').count(), 1);
    await idz(nowy.page, '#teoria');
    assert.equal(await nowy.page.locator('.lesson-nav .ck').count(), 1);

    // cudzy plik: komunikat zamiast błędu, nic się nie zmienia
    await idz(nowy.page, '#piosenki');
    await nowy.page.setInputFiles('input[type=file]', {name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('to nie json')});
    await komunikat(nowy.page, 'To nie wygląda na plik kopii');
    assert.deepEqual(nowy.errors, []);
    await nowy.close();
  });

historia('setlista: układanie, tonacja z dobrą pisownią, granie strzałkami, usunięcie z „Cofnij”, wydruk całości', '#setlista', {}, async page => {
  for(const id of ['seed-nothing-else', 'seed-surrender']){
    await page.selectOption('select[aria-label="Piosenka do dodania"]', id);
    await page.click('text=+ Dodaj do setlisty');
  }
  await page.selectOption('select[aria-label^="Tonacja: Nic innego"]', 'E');
  await page.click('.sl-item >> nth=1 >> button[aria-label="Wyżej"]');
  assert.match(await page.textContent('.sl-item >> nth=0'), /Ulegam/);
  assert.equal(await page.evaluate(() => document.activeElement.closest('.sl-item')?.textContent.includes('Ulegam')), true, 'fokus idzie za piosenką');

  await page.click('.sl-item >> nth=0 >> button[aria-label="Usuń z setlisty"]');
  assert.equal(await page.locator('.sl-item').count(), 1);
  await page.click('.komunikat button:has-text("Cofnij")');
  await page.waitForFunction(() => document.querySelectorAll('.sl-item').length === 2);
  assert.match(await page.textContent('.sl-item >> nth=0'), /Ulegam/, 'wróciła na swoje miejsce');

  await page.click('text=▶ Graj setlistę');
  await page.waitForSelector('.sl-scena h1:has-text("Ulegam")');
  await page.keyboard.press('ArrowRight');
  await page.waitForSelector('.sl-scena h1:has-text("Nic innego")');
  const a = await akordy(page);
  assert.ok(a.includes('C♯m7'), 'C → E: Am7 to C♯m7, nie D♭m7: ' + [...new Set(a)].join(' '));
  assert.ok(!a.some(x => x.includes('♭')), 'w E-dur nie ma bemoli');

  await page.click('text=Koniec ✓');
  await page.click('text=Drukuj całość');
  await page.waitForSelector('.sheet >> nth=1');
  assert.deepEqual(await page.locator('.sheet h2').allTextContents(), ['Ulegam (I Surrender)', 'Nic innego (Nothing Else)']);
  assert.match(await page.textContent('.sheet >> nth=1'), /E-dur[\s\S]*C♯m7/);
});

historia('tryb grania: litery, samo przewijanie na spację i ekran, który nie gaśnie', '#gamy', {}, async page => {
  await page.evaluate(() => {
    window.blokady = {wziete: 0, oddane: 0};
    Object.defineProperty(navigator, 'wakeLock', {value: {request: async () => { blokady.wziete++; return {release: async () => { blokady.oddane++; }}; }}});
  });
  await idz(page, '#piosenki/seed-no-one/graj');
  await page.waitForFunction(() => blokady.wziete === 1);
  const rozmiar = () => page.locator('.lyr').evaluate(e => parseFloat(getComputedStyle(e).fontSize));
  const przed = await rozmiar();
  await page.click('button[aria-label="A+ większe litery"]');
  assert.ok(await rozmiar() > przed);

  for(let i = 0; i < 7; i++) await page.click('button[aria-label="Przewijaj szybciej"]');
  assert.equal(await page.isDisabled('button[aria-label="Przewijaj szybciej"]'), true, 'szybciej się nie da');
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.scrollY > 40);
  await page.keyboard.press('Space');
  const y = await page.evaluate(() => window.scrollY);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.scrollY), y, 'spacja zatrzymuje');

  await idz(page, '#gamy');
  assert.equal(await page.evaluate(() => blokady.oddane), 1, 'po wyjściu ekran znowu może gasnąć');
  await idz(page, '#piosenki/seed-no-one/graj');
  assert.ok(await rozmiar() > przed, 'wielkość liter zapamiętana');
});

/* ================= telefon ================= */
historia('telefon: lista → piosenka → „wstecz” wraca do listy', '#piosenki', TELEFON, async page => {
  const widac = s => page.locator(s).first().isVisible();
  await page.waitForSelector('.song-list .item');
  assert.equal(await widac('input[aria-label="Tytuł"]'), false, 'najpierw sama lista');
  await page.tap('.song-list .item:has-text("Święty na zawsze")');
  await page.waitForSelector('input[aria-label="Tytuł"]');
  assert.equal(await page.inputValue('input[aria-label="Tytuł"]'), 'Święty na zawsze (Holy Forever)');
  assert.equal(await widac('.song-list'), false, 'lista nie zasłania piosenki');
  await page.goBack();
  await page.waitForSelector('.song-list .item');
  assert.equal(await widac('input[aria-label="Tytuł"]'), false);

  // z odnośnika od razu widać piosenkę, a nie listę 15 innych nad nią
  await idz(page, '#piosenki/seed-blizej');
  const y = await page.locator('input[aria-label="Tytuł"]').evaluate(e => e.getBoundingClientRect().top + scrollY);
  assert.ok(y < 700, 'tytuł na pierwszym ekranie: ' + y);
  await page.tap('text=← Lista piosenek');
  await page.waitForSelector('.song-list .item');
});

/* ================= klawiatura, dźwięk, zmiana zakładek ================= */
historia('po wyjściu z zakładki jej skróty i dźwięki milkną', '#petla', {}, async page => {
  await page.click('text=▶ Graj w kółko');
  await idz(page, '#gamy');
  assert.equal(await page.evaluate(() => isPlaying()), false);
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => brzmiace.size), 0, 'nic już nie brzmi');
  await page.keyboard.press('Space');
  assert.equal(await page.evaluate(() => isPlaying()), false, 'spacja nie włącza pętli z innej zakładki');
  await idz(page, '#klawisze'); await idz(page, '#gamy');
  const przejety = await page.evaluate(() => { const e = new KeyboardEvent('keydown', {key: 'z', code: 'KeyZ', bubbles: true, cancelable: true}); document.body.dispatchEvent(e); return e.defaultPrevented; });
  assert.equal(przejety, false, 'litery nie grają poza Klawiszami');
  assert.equal(await page.evaluate(() => midiPiano().sluchacze.size), 0);
});

historia('szybka zmiana zakładek: wolna baza nie dokleja piosenek do innej zakładki', '#gamy', {}, async page => {
  await page.evaluate(() => { const a = DB.allSongs; DB.allSongs = () => new Promise(r => setTimeout(r, 300)).then(a); location.hash = '#piosenki'; });
  await page.waitForTimeout(80);
  await idz(page, '#teoria');
  await page.waitForTimeout(500);
  assert.equal(await page.locator('.song-list').count(), 0);
  assert.equal(await page.locator('#view h1').count(), 1);
});

historia('Klawisze: skróty przeglądarki działają, a Shift w trakcie nie zostawia zawieszonego dźwięku', '#klawisze', {}, async page => {
  const ile = () => page.locator('.kl-nuta').count();
  await page.keyboard.press('Control+c');
  assert.equal(await ile(), 0, 'Ctrl+C to kopiowanie, nie dźwięk');
  await page.keyboard.down('z'); await page.keyboard.down('Shift'); await page.keyboard.up('Shift'); await page.keyboard.up('z');
  assert.equal(await ile(), 0, 'nic nie wisi');
  await page.keyboard.down('Shift');
  for(const k of ['z', 'c', 'b']){ await page.keyboard.down(k); await page.keyboard.up(k); }
  assert.equal(await ile(), 3, 'Shift trzyma jak pedał');
  await page.keyboard.up('Shift');
  await page.keyboard.down('x');
  assert.equal(await ile(), 1, 'następny dźwięk zaczyna od nowa');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.equal(await ile(), 0, 'przejście do innego okna puszcza klawisze');
});

historia('trener nut: Enter po dobrej odpowiedzi nie dolicza błędu', '#nuty/trener', {}, async page => {
  for(let i = 0; i < 12; i++){
    await page.click('.answers button:not(.wrong) >> nth=0');
    if(await page.locator('.answers button.good').count()) break;
  }
  const wynik = () => page.textContent('.stats');
  const przed = await wynik();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.answers button.good').count(), 0, 'jest następna nuta');
  assert.equal(await wynik(), przed);
});

historia('Głos: ćwiczenie da się zatrzymać tym samym przyciskiem', '#glos/rozgrzewka', {}, async page => {
  await page.click('text=▶ ćwicz ze mną');
  await page.waitForSelector('button:has-text("■ stop")');
  await page.waitForSelector('.hint:has-text("krok 1/")');
  await page.click('button:has-text("■ stop")');
  await page.waitForSelector('button:has-text("▶ ćwicz ze mną")');
  assert.equal(await page.evaluate(() => Ladder.running || brzmiace.size > 0 && Ladder.glosy.length > 0), false);
});

historia('Pętla: wczytanie gotowej pętli da się cofnąć', '#petla', {pamiec: {'petla.seq': '["Em","Bm"]'}}, async page => {
  const seq = () => page.evaluate(() => prefs.get('petla.seq'));
  await page.click('.preset >> nth=0');
  assert.notDeepEqual(await seq(), ['Em', 'Bm']);
  await page.click('.komunikat button:has-text("Cofnij")');
  assert.deepEqual(await seq(), ['Em', 'Bm']);
});

/* ================= dziwne sytuacje ================= */
historia('tempo: „1” w trakcie pisania się nie zapisuje, a „999” poprawia się na 300', '#piosenki/seed-blizej', {}, async page => {
  await page.fill('.bpm-pole input', '1');
  await page.waitForTimeout(500);
  assert.equal((await zapisana(page, 'seed-blizej')).bpm, 70);
  await page.fill('.bpm-pole input', '999');
  await page.locator('.bpm-pole input').blur();
  assert.equal(await page.inputValue('.bpm-pole input'), '300');
});

const SMIECI = ['"tekst"', '5', 'null', '[]', '{"a":[1]}', '{zepsute'];
for(const smiec of SMIECI) test('zepsuta pamięć ustawień (' + smiec + ') nie wywraca żadnej zakładki', async () => {
  const klucze = ['gamy.key', 'nuty.trainer', 'nuty.stats', 'nuty.done', 'nuty.last', 'teoria.done', 'teoria.last', 'klawisze.key', 'klawisze.scale',
    'klawisze.hand', 'klawisze.oct', 'petla.seq', 'petla.bpm', 'petla.beats', 'petla.style', 'petla.cat', 'przejscia.seq', 'przejscia.start', 'przejscia.mode',
    'viz.key', 'viz.mode', 'glos.last', 'glos.voice', 'glos.bpm', 'glos.steps', 'trening.srs', 'trening.opts', 'setlisty', 'setlista.last', 'druk.keys',
    'songs.seedIds', 'songs.seedLyrics', 'songs.seedFixes', 'songs.seedRemoved', 'scena.litery', 'scena.tempo', 'motyw'];
  const {page, errors, close} = await otworz(browser, '#gamy', {pamiec: Object.fromEntries(klucze.map(k => [k, smiec]))});
  for(const z of [...await page.evaluate(() => Object.keys(ROUTES)), 'nuty/trener', 'glos/emocje', 'piosenki/seed-blizej/graj']){
    await idz(page, '#' + z);
    assert.doesNotMatch(await page.textContent('#view'), /Coś poszło nie tak|undefined|NaN/, z);
  }
  assert.deepEqual(errors, []);
  await close();
});

historia('złośliwy tekst w piosence zostaje tekstem — wszędzie, gdzie się pokazuje', '#piosenki', {}, async page => {
  const zle = '<img src=x onerror="window.zle=1">';
  await page.evaluate(async t => {
    await DB.putSong({id: 'zle/1 %', title: t, artist: t, key: 'C', bpm: 90, beats: 4, chords: '', lyrics: '[C]' + t + '\n[' + t + ']', notes: t});
    prefs.set('setlisty', [{id: 's', name: t, items: [{songId: 'zle/1 %', shift: 0, przejscie: ''}]}]);
  }, zle);
  const id = encodeURIComponent('zle/1 %');
  for(const h of ['#piosenki', '#piosenki/' + id, '#piosenki/' + id + '/graj', '#setlista/s', '#setlista/s/graj/0', '#druk/song/' + id, '#druk/setlista/s']){
    await idz(page, h);
    await page.waitForTimeout(50);
    assert.equal(await page.locator('#view img').count(), 0, h);
    if(h !== '#piosenki') assert.match(await page.locator('#view').evaluate(e => e.textContent + [...e.querySelectorAll('input')].map(i => i.value)), /<img/, h + ': piosenka się otwiera mimo dziwnego id');
  }
  assert.equal(await page.evaluate(() => window.zle), undefined);
});
