<script setup>
import { computed } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import GameLeaderboard from '@/components/game/GameLeaderboard.vue'
import { formatRemaining } from '@/config/gamePredictions'
import { fmtPts, fmtSigned, iconIsImage } from '@/lib/gameApi'
import { FEATURES } from '@/config/gameFeatures'
import { TEAMS } from '@/config/gameSposi'

// Pagina "Home": la plancia del gioco. In alto la prossima cosa da fare,
// poi un riquadro per ogni sezione con a che punto sei, e le ultime notizie dalla festa.
const props = defineProps({
  stato: { type: Object, required: true },
  locked: { type: Boolean, default: false }, // schedine chiuse (pronostici ed eventi)
  scadenza: { type: Number, required: true },
  now: { type: Number, required: true }
})
const emit = defineEmits(['go', 'guide'])

const of = tipo => props.stato.contenuti.filter(c => c.tipo === tipo)
const time = ms => new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' })
const p = computed(() => props.stato.profilo)
const left = computed(() => (props.scadenza > props.now ? formatRemaining(props.scadenza - props.now) : ''))

// ---------- Pronostici ----------
const pron = computed(() => {
  const list = of('pronostico')
  const answered = list.filter(x => x.mia).length
  const resolved = list.length > 0 && list.every(x => x.esito)
  const todo = FEATURES.pronostici && !props.locked && answered < list.length
  return {
    total: list.length,
    answered,
    todo,
    note: !list.length ? 'Arrivano a breve'
      : resolved ? 'Risultati pubblicati!'
      : props.locked ? 'Risposte chiuse'
      : answered === list.length ? 'Tutte fatte, puoi cambiarle'
      : `Chiudono alle ${time(props.scadenza)}`
  }
})

// ---------- Eventi improbabili ----------
const ev = computed(() => {
  const list = of('evento')
  const max = Math.min(props.stato.impostazioni.maxEventi, list.length)
  const chosen = list.filter(e => e.scelto).length
  const todo = FEATURES.eventi && !props.locked && chosen < max
  return {
    total: list.length,
    max,
    chosen,
    todo,
    note: !list.length ? 'Arrivano a breve'
      : props.locked ? (chosen ? 'Segnala quando succedono' : 'Scelte chiuse')
      : chosen >= max ? 'Fatto, puoi cambiarli'
      : `Da scegliere entro le ${time(props.scadenza)}`
  }
})

// ---------- Missioni (mini cartella del bingo) ----------
const miss = computed(() => {
  // la schedina personale (mini cartella) e le segrete del tavolo
  const all = of('missione')
  const list = all.filter(m => !m.segreta)
  const secrets = all.filter(m => m.segreta)
  const cell = m => (m.mia ? m.mia.stato : 'todo')
  const isOpen = m => m.stato === 'aperto' && (!m.mia || ['rifiutata', 'annullata'].includes(m.mia.stato)) && !(m.scadenza && props.now > m.scadenza)
  const open = all.filter(isOpen).length
  return {
    total: list.length,
    done: list.filter(m => m.mia?.stato === 'confermata').length,
    secretTotal: secrets.length,
    secretDone: secrets.filter(m => m.mia?.stato === 'confermata').length,
    open,
    cells: list.slice(0, 15).map(m => ({ id: m.id, s: cell(m) })),
    note: !all.length ? 'Arrivano a breve' : open ? `${open} da fare, con una foto` : 'Tutte inviate!'
  }
})


// ---------- Prossima mossa ----------
const next = computed(() => {
  if (pron.value.todo) {
    return {
      tone: 'cielo', icon: 'ballot', go: ['pronostici'],
      title: pron.value.answered ? 'Finisci i pronostici' : 'Rispondi ai pronostici',
      text: `${pron.value.answered} su ${pron.value.total} risposte${left.value ? ` · chiudono tra ${left.value}` : ''}`,
      cta: pron.value.answered ? 'Continua' : 'Inizia'
    }
  }
  if (ev.value.todo) {
    return {
      tone: 'limone', icon: 'sparkles', go: ['eventi', 'scommesse'],
      title: `Scegli ${ev.value.max} eventi improbabili`,
      text: `${ev.value.chosen} su ${ev.value.max} scelti${left.value ? ` · chiudono tra ${left.value}` : ''}`,
      cta: 'Scegli'
    }
  }
  return null
})

