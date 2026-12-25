/* Wklejka ze śpiewnika: akordy w linii nad słowami → [C] w tekście. */
const test = require('node:test');
const assert = require('node:assert/strict');
const {load} = require('../helpers/load');
const L = load('js/theory.js', 'js/loop.js', 'js/lyrics.js', 'js/views/piosenki.js');
const na = (...linie) => L.akordyDoNawiasow(linie.join('\n'));

test('akord staje dokładnie nad tą literą, nad którą był', () => {
  assert.equal(na('C       G', 'Tu jest tekst'), '[C]Tu jest [G]tekst');
  assert.equal(na('   Am', 'Raz dwa'), 'Raz[Am] dwa');
});
test('akord dalej niż koniec słów zostaje na końcu linii', () => {
  assert.equal(na('C         G', 'Amen'), '[C]Amen      [G]');
});
test('linia samych akordów bez słów pod spodem zostaje osobną linią', () => {
  assert.equal(na('C G Am F', '', 'Słowa'), '[C] [G] [Am] [F]\n\nSłowa');
  assert.equal(na('C G', 'Am F'), '[C] [G]\n[Am] [F]');
  assert.equal(na('| C | G |  x2'), '[C] [G]');
});
test('polski zapis: małe litery to moll, H to B, a B obok H to B♭', () => {
  assert.equal(na('a d', 'Oj da'), '[Am]Oj[Dm] da');
  assert.equal(na('H B', 'Oj da'), '[B]Oj[Bb] da');
  assert.equal(na('fis E7', 'Oj, dana'), '[F#m]Oj, [E7]dana');
  assert.equal(na('Es F', 'Oj dana'), '[Eb]Oj [F]dana');
});
test('nagłówki części trafiają w nawiasy', () => {
  assert.equal(na('Refren:', 'C', 'La'), '[Refren]\n[C]La');
  assert.equal(na('Zwrotka 2', 'La'), '[Zwrotka 2]\nLa');
});
test('zwykły tekst i tekst już w nawiasach zostają nietknięte', () => {
  const gotowe = '[Zwrotka]\n[C]Tu wpisz [G7]tekst\nA to jest dom\n\nI cisza';
  assert.equal(L.maAkordyNadTekstem(gotowe), false);
  assert.equal(L.akordyDoNawiasow(gotowe), gotowe);
  for(const t of ['Ale to nie akord', 'A teraz my', 'Do Ciebie idę', 'O', '']) assert.equal(L.maAkordyNadTekstem(t), false, t);
});
test('przerobiony tekst czyta się tak samo jak wpisany ręcznie i drugi raz się nie zmienia', () => {
  const raz = na('G      D/F#   Em7', 'Chwała na wieki Tobie');
  assert.equal(L.akordyDoNawiasow(raz), raz);
  assert.deepEqual([...L.lyricsChords(raz)].map(c => c.text), ['G', 'D/F#', 'Em7']);
});
test('żadna piosenka startowa nie wygląda na wklejkę ze śpiewnika', () => {
  for(const s of L.SEED_SONGS) assert.equal(L.maAkordyNadTekstem(s.lyrics), false, s.title);
});
