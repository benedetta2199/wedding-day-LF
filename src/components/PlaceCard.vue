<script setup>
import { computed } from 'vue'
import AppIcon from './AppIcon.vue'
import { useClipboard } from '@/composables/useClipboard'

// Scheda di un luogo nella pagina Programma: nome, indirizzo e mappa (le foto stanno nella timeline).
const props = defineProps({
  place: { type: Object, required: true }
})

const { copied, copy } = useClipboard()
const fullAddress = computed(() => (props.place.address || []).join(', '))
</script>

<template>
  <div class="place">
    <div class="place-intro">
      <h3 :id="`titolo-${place.id}`">{{ place.title.join(' ') }}</h3>
      <p v-if="place.text" class="place-text">{{ place.text }}</p>
    </div>

    <div class="where">
      <span class="where-icon" aria-hidden="true"><AppIcon name="pin" :size="22" /></span>

      <div class="where-text">
        <span class="where-label">Indirizzo</span>
        <address v-if="place.address?.length">
          <span class="where-street">{{ place.address[0] }}</span>
          <span v-if="place.address[1]" class="where-city">{{ place.address[1] }}</span>
        </address>
      </div>

      <div class="where-actions">
        <a class="btn primary where-map" target="_blank" rel="noopener noreferrer" :href="place.map">
          Apri la mappa<AppIcon name="external" :size="16" />
        </a>
        <button v-if="fullAddress" type="button" class="where-copy" @click="copy(fullAddress)">
          <AppIcon :name="copied ? 'check' : 'copy'" :size="15" />
          <span aria-live="polite">{{ copied ? 'Indirizzo copiato' : 'Copia indirizzo' }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Mobile: nome centrato, poi un riquadro con indirizzo e pulsanti uno sotto l'altro */
.place {
  display: grid;
  gap: 22px;
}

.place-intro {
  text-align: center;
}

.place-intro h3 {
  font-size: clamp(2.25rem, 10vw, 3.5rem);
  line-height: 1.05;
}

.place-text {
  max-width: 34rem;
  margin: 12px auto 0;
  color: var(--oliva-soft);
}

/* ---------- Indirizzo + mappa ---------- */
.where {
  display: grid;
  justify-items: center;
  gap: 14px;
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
  padding: 24px 18px 14px;
  border: 1px solid rgba(107, 113, 72, .18);
  border-radius: 22px;
  background: rgba(200, 205, 170, .28);
  text-align: center;
}

.where-icon {
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  background: var(--carta);
  box-shadow: 0 0 0 1px rgba(107, 113, 72, .22);
  color: var(--fede-ink);
}

.where-text {
  display: grid;
  gap: 4px;
}

.where-label {
  font-size: .6875rem;
  font-weight: 600;
  letter-spacing: .16em;
  text-transform: uppercase;
  color: var(--erba);
}

.where-text address {
  display: grid;
  gap: 2px;
  font-style: normal;
}

.where-street {
  font-family: var(--font-display);
  font-size: 1.375rem;
  line-height: 1.25;
  color: var(--oliva);
}

.where-city {
  font-size: .9375rem;
  color: var(--oliva-soft);
}

.where-actions {
  display: grid;
  justify-items: center;
  gap: 2px;
  width: 100%;
  margin-top: 4px;
}

.where-map {
  width: 100%;
}

.where-map svg {
  opacity: .8;
}

/* Pulsante secondario: solo testo, discreto */
.where-copy {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  background: none;
  font: inherit;
  font-size: .875rem;
  font-weight: 500;
  color: var(--erba);
  text-decoration: underline;
  text-decoration-color: var(--fede);
  text-underline-offset: 4px;
  cursor: pointer;
}

.where-copy svg {
  flex-shrink: 0;
}

.where-copy:hover {
  color: var(--oliva);
}

@media (min-width: 600px) {
  .where {
    padding: 28px 28px 16px;
  }

  .where-street {
    font-size: 1.5rem;
  }

  .where-map {
    width: auto;
    min-width: 240px;
  }
}

/* Desktop: riquadro in orizzontale, icona · indirizzo · pulsanti */
@media (min-width: 960px) {
  .place {
    gap: 28px;
  }

  .where {
    grid-template-columns: auto 1fr auto;
    align-items: center;
    justify-items: start;
    gap: 22px;
    max-width: 760px;
    padding: 24px 28px;
    text-align: left;
  }

  .where-icon {
    width: 56px;
    height: 56px;
  }

  .where-actions {
    justify-items: center;
    width: auto;
    margin: 0;
  }

  .where-map {
    min-width: 0;
  }

  .where-copy {
    min-height: 36px;
    margin-bottom: -8px;
  }
}
</style>
