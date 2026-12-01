# Provare il gioco in locale

Si può provare tutto il sito e il gioco sul proprio PC (e dal telefono) **senza toccare Google**:
un finto Google esegue il vero `google/apps-script.gs` con fogli e Drive simulati.

## 1. Avvio

```bash
npm install          # solo la prima volta
npm run dev:test     # avvia finto Google + sito
```

Nel terminale compare un riquadro con:

- **Area admin** → `http://<IP-del-PC>:5190/game/admin` · password **`test`**
- **Link dei tavoli** (sono gli stessi link dei QR) con i nomi ancora liberi
- **Galleria** → `/foto`

Al primo avvio vengono creati dati di esempio: 4 tavoli, 7 giocatori finti con pronostici,
eventi e missioni (con foto), tutte le domande/missioni/eventi/malus suggeriti, un bonus di squadra
e un malus già scattato. Il *Tavolo Girasole* è vuoto: chi entra per primo sceglie il nome della squadra.

| Comando | A cosa serve |
|---|---|
| `npm run dev:test` | avvia (i dati restano in `test-env/data` tra un avvio e l'altro) |
| `npm run dev:test:reset` | cancella i dati di prova e riparte da zero |
| `npm run test:backend` | test automatici del backend (deve stampare "Tutti i test passati") |

Per fermare tutto: `Ctrl + C` nel terminale.

## 2. Dal telefono

Il telefono deve essere sulla **stessa rete Wi-Fi** del PC. Apri dal telefono uno dei *link dei tavoli*
stampati nel terminale (oppure apri l'area admin dal PC con l'indirizzo `http://<IP>:5190/...`,
vai su **Tavoli** e inquadra il QR col telefono: i QR contengono l'indirizzo con cui hai aperto l'admin).

Se il telefono non si collega: Windows può chiedere di consentire Node.js sulla rete privata
(accetta), oppure controlla che il PC non sia su una rete "pubblica".

## 3. Cosa provare (percorso consigliato)

1. **Registrazione** — apri il link del *Tavolo Girasole*, scegli un nome, un nickname e il nome
   della squadra. Riprova con lo stesso nome da un'altra finestra in incognito: deve rifiutarlo.
2. **Pronostici** — rispondi alle domande; le risposte si salvano subito e si possono cambiare.
3. **Eventi** — scegline 3 (il quarto è bloccato). Premi "È successo!" su uno.
4. **Missioni** — nella scheda *Missioni* c'è la tua schedina (10 estratte a sorte + la casella bonus),
   in *Segrete* le 5 del tavolo con i progressi dei compagni. Tocca una casella → scegli una foto →
   *Invia la foto e completa*.
   Con la validazione automatica i punti arrivano subito e la polaroid compare in **/foto**.
5. **Malus** — *Segnala* → scegli un giocatore. Servono 3 persone diverse: usa 3 finestre in incognito
   (3 giocatori) oppure conferma dall'admin.
6. **Classifica** — Squadre (podio), Giocatori, Il mio tavolo. Lasciala aperta su un telefono e
   assegna punti dall'admin: entro ~15 secondi le righe scivolano nella nuova posizione.
7. **Admin** (password `test`):
   - *Panoramica*: numeri del gioco e classifiche con distacco dal primo.
   - *Pronostici*: **Blocca** le schedine (i giocatori non possono più rispondere), scegli le risposte
     giuste e premi **Conferma tutti i pronostici** → i punti arrivano a tutti.
   - *Missioni*: passa a validazione **manuale**, invia una missione dal telefono e approvala/rifiutala.
   - *Eventi e malus*: conferma un evento segnalato, annulla un malus e ripristinalo.
   - *Tavoli*: QR, *Bonus/Malus squadra*.
   - *Giocatori*: bonus/malus manuali, *Link accesso* (per un ospite che cambia telefono).
   - *Foto*: nascondi una didascalia, togli una foto (se era una prova di missione, la missione
     viene rifiutata e i punti tolti).
   - *Registro*: lo storico di tutto quello che hai fatto.

Per simulare **le 14:00**: in *Pronostici* imposta la chiusura a un orario già passato, oppure usa
*Bloccate (chiuse)*.

## 4. Prova con Google vero (prima del matrimonio)

1. Copia tutto `google/apps-script.gs` nell'editor di Apps Script e salva.
2. *Esegui il deployment → Gestisci deployment → modifica → Nuova versione → Esegui il deployment*
   (l'URL resta lo stesso).
3. Avvia il sito normale con `npm run dev` (usa `VITE_RSVP_ENDPOINT` di `.env.local`) e rifai il percorso:
   le schede `Game …` compaiono da sole nel foglio Google, le foto delle missioni nella cartella Drive.
4. A fine prova cancella dal foglio le righe di prova (o le schede `Game …`, si ricreano vuote).

## Note

- In modalità prova le foto stanno in `test-env/data/drive` (non vanno su Google).
- `test-env/data` è escluso da git.
- Le immagini delle missioni di esempio sono quelle in `src/assets/img`.
