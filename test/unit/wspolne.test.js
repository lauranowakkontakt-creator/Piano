/* Drobne wspólne funkcje: odmiana, bezpieczne ustawienia, szukanie, seria dni, transpozycja w setliście, pliki offline. */
const test = require('node:test');
const assert = require('node:assert/strict');
const {load, loadWith, plain} = require('../helpers/load');

test('odmiana po liczbie: 1 akord, 2 akordy, 5 akordów, 12 akordów, 22 akordy', () => {
  const {odmiana} = load('js/theory.js', 'js/audio.js', 'js/ui.js');
  const o = n => odmiana(n, 'akord', 'akordy', 'akordów');
  assert.deepEqual([0, 1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 112, 102].map(o),
    ['akordów', 'akord', 'akordy', 'akordy', 'akordów', 'akordów', 'akordów', 'akordów', 'akordów', 'akordy', 'akordów', 'akordów', 'akordy']);
});
test('ustawienia: zepsuta pamięć daje wartość domyślną, a nie błąd', () => {
  const mem = {a: '{zepsute', b: '"tekst"', c: 'null', d: '[1]', e: '999', f: '{"x":1}'};
  const {prefs} = loadWith({localStorage: {getItem: k => mem[k.slice(9)] ?? null, setItem(){}}}, 'js/theory.js', 'js/audio.js', 'js/ui.js');
  for(const k of ['a', 'b', 'c', 'e', 'f', 'brak']) assert.deepEqual(plain(prefs.lista(k)), [], k);
  for(const k of ['a', 'b', 'c', 'd', 'e', 'brak']) assert.deepEqual(plain(prefs.obiekt(k)), {}, k);
  assert.deepEqual(plain(prefs.lista('d')), [1]);
  assert.deepEqual(plain(prefs.obiekt('f')), {x: 1});
  assert.equal(prefs.liczba('e', 40, 160, 80), 80);
  assert.equal(prefs.liczba('b', 40, 160, 80), 80);
  assert.equal(prefs.jedno('b', ['x', 'y'], 'x'), 'x');
});
test('szukanie piosenki: bez ogonków, po słowach z tekstu, mimo akordów w środku słowa', () => {
  const {pasujePiosenka, SEED_SONGS} = load('js/theory.js', 'js/loop.js', 'js/lyrics.js', 'js/views/piosenki.js');
  const znajdz = q => plain(SEED_SONGS.filter(s => pasujePiosenka(s, q)).map(s => s.id));
  assert.ok(znajdz('SWIETY na zawsze').includes('seed-holy-forever'));
  assert.deepEqual(znajdz('holy tomlin'), ['seed-holy-forever']);     // tytuł i wykonawca naraz
  assert.ok(znajdz('niedoscigniony').includes('seed-no-one'));          // w tekście: Niedoścignio[G]ny
  assert.ok(znajdz('wtule sie').includes('seed-lean-back'));
  assert.equal(znajdz('   ').length, SEED_SONGS.length);
  assert.deepEqual(znajdz('czegoś takiego nie ma'), []);
});
test('seria dni: wczoraj jeszcze trwa, przerwana pokazuje 0', () => {
  const {srsSeria, srsNew, dayKey} = load('js/srs.js');
  const teraz = new Date(2026, 5, 10, 12).getTime(), doba = 864e5;
  const stan = ile => { const s = srsNew(); s.streak = {last: dayKey(teraz - ile * doba), days: 9, best: 9}; return s; };
  assert.equal(srsSeria(stan(0), teraz), 9);
  assert.equal(srsSeria(stan(1), teraz), 9);
  assert.equal(srsSeria(stan(2), teraz), 0);
  assert.equal(srsSeria(srsNew(), teraz), 0);
});
test('piosenka w innej tonacji: pisownia nowej tonacji, oryginał bez zmian', () => {
  const S = load('js/theory.js', 'js/loop.js', 'js/lyrics.js', 'js/views/piosenki.js', 'js/setlista.js');
  const s = {id: 'x', key: 'C', lyrics: '[C]Raz [Am]dwa [Em7]trzy [G/B]cztery', chords: '[Zwrotka] C Am | Em'};
  const e = S.piosenkaPrzeniesiona(s, 4);
  assert.equal(e.key, 'E');
  assert.equal(e.lyrics, '[E]Raz [C#m]dwa [G#m7]trzy [B/D#]cztery');
  assert.equal(e.chords, '[Zwrotka] E C#m | G#m');
  assert.equal(s.key, 'C');
  assert.equal(S.piosenkaPrzeniesiona(s, 0), s);
});
test('tryb bez internetu zna każdy skrypt i styl z index.html — także z dopiskiem wersji', () => {
  const fs = require('node:fs'), path = require('node:path'), {ROOT} = require('../helpers/load');
  const adres = 'https://example.org/Piano/sw.js';
  const {plikiZ} = loadWith({self: {location: {href: adres}, addEventListener(){}}, URL}, 'sw.js');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const pliki = plain(plikiZ(html)).map(u => u.replace('https://example.org/Piano/', ''));
  const skrypty = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  for(const f of [...skrypty, 'css/style.css', 'manifest.webmanifest']) assert.ok(pliki.includes(f), f);
  for(const f of pliki) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  assert.deepEqual(plain(plikiZ('<script src="js/a.js?v=1f"></script>')), ['https://example.org/Piano/js/a.js?v=1f']);
});
