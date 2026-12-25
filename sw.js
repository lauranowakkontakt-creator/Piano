/* ============================================================
   Appka bez internetu (dla wersji ze strony WWW).
   Listę plików czytamy z index.html, więc nie trzeba jej tu prowadzić ręcznie.
   - strona: najpierw sieć (świeża wersja), a bez zasięgu albo przy bardzo wolnym — zapamiętana,
   - pliki z ?v=… (dokleja scripts/wersja.js) nigdy się nie zmieniają, więc od razu z pamięci,
   - kroje pisma: raz pobrane zostają.
   Piosenek tu nie ma — te są w IndexedDB.
   ============================================================ */
const APPKA = 'harmonia-appka', KROJE = 'harmonia-kroje';
const CZEKAJ_NA_SIEC_MS = 4000;
const STRONA = new URL('./', self.location.href).href;

const plikiZ = html => [...new Set([...html.matchAll(/(?:src|href)="((?:js|css|vendor|img)\/[^"]+|manifest[^"]+)"/g)]
  .map(m => new URL(m[1], STRONA).href))];

/* Zapamiętuje komplet jednej wersji. Stronę podmieniamy na końcu, więc przerwane pobieranie
   nie zostawia nowej strony ze starymi skryptami. */
async function zapamietaj(odpowiedz){
  const pliki = plikiZ(await odpowiedz.clone().text());
  const cache = await caches.open(APPKA);
  await Promise.all(pliki.map(async url => {
    if(url.includes('?v=') && await cache.match(url)) return;
    await cache.add(new Request(url, {cache:'no-cache'}));
  }));
  await cache.put(STRONA, odpowiedz);
  const zostaja = new Set([STRONA, ...pliki]);
  for(const req of await cache.keys()) if(!zostaja.has(req.url)) await cache.delete(req);
}

async function strona(siec){
  const zapisana = await caches.match(STRONA);
  if(!zapisana) return siec;
  const czas = new Promise(res => setTimeout(res, CZEKAJ_NA_SIEC_MS));
  const odp = await Promise.race([siec.catch(() => null), czas]);
  return odp && odp.ok ? odp : zapisana;
}
async function plik(req){
  const zapisany = await caches.match(req);
  if(zapisany && req.url.includes('?v=')) return zapisany;
  try{ return await fetch(req); }
  catch(e){ if(zapisany) return zapisany; throw e; }
}
async function kroj(req){
  const zapisany = await caches.match(req);
  if(zapisany) return zapisany;
  const odp = await fetch(req);
  if(odp.ok || odp.type === 'opaque') await (await caches.open(KROJE)).put(req, odp.clone());
  return odp;
}

self.addEventListener('install', ev => {
  ev.waitUntil(fetch(STRONA, {cache:'no-cache'}).then(zapamietaj).then(() => self.skipWaiting()));
});
self.addEventListener('activate', ev => ev.waitUntil(self.clients.claim()));
self.addEventListener('fetch', ev => {
  const req = ev.request, url = new URL(req.url);
  if(req.method !== 'GET') return;
  if(/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)){ ev.respondWith(kroj(req)); return; }
  if(!req.url.startsWith(STRONA)) return;
  if(req.mode !== 'navigate'){ ev.respondWith(plik(req)); return; }
  const siec = fetch(req);
  ev.respondWith(strona(siec));
  ev.waitUntil(siec.then(odp => odp.ok ? zapamietaj(odp.clone()) : null).catch(() => null));
});
