/* ============================================================
   Krótki komunikat na dole ekranu, opcjonalnie z jednym przyciskiem (np. „Cofnij").
   Zamiast alert(), który zatrzymuje całą stronę. Naraz widać jeden.
   ============================================================ */
const KOMUNIKAT_MS = 4000, KOMUNIKAT_Z_AKCJA_MS = 9000;   // z przyciskiem dłużej, żeby zdążyć kliknąć
let komunikatT = null;
function komunikat(tekst, akcja=null){
  let box = document.getElementById('komunikat');
  if(!box){ box = h('div',{id:'komunikat',class:'komunikat no-print',role:'status'}); document.body.append(box); }
  const zamknij = ()=>{ clearTimeout(komunikatT); box.replaceChildren(); box.classList.remove('widac'); };
  zamknij();
  box.append(h('span',null,tekst));
  if(akcja) box.append(h('button',{type:'button',class:'btn small',onclick:()=>{ zamknij(); akcja.fn(); }}, akcja.nazwa));
  box.classList.add('widac');
  komunikatT = setTimeout(zamknij, akcja ? KOMUNIKAT_Z_AKCJA_MS : KOMUNIKAT_MS);
}
