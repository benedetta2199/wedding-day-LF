// Test automatici del backend del gioco (google/apps-script.gs) su un finto Google.
// Avvio: npm run test:backend
const path = require('path')
const SCRIPT = path.join(__dirname, '..', 'google', 'apps-script.gs')
const assert = require('assert')
const { makeEnv } = require('./mock-google.cjs')
const { post, sheets, drive } = makeEnv({ scriptPath: SCRIPT })
const FOTO = { nome: 'prova.jpg', mime: 'image/jpeg', dati: Buffer.from('jpegdata').toString('base64') }
const pensieri = () => sheets['Pensieri'].rows.slice(1)

const g = (op, extra = {}) => post({ action: 'game', op, ...extra })
const a = (op, extra = {}) => g('admin_' + op, { password: 'pw', ...extra })
const ok = r => { assert.ok(r.ok, JSON.stringify(r)); return r }
const err = (r, code) => assert.strictEqual(r.error, code, JSON.stringify(r))

// admin auth
err(g('admin_stato', { password: 'no' }), 'unauthorized')

// tavoli
let s = ok(a('tavolo', { tavolo: { nome: 'Ulivo', emoji: '🫒', ospiti: ['Mario Rossi', 'Giulia Bianchi', '=SOMMA(1)'] } }))
assert.strictEqual(s.tavoli[0].emoji, '🫒')
assert.strictEqual(s.tavoli[0].squadra, '')
s = ok(a('tavolo', { tavolo: { nome: 'Quercia', ospiti: ['Luca Verdi', 'Anna Neri'] } }))
assert.strictEqual(s.tavoli.length, 2)
err(a('tavolo', { tavolo: { nome: 'X', ospiti: ['mario rossi'] } }), 'ospite_duplicato:Mario Rossi (Ulivo)')
const [ulivo, quercia] = s.tavoli
assert.match(ulivo.codice, /^[A-Z2-9]{6}$/)
assert.ok(ulivo.ospiti.includes('=SOMMA(1)'), 'formula salvata come testo')

// registrazione
let t = ok(g('tavolo', { codice: ulivo.codice.toLowerCase() }))
assert.strictEqual(t.ospiti.length, 3)
err(g('tavolo', { codice: 'ZZZZZZ' }), 'tavolo_non_trovato')
// il primo del tavolo deve scegliere il nome della squadra
err(g('registra', { codice: ulivo.codice, nome: 'mario rossi', nickname: 'SuperMario' }), 'squadra_non_valida')
const r1 = ok(g('registra', { codice: ulivo.codice, nome: 'mario rossi', nickname: 'SuperMario', squadra: '  I  Leoni ' }))
assert.strictEqual(r1.stato.profilo.tavolo.squadra, 'I Leoni')
assert.strictEqual(r1.stato.profilo.tavolo.emoji, '🫒')
assert.strictEqual(ok(g('tavolo', { codice: ulivo.codice })).tavolo.squadra, 'I Leoni')
err(g('squadra', { token: r1.token, squadra: 'Altro' }), 'squadra_gia_scelta')
err(g('registra', { codice: ulivo.codice, nome: 'Mario Rossi', nickname: 'Altro' }), 'nome_gia_registrato')
err(g('registra', { codice: ulivo.codice, nome: 'Giulia Bianchi', nickname: 'supermario' }), 'nickname_in_uso')
err(g('registra', { codice: ulivo.codice, nome: 'Luca Verdi', nickname: 'Luca' }), 'nome_non_valido')
err(g('registra', { codice: ulivo.codice, nome: 'Giulia Bianchi', nickname: 'G', }), 'nickname_non_valido')
err(g('registra', { codice: ulivo.codice, nome: 'Giulia Bianchi', nickname: 'Giuly', token: r1.token }), 'gia_registrato')
// gli altri non cambiano il nome già scelto
const r2 = ok(g('registra', { codice: ulivo.codice, nome: 'Giulia Bianchi', nickname: 'Giuly', squadra: 'Ignorato' }))
assert.strictEqual(r2.stato.profilo.tavolo.squadra, 'I Leoni')
err(g('registra', { codice: quercia.codice, nome: 'Luca Verdi', nickname: 'Luca', squadra: 'i leoni' }), 'squadra_in_uso')
const r3 = ok(g('registra', { codice: quercia.codice, nome: 'Luca Verdi', nickname: 'SuperMario', squadra: 'Le Querce' })) // altro tavolo: ok
t = ok(g('tavolo', { codice: ulivo.codice }))
assert.deepStrictEqual(t.ospiti.map(o => o.libero), [false, false, true])
assert.strictEqual(r1.stato.profilo.tavolo.nome, 'Ulivo')

// non si può togliere un registrato dal tavolo
err(a('tavolo', { tavolo: { codice: ulivo.codice, nome: 'Ulivo', ospiti: ['Giulia Bianchi'] } }), 'ospite_registrato:Mario Rossi')
err(a('elimina_tavolo', { codice: ulivo.codice }), 'tavolo_con_giocatori')

// admin: correggere / svuotare il nome della squadra
const ospitiUlivo = ['Mario Rossi', 'Giulia Bianchi', '=SOMMA(1)']
err(a('tavolo', { tavolo: { codice: ulivo.codice, nome: 'Ulivo', emoji: '🫒', squadra: 'Le Querce', ospiti: ospitiUlivo } }), 'squadra_in_uso')
s = ok(a('tavolo', { tavolo: { codice: ulivo.codice, nome: 'Ulivo', emoji: '🍋', squadra: '', ospiti: ospitiUlivo } }))
assert.deepStrictEqual([s.tavoli[0].emoji, s.tavoli[0].squadra], ['🍋', ''])
err(g('squadra', { token: r2.token, squadra: 'x' }), 'squadra_non_valida')
let st0 = ok(g('squadra', { token: r2.token, squadra: 'Limoni Ribelli' })).stato
assert.strictEqual(st0.profilo.tavolo.squadra, 'Limoni Ribelli')
assert.strictEqual(st0.classifica.tavoli.find(t => t.codice === ulivo.codice).squadra, 'Limoni Ribelli')
assert.strictEqual(st0.classifica.giocatori.find(x => x.id === r1.stato.profilo.id).emoji, '🍋')

