/* ============================================================
   Tryb grania — duży tekst na pulpit pianina. Wspólne dla Piosenek i Setlisty:
   wielkość liter, samo przewijanie i ekran, który nie gaśnie w trakcie grania.
   ============================================================ */
const SCENA_LITERY = [.7, .85, 1, 1.2, 1.4, 1.7, 2];   // mnożnik wielkości tekstu
const SCENA_TEMPA = 10;                                 // stopnie szybkości przewijania
const SCENA_PX_NA_STOPIEN = 6;                          // px na sekundę za każdy stopień

/* Tekst piosenki do grania. Bez tekstu — same akordy; null, gdy piosenka jest pusta. */
function scenaTekst(song){
  if(song.lyrics && song.lyrics.trim()){
    const box = h('div',{class:'lyr sl-tekst'});
    lyricsInto(box, parseLyrics(song.lyrics), song.key);
    return box;
  }
  if(!songChordTexts(song).length) return null;
  const chip = t=>{
    if(t.bar) return h('span',{class:'bar-sep'},'|');
    if(!t.chord) return null;
    const c = t.chord, f = functionIn(c, song.key);
    const b = h('button',{type:'button',class:'chord-chip '+f.fn}, fmt(c.text), f.rn?h('span',{class:'deg'},f.rn):null);
    b.onclick=()=>{ strike(c.pcs,1.1,0,c.bassPc); ring(b,'lit'); };
    return b;
  };
  return h('div',{class:'song-sheet sl-tekst'}, h('div',{class:'lines'}, ...parseSongText(song.chords).map(l=>
    h('div',{class:'line'}, l.label ? h('div',{class:'lbl'}, l.label) : null, ...l.tokens.map(chip)))));
}

/* Ekran nie gaśnie, dopóki widok jest otwarty. Przeglądarka zwalnia blokadę przy schowaniu
   karty, więc po powrocie prosimy o nią jeszcze raz. Brak wsparcia = działa jak dawniej. */
function nieGasEkranu(){
  if(!navigator.wakeLock) return;
  let blokada = null, koniec = false;
  const popros = async ()=>{
    if(document.visibilityState !== 'visible') return;
    try{
      const b = await navigator.wakeLock.request('screen');
      if(koniec) b.release(); else blokada = b;
    }catch(e){ /* np. oszczędzanie baterii — ekran po prostu gaśnie jak zwykle */ }
  };
  sluchajDoWyjscia('visibilitychange', popros);
  naWyjscie(()=>{ koniec = true; if(blokada) blokada.release(); });
  popros();
}

/* Pasek: litery mniejsze/większe i samo przewijanie (spacja włącza i zatrzymuje).
   tekst — element z .sl-tekst, którego wielkość zmieniamy. */
function scenaPasek(tekst){
  let litery = prefs.liczba('scena.litery', 0, SCENA_LITERY.length-1, 2);
  let tempo = prefs.liczba('scena.tempo', 1, SCENA_TEMPA, 3);
  let klatka = null;

  const przycisk = (txt, nazwa, fn)=>h('button',{type:'button',class:'btn small','aria-label':nazwa,title:nazwa,onclick:fn}, txt);
  const mniej = przycisk('A−','A− mniejsze litery',()=>ustawLitery(litery-1));
  const wiecej = przycisk('A+','A+ większe litery',()=>ustawLitery(litery+1));
  const wolniej = przycisk('−','Przewijaj wolniej',()=>ustawTempo(tempo-1));
  const szybciej = przycisk('+','Przewijaj szybciej',()=>ustawTempo(tempo+1));
  const ile = h('span',{class:'scena-tempo','aria-live':'polite'});
  const start = h('button',{type:'button',class:'btn small',title:'Spacja włącza i zatrzymuje',onclick:()=>klatka ? stop() : jedz()});

  function ustawLitery(n){
    litery = Math.min(SCENA_LITERY.length-1, Math.max(0, n));
    prefs.set('scena.litery', litery);
    tekst.style.setProperty('--litery', SCENA_LITERY[litery]);
    mniej.disabled = litery===0; wiecej.disabled = litery===SCENA_LITERY.length-1;
  }
  function ustawTempo(n){
    tempo = Math.min(SCENA_TEMPA, Math.max(1, n));
    prefs.set('scena.tempo', tempo);
    ile.textContent = String(tempo);
    ile.setAttribute('aria-label','szybkość '+tempo+' z '+SCENA_TEMPA);
    wolniej.disabled = tempo===1; szybciej.disabled = tempo===SCENA_TEMPA;
  }
  function podpis(){
    start.textContent = klatka ? '■ Zatrzymaj' : '▶ Przewijaj';
    start.setAttribute('aria-pressed', String(!!klatka));
  }
  function stop(){ cancelAnimationFrame(klatka); klatka = null; podpis(); }
  function jedz(){
    let y = window.scrollY, poprz = null;
    const krok = t=>{
      if(poprz !== null) y += tempo*SCENA_PX_NA_STOPIEN*Math.min(.1, (t-poprz)/1000);
      poprz = t;
      // przewinięte ręką w trakcie — jedziemy dalej z nowego miejsca
      if(Math.abs(window.scrollY-y) > 4) y = window.scrollY;
      window.scrollTo({top:y, behavior:'instant'});
      const naDole = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 1;
      if(naDole){ stop(); return; }
      klatka = requestAnimationFrame(krok);
    };
    klatka = requestAnimationFrame(krok);
    podpis();
  }
  sluchajDoWyjscia('keydown', e=>{
    if(e.key!==' ' || skrotSystemowy(e) || e.target.closest?.('input,textarea,select,button,a')) return;
    e.preventDefault();
    if(klatka) stop(); else jedz();
  });
  naWyjscie(stop);

  ustawLitery(litery); ustawTempo(tempo); podpis();
  return h('div',{class:'scena-pasek',role:'group','aria-label':'Wygląd i przewijanie tekstu'},
    h('span',{class:'scena-grupa'}, mniej, wiecej), h('span',{class:'scena-grupa'}, start, wolniej, ile, szybciej));
}
