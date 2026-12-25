/* Kopia zapasowa: piosenki, setlisty i postępy w jednym pliku. */
const test = require('node:test');
const assert = require('node:assert/strict');
const {loadWith, plain} = require('../helpers/load');

function appka(pamiec = {}){
  const mem = Object.fromEntries(Object.entries(pamiec).map(([k, v]) => ['harmonia.' + k, JSON.stringify(v)]));
  const localStorage = {getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; }};
  const A = loadWith({localStorage, document: {}, window: {}, navigator: {}}, 'js/theory.js', 'js/loop.js', 'js/audio.js', 'js/ui.js', 'js/srs.js',
    'js/lyrics.js', 'js/views/piosenki.js', 'js/setlista.js', 'js/kopia.js');
  return {A, czytaj: k => mem['harmonia.' + k] === undefined ? undefined : JSON.parse(mem['harmonia.' + k])};
}
const piosenka = (id, x = {}) => ({id, title: id, artist: '', key: 'C', bpm: 90, beats: 4, chords: '', lyrics: '', notes: '', ...x});
const setlista = (id, ...ids) => ({id, name: id, items: ids.map(songId => ({songId, shift: 2, przejscie: ''}))});

test('zapis i odczyt na pustym telefonie przywraca wszystko', () => {
  const a = appka({setlisty: [setlista('niedziela', 'p1')], 'teoria.done': {stopnie: true}, 'nuty.done': {rytm: true}});
  const plik = JSON.parse(JSON.stringify(a.A.kopiaZbuduj([piosenka('p1', {lyrics: '[C]La'})])));
  const b = appka();
  const k = b.A.kopiaCzytaj(plik);
  assert.deepEqual(plain(k.songs), [piosenka('p1', {lyrics: '[C]La'})]);
  b.A.kopiaDolozReszte(k, false);
  assert.deepEqual(b.czytaj('setlisty'), [setlista('niedziela', 'p1')]);
  assert.deepEqual(b.czytaj('teoria.done'), {stopnie: true});
  assert.deepEqual(b.czytaj('nuty.done'), {rytm: true});
});
test('stare kopie (same piosenki) dalej się wczytują i nie ruszają postępów', () => {
  const b = appka({setlisty: [setlista('moja', 'p1')], 'teoria.done': {rola: true}});
  for(const stara of [{app: 'harmonia', version: 1, songs: [piosenka('x')]}, [piosenka('x')]]){
    const k = b.A.kopiaCzytaj(stara);
    assert.equal(k.songs.length, 1);
    b.A.kopiaDolozReszte(k, true);
  }
  assert.deepEqual(b.czytaj('setlisty'), [setlista('moja', 'p1')]);
  assert.deepEqual(b.czytaj('teoria.done'), {rola: true});
});
test('obcy albo zepsuty plik to null, a śmieci w środku odpadają', () => {
  const {A} = appka();
  for(const x of [null, 5, 'tekst', {}, {songs: 'nie lista'}]) assert.equal(A.kopiaCzytaj(x), null, JSON.stringify(x));
  const k = A.kopiaCzytaj({songs: [null, 7, {title: 'bez id'}, piosenka('ok')], setlisty: 'źle', postepy: {teoria: {a: true, b: '<b>'}, nuty: [1], trening: 'x'}});
  assert.deepEqual(plain(k.songs.map(s => s.id)), ['ok']);
  assert.deepEqual(plain(k.setlisty), []);
  assert.deepEqual(plain(k.postepy.teoria), {a: true});
  assert.deepEqual(plain(k.postepy.nuty), {});
});
test('konflikt to tylko ta sama piosenka z inną treścią', () => {
  const {A} = appka();
  const tutaj = [piosenka('a'), piosenka('b', {lyrics: 'moje', updated: 5})];
  const zPliku = [piosenka('a', {updated: 1}), piosenka('b', {lyrics: 'z pliku'}), piosenka('c')];
  assert.deepEqual(plain(A.kopiaKonflikty(zPliku, tutaj).map(s => s.id)), ['b']);
});
test('wczytanie starszej kopii nie cofa postępów ani zmian w setlistach, chyba że tak wybierzesz', () => {
  const moje = {setlisty: [setlista('s', 'nowa')], 'teoria.done': {a: true},
    'trening.srs': {v: 1, items: {}, totals: {asked: 50, ok: 40}, streak: {last: '', days: 0, best: 0}, day: {date: '', answered: 0, ok: 0}}};
  const b = appka(moje);
  const k = b.A.kopiaCzytaj({songs: [], setlisty: [setlista('s', 'stara'), setlista('t', 'x')],
    postepy: {teoria: {b: true}, nuty: {}, trening: {totals: {asked: 3, ok: 1}}}});
  b.A.kopiaDolozReszte(k, false);
  assert.deepEqual(b.czytaj('setlisty'), [setlista('s', 'nowa'), setlista('t', 'x')]);
  assert.deepEqual(b.czytaj('teoria.done'), {a: true, b: true});
  assert.equal(b.czytaj('trening.srs').totals.asked, 50);
  b.A.kopiaDolozReszte(k, true);
  assert.deepEqual(b.czytaj('setlisty')[0], setlista('s', 'stara'));
});
