const test = require('node:test');
const assert = require('node:assert/strict');
const {load, plain} = require('../helpers/load');
const T = load('js/tempo.js');

const stukaj = (...czasy) => czasy.reduce((l, t) => T.dopiszStuk(l, t), []);

test('tempo z wystukiwania: równe stuknięcia dają dokładne tempo', () => {
  assert.equal(T.tempoZeStukow(stukaj(0, 1000, 2000)), 60);
  assert.equal(T.tempoZeStukow(stukaj(0, 500, 1000, 1500)), 120);
});
test('tempo: jedno stuknięcie to za mało, a dwa w tej samej chwili nie dzielą przez zero', () => {
  assert.equal(T.tempoZeStukow([]), null);
  assert.equal(T.tempoZeStukow(stukaj(100)), null);
  assert.equal(T.tempoZeStukow([5, 5]), null);
});
test('tempo: nierówna ręka się uśrednia', () => {
  assert.equal(T.tempoZeStukow(stukaj(0, 480, 1020, 1500, 2000)), 120);
});
test('tempo: po długiej przerwie liczymy od nowa, a pamiętamy tylko ostatnie stuknięcia', () => {
  assert.deepEqual(plain(stukaj(0, 500, 9000)), [9000]);
  const l = stukaj(...Array.from({length: 30}, (_, i) => i * 500));
  assert.equal(l.length, T.STUK_ILE);
  assert.equal(l.at(-1), 29 * 500);
});
test('tempo: wynik zawsze mieści się w zakresie, który przyjmuje piosenka', () => {
  assert.equal(T.tempoZeStukow([0, 10]), T.BPM_MAX);
  assert.equal(T.wZakresieBpm(1), T.BPM_MIN);
  assert.equal(T.wZakresieBpm(71.6), 72);
});
