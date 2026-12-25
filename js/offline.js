/* Strona z internetu ma działać też bez zasięgu — zapamiętuje ją sw.js.
   Otwarta z dysku (file://) i tak nie potrzebuje sieci, więc tam nic nie robimy. */
if('serviceWorker' in navigator && location.protocol.startsWith('http')){
  window.addEventListener('load', ()=>{
    navigator.serviceWorker.register('sw.js').catch(e=>console.warn('Tryb bez internetu niedostępny:', e.message));
  });
}
