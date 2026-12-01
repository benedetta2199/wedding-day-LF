<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  tavolo: { type: Object, required: true },
  ospiti: { type: Array, required: true },
  aperte: { type: Boolean, default: true },
  busy: { type: Boolean, default: false },
  error: { type: String, default: '' }
})
const emit = defineEmits(['register'])

const nome = ref('')
const nickname = ref('')
const squadra = ref('')
const team = ref('') // sposa | sposo

// Il primo che si registra dà il nome alla squadra del tavolo
const needsTeam = computed(() => !props.tavolo.squadra)
const liberi = computed(() => props.ospiti.filter(o => o.libero))
const valid = computed(() =>
  nome.value && nickname.value.trim().length >= 2 && team.value && (!needsTeam.value || squadra.value.trim().length >= 2)
)

function submit() {
  if (!valid.value || props.busy) return
  emit('register', { nome: nome.value, nickname: nickname.value.trim(), squadra: squadra.value.trim(), team: team.value })
}
</script>

<template>
  <section class="game-card game-register">
    <span v-if="tavolo.emoji" class="game-emoji" aria-hidden="true">{{ tavolo.emoji }}</span>
    <span class="eyebrow">{{ tavolo.squadra ? `${tavolo.nome}, la squadra` : 'Benvenuto al' }}</span>
    <h1>{{ tavolo.squadra || tavolo.nome }}</h1>
    <p v-if="aperte && liberi.length" class="gx-reg-intro">
      Entra nel gioco del matrimonio in un minuto: {{ needsTeam ? 'quattro' : 'tre' }} passi e sei dentro.
    </p>

    <p v-if="!aperte" class="game-note">Le iscrizioni al gioco sono chiuse.</p>
    <p v-else-if="!liberi.length" class="game-note">
      Tutti gli ospiti di questo tavolo sono già registrati. Se manchi tu, chiedi agli sposi.
    </p>

    <form v-else @submit.prevent="submit">
      <fieldset class="game-names">
        <legend><span class="gx-num">1</span> Tocca il tuo nome</legend>
        <label
          v-for="o in ospiti"
          :key="o.nome"
          class="game-name"
          :class="{ taken: !o.libero, selected: nome === o.nome }"
        >
          <input v-model="nome" type="radio" name="nome" :value="o.nome" :disabled="!o.libero">
          <span>{{ o.nome }}</span>
          <small v-if="!o.libero">già in gioco</small>
        </label>
      </fieldset>

      <div class="field gx-reg-step">
        <label for="game-nickname" class="gx-step-label"><span class="gx-num">2</span> Scegli un soprannome</label>
        <input
          id="game-nickname"
          v-model="nickname"
          type="text"
          maxlength="20"
          autocomplete="off"
          placeholder="Es. Re della pista"
          required
        >
        <small class="game-hint">È il nome che tutti vedranno in classifica (da 2 a 20 caratteri).</small>
      </div>

      <fieldset class="gx-reg-step gx-team-pick">
        <legend class="gx-step-label"><span class="gx-num">3</span> Tifi per la sposa o per lo sposo?</legend>
        <div class="gx-team-options">
          <label class="gx-team-opt sposa" :class="{ selected: team === 'sposa' }">
            <input v-model="team" type="radio" name="team" value="sposa">
            <span class="gx-team-emoji" aria-hidden="true">👰</span>
            <strong>Team Sposa</strong>
          </label>
          <label class="gx-team-opt sposo" :class="{ selected: team === 'sposo' }">
            <input v-model="team" type="radio" name="team" value="sposo">
            <span class="gx-team-emoji" aria-hidden="true">🤵</span>
            <strong>Team Sposo</strong>
          </label>
        </div>
        <small class="game-hint">Prendi punti quando il tuo sposo o la tua sposa fa certe cose (e ne perdi con altre). Non si cambia più.</small>
      </fieldset>

      <div v-if="needsTeam" class="field gx-reg-step">
        <label for="game-squadra" class="gx-step-label"><span class="gx-num">4</span> Dai un nome alla squadra</label>
        <input
          id="game-squadra"
          v-model="squadra"
          type="text"
          maxlength="30"
          autocomplete="off"
          placeholder="Es. I Leoni del Buffet"
          required
        >
        <small class="game-hint">Sei il primo del tuo tavolo: il nome vale per tutti e non si potrà cambiare.</small>
      </div>

      <p v-if="error" class="game-error" role="alert">{{ error }}</p>

      <button class="btn primary block" type="submit" :disabled="!valid || busy">
        {{ busy ? 'Un attimo…' : 'Entra in gioco' }}
      </button>
      <p class="game-warning">Il tuo profilo resta su questo telefono: per giocare riapri lo stesso link.</p>
    </form>
  </section>
</template>