// contenuti
s = ok(a('contenuto', { contenuto: { tipo: 'pronostico', titolo: 'Primo ballo?', opzioni: ['Valzer', 'Rock'], punti: 10, stato: 'aperto' } }))
s = ok(a('contenuto', { contenuto: { tipo: 'missione', titolo: 'Selfie con la sposa', punti: 5, stato: 'aperto' } }))
s = ok(a('contenuto', { contenuto: { tipo: 'evento', titolo: 'Lo sposo piange', punti: 8, stato: 'aperto' } }))
s = ok(a('contenuto', { contenuto: { tipo: 'evento', titolo: 'Torta cade', punti: 20, stato: 'aperto' } }))
s = ok(a('contenuto', { contenuto: { tipo: 'malus', titolo: 'Telefono a tavola', punti: 3, stato: 'aperto' } }))
s = ok(a('contenuto', { contenuto: { tipo: 'pronostico', titolo: 'Bozza', opzioni: ['a', 'b'], punti: 1 } }))
err(a('contenuto', { contenuto: { tipo: 'pronostico', titolo: 'x', opzioni: ['a'], punti: 1 } }), 'opzioni_non_valide')
err(a('contenuto', { contenuto: { tipo: 'pronostico', titolo: 'x', opzioni: ['a', 'b', 'c', 'd', 'e'], punti: 1 } }), 'opzioni_non_valide')
// (bonus delle missioni spenti qui: hanno test propri in fondo)
ok(a('impostazioni', { impostazioni: { scadenzaPronostici: Date.now() + 3600e3, bonusSchedina: 0, raddoppioSegrete: false } }))
const byTitle = t => s.contenuti.find(c => c.titolo === t)
const pron = byTitle('Primo ballo?'), miss = byTitle('Selfie con la sposa'), ev1 = byTitle('Lo sposo piange'), ev2 = byTitle('Torta cade'), mal = byTitle('Telefono a tavola')
assert.strictEqual(mal.punti, -3)

let st = ok(g('stato', { token: r1.token })).stato
assert.strictEqual(st.contenuti.length, 5, 'bozza nascosta')

// pronostici
err(g('pronostico', { token: r1.token, contenuto: pron.id, valore: 'Tango' }), 'opzione_non_valida')
ok(g('pronostico', { token: r1.token, contenuto: pron.id, valore: 'Rock' }))
st = ok(g('pronostico', { token: r1.token, contenuto: pron.id, valore: 'Valzer' })).stato // cambia idea
assert.strictEqual(st.contenuti.find(c => c.id === pron.id).mia, 'Valzer')
ok(g('pronostico', { token: r2.token, contenuto: pron.id, valore: 'Rock' }))
err(g('pronostico', { token: 'falso', contenuto: pron.id, valore: 'Rock' }), 'non_registrato')

// missioni
// validazione manuale: la missione resta in attesa e la polaroid nascosta
ok(a('impostazioni', { impostazioni: { validazioneMissioni: 'manuale' } }))
err(g('missione', { token: r1.token, contenuto: miss.id }), 'foto_obbligatoria')
err(g('missione', { token: r1.token, contenuto: miss.id, foto: { ...FOTO, mime: 'video/mp4', nome: 'v.mp4' } }), 'tipo_non_valido')
let stM = ok(g('missione', { token: r1.token, contenuto: miss.id, foto: FOTO })).stato
assert.strictEqual(stM.contenuti.find(c => c.id === miss.id).mia.stato, 'in_attesa')
let pz = pensieri().at(-1)
assert.deepStrictEqual([pz[1], pz[2], pz[3]], ['🍋 SuperMario', 'Sfida completata: Selfie con la sposa', true])
assert.strictEqual(pz[4], stM.contenuti.find(c => c.id === miss.id).mia.foto)
const driveCount = drive.length
err(g('missione', { token: r1.token, contenuto: miss.id, foto: FOTO }), 'gia_inviata')
assert.strictEqual(drive.length, driveCount, 'nessun file se già inviata')

// eventi con limite 1
ok(a('impostazioni', { impostazioni: { maxEventi: 1 } }))
ok(g('evento', { token: r1.token, contenuto: ev1.id, scelto: true }))
err(g('evento', { token: r1.token, contenuto: ev2.id, scelto: true }), 'limite_eventi')
ok(g('evento', { token: r1.token, contenuto: ev1.id, scelto: false }))
ok(g('evento', { token: r1.token, contenuto: ev2.id, scelto: true }))
ok(g('evento', { token: r3.token, contenuto: ev1.id, scelto: true }))

// gioco in pausa
ok(a('impostazioni', { impostazioni: { aperto: false } }))
err(g('evento', { token: r2.token, contenuto: ev1.id, scelto: true }), 'gioco_chiuso')
ok(a('impostazioni', { impostazioni: { aperto: true } }))

// risoluzioni admin
// risposte bloccate se qualcuno ha già giocato (titolo e punti invece si possono cambiare)
err(a('contenuto', { contenuto: { id: pron.id, tipo: 'pronostico', titolo: 'Primo ballo?', opzioni: ['Valzer', 'Rock', 'Tango'], punti: 10, stato: 'aperto' } }), 'pronostico_con_risposte')
ok(a('contenuto', { contenuto: { id: pron.id, tipo: 'pronostico', titolo: 'Primo ballo degli sposi?', opzioni: ['Valzer', 'Rock'], punti: 10, stato: 'aperto' } }))
// il singolo esito non vale per i pronostici; prima delle 14 non si confermano
err(a('esito', { id: pron.id, esito: 'Valzer' }), 'op_sconosciuta')
err(a('esiti', { esiti: { [pron.id]: 'Valzer' } }), 'pronostici_ancora_aperti')
// alle 14 le schedine si bloccano
ok(a('impostazioni', { impostazioni: { scadenzaPronostici: Date.now() - 1000 } }))
err(g('pronostico', { token: r1.token, contenuto: pron.id, valore: 'Rock' }), 'pronostici_chiusi')
assert.strictEqual(ok(g('stato', { token: r1.token })).stato.impostazioni.pronosticiChiusi, true)
err(a('esiti', { esiti: {} }), 'esiti_incompleti')
err(a('esiti', { esiti: { [pron.id]: 'Tango' } }), 'opzione_non_valida')
s = ok(a('esiti', { esiti: { [pron.id]: 'Valzer' } }))
const mission = s.giocate.find(x => x.contenuto === miss.id)
ok(a('missione', { id: mission.id, stato: 'confermata' }))
assert.strictEqual(pensieri().find(r => r[4] === mission.valore)[3], false, 'polaroid visibile dopo approvazione')
// dopo le 14 la scelta degli eventi è bloccata; l'admin conferma che l'evento è accaduto
err(g('evento', { token: r2.token, contenuto: ev2.id, scelto: true }), 'eventi_chiusi')
ok(a('attiva', { contenuto: ev2.id }))
err(a('attiva', { contenuto: ev2.id }), 'gia_attivato') // una sola volta di default
err(g('pronostico', { token: r2.token, contenuto: pron.id, valore: 'Valzer' }), 'pronostici_chiusi')
s = ok(a('punti', { giocatori: [r1.stato.profilo.id], contenuto: mal.id }))
s = ok(a('punti', { giocatori: [r2.stato.profilo.id, r3.stato.profilo.id], punti: 2, motivo: 'Simpatia' }))

