<script setup>
import { computed, ref, watch } from 'vue'
import { driveThumb, fmtPts, fmtSigned, teamLabel } from '@/lib/gameApi'
import { driveLink } from '@/lib/driveUrls'
import { FEATURES } from '@/config/gameFeatures'
import { TEAMS } from '@/config/gameSposi'

// Dashboard dell'admin: numeri del gioco, impostazioni rapide, missioni da verificare, cronaca, classifiche.
const props = defineProps({
  data: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  run: { type: Function, required: true }
})

const s = computed(() => props.data.impostazioni)
const maxEventi = ref(s.value.maxEventi)
watch(() => s.value.maxEventi, v => (maxEventi.value = v))

const players = computed(() => Object.fromEntries(props.data.giocatori.map(g => [g.id, g])))
const contents = computed(() => Object.fromEntries(props.data.contenuti.map(c => [c.id, c])))
const tables = computed(() => Object.fromEntries(props.data.tavoli.map(t => [t.codice, t])))
const ofType = tipo => props.data.contenuti.filter(c => c.tipo === tipo)
const playsOf = tipo => props.data.giocate.filter(g => contents.value[g.contenuto]?.tipo === tipo)

// ---------- Numeri ----------
const ospiti = computed(() => props.data.tavoli.reduce((n, t) => n + t.ospiti.length, 0))
const published = computed(() => ofType('pronostico').filter(c => c.stato !== 'bozza'))
const stats = computed(() => {
  const answers = playsOf('pronostico')
  const perPlayer = {}
  answers.forEach(g => (perPlayer[g.giocatore] = (perPlayer[g.giocatore] || 0) + 1))
  const fullSlips = published.value.length ? Object.values(perPlayer).filter(n => n >= published.value.length).length : 0
  const reportsOf = tipo => props.data.segnalazioni.filter(x => contents.value[x.contenuto]?.tipo === tipo)
  const activeOf = tipo => props.data.attivazioni.filter(a => a.annullata !== 'si' && contents.value[a.contenuto]?.tipo === tipo)
  const missions = playsOf('missione')
  return {
    iscritti: props.data.giocatori.length,
    risposte: answers.length,
    schedineComplete: fullSlips,
    missioniCompletate: missions.filter(g => g.stato === 'confermata').length,
    missioniInAttesa: missions.filter(g => g.stato === 'in_attesa').length,
    eventiSegnalati: reportsOf('evento').length,
    eventiConfermati: activeOf('evento').length,
    malusSegnalati: reportsOf('malus').length,
    malusApplicati: activeOf('malus').length,
    // gioco degli sposi
    azioniConfermate: activeOf('azione').length,
    azioniSegnalate: reportsOf('azione').filter(x => !x.attivazione).length,
    domande: ofType('domanda').filter(c => c.stato !== 'bozza').length,
    domandeRisolte: ofType('domanda').filter(c => c.stato !== 'bozza' && c.esito).length,
    scommesse: playsOf('domanda').length,
    senzaTeam: props.data.giocatori.filter(g => !g.team).length
  }
})

// Missioni inviate dai giocatori e non ancora verificate, dalla più vecchia
const pending = computed(() =>
  props.data.giocate
    .filter(g => g.stato === 'in_attesa' && contents.value[g.contenuto]?.tipo === 'missione')
    .sort((a, b) => a.data - b.data)
)

// Ultime missioni approvate: se la foto non c'entra, si annullano (con penalità)
const recent = computed(() =>
  props.data.giocate
    .filter(g => g.stato === 'confermata' && contents.value[g.contenuto]?.tipo === 'missione')
    .sort((a, b) => (b.aggiornato || b.data) - (a.aggiornato || a.data))
    .slice(0, 12)
)
const penalty = computed(() => s.value.penalitaMissione ?? 5)
function cancelProof(g) {
  const msg = `Annullare "${contents.value[g.contenuto].titolo}" di ${players.value[g.giocatore]?.nickname || 'questo giocatore'}? La foto non vale: perde i punti della missione e prende −${penalty.value} di penalità. Potrà riprovare con un'altra foto.`
  if (confirm(msg)) props.run('annulla_missione', { id: g.id }, `Missione annullata (−${penalty.value})`)
}

