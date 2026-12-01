import { callScript, toBase64 } from '@/lib/rsvpApi'
import { wedding } from '@/config/wedding'

// Gioco (stile FantaSanremo): tutte le chiamate passano dall'Apps Script con action "game".
// Errori: GameError.code è il codice restituito dallo script (vedi gameErrorMessage).

export class GameError extends Error {
  constructor(code) {
    super(code)
    this.code = code
  }
}

async function call(op, payload = {}) {
  let result
  try {
    result = await callScript({ action: 'game', op, ...payload })
  } catch {
    throw new GameError('network')
  }
  if (!result.ok) throw new GameError(result.error || 'unknown')
  return result
}

// ---------- Giocatore ----------
// Il token identifica il profilo su questo telefono: chi lo possiede gioca come quel giocatore.
const TOKEN_KEY = 'gameToken'

export function readToken() {
  try { return localStorage.getItem(TOKEN_KEY) || '' } catch { return '' }
}

export function storeToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch { /* storage non disponibile */ }
}

export const fetchTable = codice => call('tavolo', { codice })
// Punti con la virgola quando servono (le azioni degli sposi valgono anche 0,5): 7 · 7,5 · -0,5
export const fmtPts = n => (Number.isInteger(Number(n)) ? String(n) : Number(n).toLocaleString('it-IT', { maximumFractionDigits: 1 }))
export const fmtSigned = n => (n > 0 ? '+' : '') + fmtPts(n)

export const register = (codice, nome, nickname, squadra, token, team) => call('registra', { codice, nome, nickname, squadra, token, team })
// Team sposa o team sposo (si sceglie una volta sola)
export const chooseTeam = (token, team) => call('team', { token, team }).then(r => r.stato)
// Scommessa su una domanda "sposo o sposa?": sposa | sposo | disaccordo
export const betQuestion = (token, contenuto, valore) => call('scommessa', { token, contenuto, valore }).then(r => r.stato)
export const chooseTeamName = (token, squadra) => call('squadra', { token, squadra }).then(r => r.stato)
export const fetchPlayerState = token => call('stato', { token }).then(r => r.stato)
export const sendPrediction = (token, contenuto, valore) => call('pronostico', { token, contenuto, valore }).then(r => r.stato)
// Missione completata con la foto di prova: compressa come nella pagina Foto (stessa risoluzione),
// poi inviata all'Apps Script che la salva nella cartella Drive e ne fa una polaroid in galleria.
export async function sendMission(token, contenuto, photo) {
  if (!photo) throw new GameError('foto_obbligatoria')
  let file = photo
  let takenAt = null
  try {
    // caricata solo qui: la compressione (e il decoder HEIC) pesano parecchio
    const { compressImage } = await import('@/lib/compressImage')
    ;({ file, takenAt } = await compressImage(photo))
  } catch { /* si carica l'originale */ }
  if (file.size > wedding.photos.maxUploadMb * 1024 * 1024) throw new GameError('troppo_grande')
  const foto = { nome: file.name, mime: file.type, dati: await toBase64(file), scattata: takenAt || '' }
  return call('missione', { token, contenuto, foto }).then(r => r.stato)
}
export const toggleEvent = (token, contenuto, scelto) => call('evento', { token, contenuto, scelto }).then(r => r.stato)
// "È successo!" su un evento o un malus. Restituisce { applicato, stato }.
export const report = (token, contenuto, bersaglio = '') => call('segnala', { token, contenuto, bersaglio })

// ---------- Admin (password della dashboard /admin) ----------
export function adminCall(password, op, payload = {}) {
  return call(`admin_${op}`, { password, ...payload })
}

// Link personale del QR di un tavolo e link di accesso di un giocatore (per cambiare telefono)
// Come si presenta una squadra: emoji + nome scelto (o, finché manca, il nome del tavolo)
export const teamLabel = t => [t?.emoji, t?.squadra || t?.nome].filter(Boolean).join(' ')

// Anteprima di una foto salvata su Drive (stessa forma usata dalla galleria)
export { driveThumbUrl as driveThumb } from '@/lib/driveUrls'

// Icona di una missione: URL https di un'immagine, altrimenti emoji (o quella predefinita)
export const iconIsImage = icona => /^https:\/\//i.test(icona || '')

export const tableUrl = codice => `${location.origin}/game?t=${encodeURIComponent(codice)}`
export const accessUrl = token => `${location.origin}/game?k=${encodeURIComponent(token)}`