st = ok(g('stato', { token: r1.token })).stato
// Mario: pronostico 10 + missione 5 + evento 20 - malus 3 = 32
assert.strictEqual(st.profilo.totale, 32, JSON.stringify(st.profilo.storico))
assert.strictEqual(st.profilo.posizione, 1)
assert.deepStrictEqual(st.classifica.tavoli.map(t => [t.nome, t.punti]), [['Ulivo', 34], ['Quercia', 2]])
assert.strictEqual(st.profilo.storico.filter(x => x.tipo === 'malus').length, 1)

// annullare l'esito toglie i punti
ok(a('esiti', { annulla: true }))
st = ok(g('stato', { token: r1.token })).stato
assert.strictEqual(st.profilo.totale, 22)

// admin: nickname, nuovo accesso, eliminazione
err(a('nickname', { id: r2.stato.profilo.id, nickname: 'SUPERMARIO' }), 'nickname_in_uso')
ok(a('nickname', { id: r2.stato.profilo.id, nickname: 'Giulietta' }))
ok(a('nuovo_accesso', { id: r2.stato.profilo.id }))
err(g('stato', { token: r2.token }), 'non_registrato')
s = ok(a('elimina_giocatore', { id: r1.stato.profilo.id }))
assert.ok(!s.giocate.some(x => x.giocatore === r1.stato.profilo.id))
assert.ok(!s.punti.some(x => x.giocatore === r1.stato.profilo.id))
ok(g('registra', { codice: ulivo.codice, nome: 'Mario Rossi', nickname: 'Mario2' })) // nome di nuovo libero

// elimina contenuto con cascade
s = ok(a('elimina_contenuto', { id: ev1.id }))
assert.ok(!s.giocate.some(x => x.contenuto === ev1.id))

// scheda Tavoli di una versione precedente (3 colonne): si aggiornano le intestazioni
{
  const { post: post2, sheets } = makeEnv({ scriptPath: SCRIPT })
  post2({ action: 'game', op: 'admin_stato', password: 'pw' })
  const sh = sheets['Game Tavoli']
  sh.rows.length = 0
  sh.rows.push(['Codice', 'Nome', 'Ospiti'], ['ABC234', 'Vecchio', 'Tizio'])
  const r = post2({ action: 'game', op: 'admin_stato', password: 'pw' }) // rilettura dal foglio
  assert.ok(r.ok, JSON.stringify(r))
  assert.deepStrictEqual([r.tavoli[0].emoji, r.tavoli[0].squadra], ['', ''])
  // scrivere un tavolo vecchio riempie le colonne nuove
  const w = post2({ action: 'game', op: 'admin_tavolo', password: 'pw', tavolo: { codice: 'ABC234', nome: 'Vecchio', emoji: '🎉', ospiti: ['Tizio'] } })
  assert.strictEqual(w.tavoli[0].emoji, '🎉')
}

// domande suggerite: importate come bozze, senza doppioni
{
  const domande = [{ titolo: 'Partirà un trenino?', opzioni: ['Sì', 'No'], punti: 5 }, { titolo: 'Chi ballerà per primo?', opzioni: ['A', 'B', 'C'], punti: 10 }]
  let r = ok(a('importa_pronostici', { domande }))
  r = ok(a('importa_pronostici', { domande }))
  const imp = r.contenuti.filter(c => c.titolo === 'Partirà un trenino?')
  assert.strictEqual(imp.length, 1)
  assert.deepStrictEqual([imp[0].stato, imp[0].opzioni, imp[0].punti], ['bozza', ['Sì', 'No'], 5])
}

