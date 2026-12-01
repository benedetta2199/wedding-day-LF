<script setup>
import { computed, ref } from 'vue'
import { driveThumb, iconIsImage, teamLabel } from '@/lib/gameApi'
import { driveLink } from '@/lib/driveUrls'
import { suggestedMissions } from '@/config/gameMissions'

// Missioni. Pronostici (GameAdminPredictions) ed eventi/malus (GameAdminEvents) hanno schede proprie.
const props = defineProps({
  data: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  run: { type: Function, required: true }
})

const TIPI = [
  { id: 'missione', label: 'Missioni', one: 'missione', help: 'Sfide da completare con una foto di prova. Schedina: ogni giocatore ne riceve alcune estratte a sorte. Segrete: ogni tavolo ne riceve alcune estratte a sorte (o assegnate da te).' }
]
const STATI = { bozza: 'Bozza (nascosta)', aperto: 'Aperta', chiuso: 'Chiusa' }
const STATO_PROVA = { in_attesa: 'In attesa di verifica', confermata: 'Approvata', rifiutata: 'Rifiutata', annullata: 'Annullata (penalità)' }

const tipo = ref('missione')
const filtro = ref('schedina') // schedina | segreta
const form = ref(null)
const openId = ref(null) // missione di cui si vedono le prove

const current = computed(() => TIPI.find(t => t.id === tipo.value))
const all = computed(() => props.data.contenuti.filter(c => c.tipo === tipo.value))
const items = computed(() => all.value.filter(c => c.gruppo === filtro.value))
const count = g => all.value.filter(c => c.gruppo === g).length
const drafts = computed(() => all.value.filter(c => c.stato === 'bozza').length)
// in quante schedine (giocatori) o quanti tavoli è stata estratta
const drawn = c => (c.gruppo === 'segreta'
  ? props.data.tavoli.filter(t => (t.segrete || []).includes(c.id)).length
  : props.data.giocatori.filter(g => (g.schedina || []).includes(c.id)).length)

// Regole: missioni per schedina, segrete per tavolo, bonus, raddoppio
const rules = ref(null)
function editRules() {
  const s = props.data.impostazioni
  rules.value = {
    missioniSchedina: s.missioniSchedina, missioniSegrete: s.missioniSegrete,
    bonusSchedina: s.bonusSchedina, raddoppioSegrete: !!s.raddoppioSegrete, penalitaMissione: s.penalitaMissione ?? 5
  }
}
async function saveRules() {
  if (await props.run('impostazioni', { impostazioni: rules.value }, 'Regole delle missioni salvate')) rules.value = null
}
function publishAll() {
  const msg = `Pubblicare tutte le ${drafts.value} missioni in bozza? Da subito potranno uscire nelle estrazioni.`
  if (confirm(msg)) props.run('apri_missioni', {}, 'Missioni pubblicate')
}
const tables = computed(() => Object.fromEntries(props.data.tavoli.map(t => [t.codice, t])))
const players = computed(() => Object.fromEntries(props.data.giocatori.map(g => [g.id, g])))
const manual = computed(() => props.data.impostazioni.validazioneMissioni === 'manuale')

// Giocate per contenuto (missioni inviate, eventi scelti)
const plays = computed(() => {
  const map = {}
  props.data.giocate.forEach(g => (map[g.contenuto] ||= []).push(g))
  return map
})
const proofs = c => (plays.value[c.id] || []).slice().sort((a, b) => b.data - a.data)
const countBy = (c, stato) => (plays.value[c.id] || []).filter(g => g.stato === stato).length

// datetime-local ↔ millisecondi (ora locale del browser)
const toLocalInput = ms => (ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '')
const time = ms => new Date(ms).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function edit(c) {
  form.value = c
    ? {
        id: c.id, tipo: c.tipo, titolo: c.titolo, descrizione: c.descrizione, punti: Math.abs(c.punti), stato: c.stato,
        icona: c.icona || '', scadenza: toLocalInput(c.scadenza), ambito: c.tavoli?.length ? 'tavoli' : c.gruppo, tavoli: [...(c.tavoli || [])]
      }
    : {
        tipo: tipo.value, titolo: '', descrizione: '', punti: tipo.value === 'malus' ? 2 : 5, stato: 'bozza',
        icona: '', scadenza: '', ambito: filtro.value, tavoli: []
      }
}

