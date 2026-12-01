// Team sposa / team sposo.
// Ogni giocatore sceglie un team. Due giochi muovono i punti di tutto il team:
//   azioni  → cosa fanno gli sposi durante la festa (segnalate dagli invitati: 3 persone entro 20 minuti
//             le confermano; poi 10 minuti di pausa). Punti: 0,5 / 1 / 2 (negativi se fanno perdere)
//             bersaglio: 'sposa' | 'sposo' | 'entrambi' (chi segnala indica chi l'ha fatta)
//   domande → gioco "sposo o sposa?": gli sposi rispondono, il team indicato prende i punti (+1 o -1)
// Importali dall'area admin (Team sposi → "Aggiungi i suggeriti"): entrano come bozze.

export const TEAMS = {
  sposa: { label: 'Team Sposa', who: 'la sposa', emoji: '👰' },
  sposo: { label: 'Team Sposo', who: 'lo sposo', emoji: '🤵' }
}

export const suggestedSposi = {
  azioni: [
    { icona: '🥂', titolo: 'Fa un brindisi', descrizione: 'Alza il calice e fa un brindisi (con discorso!).', punti: 0.5, bersaglio: 'entrambi' },
    { icona: '😭', titolo: 'Si commuove', descrizione: 'Lacrime vere, anche solo una.', punti: 0.5, bersaglio: 'entrambi' },
    { icona: '💃', titolo: 'Apre le danze', descrizione: 'È il primo dei due a scatenarsi in pista.', punti: 1, bersaglio: 'entrambi' },
    { icona: '🎤', titolo: 'Prende il microfono', descrizione: 'Canta o fa un discorso al microfono.', punti: 1, bersaglio: 'entrambi' },
    { icona: '💋', titolo: 'Bacio a sorpresa', descrizione: 'Bacia l’altro senza che glielo chiedano.', punti: 0.5, bersaglio: 'entrambi' },
    { icona: '🍰', titolo: 'Imbocca l’altro', descrizione: 'Imbocca l’altro con la torta.', punti: 0.5, bersaglio: 'entrambi' },
    { icona: '🙌', titolo: 'Ringrazia gli invitati', descrizione: 'Fa il giro dei tavoli per salutare tutti.', punti: 0.5, bersaglio: 'entrambi' },
    { icona: '🕺', titolo: 'Balla con la suocera', descrizione: 'O con il suocero: l’importante è il ballo.', punti: 1, bersaglio: 'entrambi' },
    { icona: '🤸', titolo: 'Cade', descrizione: 'Scivola o inciampa (senza farsi male!).', punti: -2, bersaglio: 'entrambi' },
    { icona: '🍷', titolo: 'Si macchia il vestito', descrizione: 'Vino, sugo o torta sul vestito.', punti: -1, bersaglio: 'entrambi' },
    { icona: '😴', titolo: 'Sbadiglia', descrizione: 'Colto in flagrante durante la festa.', punti: -0.5, bersaglio: 'entrambi' },
    { icona: '📱', titolo: 'Guarda il telefono', descrizione: 'Controlla il telefono durante la festa.', punti: -0.5, bersaglio: 'entrambi' },
    { icona: '👠', titolo: 'Si toglie le scarpe', descrizione: 'Balla scalza (o scalzo).', punti: -0.5, bersaglio: 'entrambi' },
    { icona: '💐', titolo: 'Lancia il bouquet', descrizione: 'Il lancio del bouquet.', punti: 1, bersaglio: 'sposa' },
    { icona: '👔', titolo: 'Si toglie la cravatta', descrizione: 'Cravatta o papillon via prima della torta.', punti: -1, bersaglio: 'sposo' },
    { icona: '💍', titolo: 'Mostra l’anello', descrizione: 'Mostra l’anello a qualcuno che non l’aveva ancora visto.', punti: 0.5, bersaglio: 'entrambi' },
    { icona: '🤳', titolo: 'Selfie con gli invitati', descrizione: 'Si fa un selfie con un tavolo di invitati.', punti: 0.5, bersaglio: 'entrambi' },
    { icona: '🍾', titolo: 'Stappa una bottiglia', descrizione: 'Apre lo spumante con le sue mani.', punti: 0.5, bersaglio: 'entrambi' },
    { icona: '🎶', titolo: 'Canta una canzone', descrizione: 'Canta almeno un ritornello a squarciagola.', punti: 1, bersaglio: 'entrambi' },
    { icona: '🤣', titolo: 'Ride fino alle lacrime', descrizione: 'Una risata incontenibile, colta sul fatto.', punti: 0.5, bersaglio: 'entrambi' },
    { icona: '🥹', titolo: 'Ringrazia i genitori', descrizione: 'Un ringraziamento commosso ai genitori.', punti: 1, bersaglio: 'entrambi' },
    { icona: '🪩', titolo: 'Balla sul tavolo', descrizione: 'Sale (con prudenza!) su una sedia o un tavolo a ballare.', punti: 2, bersaglio: 'entrambi' },
    { icona: '🕺', titolo: 'Trenino', descrizione: 'Guida o si unisce a un trenino.', punti: 1, bersaglio: 'entrambi' },
    { icona: '🍰', titolo: 'Taglia la torta', descrizione: 'Il taglio della torta (con o senza pasticci).', punti: 0.5, bersaglio: 'entrambi' },
    { icona: '💋', titolo: 'Bacio da film', descrizione: 'Un casquè con bacio, come nei film.', punti: 1, bersaglio: 'entrambi' },
    { icona: '🙈', titolo: 'Arrossisce', descrizione: 'Diventa rosso/a per un complimento o una battuta.', punti: 0.5, bersaglio: 'entrambi' },
    { icona: '🧦', titolo: 'Perde qualcosa', descrizione: 'Perde un accessorio (gemelli, forcine, scarpa…).', punti: -0.5, bersaglio: 'entrambi' },
    { icona: '🍝', titolo: 'Mangia freddo', descrizione: 'Non riesce a mangiare il piatto finché è caldo.', punti: -0.5, bersaglio: 'entrambi' },
    { icona: '😵', titolo: 'Dimentica un nome', descrizione: 'Sbaglia o dimentica il nome di un invitato.', punti: -1, bersaglio: 'entrambi' },
    { icona: '🥴', titolo: 'Inciampa sul vestito', descrizione: 'Si pesta il vestito o il bordo dei pantaloni.', punti: -1, bersaglio: 'entrambi' },
    { icona: '🎤', titolo: 'Microfono spento', descrizione: 'Parla al microfono spento (o col fischio).', punti: -0.5, bersaglio: 'entrambi' },
    { icona: '🌹', titolo: 'Ritocco al trucco', descrizione: 'Fuga per un ritocco al trucco.', punti: -0.5, bersaglio: 'sposa' },
    { icona: '👰', titolo: 'Lancia la giarrettiera', descrizione: 'Il lancio della giarrettiera (o un gesto simile).', punti: 1, bersaglio: 'sposa' },
    { icona: '🤵', titolo: 'Si slaccia le scarpe', descrizione: 'Si toglie le scarpe eleganti prima di mezzanotte.', punti: -0.5, bersaglio: 'sposo' },
    { icona: '🎩', titolo: 'Fa un discorso', descrizione: 'Un discorso improvvisato per gli invitati.', punti: 1, bersaglio: 'sposo' }
  ],
  domande: [
    { titolo: 'Chi ha fatto il primo passo?', punti: 1 },
    { titolo: 'Chi ha detto per primo “ti amo”?', punti: 1 },
    { titolo: 'Chi cucina meglio?', punti: 1 },
    { titolo: 'Chi ha più pazienza?', punti: 1 },
    { titolo: 'Chi si ricorda gli anniversari?', punti: 1 },
    { titolo: 'Chi organizza i viaggi?', punti: 1 },
    { titolo: 'Chi chiede scusa per primo?', punti: 1 },
    { titolo: 'Chi è più disordinato?', punti: -1 },
    { titolo: 'Chi è sempre in ritardo?', punti: -1 },
    { titolo: 'Chi russa?', punti: -1 },
    { titolo: 'Chi ruba le coperte?', punti: -1 },
    { titolo: 'Chi passa più tempo al telefono?', punti: -1 },
    { titolo: 'Chi si arrabbia più facilmente?', punti: -1 },
    { titolo: 'Chi perde sempre le chiavi?', punti: -1 },
    { titolo: 'Chi ha scelto la data del matrimonio?', punti: 1 },
    { titolo: 'Chi ha più amici?', punti: 1 },
    { titolo: 'Chi è più romantico/a?', punti: 1 },
    { titolo: 'Chi ha detto “sì” più velocemente?', punti: 1 },
    { titolo: 'Chi è il miglior ballerino?', punti: 1 },
    { titolo: 'Chi fa i regali più belli?', punti: 1 },
    { titolo: 'Chi decide cosa guardare la sera?', punti: 1 },
    { titolo: 'Chi guida meglio?', punti: 1 },
    { titolo: 'Chi ha più senso dell’umorismo?', punti: 1 },
    { titolo: 'Chi è più sportivo/a?', punti: 1 },
    { titolo: 'Chi si sveglia per primo la mattina?', punti: 1 },
    { titolo: 'Chi ha organizzato di più questo matrimonio?', punti: 1 },
    { titolo: 'Chi è il più coraggioso/a?', punti: 1 },
    { titolo: 'Chi fa la spesa?', punti: 1 },
    { titolo: 'Chi si ricorda le password?', punti: 1 },
    { titolo: 'Chi piange di più ai film?', punti: -1 },
    { titolo: 'Chi spende di più?', punti: -1 },
    { titolo: 'Chi lascia i vestiti in giro?', punti: -1 },
    { titolo: 'Chi è più testardo/a?', punti: -1 },
    { titolo: 'Chi ci mette di più a prepararsi?', punti: -1 },
    { titolo: 'Chi mangia l’ultimo pezzo di dolce di nascosto?', punti: -1 },
    { titolo: 'Chi canta sotto la doccia (stonato)?', punti: -1 },
    { titolo: 'Chi è più geloso/a?', punti: -1 },
    { titolo: 'Chi si perde con il navigatore?', punti: -1 },
    { titolo: 'Chi lascia i piatti nel lavandino?', punti: -1 },
    { titolo: 'Chi si addormenta sul divano?', punti: -1 }
  ]
}
