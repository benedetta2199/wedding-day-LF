// Eventi improbabili e malus suggeriti (area admin → Eventi e malus → "Aggiungi i suggeriti").
// Vengono importati come bozze: rivedili e pubblicali.
//
// Eventi: ogni giocatore ne sceglie 3 entro le 14:00; quando uno accade, chi l'aveva scelto prende i punti.
//   soglia   = segnalazioni di persone diverse che lo confermano da sole (0 = conferma l'admin)
//   maxVolte = quante volte può accadere (0 = senza limite)
// Malus: sempre ironici, mai umilianti o pericolosi. Scattano da soli con 3 segnalazioni di persone diverse.
//   bersaglio = 'giocatore' | 'tavolo' | 'sposi' (sugli sposi è solo racconto: non toglie punti a nessuno)

export const suggestedEvents = {
  eventi: [
    { icona: '👠', titolo: 'La sposa si toglie le scarpe e balla scalza', punti: 15 },
    { icona: '🕺', titolo: 'Il papà della sposa si scatena in pista', punti: 15 },
    { icona: '🙈', titolo: 'Parte una canzone imbarazzante', punti: 10 },
    { icona: '🪑', titolo: 'Qualcuno sale su una sedia per ballare', punti: 20 },
    { icona: '😴', titolo: 'Un invitato si addormenta', punti: 25 },
    { icona: '💃', titolo: 'Gli sposi improvvisano una coreografia', punti: 20 },
    { icona: '💿', titolo: 'Il DJ mette una canzone anni 2000 e tutti cantano', punti: 10 },
    { icona: '🎤', titolo: 'Qualcuno prende il microfono senza essere invitato', punti: 15 },
    { icona: '🚂', titolo: 'Parte un trenino infinito', punti: 10 },
    { icona: '🥲', titolo: 'Un invitato si commuove durante un discorso', punti: 10 },
    { icona: '🫥', titolo: 'Gli sposi spariscono dalla festa per più di 15 minuti', punti: 25 }
  ],
  malus: [
    { icona: '🥴', titolo: 'Brindisi di troppo', descrizione: 'Un invitato ha festeggiato un po’ troppo (con affetto).', punti: 50, bersaglio: 'giocatore' },
    { icona: '🍷', titolo: 'Sposo o sposa macchiati', descrizione: 'Una macchia sull’abito: succede ai migliori. Solo per la cronaca.', punti: 30, bersaglio: 'sposi' },
    { icona: '🥂', titolo: 'Bicchiere rotto', descrizione: 'Qualcuno rompe un bicchiere.', punti: 20, bersaglio: 'giocatore' },
    { icona: '👟', titolo: 'Scarpe perse', descrizione: 'Un invitato perde le scarpe.', punti: 30, bersaglio: 'giocatore' }
  ]
}

export const MALUS_TARGETS = {
  giocatore: 'Un giocatore',
  tavolo: 'Una squadra',
  sposi: 'Gli sposi (solo cronaca)'
}

export const SPOUSE_TARGETS = [
  { value: 's:sposa', label: 'La sposa' },
  { value: 's:sposo', label: 'Lo sposo' },
  { value: 's:sposi', label: 'Gli sposi' }
]
