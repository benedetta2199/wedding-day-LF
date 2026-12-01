<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { formatDeadline, suggestedPredictions } from '@/config/gamePredictions'

const props = defineProps({
  data: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  run: { type: Function, required: true }
})

const MAX_OPZIONI = 4

// ---------- Scadenza delle schedine ----------
const scadenza = computed(() => props.data.impostazioni.scadenzaPronostici)
// ora del server all'ultimo aggiornamento + tempo trascorso da allora (si aggiorna da solo)
const fetchedAt = ref(Date.now())
const clock = ref(Date.now())
watch(() => props.data, () => (fetchedAt.value = clock.value = Date.now()))
const timer = setInterval(() => (clock.value = Date.now()), 15000)
onBeforeUnmount(() => clearInterval(timer))
const forced = computed(() => props.data.impostazioni.bloccoSchedine || 'auto')
const locked = computed(() => {
  if (forced.value === 'chiuse') return true
  if (forced.value === 'aperte') return false
  return props.data.aggiornato + (clock.value - fetchedAt.value) >= scadenza.value
})

// Blocco manuale delle schedine (pronostici ed eventi improbabili)
const LOCK_LABELS = { auto: 'Automatico alla scadenza', aperte: 'Sbloccate (aperte)', chiuse: 'Bloccate (chiuse)' }
const setLock = mode =>
  props.run('impostazioni', { impostazioni: { bloccoSchedine: mode } }, `Schedine: ${LOCK_LABELS[mode].toLowerCase()}`)

// datetime-local lavora nell'ora locale del browser (in Italia: ora italiana)
const toLocalInput = ms => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16)
const deadlineInput = ref(toLocalInput(scadenza.value))
watch(scadenza, v => (deadlineInput.value = toLocalInput(v)))

function saveDeadline() {
  const ms = new Date(deadlineInput.value).getTime()
  if (!ms) return
  props.run('impostazioni', { impostazioni: { scadenzaPronostici: ms } }, 'Chiusura delle schedine aggiornata')
}

// ---------- Domande ----------
const items = computed(() => props.data.contenuti.filter(c => c.tipo === 'pronostico'))
const published = computed(() => items.value.filter(c => c.stato !== 'bozza'))

const answers = computed(() => {
  const map = {}
  props.data.giocate.forEach(g => (map[g.contenuto] ||= []).push(g))
  return map
})
const total = c => (answers.value[c.id] || []).length
const count = (c, o) => (answers.value[c.id] || []).filter(g => g.valore === o).length
const percent = (c, o) => (total(c) ? Math.round((count(c, o) / total(c)) * 100) : 0)

const form = ref(null)

function edit(c) {
  const opzioni = c ? [...c.opzioni] : ['', '']
  form.value = {
    id: c?.id,
    titolo: c?.titolo || '',
    descrizione: c?.descrizione || '',
    opzioni,
    punti: c ? c.punti : 10,
    pubblicata: c ? c.stato !== 'bozza' : false,
    bloccate: c ? total(c) > 0 : false // qualcuno ha già risposto: le risposte non cambiano
  }
}

async function save() {
  const f = form.value
  const contenuto = {
    id: f.id, tipo: 'pronostico', titolo: f.titolo, descrizione: f.descrizione,
    opzioni: f.opzioni.map(o => o.trim()).filter(Boolean), punti: f.punti, stato: f.pubblicata ? 'aperto' : 'bozza'
  }
  if (await props.run('contenuto', { contenuto }, f.id ? 'Domanda aggiornata' : 'Domanda creata')) form.value = null
}

const setPublished = (c, on) =>
  props.run('contenuto', { contenuto: { ...c, stato: on ? 'aperto' : 'bozza' } }, on ? 'Domanda pubblicata' : 'Domanda nascosta')

function remove(c) {
  const n = total(c)
  if (confirm(`Eliminare "${c.titolo}"?${n ? ` Si perdono anche le ${n} risposte dei giocatori.` : ''}`)) {
    props.run('elimina_contenuto', { id: c.id }, 'Domanda eliminata')
  }
}

function importSuggested() {
  if (confirm('Aggiungere le 10 domande suggerite come bozze? Quelle già presenti (stesso titolo) vengono saltate.')) {
    props.run('importa_pronostici', { domande: suggestedPredictions }, 'Domande suggerite aggiunte come bozze')
  }
}

// ---------- Conferma collettiva dei risultati ----------
const scelte = reactive({}) // id domanda → risposta giusta (bozza locale, finché non si conferma)
watch(items, list => list.forEach(c => { if (!(c.id in scelte)) scelte[c.id] = c.esito || '' }), { immediate: true })

const chosen = computed(() => published.value.filter(c => scelte[c.id]).length)
const confirmed = computed(() => published.value.length > 0 && published.value.every(c => c.esito))
const changed = computed(() => published.value.some(c => (scelte[c.id] || '') !== (c.esito || '')))
const canConfirm = computed(() =>
  locked.value && published.value.length > 0 && chosen.value === published.value.length && (changed.value || !confirmed.value)
)