// ---------- Missioni: automatiche, per tavolo, scadenza, rifiuto ----------
{
  ok(a('impostazioni', { impostazioni: { validazioneMissioni: 'automatica' } }))
  const tav = ok(a('stato')).tavoli
  const [ul, qu] = [tav.find(t => t.nome === 'Ulivo'), tav.find(t => t.nome === 'Quercia')]
  let s2 = ok(a('contenuto', { contenuto: { tipo: 'missione', titolo: 'Foto di gruppo', icona: '📸', punti: 7, stato: 'aperto', tavoli: [qu.codice] } }))
  s2 = ok(a('contenuto', { contenuto: { tipo: 'missione', titolo: 'Scaduta', punti: 3, stato: 'aperto', scadenza: Date.now() - 1000, tavoli: [qu.codice] } }))
  err(a('contenuto', { contenuto: { tipo: 'missione', titolo: 'x', punti: 1, tavoli: ['NOPE99'] } }), 'tavolo_non_trovato')
  err(a('contenuto', { contenuto: { tipo: 'missione', titolo: 'x', punti: 1, icona: 'javascript:alert(1)' } }), 'icona_non_valida')
  const grp = s2.contenuti.find(c => c.titolo === 'Foto di gruppo')
  const sca = s2.contenuti.find(c => c.titolo === 'Scaduta')
  assert.deepStrictEqual(grp.tavoli, [qu.codice])
  err(a('elimina_tavolo', { codice: qu.codice }), 'tavolo_con_giocatori')

  // Ulivo (Mario2, registrato dopo l'eliminazione di Mario) non la vede né la può completare
  const ulivoPlayer = ok(a('stato')).giocatori.find(x => x.tavolo === ul.codice)
  const tokUl = ulivoPlayer.token
  assert.ok(!ok(g('stato', { token: tokUl })).stato.contenuti.some(c => c.titolo === 'Foto di gruppo'))
  err(g('missione', { token: tokUl, contenuto: grp.id, foto: FOTO }), 'contenuto_non_trovato')

  const quercia = ok(g('stato', { token: r3.token })).stato // r3 = tavolo Quercia
  assert.ok(quercia.contenuti.some(c => c.titolo === 'Foto di gruppo'))
  err(g('missione', { token: r3.token, contenuto: sca.id, foto: FOTO }), 'missione_scaduta')

  // automatica: punti subito e polaroid visibile
  const before = quercia.profilo.totale
  const after = ok(g('missione', { token: r3.token, contenuto: grp.id, foto: FOTO })).stato
  const mia = after.contenuti.find(c => c.id === grp.id)
  assert.strictEqual(mia.mia.stato, 'confermata')
  assert.strictEqual(mia.icona, '📸')
  assert.strictEqual(mia.segreta, true)
  assert.strictEqual(after.profilo.totale, before + 7)
  const row = pensieri().find(r => r[4] === mia.mia.foto)
  assert.deepStrictEqual([row[1], row[3]], ['SuperMario', false])
  err(g('missione', { token: r3.token, contenuto: grp.id, foto: FOTO }), 'gia_inviata')

  // l'admin la rifiuta: punti tolti, polaroid nascosta, il giocatore può riprovare
  const gioc = ok(a('stato')).giocate.find(x => x.contenuto === grp.id)
  ok(a('missione', { id: gioc.id, stato: 'rifiutata' }))
  assert.strictEqual(pensieri().find(r => r[4] === mia.mia.foto)[3], true)
  assert.strictEqual(ok(g('stato', { token: r3.token })).stato.profilo.totale, before)
  const retry = ok(g('missione', { token: r3.token, contenuto: grp.id, foto: FOTO })).stato
  assert.strictEqual(retry.profilo.totale, before + 7)
  assert.strictEqual(ok(a('stato')).giocate.filter(x => x.contenuto === grp.id).length, 1, 'una sola giocata')

  // l'admin annulla la missione (foto che non c'entra): niente punti della missione e -5 di penalità
  const fotoBrutta = retry.contenuti.find(c => c.id === grp.id).mia.foto
  ok(a('annulla_missione', { id: gioc.id }))
  err(a('annulla_missione', { id: gioc.id }), 'gia_annullata')
  const annullata = ok(g('stato', { token: r3.token })).stato
  assert.strictEqual(annullata.profilo.totale, before - 5)
  assert.strictEqual(annullata.contenuti.find(c => c.id === grp.id).mia.stato, 'annullata')
  assert.strictEqual(pensieri().find(r => r[4] === fotoBrutta)[3], true, 'polaroid nascosta')
  // può riprovare con un'altra foto: la penalità resta
  const riprova = ok(g('missione', { token: r3.token, contenuto: grp.id, foto: FOTO })).stato
  assert.strictEqual(riprova.profilo.totale, before + 7 - 5)
  // annullata per errore e riapprovata con la stessa foto: la penalità sparisce
  ok(a('annulla_missione', { id: gioc.id }))
  assert.strictEqual(ok(g('stato', { token: r3.token })).stato.profilo.totale, before - 10)
  ok(a('missione', { id: gioc.id, stato: 'confermata' }))
  assert.strictEqual(ok(g('stato', { token: r3.token })).stato.profilo.totale, before + 7 - 5)
  // penalità configurabile
  assert.strictEqual(ok(a('impostazioni', { impostazioni: { penalitaMissione: 3 } })).impostazioni.penalitaMissione, 3)
  ok(a('impostazioni', { impostazioni: { penalitaMissione: 5 } }))

  // un tavolo con missioni dedicate non si può eliminare
  const vuoto = ok(a('tavolo', { tavolo: { nome: 'Vuoto', ospiti: ['Nessuno Qui'] } })).tavoli.find(x => x.nome === 'Vuoto')
  ok(a('contenuto', { contenuto: { tipo: 'missione', titolo: 'Del vuoto', punti: 1, tavoli: [vuoto.codice] } }))
  err(a('elimina_tavolo', { codice: vuoto.codice }), 'tavolo_con_missioni')

  // missioni suggerite: due cataloghi (schedina e segrete), come bozze, senza tavoli
  const imp = ok(a('importa_missioni', {
    schedina: [{ titolo: 'Fai un trenino', icona: '🚂', punti: 5 }],
    segrete: [{ titolo: 'Brindisi di gruppo', punti: 10 }, { titolo: 'Balletto', punti: 10 }]
  }))
  const byT = t => imp.contenuti.find(c => c.titolo === t)
  assert.deepStrictEqual([byT('Fai un trenino').tavoli, byT('Fai un trenino').stato, byT('Fai un trenino').icona, byT('Fai un trenino').gruppo], [[], 'bozza', '🚂', 'schedina'])
  assert.deepStrictEqual([byT('Brindisi di gruppo').tavoli, byT('Brindisi di gruppo').gruppo], [[], 'segreta'])
  // pulizia: restano bozze, non entrano nei test successivi
  imp.contenuti.filter(c => ['Fai un trenino', 'Brindisi di gruppo', 'Balletto'].includes(c.titolo)).forEach(c => ok(a('elimina_contenuto', { id: c.id })))
}

