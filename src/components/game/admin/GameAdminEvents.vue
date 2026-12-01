<script setup>
import { computed, ref } from 'vue'
import { iconIsImage, teamLabel } from '@/lib/gameApi'
import { MALUS_TARGETS, SPOUSE_TARGETS, suggestedEvents } from '@/config/gameEvents'
import { formatDeadline } from '@/config/gamePredictions'

// Eventi improbabili e malus: catalogo, segnalazioni degli invitati, attivazioni (annullabili).
const props = defineProps({
  data: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  run: { type: Function, required: true }
})

const TIPI = [
  { id: 'evento', label: 'Eventi improbabili', one: 'evento' },
  { id: 'malus', label: 'Malus', one: 'malus' }
]
const STATI = { bozza: 'Bozza (nascosto)', aperto: 'Pubblicato', chiuso: 'Chiuso (niente segnalazioni)' }

const tipo = ref('evento')
const form = ref(null)
const applyFor = ref(null) // { id, bersaglio } per applicare un malus a mano

const items = computed(() => props.data.contenuti.filter(c => c.tipo === tipo.value))
const counts = computed(() => Object.fromEntries(TIPI.map(t => [t.id, props.data.contenuti.filter(c => c.tipo === t.id).length])))
const players = computed(() => Object.fromEntries(props.data.giocatori.map(g => [g.id, g])))
const tables = computed(() => Object.fromEntries(props.data.tavoli.map(t => [t.codice, t])))

// valori come nel foglio: vuoto = predefinito
const soglia = c => (c.soglia === '' || c.soglia == null ? (c.tipo === 'malus' ? 3 : 0) : Number(c.soglia))
const maxVolte = c => (c.maxVolte === '' || c.maxVolte == null ? (c.tipo === 'malus' ? 0 : 1) : Number(c.maxVolte))

const choosers = c => props.data.giocate.filter(g => g.contenuto === c.id)
const activations = c => props.data.attivazioni.filter(a => a.contenuto === c.id).sort((a, b) => b.data - a.data)
const activeCount = c => activations(c).filter(a => a.annullata !== 'si').length
const exhausted = c => maxVolte(c) > 0 && activeCount(c) >= maxVolte(c)

// Segnalazioni in corso raggruppate per bersaglio
function pending(c) {
  const groups = {}
  props.data.segnalazioni.filter(s => s.contenuto === c.id && !s.attivazione).forEach(s => {
    const g = groups[s.bersaglio] || (groups[s.bersaglio] = { bersaglio: s.bersaglio, label: s.label, chi: [] })
    g.chi.push(players.value[s.giocatore]?.nickname || '?')
  })
  return Object.values(groups)
}

const pendingTotal = computed(() =>
  props.data.contenuti.filter(c => c.tipo === tipo.value).reduce((n, c) => n + pending(c).length, 0)
)

function edit(c) {
  form.value = c
    ? {
        id: c.id, tipo: c.tipo, titolo: c.titolo, descrizione: c.descrizione, icona: c.icona || '',
        punti: c.tipo === 'malus' ? Math.abs(c.punti) : c.punti, stato: c.stato,
        soglia: soglia(c), maxVolte: maxVolte(c), bersaglio: c.bersaglio || 'giocatore'
      }
    : {
        tipo: tipo.value, titolo: '', descrizione: '', icona: '', punti: tipo.value === 'malus' ? 20 : 15, stato: 'bozza',
        soglia: tipo.value === 'malus' ? 3 : 0, maxVolte: tipo.value === 'malus' ? 0 : 1, bersaglio: 'giocatore'
      }
}

async function save() {
  if (await props.run('contenuto', { contenuto: { ...form.value } }, 'Salvato')) form.value = null
}

// i punti degli eventi possono essere negativi: non si toccano
const setState = (c, stato) =>
  props.run('contenuto', { contenuto: { ...c, punti: c.tipo === 'malus' ? Math.abs(c.punti) : c.punti, stato } }, `Stato: ${STATI[stato]}`)

