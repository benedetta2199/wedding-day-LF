// Ambiente di prova completo: `npm run dev:test`
//   1. avvia un finto Google (esegue il vero google/apps-script.gs con fogli e Drive simulati)
//   2. al primo avvio lo riempie di dati di esempio (tavoli, giocatori, pronostici, missioni, eventi, malus, foto)
//   3. avvia il sito (Vite) raggiungibile anche dal telefono sulla stessa rete Wi-Fi
// I dati restano in test-env/data tra un avvio e l'altro. Per ricominciare da zero: `npm run dev:test:reset`.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { suggestedPredictions } from '../src/config/gamePredictions.js'
import { suggestedMissions } from '../src/config/gameMissions.js'
import { suggestedEvents } from '../src/config/gameEvents.js'
import { suggestedSposi } from '../src/config/gameSposi.js'

const require = createRequire(import.meta.url)
const { makeEnv } = require('./mock-google.cjs')

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DATA = path.join(ROOT, 'test-env', 'data')
const SCRIPT = path.join(ROOT, 'google', 'apps-script.gs')
const PASSWORD = 'test'
const GOOGLE_PORT = 8787
const SITE_PORT = 5190 // porta dedicata: non si scontra con altri progetti Vite (5173)

if (process.argv.includes('--reset')) {
  fs.rmSync(DATA, { recursive: true, force: true })
  console.log('Dati di prova cancellati: si riparte da zero.')
}
if (!fs.existsSync(SCRIPT)) {
  console.error(`Manca ${SCRIPT}: serve il codice dell'Apps Script (cartella google/).`)
  process.exit(1)
}

const google = makeEnv({ scriptPath: SCRIPT, dataDir: DATA, password: PASSWORD })
if (google.isNew) seed()

// ---------- Finto Google: Web App (/exec) e file di Drive (/files/<id>) ----------
http.createServer((req, res) => {
  if (req.method === 'GET' && req.url.startsWith('/files/')) {
    const f = google.file(decodeURIComponent(req.url.slice(7).split('?')[0]))
    if (!f || f.trashed) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, { 'Content-Type': f.mime || 'application/octet-stream', 'Cache-Control': 'max-age=3600' }).end(f.bytes)
    return
  }
  let body = ''
  req.on('data', d => (body += d))
  req.on('end', () => {
    let result
    try {
      result = body ? google.post(JSON.parse(body)) : { ok: true, servizio: 'finto Google' }
    } catch (error) {
      console.error(error)
      result = { ok: false, error: String(error) }
    }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result))
  })
}).listen(GOOGLE_PORT, () => start())

// ---------- Sito ----------
function start() {
  const vite = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
  const child = spawn(process.execPath, [vite, '--host', '--port', String(SITE_PORT), '--strictPort'], {
    cwd: ROOT,
    stdio: 'inherit',
    env: {
      ...process.env,
      MOCK_GOOGLE_PORT: String(GOOGLE_PORT),
      VITE_RSVP_ENDPOINT: '/mock-google/exec',
      VITE_DRIVE_FILES_URL: '/mock-google/files'
    }
  })
  child.on('exit', code => process.exit(code ?? 0))
  setTimeout(printGuide, 1500)
}

function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) return a.address
  }
  return 'localhost'
}

function printGuide() {
  const base = `http://${lanAddress()}:${SITE_PORT}`
  const state = google.post({ action: 'game', op: 'admin_stato', password: PASSWORD })
  const line = '─'.repeat(64)
  console.log(`\n${line}\n  AMBIENTE DI PROVA PRONTO (dati finti, niente Google vero)\n${line}`)
  console.log(`  Area admin:   ${base}/game/admin     password: ${PASSWORD}`)
  console.log(`  Galleria:     ${base}/foto`)
  console.log('  Link dei tavoli (come i QR) — aprili dal telefono sulla stessa Wi-Fi:')
  for (const t of state.tavoli) {
    const liberi = t.ospiti.filter(o => !state.giocatori.some(g => g.tavolo === t.codice && g.nome === o))
    console.log(`   ${t.emoji} ${t.nome.padEnd(16)} ${base}/game?t=${t.codice}   liberi: ${liberi.join(', ')}`)
  }
  console.log(`  Dati salvati in test-env/data · ricominciare da zero: npm run dev:test:reset\n${line}\n`)
}

