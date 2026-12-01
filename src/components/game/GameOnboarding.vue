<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import { FEATURES } from '@/config/gameFeatures'

// Guida iniziale: pochi passi che spiegano il gioco. Compare al primo ingresso
// e si può riaprire dalla Home ("Come si gioca").
const props = defineProps({
  nickname: { type: String, required: true },
  team: { type: String, default: '' },
  maxEventi: { type: Number, default: 3 },
  deadline: { type: String, default: '14:00' }
})
const emit = defineEmits(['close'])

const steps = computed(() => [
  {
    icon: 'heart', tone: 'verde',
    title: `Ciao ${props.nickname}!`,
    text: `Questo è il gioco del matrimonio. Ogni cosa che fai ti dà punti, e i tuoi punti si sommano a quelli della tua squadra${props.team ? `, ${props.team}` : ''}.`,
    note: 'Ci vogliono 2 minuti per capire come funziona'
  },
  FEATURES.pronostici && {
    icon: 'ballot', tone: 'cielo',
    title: 'Pronostici',
    text: `Indovina cosa succederà dal pranzo in poi: chi farà il primo discorso, se partirà un trenino… Tocca la risposta che pensi giusta. Hai tempo fino alle ${props.deadline}.`,
    note: 'La sera gli sposi svelano i risultati'
  },
  FEATURES.eventi && {
    icon: 'sparkles', tone: 'limone',
    title: `Eventi improbabili`,
    text: `Scegli ${props.maxEventi} cose pazze che secondo te succederanno (la sposa che balla scalza…). Se succedono davvero, prendi punti.`,
    note: 'Le hai viste succedere? Premi “È successo!”'
  },
  {
    icon: 'target', tone: 'mandarino',
    title: 'Missioni',
    text: 'Ricevi una schedina del bingo con 10 sfide estratte a sorte: completale tutte e prendi un bonus. Il tuo tavolo ha anche 5 missioni segrete: se le completate tutti, valgono il doppio.',
    note: 'Tocca una casella e invia una foto come prova'
  },
  {
    icon: 'users', tone: 'cielo',
    title: 'Team sposa o team sposo',
    text: 'Scegli per chi tifare. Se la sposa o lo sposo fa certe cose (un brindisi, un ballo…) il suo team prende punti, se ne fa altre (una caduta!) li perde. E nel gioco “sposo o sposa?” rispondono loro.',
    note: 'Li hai visti? Premi “È successo!” in “Il tuo team”'
  },
  {
    icon: 'trophy', tone: 'geranio',
    title: FEATURES.malus ? 'Malus e classifica' : 'Classifica',
    text: FEATURES.malus
      ? 'Se vedi qualcuno rompere un bicchiere o perdere le scarpe, segnalalo: con 3 segnalazioni scatta un malus (sempre per ridere). Poi segui la classifica!'
      : 'I tuoi punti si sommano a quelli della tua squadra. La classifica è nella Home e si aggiorna da sola.',
    note: 'Ti perdi? Tocca “Home”, al centro in basso'
  }
].filter(Boolean))

const index = ref(0)
const step = computed(() => steps.value[index.value])
const last = computed(() => index.value === steps.value.length - 1)

function next() {
  if (last.value) emit('close')
  else index.value++
}
function back() {
  if (index.value > 0) index.value--
}

const onKey = e => {
  if (e.key === 'Escape') emit('close')
  if (e.key === 'ArrowRight') next()
  if (e.key === 'ArrowLeft') back()
}
const dialog = ref(null)
onMounted(() => {
  window.addEventListener('keydown', onKey)
  dialog.value?.focus()
  document.body.style.overflow = 'hidden'
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  document.body.style.overflow = ''
})
</script>

<template>
  <div class="gx-guide" role="dialog" aria-modal="true" aria-labelledby="gx-guide-title">
    <div ref="dialog" class="gx-guide-card" tabindex="-1">
      <button type="button" class="gx-guide-skip" @click="emit('close')">Salta</button>

      <Transition name="gx-step" mode="out-in">
        <div :key="index" class="gx-guide-step">
          <div class="gx-guide-art" :class="`tone-${step.tone}`" aria-hidden="true">
            <span class="gx-doodle d1"></span>
            <span class="gx-doodle d2"></span>
            <AppIcon :name="step.icon" :size="54" />
          </div>
          <p class="gx-guide-count">{{ index + 1 }} di {{ steps.length }}</p>
          <h2 id="gx-guide-title">{{ step.title }}</h2>
          <p class="gx-guide-text">{{ step.text }}</p>
          <p class="gx-guide-note">{{ step.note }}</p>
        </div>
      </Transition>

      <div class="gx-guide-dots" aria-hidden="true">
        <span v-for="(s, i) in steps" :key="i" :class="{ on: i === index }"></span>
      </div>

      <div class="gx-guide-actions">
        <button v-if="index > 0" type="button" class="btn" @click="back">Indietro</button>
        <button type="button" class="btn primary" @click="next">{{ last ? 'Inizia a giocare' : 'Avanti' }}</button>
      </div>
    </div>
  </div>
</template>
