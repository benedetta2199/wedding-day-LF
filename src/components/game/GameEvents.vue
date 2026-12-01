<script setup>
import AppIcon from '@/components/AppIcon.vue'
import { computed } from 'vue'
import { formatDeadline, formatRemaining } from '@/config/gamePredictions'
import { iconIsImage } from '@/lib/gameApi'

// Eventi improbabili: ogni giocatore ne sceglie `max` (3) entro la chiusura delle schedine (14:00).
// Durante la festa chiunque può segnalare "È successo!"; quando l'evento è confermato,
// chi l'aveva scelto riceve l'effetto sul punteggio.
const props = defineProps({
  items: { type: Array, required: true },
  max: { type: Number, default: 3 },
  busy: { type: Boolean, default: false },
  aperto: { type: Boolean, default: true },
  scadenza: { type: Number, required: true },
  now: { type: Number, required: true },
  locked: { type: Boolean, default: false }
})
const emit = defineEmits(['toggle', 'report'])

// chiuse alla scadenza o bloccate a mano dall'admin (calcolato dal genitore)
const locked = computed(() => props.locked)
const chosen = computed(() => props.items.filter(e => e.scelto))
const full = computed(() => chosen.value.length >= props.max)
const missing = computed(() => Math.max(0, props.max - chosen.value.length))

const exhausted = e => e.maxVolte > 0 && e.volte >= e.maxVolte
const canToggle = e => !props.busy && props.aperto && !locked.value && e.stato === 'aperto' && !e.avvenuto && (e.scelto || !full.value)
const canReport = e => !props.busy && props.aperto && e.stato === 'aperto' && !exhausted(e) && !e.segnalatoDaMe
const signed = n => (n > 0 ? `+${n}` : `${n}`)

// Prima le scelte del giocatore, poi le altre (dopo la chiusura)
const ordered = computed(() => (locked.value ? [...chosen.value, ...props.items.filter(e => !e.scelto)] : props.items))
</script>

<template>
  <div class="game-list">
    <section class="game-card game-slip" :class="{ locked }">
      <template v-if="!locked">
        <strong>Le tue scommesse · {{ chosen.length }}/{{ max }}</strong>
        <p>
          Scegli <b>{{ max }} eventi improbabili</b>: se succedono durante la festa, ti portano punti.
          Puoi cambiarli fino a {{ formatDeadline(scadenza) }}
          <span v-if="scadenza > now" class="game-counter">tra {{ formatRemaining(scadenza - now) }}</span><span v-else class="game-counter">riaperte dagli sposi</span>.
        </p>
        <p v-if="missing" class="game-warn">Te ne mancano {{ missing }}!</p>
        <div class="game-progress" aria-hidden="true"><span :style="{ width: `${(chosen.length / max) * 100}%` }"></span></div>
      </template>
      <template v-else>
        <strong>Scommesse chiuse</strong>
        <p v-if="chosen.length">Hai puntato su {{ chosen.length }} {{ chosen.length === 1 ? 'evento' : 'eventi' }}. Se li vedi succedere, segnalali!</p>
        <p v-else>Non hai scelto eventi in tempo, ma puoi comunque segnalare quelli che succedono.</p>
      </template>
    </section>

    <p v-if="!items.length" class="game-empty">Nessun evento per ora. Torna più tardi!</p>

    <article
      v-for="e in ordered"
      :key="e.id"
      class="game-card game-item game-event"
      :class="{ chosen: e.scelto, happened: e.avvenuto }"
    >
      <header class="game-item-head">
        <h3>
          <span class="game-eicon" aria-hidden="true">
            <img v-if="iconIsImage(e.icona)" :src="e.icona" alt="">
            <template v-else-if="e.icona">{{ e.icona }}</template>
            <AppIcon v-else name="sparkles" :size="20" />
          </span>
          {{ e.titolo }}
        </h3>
        <span class="game-points" :class="{ neg: e.punti < 0 }">{{ signed(e.punti) }}</span>
      </header>
      <p v-if="e.descrizione" class="game-desc">{{ e.descrizione }}</p>

      <p class="game-status">
        <strong v-if="e.avvenuto && e.scelto" class="ok">
          È successo{{ e.volte > 1 ? ` ${e.volte} volte` : '' }}! {{ signed(e.punti * e.volte) }} punti
        </strong>
        <span v-else-if="e.avvenuto">È successo{{ e.volte > 1 ? ` ${e.volte} volte` : '' }}.</span>
        <template v-if="e.segnalazioni && !exhausted(e)">
          <span>
            {{ e.avvenuto ? ' Di nuovo? ' : '' }}Segnalato da {{ e.segnalazioni }}
            {{ e.segnalazioni === 1 ? 'persona' : 'persone' }}{{ e.soglia ? ` su ${e.soglia}` : ': in attesa degli sposi' }}.
          </span>
        </template>
      </p>

      <div class="game-event-foot">
        <button
          type="button"
          class="game-report"
          :disabled="!canReport(e)"
          @click="emit('report', e)"
        >{{ e.segnalatoDaMe ? 'Segnalato ✓' : 'È successo!' }}</button>
        <button
          v-if="!locked && !e.avvenuto"
          type="button"
          class="game-toggle"
          :aria-pressed="e.scelto"
          :disabled="!canToggle(e)"
          @click="emit('toggle', e, !e.scelto)"
        >{{ e.scelto ? 'Scelto ✓' : 'Scegli' }}</button>
        <span v-else-if="e.scelto" class="game-chosen-tag">La tua scommessa</span>
      </div>
    </article>
  </div>
</template>
