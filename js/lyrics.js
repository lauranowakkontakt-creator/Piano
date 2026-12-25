/* ============================================================
   Tekst piosenki z akordami w nawiasach kwadratowych:

     [Zwrotka]
     [C]Tu wpisz tekst [G7]piosenki

   Akord stoi tam, gdzie ma być zagrany — appka rysuje go nad sylabą.
   „[Zwrotka]" samo w linii to etykieta części, bo to nie jest akord.
   Sam parser, bez rysowania. Testy: test/unit/lyrics.test.js.
   ============================================================ */

/* Tekst → linie. Każda linia to:
   {label} — nagłówek części (Zwrotka, Refren…), albo
   {parts:[{chord, text}]} — kawałki tekstu, każdy z akordem nad nim (albo bez).
   Puste linie zostają jako {empty:true}, bo rozdzielają zwrotki. */
function parseLyrics(text){
  return String(text || '').split('\n').map(raw => {
    const linia = raw.replace(/\s+$/, '');
    if(!linia.trim()) return {empty:true};

    // etykieta części: cała linia to [coś], co nie jest akordem
    const sama = linia.trim().match(/^\[([^\]]+)\]$/);
    if(sama && !parseChord(sama[1])) return {label: sama[1]};

    const parts = [];
    const re = /\[([^\]]*)\]/g;
    let ostatni = 0, m;
    while((m = re.exec(linia))){
      const przed = linia.slice(ostatni, m.index);
      const akord = parseChord(m[1]);
      if(!akord){
        // nierozpoznane [coś] w środku linii zostaje zwykłym tekstem
        dopisz(parts, przed + m[0]);
        ostatni = m.index + m[0].length;
        continue;
      }
      if(przed) dopisz(parts, przed);
      parts.push({chord: akord, text: ''});
      ostatni = m.index + m[0].length;
    }
    dopisz(parts, linia.slice(ostatni));
    return {parts: parts.length ? parts : [{chord:null, text: linia}]};
  });
}
// dokleja tekst do ostatniego kawałka albo zaczyna nowy bez akordu
function dopisz(parts, txt){
  if(!txt) return;
  if(parts.length) parts[parts.length - 1].text += txt;
  else parts.push({chord: null, text: txt});
}

/* Wszystkie akordy tekstu po kolei — do grania i do analizy tonacji. */
function lyricsChords(text){
  return parseLyrics(text).flatMap(l => (l.parts || []).map(p => p.chord).filter(Boolean));
}
/* Akordy z tekstu jako arkusz: „[Zwrotka] C G7 C | C G7 C" — każda część w osobnej linii,
   linie tekstu rozdzielone kreską. Pusty napis, gdy w tekście nie ma akordów. */
function lyricsChordSheet(text){
  const out = [];
  let label = '', linie = [];
  const zamknij = () => { if(linie.length) out.push((label ? '[' + label + '] ' : '') + linie.join(' | ')); linie = []; };
  parseLyrics(text).forEach(l => {
    if(l.label){ zamknij(); label = l.label; return; }
    const ak = (l.parts || []).map(p => p.chord).filter(Boolean).map(c => c.text);
    if(ak.length) linie.push(ak.join(' '));
  });
  zamknij();
  return out.join('\n');
}
/* Czy w tekście w ogóle są akordy (jeśli nie, pokazujemy sam tekst). */
function lyricsHasChords(text){ return lyricsChords(text).length > 0; }
/* Sam tekst, bez akordów — do druku „tylko słowa" i do liczenia zwrotek. */
function lyricsPlain(text){
  return parseLyrics(text).map(l =>
    l.empty ? '' : l.label ? '[' + l.label + ']' : (l.parts || []).map(p => p.text).join('')
  ).join('\n');
}
/* Przepisz tekst o n półtonów — zmienia tylko akordy w nawiasach, słowa zostają.
   keyTo — tonacja docelowa; jej pisownia (♯ albo ♭) decyduje o zapisie akordów. */
