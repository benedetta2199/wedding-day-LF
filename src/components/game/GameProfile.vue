<script setup>
import { computed } from 'vue'
import { fmtPts, fmtSigned, teamLabel } from '@/lib/gameApi'

const props = defineProps({
  stato: { type: Object, required: true }
})

const p = computed(() => props.stato.profilo)
const contenuti = computed(() => props.stato.contenuti)

const stats = computed(() => {
  const c = contenuti.value
  const malus = p.value.storico.filter(s => s.tipo === 'malus')
  return [
    { label: 'Pronostici effettuati', value: c.filter(x => x.tipo === 'pronostico' && x.mia).length },
    { label: 'Missioni completate', value: c.filter(x => x.tipo === 'missione' && x.mia?.stato === 'confermata').length },
    { label: 'Eventi selezionati', value: c.filter(x => x.tipo === 'evento' && x.scelto).length },
    { label: 'Malus ricevuti', value: malus.length }
  ]
})

const TIPI = { pronostico: 'Pronostico', missione: 'Missione', evento: 'Evento', malus: 'Malus', bonus: 'Bonus', team: 'Team sposi' }

const time = t => (t ? new Date(t).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')
</script>

<template>
  <div class="game-list">
    <section class="game-card game-profile">
      <dl>
        <div><dt>Nickname</dt><dd>{{ p.nickname }}</dd></div>
        <div><dt>Nome</dt><dd>{{ p.nome }}</dd></div>
        <div><dt>Squadra</dt><dd>{{ teamLabel({ ...p.tavolo, nome: '' }) || '—' }}</dd></div>
        <div><dt>Tavolo</dt><dd>{{ p.tavolo.nome }}</dd></div>
        <div><dt>Punteggio totale</dt><dd>{{ fmtPts(p.totale) }}</dd></div>
      </dl>
    </section>

    <section class="game-stats">
      <div v-for="s in stats" :key="s.label" class="game-card game-stat">
        <strong>{{ s.value }}</strong>
        <span>{{ s.label }}</span>
      </div>
    </section>

    <section class="game-card">
      <h2 class="game-subtitle">Storico dei punti</h2>
      <ul v-if="p.storico.length" class="game-history">
        <li v-for="(s, i) in p.storico" :key="i">
          <span class="what">
            <small>{{ TIPI[s.tipo] || s.tipo }} · {{ time(s.t) }}</small>
            {{ s.motivo }}
          </span>
          <span class="game-points" :class="{ neg: s.punti < 0 }">{{ fmtSigned(s.punti) }}</span>
        </li>
      </ul>
      <p v-else class="game-empty">Ancora nessun punto: inizia a giocare!</p>
    </section>
  </div>
</template>
