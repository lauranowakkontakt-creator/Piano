const test = require('node:test');
const assert = require('node:assert/strict');
const {load, plain} = require('../helpers/load');

const A = load('js/theory.js', 'js/views/piosenki.js');
const {SONG_KEYS, SEED_SONGS, guessKey, sanitizeSong, keyNameLabel, parseChord, parseSongText, isKnownKey} = A;

const chords = s => s.split(/\s+/).map(t => parseChord(t));

test('lista tonacji: 12 durowych + 12 molowych, bez powtórek, wszystkie obsługiwane', () => {
  assert.equal(SONG_KEYS.length, 24);
  assert.equal(new Set(SONG_KEYS.map(k => k.v)).size, 24);
  for(const k of SONG_KEYS) assert.ok(isKnownKey(k.v), k.v);
  assert.equal(keyNameLabel('Am'), 'a-moll');
  assert.equal(keyNameLabel('F#m'), 'f♯-moll');
  assert.equal(keyNameLabel('Eb'), 'E♭-dur');
});

test('piosenki startowe: każdy akord jest rozpoznany, a tonacja jest wśród podpowiedzi', () => {
  for(const s of SEED_SONGS){
    const lines = parseSongText(s.chords);
    const junk = lines.flatMap(l => l.tokens.filter(t => t.junk).map(t => t.junk));
    assert.deepEqual(plain(junk), [], `${s.title}: nierozpoznane`);
    assert.ok(SONG_KEYS.some(k => k.v === s.key), `${s.title}: tonacja ${s.key}`);
    const all = lines.flatMap(l => l.tokens.filter(t => t.chord).map(t => t.chord));
    const top = guessKey(all).map(g => g.v);
    assert.ok(top.includes(s.key), `${s.title}: ${s.key} nie ma w ${top}`);
  }
});

test('guessKey: zgaduje tonację po akordach', () => {
  assert.equal(guessKey(chords('C G Am F C'))[0].v, 'C');
  assert.equal(guessKey(chords('G C D G'))[0].v, 'G');
  assert.equal(guessKey(chords('Am Dm E Am'))[0].v, 'Am');
  assert.equal(guessKey(chords('Bb Eb F Bb'))[0].v, 'Bb');
  assert.equal(guessKey([]).length, 0);
  const g = guessKey(chords('C F G C'))[0];
  assert.equal(g.fit, 4);
});

test('sanitizeSong: przyjmuje poprawną piosenkę', () => {
  const s = plain(sanitizeSong({id: 'x1', title: 'T', artist: 'A', key: 'Am', bpm: 120, beats: 2, chords: 'Am', lyrics: '[Am]tekst', notes: 'n', audioName: 'a.mp3', updated: 5, junk: 1}));
  assert.deepEqual(s, {id: 'x1', title: 'T', artist: 'A', key: 'Am', bpm: 120, beats: 2, chords: 'Am', lyrics: '[Am]tekst', notes: 'n', audioName: 'a.mp3', updated: 5});
});

test('sanitizeSong: odrzuca śmieci i naprawia złe pola', () => {
  for(const bad of [null, undefined, 5, 'x', [], {}, {id: ''}, {id: '  '}, {id: {}}]) assert.equal(sanitizeSong(bad), null, JSON.stringify(bad));
  const s = plain(sanitizeSong({id: 7, title: 42, key: '<img src=x onerror=alert(1)>', bpm: 'szybko', beats: 99, chords: ['C'], lyrics: {}, notes: null}));
  assert.deepEqual(s, {id: '7', title: '', artist: '', key: 'C', bpm: 90, beats: 4, chords: '', lyrics: '', notes: ''});
  assert.equal(sanitizeSong({id: 'a', key: 'toString'}).key, 'C');
});