async function save() {
  const f = form.value
  const contenuto = { id: f.id, tipo: f.tipo, titolo: f.titolo, descrizione: f.descrizione, punti: f.punti, stato: f.stato }
  if (f.tipo === 'missione') {
    if (f.ambito === 'tavoli' && !f.tavoli.length) return alert('Scegli almeno un tavolo.')
    Object.assign(contenuto, {
      icona: f.icona.trim(),
      scadenza: f.scadenza ? new Date(f.scadenza).getTime() : 0,
      tavoli: f.ambito === 'tavoli' ? f.tavoli : [],
      gruppo: f.ambito === 'schedina' ? 'schedina' : 'segreta'
    })
  }
  if (await props.run('contenuto', { contenuto }, 'Salvato')) form.value = null
}

const setState = (c, stato) =>
  props.run('contenuto', { contenuto: { ...c, punti: Math.abs(c.punti), stato } }, `Stato: ${STATI[stato]}`)

function remove(c) {
  const n = (plays.value[c.id] || []).length
  const extra = n ? ` Verranno cancellate anche ${n} giocate collegate (le foto restano su Drive).` : ''
  if (confirm(`Eliminare "${c.titolo}"?${extra}`)) props.run('elimina_contenuto', { id: c.id }, 'Eliminato')
}

const review = (g, stato) => props.run('missione', { id: g.id, stato }, stato === 'confermata' ? 'Missione approvata' : 'Missione rifiutata')
const penalty = computed(() => props.data.impostazioni.penalitaMissione ?? 5)
// la foto non c'entra con la missione: niente punti e penalità
function cancelProof(g, c) {
  const who = players.value[g.giocatore]?.nickname || 'il giocatore'
  const msg = `Annullare "${c.titolo}" di ${who}? La foto non vale: perde i punti della missione e prende −${penalty.value} di penalità. Potrà riprovare con un'altra foto.`
  if (confirm(msg)) props.run('annulla_missione', { id: g.id }, `Missione annullata (−${penalty.value})`)
}

const setMode = mode =>
  props.run('impostazioni', { impostazioni: { validazioneMissioni: mode } },
    mode === 'manuale' ? 'Validazione manuale: approvi tu le missioni' : 'Validazione automatica attiva')

function importSuggested() {
  const msg = `Aggiungere ${suggestedMissions.schedina.length} missioni per le schedine e ${suggestedMissions.segrete.length} missioni segrete come bozze? Quelle già presenti vengono saltate. Poi rivedile e pubblicale.`
  if (confirm(msg)) props.run('importa_missioni', suggestedMissions, 'Missioni suggerite aggiunte come bozze')
}

function scope(c) {
  if (c.tavoli?.length) return 'Segreta, assegnata a: ' + c.tavoli.map(code => teamLabel(tables.value[code]) || code).join(', ')
  const n = drawn(c)
  return c.gruppo === 'segreta'
    ? `Segreta · estratta per ${n} ${n === 1 ? 'tavolo' : 'tavoli'}`
    : `Schedina · in ${n} ${n === 1 ? 'schedina' : 'schedine'}`
}
</script>