function remove(c) {
  const n = choosers(c).length + activations(c).length
  if (confirm(`Eliminare "${c.titolo}"?${n ? ' Spariscono anche scelte, segnalazioni e punti collegati.' : ''}`)) {
    props.run('elimina_contenuto', { id: c.id }, 'Eliminato')
  }
}

function activate(c, bersaglio = '') {
  const what = c.tipo === 'evento'
    ? `Confermi che "${c.titolo}" è successo? ${choosers(c).length} giocatori ricevono ${c.punti} punti.`
    : `Applicare il malus "${c.titolo}" (${c.punti})${bersaglio ? ` a ${targetName(bersaglio)}` : ''}?`
  if (confirm(what)) props.run('attiva', { contenuto: c.id, bersaglio }, c.tipo === 'evento' ? 'Evento confermato' : 'Malus applicato')
}

function toggleActivation(a, annullata) {
  if (annullata && !confirm('Annullare? I punti collegati vengono tolti.')) return
  props.run('annulla_attivazione', { id: a.id, annullata }, annullata ? 'Annullato' : 'Ripristinato')
}

function discard(c, bersaglio) {
  if (confirm('Scartare queste segnalazioni?')) props.run('scarta_segnalazioni', { contenuto: c.id, bersaglio }, 'Segnalazioni scartate')
}

function targetOptions(c) {
  if (c.bersaglio === 'tavolo') return props.data.tavoli.map(t => ({ value: `t:${t.codice}`, label: teamLabel(t) }))
  if (c.bersaglio === 'sposi') return SPOUSE_TARGETS
  return props.data.giocatori.map(g => ({ value: `g:${g.id}`, label: `${tables.value[g.tavolo]?.emoji || ''} ${g.nickname} (${g.nome})` }))
}
const targetName = b => [...props.data.giocatori.map(g => ({ value: `g:${g.id}`, label: g.nickname })), ...SPOUSE_TARGETS,
  ...props.data.tavoli.map(t => ({ value: `t:${t.codice}`, label: teamLabel(t) }))].find(o => o.value === b)?.label || b

function importSuggested() {
  if (confirm(`Aggiungere ${suggestedEvents.eventi.length} eventi improbabili e ${suggestedEvents.malus.length} malus suggeriti come bozze?`)) {
    props.run('importa_eventi', suggestedEvents, 'Suggeriti aggiunti come bozze')
  }
}

const time = ms => new Date(ms).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const signed = n => (n > 0 ? `+${n}` : `${n}`)
</script>