const MESSAGES = {
  network: 'Connessione non riuscita. Riprova tra poco.',
  unauthorized: 'Password non valida.',
  team_non_valido: 'Scegli il team della sposa o dello sposo.',
  team_gia_scelto: 'Hai già scelto il tuo team.',
  domanda_risolta: 'Gli sposi hanno già risposto: scommesse chiuse.',
  esito_non_valido: 'Risposta non valida.',
  not_configured: 'Password non ancora impostata: esegui generaPasswordAdmin() in Apps Script.',
  op_sconosciuta: "L'Apps Script non conosce ancora il gioco: aggiorna lo script e ripubblicalo.",
  tavolo_non_trovato: 'Tavolo non trovato: inquadra di nuovo il QR sul tuo tavolo.',
  registrazioni_chiuse: 'Le iscrizioni al gioco sono chiuse.',
  gia_registrato: 'Questo telefono ha già un profilo.',
  nome_non_valido: 'Scegli il tuo nome dalla lista del tavolo.',
  nome_gia_registrato: 'Questa persona si è già registrata. Se sei tu, chiedi agli sposi di recuperare il tuo profilo.',
  nickname_non_valido: 'Il nickname deve avere da 2 a 20 caratteri.',
  nickname_in_uso: 'Nickname già usato al tuo tavolo: scegline un altro.',
  non_registrato: 'Profilo non trovato.',
  squadra_non_valida: 'Il nome della squadra deve avere da 2 a 30 caratteri.',
  squadra_in_uso: "Un'altra squadra ha già questo nome: scegline un altro.",
  squadra_gia_scelta: 'La tua squadra ha già un nome.',
  gioco_chiuso: 'Il gioco è in pausa: riprova più tardi.',
  contenuto_non_trovato: 'Elemento non trovato: aggiorna la pagina.',
  contenuto_chiuso: 'Tempo scaduto: non si può più giocare qui.',
  opzione_non_valida: 'Opzione non valida.',
  gia_inviata: 'Hai già completato questa missione.',
  foto_obbligatoria: 'Per completare la missione serve una foto.',
  missione_scaduta: 'Tempo scaduto per questa missione.',
  troppo_grande: `La foto è troppo grande (massimo ${wedding.photos.maxUploadMb} MB).`,
  file_vuoto: 'La foto è vuota: scegline un’altra.',
  tavolo_con_missioni: 'Il tavolo ha missioni dedicate: toglile prima di eliminarlo.',
  icona_non_valida: 'Icona non valida: usa un’emoji o un link https a un’immagine.',
  eventi_chiusi: 'La scelta degli eventi è chiusa: dalle 14:00 non si possono più cambiare.',
  gia_attivato: 'Questo è già successo (non può ripetersi).',
  appena_applicato: 'Appena confermato! Per segnalarlo di nuovo aspetta 10 minuti.',
  gia_segnalato: 'L’hai già segnalato: servono altre 2 persone entro 20 minuti per confermarlo.',
  bersaglio_non_valido: 'Scegli a chi si riferisce.',
  limite_eventi:'Hai già scelto il numero massimo di eventi: togline uno per sceglierne un altro.',
  nome_tavolo_mancante: 'Dai un nome al tavolo.',
  tavolo_con_giocatori: 'Il tavolo ha giocatori registrati: eliminali prima.',
  tipo_non_valido: 'Formato non valido (per le missioni serve una fotografia).',
  tipo_non_modificabile: 'Il tipo non si può cambiare: crea un nuovo elemento.',
  titolo_mancante: 'Il titolo è obbligatorio.',
  opzioni_non_valide: 'Un pronostico deve avere da 2 a 4 risposte (diverse tra loro).',
  pronostico_con_risposte: 'Qualcuno ha già risposto: le risposte possibili non si possono più cambiare (titolo e punti sì).',
  pronostici_chiusi: 'Le schedine sono chiuse: dalle 14:00 non si possono più cambiare le risposte.',
  pronostici_ancora_aperti: 'Le schedine sono ancora aperte: i risultati si confermano dopo la chiusura.',
  esiti_incompleti: 'Scegli la risposta giusta per tutte le domande pubblicate.',
  stato_non_valido: 'Stato non valido.',
  giocata_non_trovata: 'Giocata non trovata: aggiorna.',
  gia_annullata: 'Questa missione è già stata annullata.',
  giocatore_non_trovato: 'Giocatore non trovato: aggiorna.',
  punti_mancanti: 'Indica i punti.',
  motivo_mancante: 'Indica il motivo.',
  non_trovato: 'Elemento non trovato: aggiorna.'
}

export function gameErrorMessage(error) {
  const code = error?.code || String(error?.message || error)
  if (code.startsWith('ospite_duplicato:')) return `${code.slice(17)} è già in un altro tavolo.`
  if (code.startsWith('ospite_registrato:')) return `${code.slice(18)} si è già registrato: non può essere tolto dal tavolo.`
  return MESSAGES[code] || `Errore: ${code}`
}
