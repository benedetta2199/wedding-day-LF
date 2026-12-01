<script setup>
import { ref } from 'vue'
import AppIcon from '@/components/AppIcon.vue'

// Spiegazione breve in cima a una sezione ("come funziona").
// Si chiude con "Ho capito" e resta chiusa su questo telefono; si riapre con "Come funziona?".
const props = defineProps({
  id: { type: String, required: true },
  icon: { type: String, default: 'lightbulb' }
})

const KEY = `gameHint:${props.id}`
const read = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
const closed = ref(read())

function toggle(value) {
  closed.value = value
  try { localStorage.setItem(KEY, value ? '1' : '0') } catch { /* storage non disponibile */ }
}
</script>

<template>
  <aside v-if="!closed" class="gx-hint">
    <span class="gx-hint-icon" aria-hidden="true"><AppIcon :name="icon" :size="20" /></span>
    <div class="gx-hint-body">
      <slot />
      <button type="button" class="gx-hint-ok" @click="toggle(true)">Ho capito</button>
    </div>
  </aside>
  <button v-else type="button" class="gx-hint-open" @click="toggle(false)">
    <AppIcon name="lightbulb" :size="16" /> Come funziona?
  </button>
</template>