async function confirmAll() {
  if (!confirm(`Confermare i risultati di ${published.value.length} pronostici? I punti verranno assegnati subito a tutti i giocatori.`)) return
  const esiti = Object.fromEntries(published.value.map(c => [c.id, scelte[c.id]]))
  await props.run('esiti', { esiti }, 'Risultati confermati: punti assegnati')
}

async function cancelAll() {
  if (!confirm('Annullare i risultati confermati? I punti dei pronostici verranno tolti a tutti.')) return
  if (await props.run('esiti', { annulla: true }, 'Risultati annullati')) items.value.forEach(c => (scelte[c.id] = ''))
}

const winners = c => (c.esito ? count(c, c.esito) : 0)
</script>

<template>
  <section class="card">
    <div class="card-head">
      <h2>Schedina dei pronostici <span class="count">{{ published.length }} pubblicate</span></h2>
      <div class="form-actions">
        <button type="button" :disabled="busy" @click="importSuggested">Aggiungi le 10 domande suggerite</button>
        <button type="button" class="primary" @click="edit(null)">Nuova domanda</button>
      </div>
    </div>
    <p class="muted" style="margin: 0 0 14px; font-size: .85rem">
      Solo eventi <strong>dal pranzo in poi</strong>: niente cerimonia, ingresso in chiesa o momenti precedenti.
      Ogni domanda ha da 2 a 4 risposte. Le bozze non le vede nessuno.
    </p>

    <form class="form-actions gdeadline" @submit.prevent="saveDeadline">
      <span class="pill" :class="locked ? 'chiuso' : 'aperto'">{{ locked ? 'Schedine chiuse' : 'Schedine aperte' }}</span>
      <span>Chiusura automatica: <strong>{{ formatDeadline(scadenza) }}</strong></span>
      <label class="sr-only" for="gdeadline">Nuova data e ora di chiusura</label>
      <input id="gdeadline" v-model="deadlineInput" type="datetime-local" required style="width: auto">
      <button type="submit" class="small" :disabled="busy || new Date(deadlineInput).getTime() === scadenza">Cambia</button>
    </form>
    <div class="form-actions gdeadline" role="radiogroup" aria-label="Blocco delle schedine" style="margin-top: 10px">
      <strong style="font-size: .85rem">Blocco schedine (pronostici ed eventi):</strong>
      <label v-for="(label, mode) in LOCK_LABELS" :key="mode" class="check">
        <input type="radio" name="blocco" :checked="forced === mode" :disabled="busy" @change="setLock(mode)"> {{ label }}
      </label>
    </div>
  </section>

  <section v-if="form" class="card">
    <h2>{{ form.id ? 'Modifica domanda' : 'Nuova domanda' }}</h2>
    <form class="form" @submit.prevent="save">
      <label class="f">Domanda <input v-model="form.titolo" required maxlength="160" placeholder="Es. Partirà un trenino?"></label>
      <label class="f">Nota (facoltativa) <input v-model="form.descrizione" maxlength="600"></label>

      <fieldset class="gopts-edit" :disabled="form.bloccate">
        <legend class="f">Risposte possibili (da 2 a 4)</legend>
        <div v-for="(o, i) in form.opzioni" :key="i" class="gopt-row">
          <input v-model="form.opzioni[i]" :placeholder="`Risposta ${i + 1}`" maxlength="200" :required="i < 2">
          <button v-if="form.opzioni.length > 2" type="button" class="small ghost" aria-label="Togli risposta" @click="form.opzioni.splice(i, 1)">✕</button>
        </div>
        <button v-if="form.opzioni.length < MAX_OPZIONI" type="button" class="small" @click="form.opzioni.push('')">+ Aggiungi risposta</button>
        <small v-if="form.bloccate" class="muted">Qualcuno ha già risposto: le risposte non si possono più cambiare.</small>
      </fieldset>

      <div class="form-row">
        <label class="f">Punti per la risposta giusta <input v-model.number="form.punti" type="number" min="0" max="1000" required></label>
        <label class="check" style="align-self: end; padding-bottom: 10px">
          <input v-model="form.pubblicata" type="checkbox"> Pubblicata (visibile ai giocatori)
        </label>
      </div>
      <div class="form-actions">
        <button type="submit" class="primary" :disabled="busy">Salva</button>
        <button type="button" class="ghost" @click="form = null">Annulla</button>
      </div>
    </form>
  </section>

  <section class="card">
    <h2>Domande e risultati</h2>
    <p v-if="!items.length" class="empty">Nessuna domanda: creane una o aggiungi quelle suggerite.</p>
    <p v-else-if="!locked" class="muted" style="margin: -6px 0 12px; font-size: .85rem">
      I risultati si confermano dopo la chiusura delle schedine. Intanto vedi quanti giocatori hanno scelto ogni risposta.
    </p>

    <ol class="gpreds">
      <li v-for="(c, i) in items" :key="c.id" :class="{ draft: c.stato === 'bozza' }">
        <div class="gpred-head">
          <div class="grow">
            <strong>{{ i + 1 }}. {{ c.titolo }}</strong>
            <span class="pill" :class="c.stato === 'bozza' ? 'bozza' : 'aperto'">{{ c.stato === 'bozza' ? 'bozza' : 'pubblicata' }}</span>
            <small>{{ total(c) }} {{ total(c) === 1 ? 'risposta' : 'risposte' }} · +{{ c.punti }} punti<template v-if="c.esito"> · indovinata da {{ winners(c) }}</template></small>
          </div>
          <div class="form-actions">
            <button type="button" class="small" :disabled="busy" @click="setPublished(c, c.stato === 'bozza')">
              {{ c.stato === 'bozza' ? 'Pubblica' : 'Nascondi' }}
            </button>
            <button type="button" class="small" @click="edit(c)">Modifica</button>
            <button type="button" class="small danger" :disabled="busy" @click="remove(c)">Elimina</button>
          </div>
        </div>

        <div class="gpred-opts" role="radiogroup" :aria-label="`Risposta giusta: ${c.titolo}`">
          <label v-for="o in c.opzioni" :key="o" class="gpred-opt" :class="{ picked: scelte[c.id] === o, disabled: !locked || c.stato === 'bozza' }">
            <input v-model="scelte[c.id]" type="radio" :name="`esito-${c.id}`" :value="o" :disabled="!locked || c.stato === 'bozza'">
            <span class="bar" :style="{ width: `${percent(c, o)}%` }" aria-hidden="true"></span>
            <span class="txt">{{ scelte[c.id] === o ? '✓ ' : '' }}{{ o }}</span>
            <span class="cnt">{{ count(c, o) }} · {{ percent(c, o) }}%</span>
          </label>
        </div>
      </li>
    </ol>
  </section>

  <section v-if="published.length" class="card gconfirm">
    <div class="grow">
      <strong v-if="confirmed && !changed">Risultati confermati: i punti sono stati assegnati.</strong>
      <strong v-else-if="!locked">Conferma disponibile dopo la chiusura ({{ formatDeadline(scadenza) }}).</strong>
      <strong v-else>Risposte giuste scelte: {{ chosen }}/{{ published.length }}</strong>
      <small v-if="confirmed && changed" class="muted">Hai cambiato qualche risultato: conferma di nuovo per ricalcolare i punti.</small>
    </div>
    <button v-if="confirmed" type="button" class="ghost danger" :disabled="busy" @click="cancelAll">Annulla risultati</button>
    <button type="button" class="primary" :disabled="busy || !canConfirm" @click="confirmAll">Conferma tutti i pronostici</button>
  </section>