<template>
  <nav class="tabs" aria-label="Eventi o malus" style="margin: 0">
    <button v-for="t in TIPI" :key="t.id" type="button" :aria-selected="tipo === t.id" @click="tipo = t.id; form = null">
      {{ t.label }} <span class="count">{{ counts[t.id] }}</span>
    </button>
  </nav>

  <section class="card">
    <div class="card-head">
      <div>
        <p v-if="tipo === 'evento'" class="muted" style="margin: 0; font-size: .85rem">
          Ogni giocatore ne sceglie {{ data.impostazioni.maxEventi }} entro {{ formatDeadline(data.impostazioni.scadenzaPronostici) }}
          (la chiusura si cambia in <em>Pronostici</em>). Gli invitati segnalano “È successo!”: confermi tu, oppure da soli con la soglia.
          L'effetto sul punteggio può essere anche negativo.
        </p>
        <p v-else class="muted" style="margin: 0; font-size: .85rem">
          Gli invitati segnalano il malus indicando a chi si riferisce; con la soglia raggiunta (di solito 3 persone diverse)
          scatta da solo. Sempre ironici, mai umilianti o pericolosi. Quelli sugli sposi sono solo cronaca: non tolgono punti.
        </p>
      </div>
      <div class="form-actions">
        <button type="button" :disabled="busy" @click="importSuggested">Aggiungi i suggeriti</button>
        <button type="button" class="primary" @click="edit(null)">Nuovo {{ tipo === 'evento' ? 'evento' : 'malus' }}</button>
      </div>
    </div>
    <p v-if="pendingTotal" class="muted" style="margin: 0"><span class="count alert">{{ pendingTotal }}</span> con segnalazioni in corso</p>

    <form v-if="form" class="form" style="padding: 16px; margin-top: 14px; border-radius: 12px; background: var(--admin-surface-2)" @submit.prevent="save">
      <div class="form-row">
        <label class="f" style="max-width: 200px">Icona (emoji o link https)
          <input v-model="form.icona" maxlength="300" placeholder="✨" style="font-size: 1.1rem">
        </label>
        <label class="f">Titolo <input v-model="form.titolo" required maxlength="160"></label>
      </div>
      <label class="f">Descrizione (facoltativa) <textarea v-model="form.descrizione" rows="2" maxlength="600"></textarea></label>
      <div class="form-row">
        <label class="f">{{ form.tipo === 'malus' ? 'Punti tolti' : 'Effetto sul punteggio (anche negativo)' }}
          <input v-model.number="form.punti" type="number" :min="form.tipo === 'malus' ? 0 : -1000" max="1000" required>
        </label>
        <label class="f">Segnalazioni per confermare
          <input v-model.number="form.soglia" type="number" min="0" max="100">
          <small class="muted">0 = conferma solo l'admin</small>
        </label>
        <label class="f">Quante volte può succedere
          <input v-model.number="form.maxVolte" type="number" min="0" max="100">
          <small class="muted">0 = senza limite</small>
        </label>
      </div>
      <div class="form-row">
        <label v-if="form.tipo === 'malus'" class="f">A chi si assegna
          <select v-model="form.bersaglio">
            <option v-for="(label, id) in MALUS_TARGETS" :key="id" :value="id">{{ label }}</option>
          </select>
        </label>
        <label class="f">Stato
          <select v-model="form.stato">
            <option v-for="(label, id) in STATI" :key="id" :value="id">{{ label }}</option>
          </select>
        </label>
      </div>
      <div class="form-actions">
        <button type="submit" class="primary" :disabled="busy">Salva</button>
        <button type="button" class="ghost" @click="form = null">Annulla</button>
      </div>
    </form>
  </section>

  <p v-if="!items.length && !form" class="empty">Ancora niente qui.</p>

  <article v-for="c in items" :key="c.id" class="card gevent" :class="{ draft: c.stato === 'bozza' }">
    <div class="gevent-head">
      <span class="gicon" aria-hidden="true">
        <img v-if="iconIsImage(c.icona)" :src="c.icona" alt="">
        <template v-else>{{ c.icona || (c.tipo === 'malus' ? '😅' : '✨') }}</template>
      </span>
      <div class="grow">
        <strong>{{ c.titolo }}</strong> <span class="pill" :class="c.stato">{{ c.stato === 'aperto' ? 'pubblicato' : c.stato }}</span>
        <small v-if="c.descrizione">{{ c.descrizione }}</small>
        <small>
          <template v-if="c.tipo === 'evento'">Scelto da {{ choosers(c).length }} · </template>
          <template v-else>{{ MALUS_TARGETS[c.bersaglio || 'giocatore'] }} · </template>
          {{ soglia(c) ? `si conferma con ${soglia(c)} segnalazioni` : 'conferma l’admin' }} ·
          {{ maxVolte(c) ? `max ${maxVolte(c)} ${maxVolte(c) === 1 ? 'volta' : 'volte'}` : 'senza limite' }}
          · successo {{ activeCount(c) }} {{ activeCount(c) === 1 ? 'volta' : 'volte' }}
        </small>
      </div>
      <span class="pts" :class="{ neg: c.punti < 0 }">{{ signed(c.punti) }}</span>
      <div class="form-actions">
        <button v-if="c.stato !== 'aperto'" type="button" class="small" :disabled="busy" @click="setState(c, 'aperto')">Pubblica</button>
        <button v-else type="button" class="small" :disabled="busy" @click="setState(c, 'bozza')">Nascondi</button>
        <button type="button" class="small" @click="edit(c)">Modifica</button>
        <button type="button" class="small danger" :disabled="busy" @click="remove(c)">Elimina</button>
      </div>
    </div>

    <!-- Segnalazioni in corso -->
    <ul v-if="pending(c).length" class="rows gsub">
      <li v-for="p in pending(c)" :key="p.bersaglio">
        <span class="grow">
          <strong>{{ p.label || 'È successo?' }}</strong>
          {{ p.chi.length }}{{ soglia(c) ? `/${soglia(c)}` : '' }} {{ p.chi.length === 1 && !soglia(c) ? 'segnalazione' : 'segnalazioni' }}
          <small>da {{ p.chi.join(', ') }}</small>
        </span>
        <button type="button" class="small ok" :disabled="busy || exhausted(c)" @click="activate(c, p.bersaglio)">Conferma ora</button>
        <button type="button" class="small ghost danger" :disabled="busy" @click="discard(c, p.bersaglio)">Scarta</button>
      </li>
    </ul>

    <!-- Conferma manuale -->
    <div class="gopts">
      <button v-if="c.tipo === 'evento'" type="button" class="small ok" :disabled="busy || exhausted(c)" @click="activate(c)">
        {{ exhausted(c) ? 'Già successo' : 'È successo!' }}
      </button>
      <template v-else>
        <button type="button" class="small" :aria-expanded="applyFor?.id === c.id" @click="applyFor = applyFor?.id === c.id ? null : { id: c.id, bersaglio: '' }">
          Applica a mano…
        </button>
        <template v-if="applyFor?.id === c.id">
          <select v-model="applyFor.bersaglio" style="width: auto; max-width: 260px">
            <option value="" disabled>A chi?</option>
            <option v-for="o in targetOptions(c)" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
          <button type="button" class="small ok" :disabled="busy || !applyFor.bersaglio || exhausted(c)" @click="activate(c, applyFor.bersaglio); applyFor = null">Applica</button>
        </template>
      </template>
    </div>

    <!-- Attivazioni: annullabili -->
    <ul v-if="activations(c).length" class="rows gsub">
      <li v-for="a in activations(c)" :key="a.id" :class="{ cancelled: a.annullata === 'si' }">
        <span class="grow">
          {{ c.tipo === 'evento' ? 'Successo' : 'Applicato' }}<template v-if="a.label"> a <strong>{{ a.label }}</strong></template>
          <small>{{ time(a.data) }} · {{ a.origine === 'admin' ? 'dall’admin' : 'dalle segnalazioni' }}<template v-if="a.annullata === 'si'"> · ANNULLATO</template></small>
        </span>
        <button v-if="a.annullata !== 'si'" type="button" class="small danger" :disabled="busy" @click="toggleActivation(a, true)">Annulla</button>
        <button v-else type="button" class="small" :disabled="busy" @click="toggleActivation(a, false)">Ripristina</button>
      </li>
    </ul>
  </article>
</template>

<style>
.gadmin .gevent { display: grid; gap: 10px; }
.gadmin .gevent.draft { background: var(--admin-surface-2); }
.gadmin .gevent-head { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px 14px; }
.gadmin .gevent-head .grow { flex: 1 1 260px; min-width: 0; }
.gadmin .gevent-head small { display: block; color: var(--admin-muted); }
.gadmin .gsub { padding: 4px 12px; border-radius: 10px; background: var(--admin-surface-2); }
.gadmin .gsub small { display: block; color: var(--admin-muted); }
.gadmin .gsub li.cancelled .grow { text-decoration: line-through; color: var(--admin-muted); }
</style>
