<script setup>
import { computed, ref } from 'vue'
import { accessUrl, fmtPts, fmtSigned, teamLabel } from '@/lib/gameApi'

const props = defineProps({
  data: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  run: { type: Function, required: true }
})

const query = ref('')
const table = ref('')
const open = ref(null) // id del giocatore espanso
const points = ref(null) // { giocatori: [id], contenuto, punti, motivo }

const tables = computed(() => Object.fromEntries(props.data.tavoli.map(t => [t.codice, t])))
const malus = computed(() => props.data.contenuti.filter(c => c.tipo === 'malus'))

const list = computed(() => {
  const q = query.value.trim().toLowerCase()
  return props.data.giocatori
    .filter(g => !table.value || g.tavolo === table.value)
    .filter(g => !q || `${g.nickname} ${g.nome}`.toLowerCase().includes(q))
    .sort((a, b) => b.totale - a.totale || a.nickname.localeCompare(b.nickname))
})

const TIPI = { pronostico: 'Pronostico', missione: 'Missione', evento: 'Evento', malus: 'Malus', bonus: 'Bonus', team: 'Team sposi' }
const TEAM_LABEL = { sposa: '👰 Team Sposa', sposo: '🤵 Team Sposo' }
// Cambia il team sposa/sposo di un giocatore (vuoto: lo sceglierà di nuovo)
const setTeam = (g, team) => props.run('team', { id: g.id, team }, team ? `${g.nickname}: ${TEAM_LABEL[team]}` : `${g.nickname} sceglierà di nuovo il team`)
const time = t => (t ? new Date(t).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')

function givePoints(ids) {
  points.value = { giocatori: ids, contenuto: malus.value[0]?.id || '', punti: 5, motivo: '' }
}

async function savePoints() {
  const p = points.value
  const payload = p.contenuto
    ? { giocatori: p.giocatori, contenuto: p.contenuto, motivo: p.motivo }
    : { giocatori: p.giocatori, punti: p.punti, motivo: p.motivo }
  if (await props.run('punti', payload, 'Punti assegnati')) points.value = null
}

function rename(g) {
  const nickname = prompt(`Nuovo nickname per ${g.nome}`, g.nickname)
  if (nickname && nickname.trim() !== g.nickname) props.run('nickname', { id: g.id, nickname }, 'Nickname aggiornato')
}

async function copyAccess(g) {
  const url = accessUrl(g.token)
  try {
    await navigator.clipboard.writeText(url)
    alert(`Link di accesso di ${g.nickname} copiato.\nAprendolo, quel telefono entra con questo profilo.`)
  } catch {
    prompt('Link di accesso (aprilo sul telefono del giocatore):', url)
  }
}

function resetAccess(g) {
  if (confirm(`Generare un nuovo accesso per ${g.nickname}? Il telefono attuale verrà scollegato.`)) {
    props.run('nuovo_accesso', { id: g.id }, 'Nuovo accesso creato: copia il link')
  }
}

function remove(g) {
  if (confirm(`Eliminare il profilo di ${g.nickname} (${g.nome})? Perde punti e giocate; il nome torna libero per registrarsi.`)) {
    props.run('elimina_giocatore', { id: g.id }, 'Giocatore eliminato')
  }
}

function removePoints(s) {
  if (confirm(`Togliere "${s.motivo}" (${s.punti})?`)) props.run('elimina_punti', { id: s.id }, 'Voce eliminata')
}
</script>

<template>
  <section class="card">
    <div class="card-head">
      <h2>Giocatori <span class="count">{{ data.giocatori.length }}</span></h2>
      <div class="form-actions">
        <input v-model="query" type="search" placeholder="Cerca nickname o nome" style="width: 200px">
        <select v-model="table" style="width: 180px">
          <option value="">Tutti i tavoli</option>
          <option v-for="t in data.tavoli" :key="t.codice" :value="t.codice">{{ t.emoji }} {{ t.nome }}</option>
        </select>
        <button type="button" :disabled="!list.length" @click="givePoints(list.map(g => g.id))">Punti a tutti i visibili</button>
      </div>
    </div>

    <form v-if="points" class="form" style="padding: 16px; margin-bottom: 14px; border-radius: 12px; background: var(--admin-surface-2)" @submit.prevent="savePoints">
      <strong>
        Assegna punti a
        {{ points.giocatori.length === 1 ? data.giocatori.find(g => g.id === points.giocatori[0])?.nickname : `${points.giocatori.length} giocatori` }}
      </strong>
      <div class="form-row">
        <label class="f">Tipo
          <select v-model="points.contenuto">
            <option v-for="m in malus" :key="m.id" :value="m.id">Malus: {{ m.titolo }} ({{ m.punti }})</option>
            <option value="">Bonus o malus libero…</option>
          </select>
        </label>
        <label v-if="!points.contenuto" class="f">Punti (negativi = malus)
          <input v-model.number="points.punti" type="number" min="-1000" max="1000" required>
        </label>
        <label class="f">Motivo {{ points.contenuto ? '(facoltativo)' : '' }}
          <input v-model="points.motivo" maxlength="200" :required="!points.contenuto">
        </label>
      </div>
      <div class="form-actions">
        <button type="submit" class="primary" :disabled="busy">Assegna</button>
        <button type="button" class="ghost" @click="points = null">Annulla</button>
      </div>
    </form>

    <p v-if="!list.length" class="empty">Nessun giocatore.</p>
    <ul class="rows">
      <li v-for="g in list" :key="g.id">
        <button type="button" class="ghost small" :aria-expanded="open === g.id" @click="open = open === g.id ? null : g.id">
          {{ open === g.id ? '▾' : '▸' }}
        </button>
        <span class="grow">
          <strong>{{ g.nickname }}</strong> · {{ g.nome }}
          <small>{{ teamLabel(tables[g.tavolo]) || g.tavolo }}<template v-if="tables[g.tavolo]?.squadra"> ({{ tables[g.tavolo].nome }})</template> · registrato {{ time(g.registrato) }} · {{ TEAM_LABEL[g.team] || 'team non scelto' }}</small>
        </span>
        <span class="pts" :class="{ neg: g.totale < 0 }">{{ fmtPts(g.totale) }}</span>
        <div class="form-actions">
          <button type="button" class="small" @click="givePoints([g.id])">Bonus/Malus</button>
          <button type="button" class="small" @click="rename(g)">Nickname</button>
          <select class="small" :value="g.team || ''" :disabled="busy" aria-label="Team sposa o sposo" style="width: auto" @change="setTeam(g, $event.target.value)">
            <option value="">Team: da scegliere</option>
            <option value="sposa">{{ TEAM_LABEL.sposa }}</option>
            <option value="sposo">{{ TEAM_LABEL.sposo }}</option>
          </select>
          <button type="button" class="small" @click="copyAccess(g)">Link accesso</button>
          <button type="button" class="small" :disabled="busy" @click="resetAccess(g)">Scollega</button>
          <button type="button" class="small danger" :disabled="busy" @click="remove(g)">Elimina</button>
        </div>

        <ul v-if="open === g.id" class="rows ghistory">
          <li v-for="(s, i) in g.storico" :key="i">
            <span class="grow">{{ s.motivo }} <small>{{ TIPI[s.tipo] }} · {{ time(s.t) }}</small></span>
            <span class="pts" :class="{ neg: s.punti < 0 }">{{ fmtSigned(s.punti) }}</span>
            <button v-if="s.id" type="button" class="small danger" :disabled="busy" @click="removePoints(s)">Togli</button>
          </li>
          <li v-if="!g.storico.length" class="empty">Nessun punto ancora.</li>
        </ul>
      </li>
    </ul>
  </section>
</template>

<style>
.gadmin .ghistory { flex-basis: 100%; margin-left: 44px; padding: 4px 14px; border-radius: 10px; background: var(--admin-surface-2); }
</style>