// ---------- Eventi improbabili e malus con segnalazioni ----------
{
  const st0 = ok(a('stato'))
  const players = st0.giocatori
  const [p1, p2, p3] = players
  const tok = p => p.token
  const tavQ = st0.tavoli.find(x => x.nome === 'Quercia')
  // evento ripetibile 2 volte, confermato da 2 segnalazioni; punti negativi permessi
  let s3 = ok(a('contenuto', { contenuto: { tipo: 'evento', titolo: 'Trenino infinito', punti: -5, stato: 'aperto', soglia: 2, maxVolte: 2, icona: '🚂' } }))
  const tren = s3.contenuti.find(c => c.titolo === 'Trenino infinito')
  assert.deepStrictEqual([tren.soglia, tren.maxVolte, tren.punti], ['2', '2', -5])
  // scelta bloccata (siamo dopo le 14): la riapriamo per scegliere
  ok(a('impostazioni', { impostazioni: { scadenzaPronostici: Date.now() + 3600e3, maxEventi: 3 } }))
  ok(g('evento', { token: tok(p1), contenuto: tren.id, scelto: true }))
  ok(a('impostazioni', { impostazioni: { scadenzaPronostici: Date.now() - 1000 } }))
  const base = ok(g('stato', { token: tok(p1) })).stato.profilo.totale

  let r = ok(g('segnala', { token: tok(p2), contenuto: tren.id }))
  assert.strictEqual(r.applicato, false)
  err(g('segnala', { token: tok(p2), contenuto: tren.id }), 'gia_segnalato')
  let ev = r.stato.contenuti.find(c => c.id === tren.id)
  assert.deepStrictEqual([ev.segnalazioni, ev.segnalatoDaMe, ev.avvenuto], [1, true, false])
  r = ok(g('segnala', { token: tok(p3), contenuto: tren.id }))
  assert.strictEqual(r.applicato, true)
  assert.strictEqual(ok(g('stato', { token: tok(p1) })).stato.profilo.totale, base - 5)
  // stesso episodio subito dopo: non conta
  err(g('segnala', { token: tok(p2), contenuto: tren.id }), 'appena_applicato')

  // malus su un giocatore: 3 persone diverse
  s3 = ok(a('contenuto', { contenuto: { tipo: 'malus', titolo: 'Bicchiere rotto', punti: 20, stato: 'aperto', bersaglio: 'giocatore' } }))
  const bic = s3.contenuti.find(c => c.titolo === 'Bicchiere rotto')
  assert.deepStrictEqual([bic.punti, bic.soglia, bic.bersaglio], [-20, '3', 'giocatore'])
  err(g('segnala', { token: tok(p1), contenuto: bic.id, bersaglio: 't:' + tavQ.codice }), 'bersaglio_non_valido')
  const target = 'g:' + p1.id
  const prima = ok(g('stato', { token: tok(p1) })).stato.profilo.totale
  ok(g('segnala', { token: tok(p1), contenuto: bic.id, bersaglio: target })) // anche su sé stessi
  r = ok(g('segnala', { token: tok(p2), contenuto: bic.id, bersaglio: target }))
  const inCorso = r.stato.contenuti.find(c => c.id === bic.id).inCorso
  assert.deepStrictEqual(inCorso.map(x => [x.bersaglio, x.conteggio, x.mia]), [[target, 2, true]])
  r = ok(g('segnala', { token: tok(p3), contenuto: bic.id, bersaglio: target }))
  assert.strictEqual(r.applicato, true)
  let stP1 = ok(g('stato', { token: tok(p1) })).stato
  assert.strictEqual(stP1.profilo.totale, prima - 20)
  assert.ok(stP1.profilo.storico.some(x => x.tipo === 'malus' && x.motivo === 'Bicchiere rotto'))
  assert.strictEqual(stP1.cronaca[0].titolo, 'Bicchiere rotto')

  // l'admin annulla per errore, poi ripristina
  const att = ok(a('stato')).attivazioni.find(x => x.contenuto === bic.id)
  ok(a('annulla_attivazione', { id: att.id }))
  assert.strictEqual(ok(g('stato', { token: tok(p1) })).stato.profilo.totale, prima)
  ok(a('annulla_attivazione', { id: att.id, annullata: false }))
  assert.strictEqual(ok(g('stato', { token: tok(p1) })).stato.profilo.totale, prima - 20)

  // malus a una squadra: toglie al tavolo, non ai giocatori
  s3 = ok(a('contenuto', { contenuto: { tipo: 'malus', titolo: 'Squadra stonata', punti: 30, stato: 'aperto', bersaglio: 'tavolo', soglia: 1 } }))
  const ston = s3.contenuti.find(c => c.titolo === 'Squadra stonata')
  const tavPrima = ok(g('stato', { token: tok(p1) })).stato.classifica.tavoli.find(x => x.codice === tavQ.codice).punti
  r = ok(g('segnala', { token: tok(p1), contenuto: ston.id, bersaglio: 't:' + tavQ.codice }))
  assert.strictEqual(r.applicato, true)
  const tq = r.stato.classifica.tavoli.find(x => x.codice === tavQ.codice)
  assert.deepStrictEqual([tq.punti, tq.collettivi], [tavPrima - 30, -30])

  // malus sugli sposi: solo racconto, nessun punto tolto
  s3 = ok(a('contenuto', { contenuto: { tipo: 'malus', titolo: 'Macchia sul vestito', punti: 30, stato: 'aperto', bersaglio: 'sposi', soglia: 1 } }))
  const mac = s3.contenuti.find(c => c.titolo === 'Macchia sul vestito')
  err(g('segnala', { token: tok(p2), contenuto: mac.id, bersaglio: 'g:' + p1.id }), 'bersaglio_non_valido')
  const totali = ok(a('stato')).giocatori.map(x => x.totale)
  r = ok(g('segnala', { token: tok(p2), contenuto: mac.id, bersaglio: 's:sposa' }))
  assert.strictEqual(r.applicato, true)
  assert.deepStrictEqual(ok(a('stato')).giocatori.map(x => x.totale), totali)
  assert.deepStrictEqual([r.stato.cronaca[0].bersaglio, r.stato.cronaca[0].racconto], ['La sposa', true])

  // l'admin scarta segnalazioni e applica a mano
  ok(g('segnala', { token: tok(p2), contenuto: bic.id, bersaglio: 'g:' + p2.id }))
  ok(a('scarta_segnalazioni', { contenuto: bic.id, bersaglio: 'g:' + p2.id }))
  assert.ok(!ok(a('stato')).segnalazioni.some(x => x.bersaglio === 'g:' + p2.id && !x.attivazione))
  ok(a('attiva', { contenuto: bic.id, bersaglio: 'g:' + p2.id }))

  // contenuto in bozza o chiuso: niente segnalazioni
  ok(a('contenuto', { contenuto: { ...bic, punti: 20, stato: 'bozza' } }))
  err(g('segnala', { token: tok(p3), contenuto: bic.id, bersaglio: 'g:' + p3.id }), 'contenuto_non_trovato')

  // importazione suggeriti
  const imp = ok(a('importa_eventi', { eventi: [{ titolo: 'Sposa scalza', punti: 15, icona: '👠' }], malus: [{ titolo: 'Scarpe perse', punti: 30, bersaglio: 'giocatore' }] }))
  const sp = imp.contenuti.find(c => c.titolo === 'Sposa scalza'), sc = imp.contenuti.find(c => c.titolo === 'Scarpe perse')
  assert.deepStrictEqual([sp.tipo, sp.stato, sp.punti, sp.maxVolte, sp.soglia], ['evento', 'bozza', 15, '1', '0'])
  assert.deepStrictEqual([sc.tipo, sc.punti, sc.soglia, sc.maxVolte, sc.bersaglio], ['malus', -30, '3', '0', 'giocatore'])
}

