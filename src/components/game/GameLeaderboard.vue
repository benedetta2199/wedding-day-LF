<script setup>
import { fmtPts, fmtSigned } from '@/lib/gameApi'
import AppIcon from '@/components/AppIcon.vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

// Classifica: podio dei primi tre (corona doodle sul primo) e sotto gli altri, uno per riga.
// In fondo una frase dice come stai andando (con i pari merito).
// Tre viste: squadre, giocatori (primi 10 + la propria riga) e il proprio tavolo.
const props = defineProps({
  classifica: { type: Object, required: true },
  me: { type: Object, required: true }
})

const TOP = 10
const TONES = ['cielo', 'mandarino', 'geranio', 'limone', 'verde']
const view = ref('squadre')
const showAll = ref(false)

const team = computed(() => view.value === 'squadre')
const myCode = computed(() => props.me.tavolo.codice)
const list = computed(() => {
  if (team.value) return props.classifica.tavoli
  if (view.value === 'tavolo') return props.classifica.giocatori.filter(g => g.tavolo === myCode.value)
  return props.classifica.giocatori
})
const isMe = r => (team.value ? r.codice === myCode.value : r.id === props.me.id)
const isMate = r => view.value === 'giocatori' && !isMe(r) && r.tavolo === myCode.value
const keyOf = r => (team.value ? `t:${r.codice}` : `g:${r.id}`)
const nameOf = r => (team.value ? r.squadra || r.nome : r.nickname)
const initial = r => (nameOf(r) || '?').trim().charAt(0).toUpperCase()

// posizione "da gara": a pari punti si condivide il posto (1, 2, 2, 4)
const rankAt = i => list.value.findIndex(x => x.punti === list.value[i].punti) + 1
const myIndex = computed(() => list.value.findIndex(isMe))
const entries = computed(() => list.value.map((r, i) => ({ r, pos: rankAt(i), i })))

// podio: 2°, 1°, 3° (da sinistra)
const podium = computed(() => {
  const top = entries.value.slice(0, 3)
  return [top[1], top[0], top[2]].filter(Boolean)
})
const rest = computed(() => {
  const after = entries.value.slice(3)
  if (view.value !== 'giocatori' || showAll.value) return after
  const shown = after.slice(0, TOP - 3)
  // fuori dai primi 10: si aggiunge la propria riga, staccata
  if (myIndex.value >= TOP) shown.push({ ...entries.value[myIndex.value], gap: true })
  return shown
})

// La frase in alto: posizione (con i pari merito) e quanti punti servono per salire
const summary = computed(() => {
  const i = myIndex.value
  if (i < 0) return null
  const mine = list.value[i]
  const rank = rankAt(i)
  const tied = list.value.filter(x => x.punti === mine.punti).length - 1
  const others = tied === 1 ? (team.value ? 'un’altra squadra' : 'un altro giocatore') : `altri ${tied}`
  const who = team.value ? 'La tua squadra è' : view.value === 'tavolo' ? 'Nel tuo tavolo sei' : 'Sei'
  const pari = tied ? ' a pari merito' : ''
  if (rank === 1) {
    const next = list.value.find(x => x.punti < mine.punti)
    const lead = next ? mine.punti - next.punti : 0
    return {
      title: `${who} ${team.value ? 'prima' : 'primo'}${pari}!`,
      text: tied ? `Insieme a ${others}: chi fa il prossimo punto passa davanti`
        : next ? `${lead} ${lead === 1 ? 'punto' : 'punti'} di vantaggio su ${nameOf(next)}` : 'Nessuno ancora dietro',
      lead: true
    }
  }
  const ahead = list.value[rank - 2] // l'ultimo con più punti
  const need = ahead.punti - mine.punti + 1
  return {
    title: `${who} ${rank}${team.value ? 'ª' : '°'} su ${list.value.length}${pari}`,
    text: `${tied ? `Insieme a ${others}. ` : ''}Ti ${need === 1 ? 'serve 1 punto' : `servono ${need} punti`} per superare ${nameOf(ahead)}`,
    lead: false
  }
})

// ---------- Cambi di posizione: freccia per qualche secondo ----------
const moves = ref({})
let prev = null
let timer
watch(
  () => props.classifica,
  c => {
    const now = {}
    c.tavoli.forEach((t, i) => (now[`t:${t.codice}`] = i))
    c.giocatori.forEach((g, i) => (now[`g:${g.id}`] = i))
    if (prev) {
      const changed = {}
      Object.keys(now).forEach(k => {
        if (k in prev && prev[k] !== now[k]) changed[k] = prev[k] - now[k]
      })
      if (Object.keys(changed).length) {
        moves.value = changed
        clearTimeout(timer)
        timer = setTimeout(() => (moves.value = {}), 6000)
      }
    }
    prev = now
  },
  { immediate: true }
)
onBeforeUnmount(() => clearTimeout(timer))
const move = r => moves.value[keyOf(r)] || 0

