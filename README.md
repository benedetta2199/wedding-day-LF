# Simone & Manuela — Wedding Website

Sito del matrimonio realizzato con **Vue 3** (Composition API, `<script setup>`), **Vue Router** e **Vite**.

## Avvio in locale

```bash
npm install
npm run dev       # sviluppo su http://localhost:5173
npm run build     # build di produzione in dist/
npm run preview   # anteprima della build
```

Serve Node.js 20.19+ o 22.12+.

## Struttura

```
src/
  config/wedding.js     ← TUTTI i contenuti: nomi, date, luoghi, foto, IBAN, endpoint RSVP
  router/index.js       ← pagine (/, /rsvp, /grazie, 404) e titoli
  views/                ← una vista per pagina
  components/           ← header, footer, sezioni della home, form RSVP
  directives/reveal.js  ← animazione di comparsa allo scroll (v-reveal)
  composables/          ← logica riutilizzabile (copia negli appunti)
  styles/main.css       ← stile globale
  assets/img/           ← immagini (Vite le ottimizza con nomi hash per la cache)
google/apps-script.gs   ← codice da incollare in Google Apps Script (solo in locale, escluso da git)
```

Per cambiare testi, orari o foto modifica quasi sempre solo `src/config/wedding.js`.

## RSVP → Google Sheets

I dati privati non sono nel codice ma in variabili d'ambiente (vedi `.env.example`):

| Variabile | Uso |
|---|---|
| `VITE_RSVP_ENDPOINT` | URL della Web App di Apps Script (termina con `/exec`) |
| `VITE_PHOTOS_UPLOAD_URL` | (facoltativo) link alla cartella Drive per i file grandi |
| `VITE_GIFT_HOLDER`, `VITE_GIFT_IBAN` | intestatario e IBAN del regalo (senza IBAN il riquadro non compare) |

In locale vanno in `.env.local`, su Vercel in *Settings → Environment Variables*.

## Foto → Google Drive

La pagina `/foto` permette di caricare foto e video direttamente dal sito: l'Apps Script li salva
nella cartella Drive indicata in `PHOTOS_FOLDER_ID` (in `google/apps-script.gs`), da cui legge anche la galleria.
Limite 30 MB per file; per i file più grandi c'è il link `VITE_PHOTOS_UPLOAD_URL`.
La cartella deve essere condivisa con "Chiunque abbia il link" (Visualizzatore), altrimenti le anteprime non si vedono.

## Prova in locale (senza Google)

`npm run dev:test` avvia il sito con un finto Google e dati di esempio (anche dal telefono in Wi-Fi).
Guida passo passo in [TEST.md](TEST.md). Test automatici del backend: `npm run test:backend`.

## Gioco degli invitati (/game)

Gioco stile FantaSanremo: ogni invitato gioca da solo e i suoi punti si sommano a quelli del suo tavolo.

- **Giocatori** — `/game?t=<codice>`, dal QR del proprio tavolo: si sceglie il proprio nome dalla lista
  del tavolo e un nickname (unico al tavolo). Il profilo resta legato al telefono (token in localStorage).
- **Admin** — `/game/admin`, stessa password della dashboard `/admin`: tavoli e QR, pronostici, missioni,
  eventi speciali, malus, conferme e punti.
- I dati stanno nelle schede `Game …` del foglio RSVP (create da sole al primo uso). Dopo aver aggiornato
  `google/apps-script.gs` va pubblicata una **nuova versione** della Web App.
- **Pronostici** (solo eventi dal pranzo in poi): le schedine si bloccano da sole alle 14:00 del
  matrimonio (modificabile in *Pronostici*); la sera l'admin sceglie le risposte giuste e preme
  "Conferma tutti i pronostici". Le 10 domande suggerite sono in `src/config/gamePredictions.js`.
- **Missioni**: due cataloghi da cui si estrae a sorte. *Schedina*: ogni giocatore riceve 10 missioni
  (bonus di 30 punti se le completa tutte). *Segrete*: ogni tavolo ne riceve 5 (più quelle assegnate a
  mano dall'admin); se tutti i giocatori del tavolo le completano, i loro punti valgono il doppio.
  Numeri, bonus e raddoppio si cambiano da *Missioni → Regole delle missioni*. Le estrazioni restano
  salvate (colonne *Schedina* in Game Giocatori e *Segrete* in Game Tavoli). Si completano solo con una
  foto di prova, salvata nella cartella Drive delle foto e mostrata in galleria come polaroid
  ("emoji nickname" · "Sfida completata: …"). Validazione automatica (predefinita) o manuale. Se una foto non c'entra, l'admin annulla la missione (*Panoramica → Ultime missioni completate* o *Missioni → Prove*): niente punti e una penalità (−5, modificabile nelle regole); il giocatore può riprovare.
  Catalogo suggerito (75 missioni per le schedine + 30 segrete) in `src/config/gameMissions.js`.
- **Team sposa / team sposo**: ogni giocatore sceglie un team (alla registrazione, o al primo accesso;
  l'admin può cambiarlo in *Giocatori*). *Cosa fanno gli sposi*: azioni con punti positivi o negativi
  segnalate dagli invitati (3 persone entro 20 minuti = confermata) o convalidate direttamente dall'admin (basta lui); dopo ogni conferma 10 minuti di pausa per nuove segnalazioni; i punti vanno a tutti
  i giocatori del team di chi l'ha fatta. *Sposo o sposa?*: l'admin indica la risposta degli sposi e il
  team indicato prende +1 / −1. Tutto da *Team sposi* nell'admin; suggeriti in `src/config/gameSposi.js`.
- **Sezioni nascoste**: pronostici ed eventi improbabili si accendono/spengono in `src/config/gameFeatures.js`.
- **Eventi improbabili**: ogni giocatore ne sceglie 3 entro la chiusura delle schedine (14:00); gli
  invitati segnalano "È successo!", l'admin conferma (o scattano da soli con una soglia di segnalazioni)
  e chi li aveva scelti riceve l'effetto sul punteggio.
- **Malus**: segnalati dagli invitati con un pulsante; con 3 persone diverse scattano da soli su un
  giocatore, una squadra o gli sposi (questi ultimi solo cronaca). L'admin può annullarli.
  Suggeriti in `src/config/gameEvents.js`. Dati nelle schede `Game Segnalazioni` e `Game Attivazioni`.
- Se un ospite cambia telefono: in *Giocatori → Link accesso* c'è il link che riapre il suo profilo.
- La voce "Game" nel menu compare solo su chi ha già aperto `/game` (flag `gameEnabled` in localStorage).

## Deploy su Vercel

1. Carica questa cartella in un repository GitHub (con `package.json` nella root).
2. Su Vercel: *Add New → Project* → importa il repository. Il preset **Vite** viene riconosciuto da solo.
3. In *Settings → Environment Variables* aggiungi le variabili elencate sopra.
4. *Deploy*. Ogni push genera un nuovo deploy.

`vercel.json` reindirizza tutte le rotte su `index.html` (così `/rsvp` e `/grazie` funzionano
anche se aperte direttamente) e mette in cache per un anno i file in `/assets/`.