test('poprawka „Bliżej”: zapisana stara wersja dostaje E i B zamiast E/G# i B/D#', () => {
  const {SEED_FIXES} = A;
  const nowa = SEED_SONGS.find(s => s.id === 'seed-blizej');
  const stara = {id: 'seed-blizej', lyrics: '[C#m]Twa [B]miłość [E/G#]serce [A]x\n[E]Przyciągnij [B/D#]siebie',
    chords: '[Zwrotka] C#m B E/G# A\n[Refren] E B/D# C#m', notes: 'HARMONIA: E (I, dom), A (IV, ruch), B i B/D# (V, napięcie).'};
  SEED_FIXES.find(f => f.id === 'blizej-bez-basow').apply(stara);
  assert.equal(stara.lyrics, '[C#m]Twa [B]miłość [E]serce [A]x\n[E]Przyciągnij [B]siebie');
  assert.equal(stara.chords, '[Zwrotka] C#m B E A\n[Refren] E B C#m');
  assert.equal(stara.notes, 'HARMONIA: E (I, dom), A (IV, ruch), B (V, napięcie).');
  for(const pole of ['lyrics', 'chords', 'notes']) assert.ok(!/E\/G#|B\/D#/.test(nowa[pole]), pole);
});

test('Wlazł kotek i Widzę dom: nie ma ich wśród startowych, a zapisane kopie są do usunięcia', () => {
  const {SEED_REMOVED} = A;
  for(const id of ['seed-kotek', 'seed-widze-dom']){
    assert.ok(!SEED_SONGS.some(s => s.id === id), id);
    assert.ok(SEED_REMOVED.includes(id), id);
  }
});

test('piosenka bazowa: wiadomo, czy jest zmieniona, i da się wrócić do oryginału', () => {
  const {seedZmieniona, seedPrzywroc} = A;
  const oryg = SEED_SONGS.find(s => s.id === 'seed-blizej');
  const s = JSON.parse(JSON.stringify(oryg));
  assert.equal(seedZmieniona(s), false);
  s.lyrics = '[E]moje słowa'; s.key = 'D'; s.bpm = 120;
  assert.equal(seedZmieniona(s), true);
  assert.equal(seedPrzywroc(s), true);
  assert.equal(seedZmieniona(s), false);
  assert.equal(s.lyrics, oryg.lyrics);
  assert.equal(s.key, 'E');
  // własna piosenka nie jest bazowa — nie ma czego przywracać
  const moja = {id: 'x1', title: 'Moja', lyrics: '[C]la'};
  assert.equal(seedZmieniona(moja), false);
  assert.equal(seedPrzywroc(moja), false);
  assert.equal(moja.lyrics, '[C]la');
});

test('zmiana tonacji: o ile przenieść akordy, a lista akordów zachowuje etykiety', () => {
  const B = load('js/theory.js', 'js/loop.js', 'js/views/piosenki.js');
  const {przesuniecieTonacji, transposeSongText} = B;
  assert.equal(przesuniecieTonacji('C', 'D'), 2);
  assert.equal(przesuniecieTonacji('E', 'D'), -2);
  assert.equal(przesuniecieTonacji('C', 'A'), -3, 'najkrótsza droga');
  assert.equal(przesuniecieTonacji('E', 'C#m'), 0, 'równoległa moll — te same akordy');
  assert.equal(przesuniecieTonacji('E', 'E'), 0);
  assert.equal(przesuniecieTonacji('Am', 'Em'), -5);
  // dur → moll liczy się po gamie, na której moll stoi (b-moll stoi na D), nie po samej tonice
  assert.equal(przesuniecieTonacji('E', 'Bm'), -2, 'b-moll = akordy D-dur, czyli cały ton w dół');
  assert.equal(przesuniecieTonacji('Bb', 'C#m'), 6, 'c♯-moll = akordy E-dur');
  assert.equal(przesuniecieTonacji('Am', 'C'), 0, 'a-moll → C-dur to te same akordy');
  // każda droga tam i z powrotem znosi się do zera (modulo oktawa)
  for(const {v: a} of SONG_KEYS) for(const {v: b} of SONG_KEYS)
    assert.equal((przesuniecieTonacji(a, b) + przesuniecieTonacji(b, a)) % 12, 0, `${a} ↔ ${b}`);
  assert.equal(transposeSongText('[Zwrotka] C#m B E A | C#m\n[Refren — 2×] E B', -2), '[Zwrotka] Bm A D G | Bm\n[Refren — 2×] D A');
  assert.equal(transposeSongText('[Zwrotka] C F', 1, 'Db'), '[Zwrotka] Db Gb', 'tonacja bemolowa → bemole');
});

test('zmiana tonacji tam i z powrotem wraca do tego samego zapisu — i piosenka nie zostaje „zmieniona"', () => {
  const B = load('js/theory.js', 'js/loop.js', 'js/lyrics.js', 'js/views/piosenki.js');
  const {przesuniecieTonacji, transposeSongText, transposeLyrics, seedZmieniona, SEED_POLA} = B;
  assert.ok(SEED_POLA.includes('lyrics') && SEED_POLA.includes('key'), 'porównujemy tekst i tonację');

  // tak, jak to robi zakładka: najpierw nowa tonacja, potem przeniesienie akordów w jej pisowni
  const przenies = (song, na) => {
    const n = przesuniecieTonacji(song.key, na);
    const out = {...song, key: na};
    if(n){ out.lyrics = transposeLyrics(song.lyrics, n, na); out.chords = transposeSongText(song.chords, n, na); }
    return out;
  };

  for(const oryg of SEED_SONGS){
    for(const {v: przez} of SONG_KEYS){
      const wrocona = przenies(przenies(oryg, przez), oryg.key);
      assert.equal(wrocona.lyrics, oryg.lyrics, `${oryg.id}: ${oryg.key} → ${przez} → ${oryg.key} (tekst)`);
      assert.equal(wrocona.chords, oryg.chords, `${oryg.id}: ${oryg.key} → ${przez} → ${oryg.key} (akordy)`);
      assert.equal(seedZmieniona(wrocona), false, `${oryg.id}: po powrocie przez ${przez} nie jest zmieniona`);
    }
  }

  // ♭ / ♯ też: pół tonu w górę i z powrotem w dół
  const {transposeKey} = load('js/theory.js', 'js/loop.js', 'js/setlista.js');
  const oryg = SEED_SONGS[0];
  const wyzej = {key: transposeKey(oryg.key, 1)};
  wyzej.lyrics = transposeLyrics(oryg.lyrics, 1, wyzej.key);
  const nizej = transposeLyrics(wyzej.lyrics, -1, transposeKey(wyzej.key, -1));
  assert.equal(nizej, oryg.lyrics, '♯ +½ a potem ♭ −½ wraca do oryginału');
});