function transposeLyrics(text, n, keyTo){
  return String(text || '').replace(/\[([^\]]*)\]/g, (cale, w) =>
    parseChord(w) ? '[' + transposeChord(w, n, keyTo) + ']' : cale);
}

/* ============================================================
   Wklejka ze śpiewnika: akordy stoją w osobnej linii NAD słowami

        C        G
     Tu wpisz tekst

   → „[C]Tu wpisz [G]tekst". Rozumie też polski zapis: małe litery to moll (a = Am),
   fis/es, a jeśli gdzieś jest H, to B znaczy B♭.
   ============================================================ */
const NAGLOWEK_CZESCI = /^(zwrotka|refren|ref|bridge|most|intro|outro|interludium|przedrefren|pre-?chorus|verse|chorus|tag|zakończenie)\b[\s\d.:]*$/i;

function akordZeSpiewnika(t, polskieB){
  const pierwsza = t[0] || '';
  const wielka = pierwsza === pierwsza.toUpperCase();
  if(wielka && !(polskieB && pierwsza === 'B')){ const c = parseChord(t); if(c) return c.text; }
  const m = t.match(/^([A-Ha-h])(is|es|s(?!us))?(.*)$/);
  if(!m) return null;
  let nuta = m[1].toUpperCase();
  if(nuta === 'H') nuta = 'B';
  else if(nuta === 'B' && polskieB) nuta = 'Bb';
  if(m[2]) nuta += m[2] === 'is' ? '#' : 'b';
  const reszta = m[3].replace(/♯/g,'#').replace(/♭/g,'b');
  const [, znak, koncowka] = reszta.match(/^([#b]?)(.*)$/);
  const c = parseChord(nuta + znak + (wielka || /^m(?!aj)/.test(koncowka) ? '' : 'm') + koncowka);
  return c ? c.text : null;
}
/* Linia z samymi akordami → [{akord, kol}], inaczej null. */
function liniaAkordow(linia, polskieB){
  if(linia.includes('[')) return null;
  const out = [];
  for(const m of linia.matchAll(/\S+/g)){
    if(/^(\||\/|-|x\d+|\d+x|\(x?\d+x?\))$/i.test(m[0])) continue;       // kreski i „x2"
    const akord = akordZeSpiewnika(m[0].replace(/^\(|\)$|,$/g,''), polskieB);
    if(!akord) return null;
    out.push({akord, kol:m.index});
  }
  return out.length ? out : null;
}
function maAkordyNadTekstem(text){
  return String(text||'').split('\n').some(l => liniaAkordow(l.replace(/\t/g,'    '), false));
}
function akordyDoNawiasow(text){
  const linie = String(text||'').replace(/\r/g,'').replace(/\t/g,'    ').split('\n');
  const polskieB = linie.some(l => liniaAkordow(l, false) && /(^|\s)[Hh]/.test(l));
  const out = [];
  for(let i=0; i<linie.length; i++){
    const naglowek = linie[i].trim();
    if(NAGLOWEK_CZESCI.test(naglowek)){ out.push('['+naglowek.replace(/\s*:$/,'')+']'); continue; }
    const akordy = liniaAkordow(linie[i], polskieB);
    if(!akordy){ out.push(linie[i]); continue; }
    const pod = linie[i+1];
    const saSlowa = pod !== undefined && pod.trim() && !pod.includes('[') && !NAGLOWEK_CZESCI.test(pod.trim()) && !liniaAkordow(pod, polskieB);
    if(!saSlowa){ out.push(akordy.map(a=>'['+a.akord+']').join(' ')); continue; }
    // od końca, żeby wstawione nawiasy nie przesuwały wcześniejszych miejsc
    let slowa = pod.padEnd(akordy[akordy.length-1].kol);
    for(const a of [...akordy].reverse()) slowa = slowa.slice(0,a.kol)+'['+a.akord+']'+slowa.slice(a.kol);
    out.push(slowa.trimStart());
    i++;
  }
  return out.join('\n');
}