// ---------- Classifiche, schedine, registro, galleria ----------
{
  let st = ok(a('stato'))
  const q = st.tavoli.find(x => x.nome === 'Quercia')
  // bonus collettivo a una squadra (e malus), poi tolto
  const prima = st.classifica.tavoli.find(x => x.codice === q.codice)
  st = ok(a('punti', { tavoli: [q.codice], punti: 40, motivo: 'Coro migliore' }))
  const dopo = st.classifica.tavoli.find(x => x.codice === q.codice)
  assert.deepStrictEqual([dopo.punti - prima.punti, dopo.collettivi - prima.collettivi], [40, 40])
  assert.strictEqual(dopo.giocatoriPunti, prima.giocatoriPunti, 'i giocatori non cambiano')
  err(a('punti', { tavoli: ['NOPE99'], punti: 5, motivo: 'x' }), 'tavolo_non_trovato')
  // distacco dal primo
  st.classifica.tavoli.forEach(x => assert.strictEqual(x.distacco, st.classifica.tavoli[0].punti - x.punti))
  assert.strictEqual(st.classifica.giocatori[0].distacco, 0)
  const voce = st.punti.find(p => p.giocatore === 't:' + q.codice)
  st = ok(a('elimina_punti', { id: voce.id }))
  assert.strictEqual(st.classifica.tavoli.find(x => x.codice === q.codice).punti, prima.punti)

  // schedine: forzate aperte anche dopo la scadenza, poi chiuse prima della scadenza
  const p = st.giocatori[0]
  const ev = st.contenuti.find(c => c.tipo === 'evento' && c.stato === 'aperto' && !st.attivazioni.some(x => x.contenuto === c.id && x.annullata !== 'si'))
  ok(a('impostazioni', { impostazioni: { scadenzaPronostici: Date.now() - 1000, bloccoSchedine: 'aperte' } }))
  assert.strictEqual(ok(g('stato', { token: p.token })).stato.impostazioni.pronosticiChiusi, false)
  if (ev) ok(g('evento', { token: p.token, contenuto: ev.id, scelto: false }))
  ok(a('impostazioni', { impostazioni: { scadenzaPronostici: Date.now() + 3600e3, bloccoSchedine: 'chiuse' } }))
  const s2 = ok(g('stato', { token: p.token })).stato
  assert.deepStrictEqual([s2.impostazioni.pronosticiChiusi, s2.impostazioni.bloccoSchedine], [true, 'chiuse'])
  if (ev) err(g('evento', { token: p.token, contenuto: ev.id, scelto: true }), 'eventi_chiusi')
  ok(a('impostazioni', { impostazioni: { bloccoSchedine: 'auto' } }))
  assert.strictEqual(ok(g('stato', { token: p.token })).stato.impostazioni.pronosticiChiusi, false)
  err(a('impostazioni', { impostazioni: { bloccoSchedine: 'boh' } }) && { ok: false, error: 'x' }, 'x') // valore non valido ignorato
  assert.strictEqual(ok(a('stato')).impostazioni.bloccoSchedine, 'auto')

  // registro: operazioni admin (senza password), registrazioni, malus scattati, più recenti prima
  const reg = ok(a('stato')).registro
  assert.ok(reg.length > 10)
  assert.strictEqual(reg[0].operazione, 'impostazioni')
  assert.ok(!reg.some(r => r.dettaglio.includes('"pw"')), 'mai la password nel registro')
  assert.ok(reg.some(r => r.operazione === 'registrazione'))
  assert.ok(reg.some(r => r.operazione === 'malus_scattato' && r.chi === 'segnalazioni'))
  assert.ok(reg.some(r => r.operazione === 'missione_inviata'))
  assert.ok(!reg.some(r => r.dettaglio.includes('jpegdata')), 'niente file nel registro')
  // il registro non entra nei dati dei giocatori
  assert.ok(!('registro' in ok(g('stato', { token: p.token })).stato))

  // galleria: pensieri (anche nascosti), nascondi/mostra, foto nel cestino → missione rifiutata
  let gal = ok(a('galleria')).galleria
  assert.ok(gal.pensieri.length >= 2)
  const pz = gal.pensieri.find(x => !x.nascosto)
  let r = ok(a('pensiero', { id: pz.id, nascosto: true }))
  assert.strictEqual(r.galleria.pensieri.find(x => x.id === pz.id).nascosto, true)
  r = ok(a('pensiero', { id: pz.id, nascosto: false }))
  err(a('pensiero', { id: 'm9999', nascosto: true }), 'non_trovato')
  const prova = r.giocate.find(x => x.stato === 'confermata' && drive.some(f => f.id === x.valore))
  const punteggio = r.giocatori.find(x => x.id === prova.giocatore).totale
  r = ok(a('foto_cestino', { id: prova.valore }))
  assert.strictEqual(drive.find(f => f.id === prova.valore).trashed, true)
  assert.strictEqual(r.giocate.find(x => x.id === prova.id).stato, 'rifiutata')
  assert.ok(r.giocatori.find(x => x.id === prova.giocatore).totale < punteggio)
  assert.strictEqual(r.galleria.pensieri.find(x => x.foto === prova.valore).nascosto, true)
}

// ---------- Schedina estratta a sorte, bonus, missioni segrete con punti doppi (ambiente pulito) ----------
{
  const env = makeEnv({ scriptPath: SCRIPT })
  const G = (op, extra = {}) => env.post({ action: 'game', op, ...extra })
  const A = (op, extra = {}) => G('admin_' + op, { password: 'pw', ...extra })
  ok(A('impostazioni', { impostazioni: { missioniSchedina: 4, missioniSegrete: 2, bonusSchedina: 25, validazioneMissioni: 'automatica' } }))
  let tv = ok(A('tavolo', { tavolo: { nome: 'Ulivo', ospiti: ['A Uno', 'B Due'] } })).tavoli
  tv = ok(A('tavolo', { tavolo: { nome: 'Quercia', ospiti: ['C Tre'] } })).tavoli
  const [T1, T2] = tv

  // catalogo: 8 per la schedina, 4 segrete; pubblicate tutte insieme
  const schedina = Array.from({ length: 8 }, (_, i) => ({ titolo: 'Schedina ' + i, punti: 5 }))
  const segrete = Array.from({ length: 4 }, (_, i) => ({ titolo: 'Segreta ' + i, punti: 10 }))
  ok(A('importa_missioni', { schedina, segrete }))
  const all = ok(A('apri_missioni')).contenuti.filter(c => c.tipo === 'missione')
  assert.ok(all.every(c => c.stato === 'aperto'))

  const p1 = ok(G('registra', { codice: T1.codice, nome: 'A Uno', nickname: 'Uno', squadra: 'Leoni' }))
  const miss = st => st.contenuti.filter(c => c.tipo === 'missione')
  let st1 = p1.stato
  assert.strictEqual(miss(st1).filter(c => !c.segreta).length, 4, 'schedina di 4 missioni')
  assert.strictEqual(miss(st1).filter(c => c.segreta).length, 2, '2 segrete per il tavolo')
  assert.deepStrictEqual([st1.missioni.schedina.totale, st1.missioni.schedina.bonus, st1.missioni.segrete.totale], [4, 25, 2])
  // la schedina resta la stessa a ogni richiesta
  const ids = st => miss(st).map(c => c.id).join()
  assert.strictEqual(ids(ok(G('stato', { token: p1.token })).stato), ids(st1))

  const p2 = ok(G('registra', { codice: T1.codice, nome: 'B Due', nickname: 'Due' }))
  const p3 = ok(G('registra', { codice: T2.codice, nome: 'C Tre', nickname: 'Tre', squadra: 'Querce' }))
  // stesso tavolo → stesse segrete; l'altro tavolo ne riceve di diverse (catalogo sufficiente)
  const sec = st => miss(st).filter(c => c.segreta).map(c => c.id).sort().join()
  assert.strictEqual(sec(p2.stato), sec(st1))
  assert.notStrictEqual(sec(p3.stato), sec(st1))
  // le schedine si distribuiscono sul catalogo: con 8 missioni e 2 giocatori da 4, nessuna ripetuta
  const card = st => miss(st).filter(c => !c.segreta).map(c => c.id)
  assert.strictEqual(new Set([...card(st1), ...card(p2.stato)]).size, 8)

  // missione di un'altra schedina: non si può completare
  const altrui = card(p2.stato)[0]
  err(G('missione', { token: p1.token, contenuto: altrui, foto: FOTO }), 'contenuto_non_trovato')

  // schedina completata → bonus
  for (const id of card(st1)) st1 = ok(G('missione', { token: p1.token, contenuto: id, foto: FOTO })).stato
  assert.strictEqual(st1.missioni.schedina.fatte, 4)
  assert.strictEqual(st1.profilo.totale, 4 * 5 + 25)
  assert.ok(st1.profilo.storico.some(x => x.motivo === 'Schedina delle missioni completata' && x.punti === 25))

  // segrete: raddoppio solo quando le completa TUTTO il tavolo
  const secrets = miss(st1).filter(c => c.segreta).map(c => c.id)
  for (const id of secrets) st1 = ok(G('missione', { token: p1.token, contenuto: id, foto: FOTO })).stato
  assert.strictEqual(st1.missioni.segrete.completa, false)
  assert.strictEqual(st1.profilo.totale, 45 + 20)
  assert.deepStrictEqual(st1.missioni.segrete.giocatori.map(x => [x.nickname, x.fatte, x.io]), [['Uno', 2, true], ['Due', 0, false]])
  let st2 = p2.stato
  for (const id of secrets) st2 = ok(G('missione', { token: p2.token, contenuto: id, foto: FOTO })).stato
  assert.strictEqual(st2.missioni.segrete.completa, true)
  assert.strictEqual(st2.profilo.totale, 20 + 20)
  st1 = ok(G('stato', { token: p1.token })).stato
  assert.strictEqual(st1.profilo.totale, 65 + 20)
  assert.ok(st1.profilo.storico.some(x => x.motivo === 'Missioni segrete: punti raddoppiati' && x.punti === 20))
  // la squadra prende la somma (bonus compresi)
  assert.strictEqual(st1.classifica.tavoli.find(t => t.codice === T1.codice).punti, 85 + 40)

  // l'admin elimina una missione della schedina di Tre: al giro dopo ne riceve un'altra
  const tolta = card(p3.stato)[0]
  ok(A('elimina_contenuto', { id: tolta }))
  const st3 = ok(G('stato', { token: p3.token })).stato
  assert.strictEqual(card(st3).length, 4)
  assert.ok(!card(st3).includes(tolta))
  // admin: vede schedine e segrete
  const adm = ok(A('stato'))
  assert.strictEqual(adm.giocatori.find(x => x.nickname === 'Tre').schedina.length, 4)
  assert.strictEqual(adm.tavoli.find(t => t.codice === T1.codice).segrete.length, 2)
}

