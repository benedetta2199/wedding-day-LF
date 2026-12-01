<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { fmtPts, fmtSigned, iconIsImage } from '@/lib/gameApi'
import { TEAMS, suggestedSposi } from '@/config/gameSposi'

// Team sposa / team sposo: azioni degli sposi (segnalate dagli invitati) e gioco "sposo o sposa?".
const props = defineProps({
  data: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  run: { type: Function, required: true }
})

const TIPI = [
  { id: 'azione', label: 'Cosa fanno gli sposi', one: 'azione' },
  { id: 'domanda', label: 'Sposo o sposa?', one: 'domanda' }
]
// punti possibili delle azioni degli sposi
const AZIONE_PUNTI = [2, 1, 0.5, -0.5, -1, -2]
const STATI = { bozza: 'Bozza (nascosta)', aperto: 'Pubblicata', chiuso: 'Chiusa (niente segnalazioni)' }
const SOGGETTI = { entrambi: 'La sposa o lo sposo (lo dice chi segnala)', sposa: 'Solo la sposa', sposo: 'Solo lo sposo' }
const WHO = { 's:sposa': 'la sposa', 's:sposo': 'lo sposo' }
const ESITI = { sposa: 'Team Sposa', sposo: 'Team Sposo', entrambi: 'entrambi i team', disaccordo: 'in disaccordo (nessun punto)' }

// come nel backend: segnalazioni valide per 20 minuti, poi 10 minuti di pausa dopo ogni conferma
const FINESTRA_MS = 20 * 60 * 1000
const PAUSA_MS = 10 * 60 * 1000
const now = ref(Date.now())
const timer = setInterval(() => (now.value = Date.now()), 20000)
onBeforeUnmount(() => clearInterval(timer))

const tipo = ref('azione')
const form = ref(null)

const items = computed(() => props.data.contenuti.filter(c => c.tipo === tipo.value))
const counts = computed(() => Object.fromEntries(TIPI.map(t => [t.id, props.data.contenuti.filter(c => c.tipo === t.id).length])))
const drafts = computed(() => items.value.filter(c => c.stato === 'bozza').length)
const players = computed(() => Object.fromEntries(props.data.giocatori.map(g => [g.id, g])))
const sfida = computed(() => props.data.sfida || { sposa: { punti: 0, giocatori: 0 }, sposo: { punti: 0, giocatori: 0 } })
const senzaTeam = computed(() => props.data.giocatori.filter(g => !g.team).length)

const soglia = c => (c.soglia === '' || c.soglia == null ? 3 : Number(c.soglia))
const maxVolte = c => (c.maxVolte === '' || c.maxVolte == null ? 0 : Number(c.maxVolte))
const activations = c => props.data.attivazioni.filter(a => a.contenuto === c.id).sort((a, b) => b.data - a.data)
const activeCount = c => activations(c).filter(a => a.annullata !== 'si').length
const exhausted = c => maxVolte(c) > 0 && activeCount(c) >= maxVolte(c)
const whoCan = c => (c.bersaglio === 'sposa' ? ['s:sposa'] : c.bersaglio === 'sposo' ? ['s:sposo'] : ['s:sposa', 's:sposo'])

function pending(c) {
  const groups = {}
  props.data.segnalazioni.filter(s => s.contenuto === c.id && !s.attivazione && now.value - s.data < FINESTRA_MS).forEach(s => {
    const g = groups[s.bersaglio] || (groups[s.bersaglio] = { bersaglio: s.bersaglio, chi: [] })
    g.chi.push(players.value[s.giocatore]?.nickname || '?')
  })
  return Object.values(groups)
}

function edit(c) {
  form.value = c
    ? {
        id: c.id, tipo: c.tipo, titolo: c.titolo, descrizione: c.descrizione, icona: c.icona || '', punti: c.punti, stato: c.stato,
        soglia: soglia(c), maxVolte: maxVolte(c), bersaglio: c.bersaglio || 'entrambi'
      }
    : {
        tipo: tipo.value, titolo: '', descrizione: '', icona: '', punti: 1, stato: 'bozza',
        soglia: 3, maxVolte: 0, bersaglio: 'entrambi'
      }
}

