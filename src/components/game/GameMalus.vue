<script setup>
import AppIcon from '@/components/AppIcon.vue'
import { computed, ref } from 'vue'
import { iconIsImage, teamLabel } from '@/lib/gameApi'
import { SPOUSE_TARGETS } from '@/config/gameEvents'

// Malus: chiunque può segnalarli; con abbastanza persone diverse (di solito 3) scattano da soli.
// Possono riguardare un giocatore, una squadra o gli sposi (questi ultimi solo per la cronaca).
const props = defineProps({
  items: { type: Array, required: true },
  classifica: { type: Object, required: true },
  cronaca: { type: Array, default: () => [] },
  me: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  aperto: { type: Boolean, default: true }
})
const emit = defineEmits(['report'])

const openId = ref(null) // malus di cui si sta scegliendo il bersaglio
const target = ref('')

const players = computed(() =>
  [...props.classifica.giocatori].sort((a, b) => a.nickname.localeCompare(b.nickname))
)

function options(m) {
  if (m.bersaglio === 'tavolo') return props.classifica.tavoli.map(t => ({ value: `t:${t.codice}`, label: teamLabel(t) }))
  if (m.bersaglio === 'sposi') return SPOUSE_TARGETS
  return players.value.map(g => ({
    value: `g:${g.id}`,
    label: `${g.emoji ? g.emoji + ' ' : ''}${g.nickname}${g.id === props.me.id ? ' (tu)' : ''}`
  }))
}

const TARGET_LABEL = { giocatore: 'a un giocatore', tavolo: 'a una squadra', sposi: 'agli sposi · solo cronaca' }

function start(m) {
  openId.value = openId.value === m.id ? null : m.id
  target.value = ''
}

function send(m) {
  if (!target.value) return
  emit('report', m, target.value)
  openId.value = null
}

const exhausted = m => m.maxVolte > 0 && m.volte >= m.maxVolte
const canReport = m => !props.busy && props.aperto && m.stato === 'aperto' && !exhausted(m)
const time = t => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' })
const signed = n => (n > 0 ? `+${n}` : `${n}`)
</script>

<template>
  <div class="game-list">

    <p v-if="!items.length" class="game-empty">Nessun malus per ora.</p>

    <article v-for="m in items" :key="m.id" class="game-card game-item game-malus-item">
      <header class="game-item-head">
        <h3>
          <span class="game-eicon" aria-hidden="true">
            <img v-if="iconIsImage(m.icona)" :src="m.icona" alt="">
            <template v-else-if="m.icona">{{ m.icona }}</template>
            <AppIcon v-else name="alert" :size="20" />
          </span>
          {{ m.titolo }}
        </h3>
        <span class="game-points neg">{{ m.punti }}</span>
      </header>
      <p v-if="m.descrizione" class="game-desc">{{ m.descrizione }}</p>
      <p class="game-status">
        Si assegna {{ TARGET_LABEL[m.bersaglio] }}<template v-if="m.soglia"> · servono {{ m.soglia }} segnalazioni</template>.
      </p>

      <!-- Segnalazioni in corso: si può confermare con un tocco -->
      <ul v-if="m.inCorso.length" class="game-pending">
        <li v-for="p in m.inCorso" :key="p.bersaglio">
          <span><strong>{{ p.label }}</strong> · {{ p.conteggio }}{{ m.soglia ? `/${m.soglia}` : '' }} segnalazioni</span>
          <button v-if="!p.mia" type="button" class="game-report" :disabled="!canReport(m)" @click="emit('report', m, p.bersaglio)">Confermo</button>
          <span v-else class="game-chosen-tag">Segnalato ✓</span>
        </li>
      </ul>

      <div class="game-event-foot">
        <button type="button" class="game-report" :disabled="!canReport(m)" :aria-expanded="openId === m.id" @click="start(m)">
          {{ exhausted(m) ? 'Già applicato' : 'Segnala' }}
        </button>
      </div>

      <form v-if="openId === m.id" class="game-target" @submit.prevent="send(m)">
        <label class="sr-only" :for="`target-${m.id}`">A chi si riferisce?</label>
        <select :id="`target-${m.id}`" v-model="target" required>
          <option value="" disabled>A chi si riferisce?</option>
          <option v-for="o in options(m)" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
        <button class="btn primary" type="submit" :disabled="!target || busy">Invia</button>
      </form>
    </article>

    <section v-if="cronaca.length" class="game-card game-chronicle">
      <h2 class="game-subtitle">Cronaca della festa</h2>
      <ul>
        <li v-for="c in cronaca" :key="c.id">
          <span class="game-eicon" aria-hidden="true">
            <template v-if="c.icona && !iconIsImage(c.icona)">{{ c.icona }}</template>
            <AppIcon v-else :name="c.tipo === 'malus' ? 'alert' : 'sparkles'" :size="20" />
          </span>
          <span class="what">
            <small>{{ time(c.t) }} · {{ c.tipo === 'malus' ? 'Malus' : c.tipo === 'azione' ? 'Sposi' : 'Evento' }}</small>
            {{ c.titolo }}<template v-if="c.bersaglio"> — {{ c.bersaglio }}</template>
          </span>
          <span v-if="c.racconto" class="game-chosen-tag">solo cronaca</span>
          <span v-else-if="c.tipo === 'malus'" class="game-points neg">{{ c.punti }}</span>
          <span v-else class="game-points" :class="{ neg: c.punti < 0 }">{{ signed(c.punti) }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>