// ---------- Team sposa vs team sposo ----------
const duel = computed(() => props.stato.sfida || { sposa: { punti: 0 }, sposo: { punti: 0 } })
const domande = computed(() => of('domanda'))
// riquadri della plancia (pronostici ed eventi solo se attivi); se sono dispari l'ultimo è largo
const tiles = computed(() => ['pronostici', 'missioni', 'sposi', 'eventi']
  .filter(id => id !== 'classifica' && (id !== 'pronostici' || FEATURES.pronostici) && (id !== 'eventi' || FEATURES.eventi)))

// ultime notizie: senza malus attivi si vedono solo le azioni (ed eventi) degli sposi
const feed = computed(() => (props.stato.cronaca || []).filter(c => FEATURES.malus || c.tipo !== 'malus').slice(0, 3))
const signed = fmtSigned
</script>

<template>
  <div class="game-list gx-home">

    <!-- Prossima mossa -->
    <button v-if="next" type="button" class="gx-next" :class="`tone-${next.tone}`" @click="emit('go', ...next.go)">
      <span class="gx-next-icon" aria-hidden="true"><AppIcon :name="next.icon" :size="26" /></span>
      <span class="gx-next-body">
        <strong>{{ next.title }}</strong>
        <small>{{ next.text }}</small>
      </span>
      <span class="gx-next-cta">{{ next.cta }} <AppIcon name="chevron" :size="16" /></span>
    </button>

    <!-- Plancia: un riquadro per sezione -->
    <div class="gx-dash">
      <button v-if="FEATURES.pronostici" type="button" class="gx-tile tone-cielo" :class="{ todo: pron.todo }" @click="emit('go', 'pronostici')">
        <span class="gx-tile-head"><AppIcon name="ballot" :size="18" /> Pronostici</span>
        <span class="gx-tile-num"><strong>{{ pron.answered }}</strong>/{{ pron.total }}</span>
        <span class="gx-bar" aria-hidden="true"><span :style="{ width: `${pron.total ? Math.round((pron.answered / pron.total) * 100) : 0}%` }"></span></span>
        <small>{{ pron.note }}</small>
        <span v-if="pron.todo" class="gx-tile-flag">da fare</span>
      </button>

      <button type="button" class="gx-tile tone-mandarino" :class="{ todo: miss.open }" @click="emit('go', 'missioni')">
        <span class="gx-tile-head"><AppIcon name="target" :size="18" /> Missioni</span>
        <span class="gx-tile-num"><strong>{{ miss.done }}</strong>/{{ miss.total }}</span>
        <span v-if="miss.cells.length" class="gx-minibingo" aria-hidden="true">
          <span v-for="c in miss.cells" :key="c.id" :class="`is-${c.s}`"></span>
        </span>
        <small v-if="miss.secretTotal" class="gx-tile-secret"><AppIcon name="lock" :size="12" /> Segrete {{ miss.secretDone }}/{{ miss.secretTotal }}</small>
        <small>{{ miss.note }}</small>
      </button>

      <button type="button" class="gx-tile tone-cielo gx-tile-duel" :class="{ todo: !p.team, wide: tiles.length % 2 === 1 }" @click="emit('go', 'sposi')">
        <span class="gx-tile-head"><AppIcon name="users" :size="18" /> Il tuo team</span>
        <span class="gx-mini-duel">
          <span :class="{ me: p.team === 'sposa' }"><span aria-hidden="true">{{ TEAMS.sposa.emoji }}</span> <strong>{{ fmtPts(duel.sposa.punti) }}</strong></span>
          <span class="vs" aria-hidden="true">vs</span>
          <span :class="{ me: p.team === 'sposo' }"><strong>{{ fmtPts(duel.sposo.punti) }}</strong> <span aria-hidden="true">{{ TEAMS.sposo.emoji }}</span></span>
        </span>
        <small v-if="p.team">Sei nel {{ TEAMS[p.team].label }}</small>
        <small v-if="domande.length">Sposo o sposa: {{ domande.filter(d => d.esito).length }}/{{ domande.length }} risposte</small>
        <span v-if="!p.team" class="gx-tile-flag">scegli</span>
      </button>

      <button v-if="FEATURES.eventi" type="button" class="gx-tile tone-limone" :class="{ todo: ev.todo }" @click="emit('go', 'eventi', 'scommesse')">
        <span class="gx-tile-head"><AppIcon name="sparkles" :size="18" /> Eventi</span>
        <span class="gx-tile-num"><strong>{{ ev.chosen }}</strong>/{{ ev.max || 3 }}</span>
        <span class="gx-bar" aria-hidden="true"><span :style="{ width: `${ev.max ? Math.round((ev.chosen / ev.max) * 100) : 0}%` }"></span></span>
        <small>{{ ev.note }}</small>
        <span v-if="ev.todo" class="gx-tile-flag">da fare</span>
      </button>

    </div>

    <!-- Azioni rapide: segnalare -->
    <section class="gx-quick-wrap" aria-labelledby="gx-quick-title">
      <h3 id="gx-quick-title">Hai visto succedere qualcosa?</h3>
      <div class="gx-quick-row" :class="{ single: !FEATURES.malus }">
        <button type="button" class="gx-quick" @click="emit('go', 'sposi')">
          <span class="gx-quick-icon sposi" aria-hidden="true">{{ TEAMS.sposa.emoji }}{{ TEAMS.sposo.emoji }}</span>
          <span class="gx-quick-body"><strong>Gli sposi hanno fatto qualcosa</strong><small>Segnalalo: il loro team prende (o perde) punti</small></span>
        </button>
        <button v-if="FEATURES.malus" type="button" class="gx-quick" @click="emit('go', 'eventi', 'malus')">
          <span class="gx-quick-icon" aria-hidden="true"><AppIcon name="flag" :size="20" /></span>
          <span class="gx-quick-body"><strong>Un malus</strong><small>da segnalare</small></span>
        </button>
      </div>
    </section>

    <!-- Classifica -->
    <section class="gx-home-rank" aria-labelledby="gx-rank-title">
      <header>
        <h2 id="gx-rank-title">Classifica</h2>
      </header>
      <GameLeaderboard :classifica="stato.classifica" :me="p" />
    </section>

    <!-- Ultime dalla festa -->
    <section v-if="feed.length" class="gx-feed">
      <header>
        <h3>Ultime dalla festa</h3>
        <button v-if="FEATURES.malus || FEATURES.eventi" type="button" class="gx-link" @click="emit('go', 'eventi', 'malus')">Vedi tutto</button>
      </header>
      <ul>
        <li v-for="c in feed" :key="c.id">
          <span class="gx-feed-icon" :class="c.tipo === 'malus' ? 'tone-geranio' : c.tipo === 'azione' ? 'tone-cielo' : 'tone-limone'" aria-hidden="true">
            <template v-if="c.icona && !iconIsImage(c.icona)">{{ c.icona }}</template>
            <AppIcon v-else :name="c.tipo === 'malus' ? 'alert' : 'sparkles'" :size="18" />
          </span>
          <span class="gx-feed-what">
            {{ c.titolo }}<template v-if="c.bersaglio"> · <strong>{{ c.bersaglio }}</strong></template>
            <small>{{ time(c.t) }}</small>
          </span>
          <span v-if="!c.racconto" class="game-points" :class="{ neg: c.punti < 0 }">{{ signed(c.punti) }}</span>
        </li>
      </ul>
    </section>

    <button type="button" class="gx-guide-open" @click="emit('guide')">
      <AppIcon name="lightbulb" :size="18" /> Come si gioca? Rivedi la guida
    </button>
  </div>
</template>