function setView(v) {
  view.value = v
  showAll.value = false
}
const suffix = computed(() => (team.value ? 'ª' : '°'))
</script>

<template>
  <div class="gx-lb">
    <div class="game-segment three" role="tablist" aria-label="Classifica">
      <button type="button" role="tab" :aria-selected="view === 'squadre'" @click="setView('squadre')">Squadre</button>
      <button type="button" role="tab" :aria-selected="view === 'giocatori'" @click="setView('giocatori')">Giocatori</button>
      <button type="button" role="tab" :aria-selected="view === 'tavolo'" @click="setView('tavolo')">Il mio tavolo</button>
    </div>

    <p v-if="!list.length" class="game-empty">{{ team ? 'Ancora nessuna squadra.' : 'Ancora nessun giocatore.' }}</p>

    <template v-else>
      <!-- Podio -->
      <ol :key="`podio-${view}`" class="gx-podium" :aria-label="team ? 'Podio delle squadre' : 'Podio dei giocatori'">
        <li v-for="e in podium" :key="keyOf(e.r)" :class="[`p${e.i + 1}`, { me: isMe(e.r) }]">
          <span class="gx-podium-avatar" aria-hidden="true">
            <svg v-if="e.i === 0" class="gx-crown" viewBox="0 0 48 34">
              <path class="fill" d="M6 29 4.5 9.5l10.5 9L24 3l9 15.5 10.5-9L42 29z" />
              <path d="M6 29 4.5 9.5l10.5 9L24 3l9 15.5 10.5-9L42 29zM7 24.5c11-1.5 23-1.5 34 0" />
              <circle cx="4.5" cy="8" r="2.2" /><circle cx="24" cy="2.6" r="2.2" /><circle cx="43.5" cy="8" r="2.2" />
            </svg>
            <template v-if="team && e.r.emoji">{{ e.r.emoji }}</template>
            <template v-else>{{ initial(e.r) }}</template>
            <span v-if="!team && e.r.emoji" class="gx-podium-badge">{{ e.r.emoji }}</span>
          </span>
          <strong class="gx-podium-name">{{ nameOf(e.r) }}</strong>
          <span v-if="isMe(e.r)" class="gx-you">{{ team ? 'voi' : 'tu' }}</span>
          <span class="gx-podium-pts">{{ fmtPts(e.r.punti) }} <small>punti</small></span>
          <span class="gx-podium-step">
            <b>{{ e.pos }}</b><span class="sr-only">{{ suffix }} posto</span>
          </span>
        </li>
      </ol>

      <!-- Tutti gli altri -->
      <TransitionGroup v-if="rest.length" :key="`lista-${view}`" tag="ol" name="rank" class="gx-rows">
        <li
          v-for="e in rest"
          :key="keyOf(e.r)"
          :class="[`tone-${TONES[e.i % TONES.length]}`, { me: isMe(e.r), mate: isMate(e.r), gap: e.gap, flash: move(e.r) }]"
        >
          <span class="gx-rows-pos">{{ e.pos }}<small>{{ suffix }}</small></span>
          <span class="gx-rows-avatar" aria-hidden="true">
            <template v-if="team && e.r.emoji">{{ e.r.emoji }}</template>
            <template v-else>{{ initial(e.r) }}</template>
          </span>
          <span class="gx-rows-name">
            <strong>{{ nameOf(e.r) }}</strong>
            <small v-if="view === 'giocatori'">{{ e.r.emoji }} {{ e.r.squadra || e.r.nomeTavolo }}</small>
            <small v-else-if="view === 'tavolo'">{{ props.classifica.giocatori.findIndex(g => g.id === e.r.id) + 1 }}° nella classifica generale</small>
            <small v-else>{{ e.r.giocatori }} {{ e.r.giocatori === 1 ? 'giocatore' : 'giocatori' }}</small>
          </span>
          <span v-if="isMe(e.r)" class="gx-you">{{ team ? 'voi' : 'tu' }}</span>
          <span v-if="move(e.r)" class="gx-rows-mv" :class="move(e.r) > 0 ? 'up' : 'down'" :aria-label="move(e.r) > 0 ? 'salito' : 'sceso'">
            <AppIcon :name="move(e.r) > 0 ? 'arrowUp' : 'arrowDown'" :size="13" />{{ Math.abs(move(e.r)) }}
          </span>
          <span class="gx-rows-pts" :class="{ neg: e.r.punti < 0 }">{{ fmtPts(e.r.punti) }}</span>
        </li>
      </TransitionGroup>

      <button v-if="!team && list.length > TOP" type="button" class="gx-link gx-lb-more" @click="showAll = !showAll">
        {{ showAll ? 'Mostra solo i primi 10' : `Mostra tutti i ${list.length} giocatori` }}
      </button>
    </template>

    <!-- Come sto andando -->
    <p v-if="summary" class="game-live" aria-live="polite">
      <span aria-hidden="true"></span>
      {{ summary.title }} · {{ summary.text }}
    </p>
  </div>
</template>
