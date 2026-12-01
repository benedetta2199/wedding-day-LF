<script setup>
import { computed } from 'vue'
import { formatDeadline, formatRemaining } from '@/config/gamePredictions'

const props = defineProps({
  items: { type: Array, required: true },
  busy: { type: Boolean, default: false },
  aperto: { type: Boolean, default: true },
  scadenza: { type: Number, required: true }, // ms: alle 14:00 del matrimonio le schedine si bloccano
  now: { type: Number, required: true }, // ora del server (allineata dal genitore)
  locked: { type: Boolean, default: false }
})
const emit = defineEmits(['answer'])

// chiuse alla scadenza o bloccate a mano dall'admin (calcolato dal genitore)
const locked = computed(() => props.locked)
const answered = computed(() => props.items.filter(p => p.mia).length)
const resolved = computed(() => props.items.length > 0 && props.items.every(p => p.esito))
const correct = computed(() => props.items.filter(p => p.esito && p.mia === p.esito))
const earned = computed(() => correct.value.reduce((sum, p) => sum + p.punti, 0))

const canAnswer = p => !props.busy && props.aperto && !locked.value && p.stato === 'aperto' && !p.esito
</script>

<template>
  <div class="game-list">
    <section class="game-card game-slip" :class="{ locked, resolved }">
      <template v-if="resolved">
        <strong>Risultati confermati!</strong>
        <p>Hai indovinato {{ correct.length }} {{ correct.length === 1 ? 'pronostico' : 'pronostici' }} su {{ items.length }}: <b>+{{ earned }} punti</b>.</p>
      </template>
      <template v-else-if="locked">
        <strong>Schedine chiuse</strong>
        <p>Hai risposto a {{ answered }} domande su {{ items.length }}. I risultati arrivano in serata.</p>
      </template>
      <template v-else>
        <strong>La tua schedina · {{ answered }}/{{ items.length }}</strong>
        <p>
          Indovina cosa succederà dal pranzo in poi. Ogni risposta si salva subito e puoi cambiarla
          fino a {{ formatDeadline(scadenza) }} <span v-if="scadenza > now" class="game-counter">tra {{ formatRemaining(scadenza - now) }}</span><span v-else class="game-counter">riaperte dagli sposi</span>.
        </p>
        <div class="game-progress" aria-hidden="true">
          <span :style="{ width: `${items.length ? (answered / items.length) * 100 : 0}%` }"></span>
        </div>
      </template>
    </section>

    <p v-if="!items.length" class="game-empty">Nessun pronostico per ora. Torna più tardi!</p>

    <article v-for="(p, i) in items" :key="p.id" class="game-card game-item">
      <header class="game-item-head">
        <h3><span class="game-qn">{{ i + 1 }}.</span> {{ p.titolo }}</h3>
        <span class="game-points">+{{ p.punti }}</span>
      </header>
      <p v-if="p.descrizione" class="game-desc">{{ p.descrizione }}</p>

      <div class="game-options" role="group" :aria-label="p.titolo">
        <button
          v-for="o in p.opzioni"
          :key="o"
          type="button"
          class="game-option"
          :class="{
            mine: p.mia === o,
            right: p.esito === o,
            wrong: p.esito && p.mia === o && p.esito !== o
          }"
          :aria-pressed="p.mia === o"
          :disabled="!canAnswer(p)"
          @click="p.mia !== o && emit('answer', p, o)"
        >{{ o }}</button>
      </div>

      <p class="game-status">
        <template v-if="p.esito">
          <strong v-if="p.mia === p.esito" class="ok">Indovinato! +{{ p.punti }} punti</strong>
          <span v-else-if="p.mia">Non indovinato: era “{{ p.esito }}”.</span>
          <span v-else>Risultato: “{{ p.esito }}”. Non avevi risposto.</span>
        </template>
        <template v-else-if="locked || p.stato !== 'aperto'">
          {{ p.mia ? 'Risposta bloccata: in attesa del risultato.' : 'Non hai risposto in tempo.' }}
        </template>
        <template v-else>
          {{ p.mia ? 'Salvato. Puoi cambiare idea fino alla chiusura.' : 'Scegli la tua risposta.' }}
        </template>
      </p>
    </article>
  </div>
</template>
