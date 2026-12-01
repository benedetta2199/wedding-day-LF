// Domande suggerite per la schedina dei pronostici (pulsante nell'area admin → Pronostici).
// Regola: SOLO eventi dal pranzo in poi (niente cerimonia, ingresso in chiesa o momenti precedenti).
// Da 2 a 4 risposte ciascuna; vengono importate come bozze, da rivedere prima di pubblicarle.
export const suggestedPredictions = [
  { titolo: 'Chi si commuoverà per primo durante il pranzo?', opzioni: ['Lo sposo', 'La sposa', 'Un genitore', 'Un testimone'], punti: 10 },
  { titolo: 'Chi farà il primo discorso?', opzioni: ['Un testimone', 'Un genitore', 'Gli sposi', 'Un amico'], punti: 10 },
  { titolo: 'Chi ballerà per primo?', opzioni: ['Gli sposi', 'Un testimone', 'Un parente', 'Un amico'], punti: 10 },
  { titolo: 'Chi si scatenerà maggiormente durante la festa?', opzioni: ['Lo sposo', 'La sposa', 'I testimoni', 'Gli zii'], punti: 10 },
  { titolo: 'Chi farà il primo brindisi?', opzioni: ['Lo sposo', 'La sposa', 'Un testimone', 'Un genitore'], punti: 10 },
  { titolo: 'Gli sposi faranno un cambio look?', opzioni: ['Sì', 'No'], punti: 5 },
  { titolo: 'Partirà un trenino?', opzioni: ['Sì', 'No'], punti: 5 },
  {
    titolo: 'Quale sarà la prima canzone che farà ballare tutti?',
    opzioni: ['Un classico italiano', 'Un tormentone dance', 'Un ballo latino', 'Un pezzo rock'],
    punti: 10
  },
  { titolo: 'Gli sposi faranno un bacio fuori programma?', opzioni: ['Sì', 'No'], punti: 5 },
  { titolo: 'Qualcuno farà un discorso improvvisato?', opzioni: ['Sì', 'No'], punti: 5 }
]

// Data e ora della chiusura delle schedine, in italiano ("sabato 24 aprile alle 14:00")
export function formatDeadline(ms) {
  const d = new Date(ms)
  const day = d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Rome' })
  const time = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' })
  return `${day} alle ${time}`
}

// Tempo che manca, in breve ("2 g 3 h", "3 h 20 min", "12 min")
export function formatRemaining(ms) {
  const min = Math.max(1, Math.ceil(ms / 60000))
  const d = Math.floor(min / 1440)
  const h = Math.floor((min % 1440) / 60)
  const m = min % 60
  if (d) return `${d} g ${h} h`
  if (h) return `${h} h ${m} min`
  return `${m} min`
}