async function save() {
  if (await props.run('contenuto', { contenuto: { ...form.value } }, 'Salvato')) form.value = null
}

const setState = (c, stato) => props.run('contenuto', { contenuto: { ...c, stato } }, `Stato: ${STATI[stato]}`)

function remove(c) {
  if (confirm(`Eliminare "${c.titolo}"? Spariscono anche segnalazioni e punti collegati.`)) props.run('elimina_contenuto', { id: c.id }, 'Eliminato')
}

// ultima conferma ancora "in pausa" (meno di 10 minuti fa) per quella persona
const lastActive = (c, bersaglio) => activations(c).find(a => a.annullata !== 'si' && a.bersaglio === bersaglio)
const pausedUntil = (c, bersaglio) => {
  const a = lastActive(c, bersaglio)
  return a && now.value - a.data < PAUSA_MS ? a.data + PAUSA_MS : 0
}
const clock = ms => new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })

// Convalida diretta: basta l'admin. Le segnalazioni in corso vengono assorbite e per 10 minuti
// gli invitati non possono segnalarla di nuovo (per la stessa persona).
function activate(c, bersaglio) {
  const team = bersaglio === 's:sposa' ? 'sposa' : 'sposo'
  const recent = pausedUntil(c, bersaglio)
  const again = recent ? `

Attenzione: è già stata convalidata alle ${clock(lastActive(c, bersaglio).data)}. Convalidarla di nuovo conta un secondo episodio.` : ''
  const msg = `Convalidi che ${WHO[bersaglio]} ha fatto "${c.titolo}"? Il ${TEAMS[team].label} riceve ${fmtSigned(c.punti)} punti a testa. Per 10 minuti gli invitati non potranno segnalarla di nuovo.${again}`
  if (confirm(msg)) props.run('attiva', { contenuto: c.id, bersaglio }, 'Convalidata')
}
function toggleActivation(a, annullata) {
  if (annullata && !confirm('Annullare? I punti collegati vengono tolti.')) return
  props.run('annulla_attivazione', { id: a.id, annullata }, annullata ? 'Annullato' : 'Ripristinato')
}
function discard(c, bersaglio) {
  if (confirm('Scartare queste segnalazioni?')) props.run('scarta_segnalazioni', { contenuto: c.id, bersaglio }, 'Segnalazioni scartate')
}

// scommesse degli invitati su una domanda: quante per sposa, sposo, disaccordo
const bets = d => {
  const out = { sposa: 0, sposo: 0, disaccordo: 0 }
  props.data.giocate.forEach(g => { if (g.contenuto === d.id && g.valore in out) out[g.valore]++ })
  return out
}

const answer = (d, esito) => props.run('esito_sposi', { id: d.id, esito }, esito ? 'Risposta salvata' : 'Risposta annullata')

function importSuggested() {
  const msg = `Aggiungere ${suggestedSposi.azioni.length} azioni degli sposi e ${suggestedSposi.domande.length} domande "sposo o sposa?" come bozze? Quelle già presenti vengono saltate.`
  if (confirm(msg)) props.run('importa_sposi', suggestedSposi, 'Suggeriti aggiunti come bozze')
}
function publishAll() {
  if (confirm(`Pubblicare tutte le ${drafts.value} bozze di questa sezione?`)) props.run('pubblica_tipo', { tipo: tipo.value }, 'Pubblicate')
}

const time = ms => new Date(ms).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const signed = fmtSigned
</script>