const sfida = computed(() => props.data.sfida || { sposa: { punti: 0, giocatori: 0 }, sposo: { punti: 0, giocatori: 0 } })

const setting = (key, value, msg) => props.run('impostazioni', { impostazioni: { [key]: value } }, msg)
const time = t => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
const gap = n => (n > 0 ? `−${n}` : '—')
</script>

<template>
  <!-- I numeri del gioco: riquadri colorati come nella Home dei giocatori -->
  <section class="kpis">
    <div class="kpi tone-verde">
      <span class="kpi-art" aria-hidden="true">🙋</span>
      <span>Giocatori iscritti</span><strong>{{ stats.iscritti }}</strong>
      <span>su {{ ospiti }} ospiti<template v-if="stats.senzaTeam"> · {{ stats.senzaTeam }} senza team</template></span>
    </div>
    <div class="kpi tone-mandarino">
      <span class="kpi-art" aria-hidden="true">🎯</span>
      <span>Missioni completate</span><strong>{{ stats.missioniCompletate }}</strong>
      <span>{{ stats.missioniInAttesa }} in attesa di verifica</span>
    </div>
    <div class="kpi tone-sfida">
      <span class="kpi-art" aria-hidden="true">{{ TEAMS.sposa.emoji }}{{ TEAMS.sposo.emoji }}</span>
      <span>Sposa contro sposo</span>
      <strong>{{ fmtPts(sfida.sposa.punti) }}<small> vs </small>{{ fmtPts(sfida.sposo.punti) }}</strong>
      <span>{{ sfida.sposa.giocatori }} nel team sposa · {{ sfida.sposo.giocatori }} nel team sposo</span>
    </div>
    <div class="kpi tone-cielo">
      <span class="kpi-art" aria-hidden="true">🥂</span>
      <span>Azioni degli sposi</span><strong>{{ stats.azioniConfermate }}</strong>
      <span>confermate<template v-if="stats.azioniSegnalate"> · {{ stats.azioniSegnalate }} segnalazioni in corso</template></span>
    </div>
    <div class="kpi tone-geranio">
      <span class="kpi-art" aria-hidden="true">💬</span>
      <span>Sposo o sposa?</span><strong>{{ stats.domandeRisolte }}<small>/{{ stats.domande }}</small></strong>
      <span>risposte date · {{ stats.scommesse }} scommesse</span>
    </div>
    <template v-if="FEATURES.pronostici">
      <div class="kpi tone-limone">
        <span class="kpi-art" aria-hidden="true">🗳️</span>
        <span>Pronostici</span><strong>{{ stats.risposte }}</strong>
        <span>risposte · {{ stats.schedineComplete }} schedine complete</span>
      </div>
    </template>
    <template v-if="FEATURES.eventi">
      <div class="kpi tone-limone">
        <span class="kpi-art" aria-hidden="true">✨</span>
        <span>Eventi improbabili</span><strong>{{ stats.eventiConfermati }}</strong>
        <span>confermati · {{ stats.eventiSegnalati }} segnalazioni</span>
      </div>
    </template>
    <template v-if="FEATURES.malus">
      <div class="kpi tone-geranio">
        <span class="kpi-art" aria-hidden="true">🚩</span>
        <span>Malus</span><strong>{{ stats.malusApplicati }}</strong>
        <span>applicati · {{ stats.malusSegnalati }} segnalazioni</span>
      </div>
    </template>
  </section>

  <section class="card">
    <h2>Stato del gioco</h2>
    <div class="form-actions">
      <label class="check">
        <input type="checkbox" :checked="s.aperto" :disabled="busy" @change="setting('aperto', $event.target.checked, $event.target.checked ? 'Gioco aperto' : 'Gioco in pausa')">
        Gioco aperto (i giocatori possono giocare)
      </label>
      <label class="check">
        <input type="checkbox" :checked="s.registrazioni" :disabled="busy" @change="setting('registrazioni', $event.target.checked, 'Iscrizioni aggiornate')">
        Iscrizioni aperte
      </label>
    </div>
    <form v-if="FEATURES.eventi" class="form-actions" style="margin-top: 12px; align-items: end" @submit.prevent="setting('maxEventi', maxEventi, 'Numero di eventi salvato')">
      <label class="f" style="max-width: 220px">
        Eventi improbabili da scegliere
        <input v-model.number="maxEventi" type="number" min="0" max="50">
      </label>
      <button type="submit" :disabled="busy || maxEventi === s.maxEventi">Salva</button>
    </form>
  </section>

  <section class="card">
    <h2>
      Missioni da verificare <span class="count" :class="{ alert: pending.length }">{{ pending.length }}</span>
      <span class="muted" style="font-weight: 500; font-size: .8rem">
        · validazione {{ s.validazioneMissioni === 'manuale' ? 'manuale' : 'automatica' }}
      </span>
    </h2>
    <p v-if="!pending.length" class="empty">Nessuna missione in attesa.</p>
    <ul v-else class="rows">
      <li v-for="g in pending" :key="g.id">
        <a v-if="g.valore" :href="driveLink(g.valore)" target="_blank" rel="noopener noreferrer">
          <img class="gthumb" :src="driveThumb(g.valore, 200)" alt="Foto di prova" loading="lazy">
        </a>
        <span class="grow">
          <strong>{{ tables[players[g.giocatore]?.tavolo]?.emoji }} {{ players[g.giocatore]?.nickname || '?' }}</strong>
          ({{ players[g.giocatore]?.nome }}) · {{ contents[g.contenuto].titolo }}
          <small>{{ time(g.data) }}</small>
        </span>
        <span class="pts">+{{ contents[g.contenuto].punti }}</span>
        <button type="button" class="small ok" :disabled="busy" @click="run('missione', { id: g.id, stato: 'confermata' }, 'Missione approvata')">Approva</button>
        <button type="button" class="small danger" :disabled="busy" @click="run('missione', { id: g.id, stato: 'rifiutata' }, 'Missione rifiutata')">Rifiuta</button>
      </li>
    </ul>
  </section>

  <section class="card">
    <h2>Ultime missioni completate</h2>
    <p class="muted" style="margin: -4px 0 12px; font-size: .85rem">
      Se una foto non c'entra con la missione, annullala: niente punti e −{{ penalty }} di penalità (si cambia in <em>Missioni → Regole</em>).
    </p>
    <p v-if="!recent.length" class="empty">Nessuna missione completata ancora.</p>
    <ul v-else class="grecent">
      <li v-for="g in recent" :key="g.id">
        <a v-if="g.valore" :href="driveLink(g.valore)" target="_blank" rel="noopener noreferrer">
          <img :src="driveThumb(g.valore, 300)" alt="Foto di prova" loading="lazy">
        </a>
        <strong>{{ contents[g.contenuto].icona }} {{ contents[g.contenuto].titolo }}</strong>
        <small>{{ tables[players[g.giocatore]?.tavolo]?.emoji }} {{ players[g.giocatore]?.nickname || '?' }} · {{ time(g.aggiornato || g.data) }}</small>
        <button type="button" class="small danger" :disabled="busy" @click="cancelProof(g)">Annulla −{{ penalty }}</button>
      </li>
    </ul>
  </section>

  <div class="grid2">
    <section class="card">
      <h2>Classifica squadre</h2>
      <table class="granking">
        <thead><tr><th>#</th><th>Squadra</th><th>Punti</th><th>Distacco</th></tr></thead>
        <TransitionGroup tag="tbody" name="grank">
          <tr v-for="(t, i) in data.classifica.tavoli" :key="t.codice" :class="`p${i + 1}`">
            <td><span class="gmedal" :class="`m${i + 1}`">{{ i + 1 }}</span></td>
            <td>
              {{ teamLabel(t) }}
              <small v-if="t.squadra">{{ t.nome }}</small>
              <small v-if="t.collettivi">collettivi {{ t.collettivi > 0 ? '+' : '' }}{{ t.collettivi }}</small>
            </td>
            <td class="pts" :class="{ neg: t.punti < 0 }">{{ fmtPts(t.punti) }}</td>
            <td class="muted">{{ gap(t.distacco) }}</td>
          </tr>
        </TransitionGroup>
      </table>
      <p v-if="!data.classifica.tavoli.length" class="empty">Nessun tavolo.</p>
    </section>
    <section class="card">
      <h2>Classifica giocatori</h2>
      <table class="granking">
        <thead><tr><th>#</th><th>Giocatore</th><th>Punti</th><th>Distacco</th></tr></thead>
        <TransitionGroup tag="tbody" name="grank">
          <tr v-for="(g, i) in data.classifica.giocatori.slice(0, 30)" :key="g.id">
            <td>{{ i + 1 }}</td>
            <td>
              {{ g.nickname }}
              <small>{{ players[g.id]?.nome }} · {{ g.emoji }} {{ g.squadra || g.nomeTavolo }}</small>
            </td>
            <td class="pts" :class="{ neg: g.punti < 0 }">{{ fmtPts(g.punti) }}</td>
            <td class="muted">{{ gap(g.distacco) }}</td>
          </tr>
        </TransitionGroup>
      </table>
      <p v-if="!data.classifica.giocatori.length" class="empty">Nessun giocatore.</p>
    </section>
  </div>

  <section v-if="data.cronaca.length" class="card">
    <h2>Cronaca della festa</h2>
    <ul class="rows">
      <li v-for="c in data.cronaca.slice(0, 10)" :key="c.id">
        <span class="grow">
          {{ c.icona }} {{ c.titolo }}<template v-if="c.bersaglio"> — <strong>{{ c.bersaglio }}</strong></template>
          <small>{{ time(c.t) }} · {{ c.tipo === 'malus' ? 'malus' : c.tipo === 'azione' ? 'sposi' : 'evento' }}{{ c.racconto ? ' · solo cronaca' : '' }}</small>
        </span>
        <span v-if="!c.racconto" class="pts" :class="{ neg: c.punti < 0 }">{{ fmtSigned(c.punti) }}</span>
      </li>
    </ul>
  </section>