// ---------- Team sposa / team sposo: azioni degli sposi e "sposo o sposa?" (ambiente pulito) ----------
{
  const env = makeEnv({ scriptPath: SCRIPT })
  const G = (op, extra = {}) => env.post({ action: 'game', op, ...extra })
  const A = (op, extra = {}) => G('admin_' + op, { password: 'pw', ...extra })
  const T = ok(A('tavolo', { tavolo: { nome: 'Ulivo', ospiti: ['A Uno', 'B Due', 'C Tre', 'D Quattro'] } })).tavoli[0]
  err(G('registra', { codice: T.codice, nome: 'A Uno', nickname: 'Uno', squadra: 'Leoni', team: 'zia' }), 'team_non_valido')
  const a1 = ok(G('registra', { codice: T.codice, nome: 'A Uno', nickname: 'Uno', squadra: 'Leoni', team: 'sposa' }))
  assert.strictEqual(a1.stato.profilo.team, 'sposa')
  const b2 = ok(G('registra', { codice: T.codice, nome: 'B Due', nickname: 'Due', team: 'sposo' }))
  const c3 = ok(G('registra', { codice: T.codice, nome: 'C Tre', nickname: 'Tre' })) // sceglie dopo
  assert.strictEqual(c3.stato.profilo.team, '')
  ok(G('team', { token: c3.token, team: 'sposa' }))
  err(G('team', { token: c3.token, team: 'sposo' }), 'team_gia_scelto')

  // azioni: "entrambi" → chi segnala dice chi l'ha fatta; con 3 segnalazioni scatta
  let s = ok(A('importa_sposi', {
    azioni: [{ titolo: 'Fa un brindisi', punti: 1 }, { titolo: 'Cade', punti: -20, bersaglio: 'sposo' }],
    domande: [{ titolo: 'Chi ha fatto il primo passo?', punti: 1 }, { titolo: 'Chi è più disordinato?', punti: -1 }]
  }))
  s = ok(A('pubblica_tipo', { tipo: 'azione' }))
  s = ok(A('pubblica_tipo', { tipo: 'domanda' }))
  const by = t => s.contenuti.find(c => c.titolo === t)
  const brindisi = by('Fa un brindisi')
  const cade = by('Cade')
  // i punti delle azioni sono 0,5 / 1 / 2 (−20 diventa −2)
  assert.deepStrictEqual([brindisi.bersaglio, Number(brindisi.soglia), cade.bersaglio, cade.punti], ['entrambi', 3, 'sposo', -2])
  err(G('segnala', { token: a1.token, contenuto: brindisi.id }), 'bersaglio_non_valido')
  err(G('segnala', { token: a1.token, contenuto: cade.id, bersaglio: 's:sposa' }), 'bersaglio_non_valido')
  ok(G('segnala', { token: a1.token, contenuto: brindisi.id, bersaglio: 's:sposa' }))
  ok(G('segnala', { token: b2.token, contenuto: brindisi.id, bersaglio: 's:sposa' }))
  const r = ok(G('segnala', { token: c3.token, contenuto: brindisi.id, bersaglio: 's:sposa' }))
  assert.strictEqual(r.applicato, true)
  // lo sposo cade (l'admin lo applica a mano, bersaglio implicito)
  ok(A('attiva', { contenuto: cade.id }))

  // scommesse prima delle risposte (Uno=sposa, Due=sposo, Tre=sposa)
  const passo = by('Chi ha fatto il primo passo?').id
  err(G('scommessa', { token: a1.token, contenuto: passo, valore: 'zio' }), 'opzione_non_valida')
  ok(G('scommessa', { token: a1.token, contenuto: passo, valore: 'sposa' }))
  ok(G('scommessa', { token: a1.token, contenuto: passo, valore: 'sposo' })) // cambia idea
  ok(G('scommessa', { token: b2.token, contenuto: passo, valore: 'disaccordo' }))
  assert.strictEqual(ok(G('stato', { token: a1.token })).stato.contenuti.find(c => c.id === passo).mia, 'sposo')

  // sposo o sposa: risposte degli sposi
  err(A('esito_sposi', { id: by('Chi ha fatto il primo passo?').id, esito: 'zio' }), 'esito_non_valido')
  ok(A('esito_sposi', { id: by('Chi ha fatto il primo passo?').id, esito: 'sposo' }))
  ok(A('esito_sposi', { id: by('Chi è più disordinato?').id, esito: 'entrambi' }))

  // non si scommette più su una domanda risolta
  err(G('scommessa', { token: c3.token, contenuto: passo, valore: 'sposa' }), 'domanda_risolta')
  // team sposa: +1 (brindisi) -1 (disordinati) = 0, Uno +1 scommessa vinta; team sposo: -2 +1 -1 = -2
  const pts = tok => ok(G('stato', { token: tok })).stato.profilo.totale
  assert.deepStrictEqual([pts(a1.token), pts(b2.token), pts(c3.token)], [1, -2, 0])
  assert.strictEqual(ok(G('stato', { token: a1.token })).stato.contenuti.find(c => c.id === passo).vinta, true)
  const st = ok(G('stato', { token: a1.token })).stato
  assert.deepStrictEqual(st.sfida, { sposa: { punti: 0, giocatori: 2 }, sposo: { punti: -2, giocatori: 1 } })
  assert.strictEqual(st.contenuti.find(c => c.tipo === 'domanda' && c.esito === 'sposo').titolo, 'Chi ha fatto il primo passo?')
  assert.ok(st.cronaca.some(c => c.tipo === 'azione' && c.bersaglio === 'La sposa' && !c.racconto))
  // chi non ha scelto il team non prende punti; l'admin può cambiare team
  const d4 = ok(G('registra', { codice: T.codice, nome: 'D Quattro', nickname: 'Quattro' }))
  assert.strictEqual(pts(d4.token), 0)
  const adm = ok(A('team', { id: b2.stato.profilo.id, team: 'sposa' }))
  assert.strictEqual(adm.giocatori.find(g => g.nickname === 'Due').team, 'sposa')
  assert.strictEqual(pts(b2.token), 0) // (la sua scommessa "disaccordo" era sbagliata)
  // sposi in disaccordo: nessuno prende punti
  const prima = pts(a1.token) - 1 // in disaccordo la scommessa "sposo" di Uno non vale più
  ok(A('esito_sposi', { id: by('Chi ha fatto il primo passo?').id, esito: 'disaccordo' }))
  assert.strictEqual(pts(a1.token), prima)
  assert.strictEqual(ok(G('stato', { token: a1.token })).stato.contenuti.find(c => c.titolo === 'Chi ha fatto il primo passo?').esito, 'disaccordo')
  ok(A('esito_sposi', { id: by('Chi ha fatto il primo passo?').id, esito: 'sposo' }))
  // annullare una risposta toglie i punti
  ok(A('esito_sposi', { id: by('Chi è più disordinato?').id, esito: '' }))
  assert.strictEqual(pts(a1.token), 2)
}

