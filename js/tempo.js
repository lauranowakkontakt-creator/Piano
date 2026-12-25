/* ============================================================
   Tempo z wystukiwania: stukasz w rytm piosenki, appka liczy uderzenia na minutę.
   Sama logika. Testy: test/unit/tempo.test.js.
   ============================================================ */
const BPM_MIN = 20, BPM_MAX = 300;
const STUK_PRZERWA_MS = 60000/BPM_MIN;   // dłuższa przerwa = zaczynasz stukać od nowa
const STUK_ILE = 8;                      // liczymy z ostatnich kilku, żeby dało się poprawić w trakcie

const wZakresieBpm = n => Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(n)));

/* Dopisz stuknięcie (czas w ms) do poprzednich. Zwraca nową listę. */
function dopiszStuk(czasy, teraz){
  const ostatni = czasy[czasy.length-1];
  const ciag = ostatni !== undefined && teraz-ostatni <= STUK_PRZERWA_MS ? czasy : [];
  return [...ciag, teraz].slice(-STUK_ILE);
}
/* Tempo z listy stuknięć albo null, gdy jest ich za mało. */
function tempoZeStukow(czasy){
  if(czasy.length < 2) return null;
  const odstep = (czasy[czasy.length-1] - czasy[0]) / (czasy.length-1);
  return odstep > 0 ? wZakresieBpm(60000/odstep) : null;
}