<template>
  <!-- Missioni: modalità di validazione e missioni suggerite -->
  <section v-if="tipo === 'missione'" class="card">
    <div class="card-head" style="margin-bottom: 8px">
      <h2>Validazione delle missioni</h2>
      <button type="button" :disabled="busy" @click="importSuggested">Aggiungi le missioni suggerite</button>
    </div>
    <div class="form-actions" role="radiogroup" aria-label="Validazione delle missioni">
      <label class="check">
        <input type="radio" name="validazione" :checked="!manual" :disabled="busy" @change="setMode('automatica')">
        Automatica: punti assegnati appena arriva la foto
      </label>
      <label class="check">
        <input type="radio" name="validazione" :checked="manual" :disabled="busy" @change="setMode('manuale')">
        Manuale: approvi o rifiuti tu ogni foto
      </label>
    </div>
    <p class="muted" style="margin: 8px 0 0; font-size: .82rem">
      Anche in automatico puoi rifiutare una prova dopo (i punti vengono tolti). In galleria la polaroid
      “Sfida completata” compare solo per le missioni approvate.
    </p>
  </section>

  <!-- Regole: estrazioni, bonus della schedina, raddoppio delle segrete -->
  <section class="card">
    <div class="card-head" style="margin-bottom: 8px">
      <h2>Regole delle missioni</h2>
      <button v-if="!rules" type="button" @click="editRules">Modifica</button>
    </div>
    <ul v-if="!rules" class="grules">
      <li>Ogni giocatore riceve <strong>{{ data.impostazioni.missioniSchedina }}</strong> missioni estratte dal catalogo <em>Schedina</em>.</li>
      <li>Chi le completa tutte prende <strong>+{{ data.impostazioni.bonusSchedina }}</strong> punti bonus.</li>
      <li>Ogni tavolo riceve <strong>{{ data.impostazioni.missioniSegrete }}</strong> missioni segrete (estratte dal catalogo <em>Segrete</em>, più quelle assegnate a mano).</li>
      <li v-if="data.impostazioni.raddoppioSegrete">Se tutti i giocatori di un tavolo completano tutte le segrete, i loro punti valgono <strong>il doppio</strong>.</li>
      <li v-else>Raddoppio delle segrete: <strong>spento</strong>.</li>
      <li>Missione annullata (foto che non c'entra): <strong>−{{ penalty }}</strong> punti di penalità.</li>
    </ul>
    <form v-else class="form" @submit.prevent="saveRules">
      <div class="form-row">
        <label class="f">Missioni per schedina <input v-model.number="rules.missioniSchedina" type="number" min="1" max="30" required></label>
        <label class="f">Bonus schedina completa <input v-model.number="rules.bonusSchedina" type="number" min="0" max="1000" required></label>
        <label class="f">Segrete per tavolo <input v-model.number="rules.missioniSegrete" type="number" min="0" max="15" required></label>
        <label class="f">Penalità missione annullata <input v-model.number="rules.penalitaMissione" type="number" min="0" max="1000" required></label>
      </div>
      <label class="check"><input v-model="rules.raddoppioSegrete" type="checkbox"> Punti doppi se tutto il tavolo completa le segrete</label>
      <p class="muted" style="margin: 0; font-size: .82rem">
        Aumentando i numeri, le schedine già estratte vengono completate al prossimo aggiornamento dei giocatori.
        Diminuendoli, chi ha già le missioni le tiene.
      </p>
      <div class="form-actions">
        <button type="submit" class="primary" :disabled="busy">Salva</button>
        <button type="button" class="ghost" @click="rules = null">Annulla</button>
      </div>
    </form>
  </section>

  <section class="card">
    <div class="card-head">
      <p class="muted" style="margin: 0; font-size: .85rem">{{ current.help }}</p>
      <div class="form-actions">
        <button v-if="drafts" type="button" :disabled="busy" @click="publishAll">Pubblica tutte le bozze ({{ drafts }})</button>
        <button type="button" class="primary" @click="edit(null)">Nuova {{ current.one }}</button>
      </div>
    </div>

    <div class="gfilter" role="tablist" aria-label="Catalogo">
      <button type="button" role="tab" :aria-selected="filtro === 'schedina'" @click="filtro = 'schedina'">Schedina ({{ count('schedina') }})</button>
      <button type="button" role="tab" :aria-selected="filtro === 'segreta'" @click="filtro = 'segreta'">Segrete ({{ count('segreta') }})</button>
    </div>

    <form v-if="form" class="form" style="padding: 16px; margin-bottom: 14px; border-radius: 12px; background: var(--admin-surface-2)" @submit.prevent="save">
      <div class="form-row">
        <label v-if="form.tipo === 'missione'" class="f" style="max-width: 200px">Icona (emoji o link https)
          <input v-model="form.icona" maxlength="300" placeholder="📸" style="font-size: 1.1rem">
        </label>
        <label class="f">Titolo <input v-model="form.titolo" required maxlength="160"></label>
      </div>
      <label class="f">Descrizione <textarea v-model="form.descrizione" rows="2" maxlength="600"></textarea></label>
      <div class="form-row">
        <label class="f">{{ form.tipo === 'malus' ? 'Punti tolti' : 'Punti' }}
          <input v-model.number="form.punti" type="number" min="0" max="1000" required>
        </label>
        <label v-if="form.tipo === 'missione'" class="f">Scadenza (facoltativa)
          <input v-model="form.scadenza" type="datetime-local">
        </label>
        <label class="f">Stato
          <select v-model="form.stato">
            <option v-for="(label, id) in STATI" :key="id" :value="id">{{ label }}</option>
          </select>
        </label>
      </div>

      <fieldset v-if="form.tipo === 'missione'" class="gscope">
        <legend class="f">Tipo di missione</legend>
        <div class="form-actions">
          <label class="check"><input v-model="form.ambito" type="radio" value="schedina"> Schedina (estratta a sorte per i giocatori)</label>
          <label class="check"><input v-model="form.ambito" type="radio" value="segreta"> Segreta (estratta a sorte per i tavoli)</label>
          <label class="check"><input v-model="form.ambito" type="radio" value="tavoli"> Segreta per tavoli scelti da me</label>
        </div>
        <div v-if="form.ambito === 'tavoli'" class="gscope-tables">
          <label v-for="t in data.tavoli" :key="t.codice" class="check">
            <input v-model="form.tavoli" type="checkbox" :value="t.codice"> {{ teamLabel(t) }}
            <small v-if="t.squadra" class="muted">({{ t.nome }})</small>
          </label>
          <p v-if="!data.tavoli.length" class="empty">Crea prima i tavoli.</p>
        </div>
      </fieldset>

      <div class="form-actions">
        <button type="submit" class="primary" :disabled="busy">Salva</button>
        <button type="button" class="ghost" @click="form = null">Annulla</button>
      </div>
    </form>

    <p v-if="!items.length && !form" class="empty">Ancora niente qui.</p>

    <ul class="rows">
      <li v-for="c in items" :key="c.id" style="align-items: flex-start">
        <span v-if="c.tipo === 'missione'" class="gicon" aria-hidden="true">
          <img v-if="iconIsImage(c.icona)" :src="c.icona" alt="">
          <template v-else>{{ c.icona || '🎯' }}</template>
        </span>
        <div class="grow">
          <strong>{{ c.titolo }}</strong> <span class="pill" :class="c.stato">{{ c.stato }}</span>
          <small v-if="c.descrizione">{{ c.descrizione }}</small>

          <!-- Missione: destinatari, scadenza, prove -->
          <template v-if="c.tipo === 'missione'">
            <small>
              <strong>{{ scope(c) }}</strong>
              <template v-if="c.scadenza"> · entro {{ time(c.scadenza) }}</template>
            </small>
            <div class="gopts">
              <button type="button" class="small ghost" :aria-expanded="openId === c.id" @click="openId = openId === c.id ? null : c.id">
                {{ openId === c.id ? '▾' : '▸' }} Prove: {{ (plays[c.id] || []).length }}
              </button>
              <span v-if="countBy(c, 'in_attesa')" class="count alert">{{ countBy(c, 'in_attesa') }} da verificare</span>
              <small>approvate {{ countBy(c, 'confermata') }}<template v-if="countBy(c, 'annullata')"> · annullate {{ countBy(c, 'annullata') }}</template></small>
            </div>
          </template>

        </div>

        <span class="pts" :class="{ neg: c.punti < 0 }">{{ c.punti > 0 ? '+' : '' }}{{ c.punti }}</span>
        <div class="form-actions">
          <button v-if="c.stato !== 'aperto'" type="button" class="small" :disabled="busy" @click="setState(c, 'aperto')">Apri</button>
          <button v-if="c.stato === 'aperto' && c.tipo !== 'malus'" type="button" class="small" :disabled="busy" @click="setState(c, 'chiuso')">Chiudi</button>
          <button type="button" class="small" @click="edit(c)">Modifica</button>
          <button type="button" class="small danger" :disabled="busy" @click="remove(c)">Elimina</button>
        </div>

        <!-- Prove fotografiche della missione -->
        <ul v-if="c.tipo === 'missione' && openId === c.id" class="gproofs">
          <li v-for="g in proofs(c)" :key="g.id" :class="`is-${g.stato}`">
            <a v-if="g.valore" :href="driveLink(g.valore)" target="_blank" rel="noopener noreferrer">
              <img :src="driveThumb(g.valore, 300)" alt="Foto di prova" loading="lazy">
            </a>
            <div>
              <strong>{{ tables[players[g.giocatore]?.tavolo]?.emoji }} {{ players[g.giocatore]?.nickname || '?' }}</strong>
              <small>{{ players[g.giocatore]?.nome }} · {{ teamLabel(tables[players[g.giocatore]?.tavolo]) }}</small>
              <small>{{ time(g.data) }}</small>
              <small class="gproof-state">{{ STATO_PROVA[g.stato] || g.stato }}</small>
            </div>
            <div class="form-actions">
              <button v-if="g.stato !== 'confermata'" type="button" class="small ok" :disabled="busy" @click="review(g, 'confermata')">Approva</button>
              <button v-if="g.stato === 'in_attesa'" type="button" class="small" :disabled="busy" @click="review(g, 'rifiutata')">Rifiuta</button>
              <button v-if="g.stato !== 'annullata'" type="button" class="small danger" :disabled="busy" @click="cancelProof(g, c)">Annulla −{{ penalty }}</button>
            </div>
          </li>
          <li v-if="!proofs(c).length" class="empty">Nessuna prova ancora.</li>
        </ul>
      </li>
    </ul>
  </section>
</template>

<style>
.gadmin .grules { display: grid; gap: 4px; margin: 0; padding-left: 18px; font-size: .9rem; }
.gadmin .gfilter { display: inline-flex; gap: 4px; margin: 0 0 12px; padding: 4px; border-radius: 14px; background: #e8efe9; }
.gadmin .gfilter button { padding: 6px 14px; border: 0; border-radius: 10px; background: none; font-weight: 600; color: var(--admin-muted); }
.gadmin .gfilter button[aria-selected="true"] { background: #fff; box-shadow: 0 1px 3px rgba(29, 42, 33, .15); color: var(--verde-dark); }
.gadmin .gopts { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 8px; }
.gadmin .gicon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  overflow: hidden;
  border-radius: 10px;
  background: var(--admin-surface-2);
  font-size: 1.3rem;
}
.gadmin .gicon img { width: 100%; height: 100%; object-fit: cover; }
.gadmin .gscope { display: grid; gap: 8px; margin: 0; padding: 0; border: 0; }
.gadmin .gscope-tables { display: flex; flex-wrap: wrap; gap: 8px 16px; padding: 10px 12px; border-radius: 10px; background: #fff; }
.gadmin .gscope-tables .check { font-weight: 500; }

.gadmin .gproofs {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 10px;
  flex-basis: 100%;
  margin: 4px 0 0;
  padding: 12px;
  border-radius: 10px;
  background: var(--admin-surface-2);
  list-style: none;
}
.gadmin .gproofs > li {
  display: grid;
  grid-template-columns: 72px 1fr;
  gap: 6px 10px;
  align-items: start;
  padding: 8px;
  border: 1px solid var(--admin-line);
  border-radius: 10px;
  background: #fff;
}
.gadmin .gproofs > li.empty { display: block; border: 0; background: none; }
.gadmin .gproofs img { width: 72px; height: 72px; border-radius: 6px; object-fit: cover; background: var(--admin-surface-2); }
.gadmin .gproofs small { display: block; color: var(--admin-muted); }
.gadmin .gproofs .form-actions { grid-column: 1 / -1; }
.gadmin .gproofs .is-in_attesa .gproof-state { color: var(--admin-warn); font-weight: 700; }
.gadmin .gproofs .is-confermata .gproof-state { color: var(--admin-ok); font-weight: 700; }
.gadmin .gproofs .is-rifiutata .gproof-state,
.gadmin .gproofs .is-annullata .gproof-state { color: var(--admin-bad); font-weight: 700; }
.gadmin .gproofs .is-annullata img { opacity: .45; filter: grayscale(1); }
</style>