<template>
  <!-- La sfida -->
  <section class="card">
    <div class="gduel">
      <div class="sposa">
        <span>{{ TEAMS.sposa.emoji }} {{ TEAMS.sposa.label }}</span>
        <strong>{{ signed(sfida.sposa.punti) }}</strong>
        <small>{{ sfida.sposa.giocatori }} giocatori</small>
      </div>
      <div class="sposo">
        <span>{{ TEAMS.sposo.emoji }} {{ TEAMS.sposo.label }}</span>
        <strong>{{ signed(sfida.sposo.punti) }}</strong>
        <small>{{ sfida.sposo.giocatori }} giocatori</small>
      </div>
    </div>
    <p class="muted" style="margin: 10px 0 0; font-size: .85rem">
      I punti di ogni azione e risposta vanno a <strong>tutti</strong> i giocatori del team.
      <template v-if="senzaTeam"> {{ senzaTeam }} {{ senzaTeam === 1 ? 'giocatore non ha' : 'giocatori non hanno' }} ancora scelto il team (lo trovi in <em>Giocatori</em>).</template>
    </p>
  </section>

  <nav class="tabs" aria-label="Giochi degli sposi" style="margin: 0">
    <button v-for="t in TIPI" :key="t.id" type="button" :aria-selected="tipo === t.id" @click="tipo = t.id; form = null">
      {{ t.label }} <span class="count">{{ counts[t.id] }}</span>
    </button>
  </nav>

  <section class="card">
    <div class="card-head">
      <p v-if="tipo === 'azione'" class="muted" style="margin: 0; font-size: .85rem">
        Gli invitati premono “È successo!” (e, se serve, dicono chi l'ha fatto): con 3 persone diverse <strong>entro 20 minuti</strong>
        scatta da sola (le segnalazioni più vecchie non contano più); dopo la conferma, per 10 minuti non se ne accettano altre.
        Se l'hai vista tu, premi <strong>Convalida tu</strong>: basta la tua conferma (anche qui poi 10 minuti di pausa). Punti: 0,5 · 1 · 2, anche negativi (es. lo sposo cade: −2).
      </p>
      <p v-else class="muted" style="margin: 0; font-size: .85rem">
        Durante il gioco fate la domanda e indicate qui la risposta: il team indicato prende i punti (+1 o −1).
        “Entrambi” li dà a tutti e due i team; se gli sposi rispondono diversamente, “In disaccordo”: nessuno prende punti.
        Prima della risposta gli invitati scommettono (sposa, sposo o in disaccordo): chi indovina prende +1.
      </p>
      <div class="form-actions">
        <button type="button" :disabled="busy" @click="importSuggested">Aggiungi i suggeriti</button>
        <button v-if="drafts" type="button" :disabled="busy" @click="publishAll">Pubblica le bozze ({{ drafts }})</button>
        <button type="button" class="primary" @click="edit(null)">Nuova {{ TIPI.find(t => t.id === tipo).one }}</button>
      </div>
    </div>

    <form v-if="form" class="form" style="padding: 16px; margin-top: 14px; border-radius: 12px; background: var(--admin-surface-2)" @submit.prevent="save">
      <div class="form-row">
        <label v-if="form.tipo === 'azione'" class="f" style="max-width: 200px">Icona (emoji o link https)
          <input v-model="form.icona" maxlength="300" placeholder="🥂" style="font-size: 1.1rem">
        </label>
        <label class="f">{{ form.tipo === 'azione' ? 'Cosa fa' : 'Domanda' }} <input v-model="form.titolo" required maxlength="160"></label>
      </div>
      <label v-if="form.tipo === 'azione'" class="f">Descrizione (facoltativa) <textarea v-model="form.descrizione" rows="2" maxlength="600"></textarea></label>
      <div class="form-row">
        <label v-if="form.tipo === 'azione'" class="f">Punti a ogni giocatore del team
          <select v-model.number="form.punti">
            <option v-for="v in AZIONE_PUNTI" :key="v" :value="v">{{ v > 0 ? 'Guadagna' : 'Perde' }} {{ fmtPts(Math.abs(v)) }} {{ Math.abs(v) === 1 ? 'punto' : 'punti' }}</option>
          </select>
        </label>
        <label v-else class="f">Punti al team (+1 o −1)
          <input v-model.number="form.punti" type="number" min="-10" max="10" required>
        </label>
        <template v-if="form.tipo === 'azione'">
          <label class="f">Chi la può fare
            <select v-model="form.bersaglio">
              <option v-for="(label, id) in SOGGETTI" :key="id" :value="id">{{ label }}</option>
            </select>
          </label>
          <label class="f">Segnalazioni per confermare
            <input v-model.number="form.soglia" type="number" min="0" max="100">
            <small class="muted">0 = conferma solo l'admin</small>
          </label>
          <label class="f">Quante volte
            <input v-model.number="form.maxVolte" type="number" min="0" max="100">
            <small class="muted">0 = senza limite</small>
          </label>
        </template>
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

  <p v-if="!items.length && !form" class="empty">Ancora niente qui: prova “Aggiungi i suggeriti”.</p>

  <!-- Azioni degli sposi -->
  <template v-if="tipo === 'azione'">
    <article v-for="c in items" :key="c.id" class="card gevent" :class="{ draft: c.stato === 'bozza' }">
      <div class="gevent-head">
        <span class="gicon" aria-hidden="true">
          <img v-if="iconIsImage(c.icona)" :src="c.icona" alt="">
          <template v-else>{{ c.icona || '✨' }}</template>
        </span>
        <div class="grow">
          <strong>{{ c.titolo }}</strong> <span class="pill" :class="c.stato">{{ c.stato === 'aperto' ? 'pubblicata' : c.stato }}</span>
          <small v-if="c.descrizione">{{ c.descrizione }}</small>
          <small>
            {{ SOGGETTI[c.bersaglio || 'entrambi'] }} ·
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

      <ul v-if="pending(c).length" class="rows gsub">
        <li v-for="p in pending(c)" :key="p.bersaglio">
          <span class="grow">
            <strong>{{ WHO[p.bersaglio] || p.bersaglio }}</strong>
            {{ p.chi.length }}{{ soglia(c) ? `/${soglia(c)}` : '' }} segnalazioni negli ultimi 20 minuti
            <small>da {{ p.chi.join(', ') }}</small>
          </span>
          <button type="button" class="small ok" :disabled="busy || exhausted(c)" @click="activate(c, p.bersaglio)">Convalida ora</button>
          <button type="button" class="small ghost danger" :disabled="busy" @click="discard(c, p.bersaglio)">Scarta</button>
        </li>
      </ul>

      <div class="gopts gvalidate">
        <span class="gvalidate-label">Convalida tu:</span>
        <button v-for="b in whoCan(c)" :key="b" type="button" class="small ok" :disabled="busy || exhausted(c)" @click="activate(c, b)">
          {{ b === 's:sposa' ? TEAMS.sposa.emoji + ' L’ha fatto la sposa' : TEAMS.sposo.emoji + ' L’ha fatto lo sposo' }}
        </button>
        <small v-for="b in whoCan(c).filter(x => pausedUntil(c, x))" :key="'p' + b" class="gpause">
          ⏸ {{ WHO[b] }}: segnalazioni in pausa fino alle {{ clock(pausedUntil(c, b)) }}
        </small>
      </div>

      <ul v-if="activations(c).length" class="rows gsub">
        <li v-for="a in activations(c)" :key="a.id" :class="{ cancelled: a.annullata === 'si' }">
          <span class="grow">
            Fatto da <strong>{{ WHO[a.bersaglio] || a.label }}</strong>
            <small>{{ time(a.data) }} · {{ a.origine === 'admin' ? 'dall’admin' : 'dalle segnalazioni' }}<template v-if="a.annullata === 'si'"> · ANNULLATO</template></small>
          </span>
          <button v-if="a.annullata !== 'si'" type="button" class="small danger" :disabled="busy" @click="toggleActivation(a, true)">Annulla</button>
          <button v-else type="button" class="small" :disabled="busy" @click="toggleActivation(a, false)">Ripristina</button>
        </li>
      </ul>
    </article>
  </template>

  <!-- Sposo o sposa? -->
  <section v-else-if="items.length" class="card">
    <ul class="rows">
      <li v-for="d in items" :key="d.id" class="gq" :class="{ draft: d.stato === 'bozza' }">
        <div class="grow">
          <strong>{{ d.titolo }}</strong> <span class="pill" :class="d.stato">{{ d.stato === 'aperto' ? 'pubblicata' : d.stato }}</span>
          <small v-if="d.esito">Risposta: <strong>{{ ESITI[d.esito] || d.esito }}</strong></small>
          <small v-else>Ancora senza risposta</small>
          <small>Scommesse: {{ TEAMS.sposa.emoji }} {{ bets(d).sposa }} · {{ TEAMS.sposo.emoji }} {{ bets(d).sposo }} · 🤷 {{ bets(d).disaccordo }}</small>
        </div>
        <span class="pts" :class="{ neg: d.punti < 0 }">{{ signed(d.punti) }}</span>
        <div class="form-actions gq-answers" role="group" :aria-label="`Risposta a: ${d.titolo}`">
          <button type="button" class="small" :class="{ ok: d.esito === 'sposa' }" :disabled="busy || d.stato === 'bozza'" @click="answer(d, 'sposa')">{{ TEAMS.sposa.emoji }} Sposa</button>
          <button type="button" class="small" :class="{ ok: d.esito === 'sposo' }" :disabled="busy || d.stato === 'bozza'" @click="answer(d, 'sposo')">{{ TEAMS.sposo.emoji }} Sposo</button>
          <button type="button" class="small" :class="{ ok: d.esito === 'entrambi' }" :disabled="busy || d.stato === 'bozza'" @click="answer(d, 'entrambi')">Entrambi</button>
          <button type="button" class="small" :class="{ ok: d.esito === 'disaccordo' }" :disabled="busy || d.stato === 'bozza'" @click="answer(d, 'disaccordo')">In disaccordo</button>
          <button v-if="d.esito" type="button" class="small ghost" :disabled="busy" @click="answer(d, '')">Togli</button>
        </div>
        <div class="form-actions">
          <button v-if="d.stato !== 'aperto'" type="button" class="small" :disabled="busy" @click="setState(d, 'aperto')">Pubblica</button>
          <button v-else type="button" class="small" :disabled="busy" @click="setState(d, 'bozza')">Nascondi</button>
          <button type="button" class="small" @click="edit(d)">Modifica</button>
          <button type="button" class="small danger" :disabled="busy" @click="remove(d)">Elimina</button>
        </div>
      </li>
    </ul>
  </section>
</template>

<style>
.gadmin .gvalidate { align-items: center; }
.gadmin .gvalidate-label { font-size: .82rem; font-weight: 600; color: var(--admin-muted); }
.gadmin .gpause { flex-basis: 100%; color: var(--admin-warn); font-weight: 600; }
.gadmin .gduel { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.gadmin .gduel > div { display: grid; gap: 2px; padding: 16px 18px; border-radius: 18px; }
.gadmin .gduel .sposa { background: #ffe1e8; color: #ab1d44; }
.gadmin .gduel .sposo { background: #e1ecff; color: #1f4fae; }
.gadmin .gduel span { font-weight: 700; }
.gadmin .gduel strong { font-family: var(--f-marker); font-size: 2.6rem; font-weight: 400; line-height: 1; color: var(--admin-ink); }
.gadmin .gq { flex-wrap: wrap; }
.gadmin .gq.draft { opacity: .7; }
.gadmin .gq .grow { flex: 1 1 240px; min-width: 0; }
.gadmin .gq small { display: block; color: var(--admin-muted); }
.gadmin .gq-answers .small.ok { font-weight: 700; }
</style>