</template>

<style>
.gadmin .gdeadline { align-items: center; font-size: .88rem; }
.gadmin .gopts-edit { display: grid; gap: 8px; margin: 0; padding: 0; border: 0; }
.gadmin .gopts-edit legend { margin-bottom: 4px; }
.gadmin .gopt-row { display: flex; gap: 6px; }
.gadmin .gopts-edit button.small { justify-self: start; }

.gadmin .gpreds { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.gadmin .gpreds > li { padding: 14px 16px; border: 1px solid var(--admin-line); border-radius: 12px; }
.gadmin .gpreds > li.draft { background: var(--admin-surface-2); }
.gadmin .gpred-head { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: flex-start; }
.gadmin .gpred-head .grow { flex: 1 1 260px; }
.gadmin .gpred-head small { display: block; margin-top: 2px; color: var(--admin-muted); }
.gadmin .gpred-head .pill { margin-left: 6px; }

.gadmin .gpred-opts { display: grid; gap: 6px; margin-top: 12px; }
.gadmin .gpred-opt {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 40px;
  padding: 0 12px;
  overflow: hidden;
  border: 1px solid var(--admin-line);
  border-radius: 10px;
  background: #fff;
  font-size: .88rem;
  cursor: pointer;
}
.gadmin .gpred-opt.disabled { cursor: default; }
.gadmin .gpred-opt input { position: absolute; opacity: 0; }
.gadmin .gpred-opt:has(input:focus-visible) { outline: 2px solid var(--admin-ok); outline-offset: 1px; }
.gadmin .gpred-opt .bar { position: absolute; inset: 0 auto 0 0; background: var(--verde-soft); transition: width .3s; }
.gadmin .gpred-opt .txt,
.gadmin .gpred-opt .cnt { position: relative; }
.gadmin .gpred-opt .cnt { font-variant-numeric: tabular-nums; color: var(--admin-muted); }
.gadmin .gpred-opt.picked { border-color: var(--admin-ok); box-shadow: inset 0 0 0 1px var(--admin-ok); font-weight: 700; color: var(--admin-ok); }

.gadmin .gconfirm {
  position: sticky;
  bottom: 12px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  box-shadow: 0 12px 30px -18px rgba(35, 41, 28, .5);
}
.gadmin .gconfirm .grow { flex: 1 1 260px; }
.gadmin .gconfirm small { display: block; }
</style>