</template>

<style>
.gadmin .grecent { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; margin: 0; padding: 0; list-style: none; }
.gadmin .grecent li { display: flex; flex-direction: column; gap: 4px; padding: 8px; border-radius: 14px; background: var(--admin-surface-2); }
.gadmin .grecent img { display: block; width: 100%; aspect-ratio: 1; border-radius: 10px; object-fit: cover; background: #e8efe9; }
.gadmin .grecent strong { font-size: .85rem; line-height: 1.25; }
.gadmin .grecent small { color: var(--admin-muted); font-size: .78rem; }
.gadmin .grecent button { margin-top: auto; align-self: flex-start; }
.gadmin .gthumb { display: block; width: 56px; height: 56px; border-radius: 8px; object-fit: cover; background: var(--admin-surface-2); }
.gadmin .granking { width: 100%; border-collapse: collapse; font-size: .88rem; }
.gadmin .granking th { padding: 6px 8px; border-bottom: 1px solid var(--admin-line); font-size: .72rem; font-weight: 700; text-align: left; color: var(--admin-muted); }
.gadmin .granking td { padding: 8px; border-bottom: 1px solid var(--admin-line); vertical-align: top; }
.gadmin .granking td small { display: block; color: var(--admin-muted); }
.gadmin .granking td:first-child { width: 36px; font-weight: 700; }
.gadmin .granking td.pts { font-weight: 700; text-align: right; }
.gadmin .granking td:last-child { width: 80px; text-align: right; }
.gadmin .granking tr.p1 td { background: var(--limone-soft); }
.gadmin .grank-move { transition: transform .6s cubic-bezier(.2, .7, .2, 1); }
</style>
<style>
.gadmin .gmedal { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; font-size: .78rem; font-weight: 700; }
.gadmin .gmedal.m1 { background: var(--limone); color: var(--admin-ink); }
.gadmin .gmedal.m2 { background: #e3e8ee; color: #3d4a57; }
.gadmin .gmedal.m3 { background: var(--mandarino-soft); color: var(--mandarino-ink); }
</style>