// ---------- Segnalazioni: 3 persone entro 20 minuti, poi 10 minuti di pausa (orologio finto) ----------
{
  const clock = { t: Date.parse('2027-04-24T10:00:00+02:00') }
  const at = hhmm => { const [h, m] = hhmm.split(':').map(Number); clock.t = Date.parse(`2027-04-24T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+02:00`) }
  const env = makeEnv({ scriptPath: SCRIPT, clock })
  const G = (op, extra = {}) => env.post({ action: 'game', op, ...extra })
  const A = (op, extra = {}) => G('admin_' + op, { password: 'pw', ...extra })
  const nomi = ['P Uno', 'P Due', 'P Tre', 'P Quattro', 'P Cinque', 'P Sei']
  const T = ok(A('tavolo', { tavolo: { nome: 'Ulivo', ospiti: nomi } })).tavoli[0]
  const tok = nomi.map((nome, i) => ok(G('registra', { codice: T.codice, nome, nickname: 'N' + i, squadra: 'Leoni', team: 'sposa' })).token)
  let s = ok(A('importa_sposi', { azioni: [{ titolo: 'Brindisi', punti: 1, bersaglio: 'sposa' }, { titolo: 'Ballo', punti: 2, bersaglio: 'sposa' }] }))
  s = ok(A('pubblica_tipo', { tipo: 'azione' }))
  const [brindisi, ballo] = ['Brindisi', 'Ballo'].map(t => s.contenuti.find(c => c.titolo === t).id)
  const report = (i, id) => G('segnala', { token: tok[i], contenuto: id, bersaglio: 's:sposa' })

  // 10.10, 10.15, 10.28 → la terza è entro 20 minuti dalla prima: confermato
  at('10:10'); assert.strictEqual(ok(report(0, brindisi)).applicato, false)
  at('10:15'); assert.strictEqual(ok(report(1, brindisi)).applicato, false)
  at('10:28'); assert.strictEqual(ok(report(2, brindisi)).applicato, true)

  // 10.03, 10.15, 10.28 → la prima è scaduta (25 minuti): non basta; alle 10.32 sì (10.15, 10.28, 10.32)
  at('10:03'); ok(report(0, ballo))
  at('10:15'); ok(report(1, ballo))
  at('10:28'); assert.strictEqual(ok(report(2, ballo)).applicato, false)
  const inCorso = st => st.contenuti.find(c => c.id === ballo).inCorso
  assert.strictEqual(inCorso(ok(G('stato', { token: tok[5] })).stato)[0].conteggio, 2, 'la segnalazione delle 10.03 non conta più')
  at('10:32'); assert.strictEqual(ok(report(3, ballo)).applicato, true)

  // pausa di 10 minuti dalla conferma: alle 10.39 no, alle 10.42 si riparte da 1
  at('10:39'); err(report(4, ballo), 'appena_applicato')
  at('10:42'); assert.strictEqual(ok(report(4, ballo)).applicato, false)
  assert.strictEqual(inCorso(ok(G('stato', { token: tok[5] })).stato)[0].conteggio, 1)

  // punti: brindisi +1 e ballo +2 a tutto il team sposa
  assert.strictEqual(ok(G('stato', { token: tok[5] })).stato.profilo.totale, 3)
  // le azioni accettano solo 0,5 / 1 / 2 (col segno)
  s = ok(A('contenuto', { contenuto: { tipo: 'azione', titolo: 'Sbadiglio', punti: -0.4, stato: 'aperto' } }))
  assert.strictEqual(s.contenuti.find(c => c.titolo === 'Sbadiglio').punti, -0.5)

  // convalida dell'admin: basta lei (le segnalazioni in corso vengono assorbite), poi 10 minuti di pausa
  at('11:00'); ok(report(0, brindisi))
  at('11:02'); ok(A('attiva', { contenuto: brindisi, bersaglio: 's:sposa' }))
  assert.strictEqual(ok(G('stato', { token: tok[5] })).stato.profilo.totale, 4)
  const brindisiInCorso = ok(G('stato', { token: tok[5] })).stato.contenuti.find(c => c.id === brindisi).inCorso
  assert.strictEqual(brindisiInCorso.length, 0, 'la segnalazione delle 11.00 è assorbita dalla convalida')
  at('11:10'); err(report(1, brindisi), 'appena_applicato')
  at('11:12'); assert.strictEqual(ok(report(1, brindisi)).applicato, false)
}

console.log('Tutti i test passati')
