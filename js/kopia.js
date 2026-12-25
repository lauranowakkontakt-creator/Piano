/* ============================================================
   Kopia zapasowa: piosenki, setlisty i postępy nauki w jednym pliku .json.
   Wersja 1 (stare pliki) miała same piosenki i dalej się wczytuje.
   Plik traktujemy jak obcy: bierzemy tylko znane pola i właściwe typy.
   Testy: test/unit/kopia.test.js.
   ============================================================ */
const KOPIA_WERSJA = 2;
const POLA_PIOSENKI = ['title','artist','key','bpm','beats','chords','lyrics','notes'];

const zaliczone = raw => Object.fromEntries(
  Object.entries(raw && typeof raw==='object' && !Array.isArray(raw) ? raw : {}).filter(([,v])=>v===true));

function kopiaZbuduj(songs, teraz=new Date()){
  return {app:'harmonia', version:KOPIA_WERSJA, exported:teraz.toISOString(), songs,
    setlisty: sanitizeSetlisty(prefs.get(SETLISTY_KLUCZ, [])),
    postepy: {teoria:prefs.obiekt('teoria.done'), nuty:prefs.obiekt('nuty.done'), trening:srsSanitize(prefs.get('trening.srs', null))}};
}
/* Zawartość pliku → {songs, setlisty, postepy} albo null, gdy to nie jest kopia z tej appki. */
function kopiaCzytaj(data){
  const songs = Array.isArray(data) ? data : data && data.songs;
  if(!Array.isArray(songs)) return null;
  const p = data.postepy;
  return {
    songs: songs.map(sanitizeSong).filter(Boolean),
    setlisty: sanitizeSetlisty(data.setlisty),
    postepy: p && typeof p==='object' ? {teoria:zaliczone(p.teoria), nuty:zaliczone(p.nuty), trening:srsSanitize(p.trening)} : null,
  };
}
/* Które piosenki z pliku różnią się od tych, które już tu są pod tym samym id. */
function kopiaKonflikty(zPliku, tutaj){
  return zPliku.filter(s=>{
    const moja = tutaj.find(x=>x.id===s.id);
    return moja && POLA_PIOSENKI.some(k=>String(moja[k] ?? '') !== String(s[k] ?? ''));
  });
}
/* Setlisty i postępy z pliku dokładamy do obecnych: setlisty po id, zaliczone lekcje się sumują,
   a trening bierzemy ten, w którym jest więcej odpowiedzi — nic tutejszego nie ginie. */
function kopiaDolozReszte({setlisty, postepy}, zastap){
  const moje = sanitizeSetlisty(prefs.get(SETLISTY_KLUCZ, []));
  const wynik = moje.map(l => zastap && setlisty.find(x=>x.id===l.id) || l);
  setlisty.forEach(l=>{ if(!moje.some(x=>x.id===l.id)) wynik.push(l); });
  if(setlisty.length) prefs.set(SETLISTY_KLUCZ, wynik);
  if(!postepy) return;
  prefs.set('teoria.done', {...prefs.obiekt('teoria.done'), ...postepy.teoria});
  prefs.set('nuty.done', {...prefs.obiekt('nuty.done'), ...postepy.nuty});
  if(postepy.trening.totals.asked > srsSanitize(prefs.get('trening.srs', null)).totals.asked) prefs.set('trening.srs', postepy.trening);
}