// ---------- Dati di esempio (solo al primo avvio) ----------
function seed() {
  const call = data => {
    const r = google.post(data)
    if (!r.ok) throw new Error(`${data.op || data.action}: ${r.error}`)
    return r
  }
  const admin = (op, extra = {}) => call({ action: 'game', op: 'admin_' + op, password: PASSWORD, ...extra })
  const play = (op, extra = {}) => call({ action: 'game', op, ...extra })
  const pick = (list, n) => [...list].sort(() => Math.random() - 0.5).slice(0, n)

  // schedine aperte ancora per 2 ore: si può giocare subito
  admin('impostazioni', { impostazioni: { scadenzaPronostici: Date.now() + 2 * 3600e3, maxEventi: 3 } })

  const TAVOLI = [
    { nome: 'Tavolo Ulivo', emoji: '🫒', ospiti: ['Mario Rossi', 'Giulia Bianchi', 'Paolo Neri', 'Ospite Prova 1', 'Ospite Prova 2'] },
    { nome: 'Tavolo Limone', emoji: '🍋', ospiti: ['Luca Verdi', 'Anna Neri', 'Marco Conti', 'Ospite Prova 3', 'Ospite Prova 4'] },
    { nome: 'Tavolo Rosa', emoji: '🌹', ospiti: ['Sara Galli', 'Elena Russo', 'Davide Ferri', 'Ospite Prova 5', 'Ospite Prova 6'] },
    { nome: 'Tavolo Girasole', emoji: '🌻', ospiti: ['Chiara Moretti', 'Luca Bruno', 'Ospite Prova 7', 'Ospite Prova 8'] }
  ]
  TAVOLI.forEach(t => admin('tavolo', { tavolo: t }))

  // tutti i contenuti suggeriti, pubblicati
  admin('importa_pronostici', { domande: suggestedPredictions })
  admin('importa_missioni', suggestedMissions)
  admin('importa_sposi', suggestedSposi)
  let s = admin('importa_eventi', suggestedEvents)
  s.contenuti.forEach(c => {
    const contenuto = { ...c, stato: 'aperto', punti: c.tipo === 'malus' ? Math.abs(c.punti) : c.punti }
    admin('contenuto', { contenuto })
  })
  s = admin('stato')
  const tavoli = Object.fromEntries(s.tavoli.map(t => [t.nome, t.codice]))
  const contenuti = s.contenuti
  const pronostici = contenuti.filter(c => c.tipo === 'pronostico')
  const eventi = contenuti.filter(c => c.tipo === 'evento')

  // giocatori finti (il Tavolo Girasole resta vuoto: il primo che entra sceglie il nome della squadra)
  const FINTI = [
    ['Tavolo Ulivo', 'Mario Rossi', 'SuperMario', 'I Leoni del Buffet'],
    ['Tavolo Ulivo', 'Giulia Bianchi', 'Giuly'],
    ['Tavolo Ulivo', 'Paolo Neri', 'Paolino'],
    ['Tavolo Limone', 'Luca Verdi', 'Lucky', 'Limoni Ribelli'],
    ['Tavolo Limone', 'Anna Neri', 'Annina'],
    ['Tavolo Rosa', 'Sara Galli', 'Saretta', 'Rose Scatenate'],
    ['Tavolo Rosa', 'Elena Russo', 'Lena']
  ]
  const foto = ['foto-sposi.png', 'agriturismo.png', 'santuario-longiano.png', 'cerimonia-interno.jpg']
    .map(n => path.join(ROOT, 'src', 'assets', 'img', n))
    .filter(f => fs.existsSync(f))

  const giocatori = FINTI.map(([tavolo, nome, nickname, squadra], i) => {
    const { token } = play('registra', { codice: tavoli[tavolo], nome, nickname, squadra, team: i % 2 ? 'sposo' : 'sposa' })
    pick(pronostici, pronostici.length - 1).forEach(p => play('pronostico', { token, contenuto: p.id, valore: pick(p.opzioni, 1)[0] }))
    pick(eventi, 3).forEach(e => play('evento', { token, contenuto: e.id, scelto: true }))
    // qualche missione completata con una foto di esempio (in galleria diventa una polaroid)
    if (foto.length && i % 2 === 0) {
      // solo missioni della sua schedina o segrete del suo tavolo
      const { stato } = play('stato', { token })
      const visibili = stato.contenuti.filter(c => c.tipo === 'missione')
      pick(visibili, 2).forEach((m, k) => {
        const file = foto[(i + k) % foto.length]
        play('missione', {
          token, contenuto: m.id,
          foto: { nome: path.basename(file), mime: file.endsWith('.jpg') ? 'image/jpeg' : 'image/png', dati: fs.readFileSync(file).toString('base64') }
        })
      })
    }
    return { token, nickname }
  })

  // team sposi: due azioni successe e tre risposte degli sposi
  const azioni = contenuti.filter(c => c.tipo === 'azione')
  const domande = contenuti.filter(c => c.tipo === 'domanda')
  admin('attiva', { contenuto: azioni.find(c => c.titolo === 'Fa un brindisi').id, bersaglio: 's:sposa' })
  admin('attiva', { contenuto: azioni.find(c => c.titolo === 'Si commuove').id, bersaglio: 's:sposo' })
  ;['sposo', 'sposa', 'entrambi'].forEach((esito, i) => admin('esito_sposi', { id: domande[i].id, esito }))

  // un bonus di squadra, un malus scattato con 3 segnalazioni e uno in corso
  admin('punti', { tavoli: [tavoli['Tavolo Limone']], punti: 20, motivo: 'Coro più intonato' })
  const bicchiere = contenuti.find(c => c.tipo === 'malus' && c.bersaglio === 'giocatore')
  if (bicchiere) {
    const stato = admin('stato')
    const paolo = stato.giocatori.find(g => g.nickname === 'Paolino')
    const lena = stato.giocatori.find(g => g.nickname === 'Lena')
    giocatori.slice(0, 3).forEach(g => play('segnala', { token: g.token, contenuto: bicchiere.id, bersaglio: 'g:' + paolo.id }))
    play('segnala', { token: giocatori[3].token, contenuto: bicchiere.id, bersaglio: 'g:' + lena.id })
  }
  console.log(`Dati di esempio creati: ${TAVOLI.length} tavoli, ${giocatori.length} giocatori finti, ${contenuti.length} contenuti.`)
}
