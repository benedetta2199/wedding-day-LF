<script setup>
import { fmtPts, fmtSigned } from '@/lib/gameApi'
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import { TEAMS } from '@/config/gameSposi'

// In alto nella Home: chi sei e i tuoi punti, poi due riquadri da toccare
// (la tua squadra del tavolo e il tuo team sposa/sposo) che aprono l'elenco dei membri.
const props = defineProps({
  stato: { type: Object, required: true },
  score: { type: Number, required: true }, // punteggio animato
  delta: { type: Number, default: 0 } // variazione appena arrivata
})

const TONES = ['cielo', 'mandarino', 'geranio', 'limone', 'verde']
const p = computed(() => props.stato.profilo)
const all = computed(() => props.stato.classifica.giocatori)
const tableInfo = computed(() => props.stato.classifica.tavoli.find(t => t.codice === p.value.tavolo.codice) || null)
const squadName = computed(() => p.value.tavolo.squadra || p.value.tavolo.nome)
const squadMembers = computed(() => all.value.filter(g => g.tavolo === p.value.tavolo.codice))
const teamMembers = computed(() => (p.value.team ? all.value.filter(g => g.team === p.value.team) : []))
const team = computed(() => (p.value.team ? TEAMS[p.value.team] : null))
const duel = computed(() => props.stato.sfida || { sposa: { punti: 0 }, sposo: { punti: 0 } })

const initial = g => (g.nickname || '?').trim().charAt(0).toUpperCase()
const tone = i => TONES[i % TONES.length]

// ---------- Finestra dei membri ----------
const dlg = ref(null)
const open = ref(null) // 'squadra' | 'team'
const sheet = computed(() => {
  if (open.value === 'squadra') {
    return {
      emoji: p.value.tavolo.emoji, tone: 'verde', title: squadName.value,
      sub: `${p.value.tavolo.nome} · ${p.value.posizioneTavolo}ª squadra su ${props.stato.classifica.tavoli.length}`,
      pts: tableInfo.value?.punti ?? 0, ptsLabel: 'punti della squadra',
      members: squadMembers.value, showTable: false
    }
  }
  if (open.value === 'team' && team.value) {
    const other = p.value.team === 'sposa' ? 'sposo' : 'sposa'
    return {
      emoji: team.value.emoji, tone: p.value.team === 'sposa' ? 'geranio' : 'cielo', title: team.value.label,
      sub: `Sfida: ${duel.value[p.value.team].punti} contro ${duel.value[other].punti} del ${TEAMS[other].label}`,
      pts: duel.value[p.value.team].punti, ptsLabel: 'punti del team',
      members: teamMembers.value, showTable: true
    }
  }
  return null
})

async function show(what) {
  open.value = what
  await nextTick()
  if (dlg.value && !dlg.value.open) dlg.value.showModal()
  document.documentElement.style.overflow = 'hidden'
}
const close = () => dlg.value?.close()
function onClosed() {
  open.value = null
  document.documentElement.style.overflow = ''
}
const onBackdrop = e => e.target === dlg.value && close()
onBeforeUnmount(() => (document.documentElement.style.overflow = ''))
</script>

<template>
  <section class="gx-me" :aria-label="`${p.nickname}: ${p.totale} punti, ${p.posizione}° su ${stato.classifica.giocatori.length}`">
    <!-- Posizione nella classifica generale: etichetta nell'angolo -->
    <p class="gx-me-rank" :class="{ first: p.posizione === 1 }">
      <AppIcon name="trophy" :size="14" /> {{ p.posizione }}° su {{ stato.classifica.giocatori.length }}
    </p>

    <!-- Nome e punti -->
    <h2 class="gx-me-name" :class="{ long: p.nickname.length > 9, xlong: p.nickname.length > 14 }">{{ p.nickname }}</h2>
    <p class="gx-me-score" aria-hidden="true">
      <strong>{{ fmtPts(score) }}</strong>
      <span>punti</span>
      <Transition name="delta">
        <em v-if="delta" :key="delta" :class="{ neg: delta < 0 }">{{ fmtSigned(delta) }}</em>
      </Transition>
    </p>

    <!-- Tavolo e team: si toccano per vedere i membri -->
    <div class="gx-me-chips">
      <button type="button" class="gx-me-chip squad" aria-haspopup="dialog" @click="show('squadra')">
        <small>Tavolo · {{ p.posizioneTavolo }}ª</small>
        <strong>{{ squadName }}</strong>
        <span class="gx-me-chip-art" aria-hidden="true">{{ p.tavolo.emoji || '🍽️' }}</span>
      </button>
      <button v-if="team" type="button" class="gx-me-chip" :class="p.team" aria-haspopup="dialog" @click="show('team')">
        <small>Team · {{ teamMembers.length }} giocatori</small>
        <strong>{{ team.label }}</strong>
        <span class="gx-me-chip-art" aria-hidden="true">{{ team.emoji }}</span>
      </button>
      <span v-else class="gx-me-chip pending">
        <small>Team</small>
        <strong>Da scegliere</strong>
        <span class="gx-me-chip-art" aria-hidden="true">💍</span>
      </span>
    </div>

    <!-- Membri -->
    <dialog ref="dlg" class="gx-mdialog gx-members" :class="sheet ? `tone-${sheet.tone}` : ''" aria-labelledby="gx-members-title" @close="onClosed" @click="onBackdrop">
      <div v-if="sheet" class="gx-mdialog-card">
        <button type="button" class="gx-mdialog-x" aria-label="Chiudi" @click="close"><AppIcon name="close" :size="20" /></button>
        <header class="gx-members-head">
          <span class="gx-members-emoji" aria-hidden="true">{{ sheet.emoji }}</span>
          <div>
            <h2 id="gx-members-title">{{ sheet.title }}</h2>
            <p>{{ sheet.sub }}</p>
          </div>
        </header>
        <p class="gx-members-pts"><strong>{{ fmtPts(sheet.pts) }}</strong> {{ sheet.ptsLabel }} · {{ sheet.members.length }} {{ sheet.members.length === 1 ? 'giocatore' : 'giocatori' }}</p>
        <ol class="gx-members-list">
          <li v-for="(g, i) in sheet.members" :key="g.id" :class="{ me: g.id === p.id }">
            <span class="gx-members-avatar" :class="`tone-${tone(i)}`" aria-hidden="true">{{ initial(g) }}</span>
            <span class="gx-members-name">
              <strong>{{ g.nickname }}</strong>
              <small v-if="sheet.showTable">{{ g.emoji }} {{ g.squadra || g.nomeTavolo }}</small>
              <small v-else>{{ all.findIndex(x => x.id === g.id) + 1 }}° in classifica</small>
            </span>
            <span v-if="g.id === p.id" class="gx-you">tu</span>
            <span class="gx-members-score" :class="{ neg: g.punti < 0 }">{{ fmtPts(g.punti) }}</span>
          </li>
          <li v-if="!sheet.members.length" class="empty">Ancora nessuno: sarai il primo!</li>
        </ol>
        <button type="button" class="btn block" @click="close">Chiudi</button>
      </div>
    </dialog>
  </section>
</template>
