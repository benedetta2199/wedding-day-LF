<script setup>
import { computed, ref } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import GameHint from '@/components/game/GameHint.vue'
import { fmtPts, fmtSigned, iconIsImage } from '@/lib/gameApi'
import { decoStyle, doodleLook } from '@/lib/doodleLooks'
import { TEAMS } from '@/config/gameSposi'

// Team sposa contro team sposo.
//   Cosa fanno  → azioni degli sposi: gli invitati le segnalano, con abbastanza segnalazioni scattano
//                 e i punti (anche negativi) vanno a tutti i giocatori del team di chi l'ha fatta.
//   Sposo o sposa? → gli sposi rispondono alle domande: il team indicato prende +1 o -1.
const props = defineProps({
  azioni: { type: Array, required: true },
  domande: { type: Array, required: true },
  sfida: { type: Object, default: () => ({ sposa: { punti: 0, giocatori: 0 }, sposo: { punti: 0, giocatori: 0 } }) },
  team: { type: String, default: '' }, // sposa | sposo
  busy: { type: Boolean, default: false },
  aperto: { type: Boolean, default: true }
})
const emit = defineEmits(['report', 'bet'])

const view = ref('azioni') // azioni | domande
const asking = ref(null) // azione "entrambi" di cui si sta scegliendo chi l'ha fatta

const lead = computed(() => {
  const d = props.sfida.sposa.punti - props.sfida.sposo.punti
  return d > 0 ? 'sposa' : d < 0 ? 'sposo' : ''
})
const answered = computed(() => props.domande.filter(d => d.esito).length)
// tiro alla fune: quota della sposa (10–90%), 50% a pari punti
const share = computed(() => {
  const a = props.sfida.sposa.punti
  const b = props.sfida.sposo.punti
  const m = Math.max(Math.abs(a), Math.abs(b), 1)
  return Math.min(90, Math.max(10, 50 + ((a - b) / m) * 40))
})

const signed = fmtSigned
const WHO = { sposa: 'La sposa', sposo: 'Lo sposo', entrambi: 'Sposa o sposo' }
const exhausted = c => c.maxVolte > 0 && c.volte >= c.maxVolte
const canReport = c => !props.busy && props.aperto && c.stato === 'aperto' && !exhausted(c)

function happened(c) {
  if (c.bersaglio === 'entrambi') asking.value = asking.value === c.id ? null : c.id
  else emit('report', c, `s:${c.bersaglio}`)
}
function pickWho(c, who) {
  asking.value = null
  emit('report', c, `s:${who}`)
}

// aspetto "tutto diverso" di ogni tessera (doodle e lato dell'emoji)
const looks = computed(() => Object.fromEntries(props.azioni.map(c => [c.id, doodleLook(c.id, { top: 52, span: 26 })])))

// azioni divise tra quelle che danno punti e quelle che li tolgono
const groups = computed(() => [
  { id: 'pos', title: 'Fanno guadagnare punti', items: props.azioni.filter(c => c.punti >= 0) },
  { id: 'neg', title: 'Fanno perdere punti', items: props.azioni.filter(c => c.punti < 0) }
].filter(g => g.items.length))
// pallini delle segnalazioni: pieni = segnalazioni arrivate
const dots = (c, n) => Array.from({ length: Math.max(c.soglia || 0, n) }, (_, i) => i < n)

// chi prende i punti di una risposta
const winners = d => (d.esito === 'entrambi' ? ['sposa', 'sposo'] : d.esito === 'disaccordo' || !d.esito ? [] : [d.esito])
const RESULT = { sposa: 'La sposa!', sposo: 'Lo sposo!', entrambi: 'Tutti e due!', disaccordo: 'In disaccordo' }
const ART = { sposa: TEAMS.sposa.emoji, sposo: TEAMS.sposo.emoji, entrambi: TEAMS.sposa.emoji + TEAMS.sposo.emoji, disaccordo: '🤷' }
const qClass = d => (d.esito ? `is-${d.esito}` : 'is-attesa')

// ---------- Scommesse: si gira la carta e si sceglie sposa, sposo o in disaccordo ----------
const BETS = [
  { id: 'sposa', label: 'Sposa', emoji: TEAMS.sposa.emoji },
  { id: 'sposo', label: 'Sposo', emoji: TEAMS.sposo.emoji },
  { id: 'disaccordo', label: 'In disaccordo', emoji: '🤷' }
]
const BET_LABEL = { sposa: 'la sposa', sposo: 'lo sposo', disaccordo: 'in disaccordo' }
const BET_EMOJI = { sposa: TEAMS.sposa.emoji, sposo: TEAMS.sposo.emoji, disaccordo: '🤷' }
const betId = ref(null) // carta girata
const canBet = d => !d.esito && d.stato === 'aperto' && props.aperto && !props.busy
function turn(d) {
  if (d.esito) return
  betId.value = betId.value === d.id ? null : d.id
}
function bet(d, valore) {
  if (!canBet(d)) return
  betId.value = null
  if (d.mia !== valore) emit('bet', d, valore)
}
// punti per me su una domanda risolta: quelli del team (se la risposta è il mio team) + la scommessa vinta
const forMe = d => (d.esito ? (team => (winners(d).includes(team) ? d.punti : 0))(props.team) + (d.vinta ? 1 : 0) : 0)
const mine = d => winners(d).includes(props.team)
</script>

<template>
  <div class="game-list gx-sposi">
    <!-- La sfida nello stile della Home: etichetta nell'angolo, metà speculari, corda del tiro alla fune -->
    <section class="gx-duel" aria-label="Sfida tra i team">
      <p class="gx-me-rank" :class="{ first: lead && lead === team }">
        {{ team ? `Tu: ${TEAMS[team].label}` : 'Scegli il tuo team' }}
      </p>
      <h2 class="gx-me-name gx-duel-title">Il tuo team</h2>
      <div class="gx-duel-sides">
        <div class="gx-duel-side sposa" :class="{ me: team === 'sposa', lead: lead === 'sposa' }">
          <span class="gx-duel-name">{{ TEAMS.sposa.label }}</span>
          <strong>{{ fmtPts(sfida.sposa.punti) }}</strong>
          <small>{{ sfida.sposa.giocatori }} giocatori</small>
          <span class="gx-duel-emoji" aria-hidden="true">{{ TEAMS.sposa.emoji }}</span>
        </div>
        <span class="gx-duel-vs" aria-hidden="true">VS</span>
        <div class="gx-duel-side sposo" :class="{ me: team === 'sposo', lead: lead === 'sposo' }">
          <span class="gx-duel-name">{{ TEAMS.sposo.label }}</span>
          <strong>{{ fmtPts(sfida.sposo.punti) }}</strong>
          <small>{{ sfida.sposo.giocatori }} giocatori</small>
          <span class="gx-duel-emoji" aria-hidden="true">{{ TEAMS.sposo.emoji }}</span>
        </div>
      </div>
      <div class="gx-duel-rope" role="img" :aria-label="lead ? `In testa il ${TEAMS[lead].label}` : 'Pari'">
        <span class="sposa" :style="{ width: `${share}%` }"></span>
        <span class="knot" :style="{ left: `${share}%` }"></span>
      </div>
      <p class="gx-duel-me">{{ lead ? `In testa il ${TEAMS[lead].label}` : 'Per ora siete pari!' }}</p>
    </section>

    <div class="game-segment gx-sub" role="tablist" aria-label="Giochi degli sposi">
      <button type="button" role="tab" :aria-selected="view === 'azioni'" @click="view = 'azioni'">
        <AppIcon name="sparkles" :size="17" /> Cosa fanno
      </button>
      <button type="button" role="tab" :aria-selected="view === 'domande'" @click="view = 'domande'">
        <AppIcon name="users" :size="17" /> Sposo o sposa?
      </button>
    </div>

    <!-- Cosa fanno gli sposi -->
    <template v-if="view === 'azioni'">
      <GameHint id="sposi" icon="users">
        <p><strong>Hai visto la sposa o lo sposo fare qualcosa?</strong> Premi la bandierina: se 3 persone lo segnalano entro 20 minuti scatta, e i punti (0,5, 1 o 2) vanno a tutto il suo team. In “Sposo o sposa?” rispondono gli sposi: il team indicato prende +1 o −1.</p>
      </GameHint>
      <p v-if="!azioni.length" class="game-empty">Ancora niente: arriva a breve!</p>
      <section v-for="g in groups" :key="g.id" class="gx-acts" :class="g.id" :aria-labelledby="`acts-${g.id}`">
        <h3 :id="`acts-${g.id}`" class="gx-acts-title">{{ g.title }}</h3>
        <div class="gx-acts-grid">
          <article
            v-for="(c, i) in g.items"
            :key="c.id"
            class="gx-act"
            :class="[g.id, (Math.floor(i / 2) + i) % 2 ? 'light' : 'dark', { 'art-left': looks[c.id]?.artLeft, asking: asking === c.id }]"
          >
            <span class="gx-act-pts" :aria-label="`${signed(c.punti)} punti`">{{ signed(c.punti) }}</span>
            <button
              type="button"
              class="gx-act-flag"
              :disabled="!canReport(c)"
              :aria-label="exhausted(c) ? `${c.titolo}: già successo` : `${c.titolo}: è successo!`"
              :aria-expanded="c.bersaglio === 'entrambi' ? asking === c.id : undefined"
              @click="happened(c)"
            >
              <AppIcon :name="exhausted(c) ? 'check' : 'flag'" :size="18" />
            </button>

            <p class="gx-act-text">{{ c.descrizione || c.titolo }}</p>

            <span
              v-for="(d, k) in looks[c.id]?.decos || []"
              :key="k"
              class="gx-deco"
              :class="d.kind"
              :style="decoStyle(d)"
              aria-hidden="true"
            ></span>

            <!-- Segnalazioni in corso: si conferma con un tocco -->
            <ul v-if="c.inCorso.length" class="gx-act-pending">
              <li v-for="p in c.inCorso" :key="p.bersaglio">
                <span class="who">{{ p.label }}</span>
                <span class="gx-dots" :aria-label="`${p.conteggio} segnalazioni${c.soglia ? ` su ${c.soglia}` : ''}`">
                  <i v-for="(on, k) in dots(c, p.conteggio)" :key="k" :class="{ on }"></i>
                </span>
                <button v-if="!p.mia" type="button" class="gx-act-confirm" :disabled="!canReport(c)" @click="emit('report', c, p.bersaglio)">Confermo</button>
                <span v-else class="gx-act-done" aria-label="Segnalato">✓</span>
              </li>
            </ul>

            <!-- chi l'ha fatto: due pulsanti con le icone, la tessera non cambia dimensione -->
            <div v-if="asking === c.id" class="gx-act-choose" role="group" aria-label="Chi l’ha fatto?">
              <button type="button" class="sposa" :disabled="!canReport(c)" aria-label="L’ha fatto la sposa" @click="pickWho(c, 'sposa')">{{ TEAMS.sposa.emoji }}</button>
              <button type="button" class="sposo" :disabled="!canReport(c)" aria-label="L’ha fatto lo sposo" @click="pickWho(c, 'sposo')">{{ TEAMS.sposo.emoji }}</button>
              <button type="button" class="x" aria-label="Annulla" @click="asking = null"><AppIcon name="close" :size="14" /></button>
            </div>

            <!-- emoji grande, inclinata, nell'angolo -->
            <span class="gx-act-art" aria-hidden="true">
              <img v-if="iconIsImage(c.icona)" :src="c.icona" alt="">
              <template v-else-if="c.icona">{{ c.icona }}</template>
              <AppIcon v-else name="sparkles" :size="40" />
            </span>
          </article>
        </div>
      </section>
    </template>

    <!-- Sposo o sposa? -->
    <template v-else>
      <div v-if="domande.length" class="gx-q-head">
        <span>Risposte degli sposi <strong>{{ answered }}/{{ domande.length }}</strong></span>
        <small class="gx-q-rules">Gira una carta e scommetti: <strong>+1 se indovini</strong>, <strong>+1 se la risposta è il tuo team</strong>.</small>
        <span class="gx-bar" aria-hidden="true"><span :style="{ width: `${Math.round((answered / domande.length) * 100)}%` }"></span></span>
      </div>
      <p v-else class="game-empty">Le domande arrivano durante la festa!</p>
      <!-- carte neutre finché gli sposi non rispondono; poi rosa (sposa), azzurre (sposo) o metà e metà.
           Prima della risposta si girano per scommettere. -->
      <ol v-if="domande.length" class="gx-questions">
        <li v-for="d in domande" :key="d.id" class="gx-q" :class="[qClass(d), { flipped: betId === d.id }]">
          <div class="gx-q-flip">
            <!-- fronte -->
            <button
              type="button"
              class="gx-q-front"
              :aria-label="d.esito ? `${d.titolo}: ${RESULT[d.esito]}` : `${d.titolo}: scommetti`"
              :aria-expanded="d.esito ? undefined : betId === d.id"
              :tabindex="betId === d.id ? -1 : 0"
              @click="turn(d)"
            >
              <span class="gx-q-pts" aria-hidden="true">{{ signed(d.punti) }}</span>
              <span v-if="d.esito && forMe(d)" class="gx-q-me" :class="{ neg: forMe(d) < 0 }">{{ signed(forMe(d)) }} per te</span>
              <span class="gx-q-text">{{ d.titolo }}</span>
              <span class="gx-q-result">
                <template v-if="!d.esito">{{ d.mia ? `Scommessa ${BET_EMOJI[d.mia]}` : 'Scommetti' }}</template>
                <template v-else>
                  {{ d.esito === 'disaccordo' ? 'In disaccordo' : RESULT[d.esito] }}
                  <b v-if="d.mia" :class="d.vinta ? 'win' : 'lose'" :aria-label="d.vinta ? 'scommessa vinta' : 'scommessa persa'">{{ d.vinta ? '✓' : '✗' }}</b>
                </template>
              </span>
              <span class="gx-q-art" aria-hidden="true">{{ d.esito ? ART[d.esito] : d.mia ? BET_EMOJI[d.mia] : '?' }}</span>
            </button>

            <!-- retro: la scommessa -->
            <div
              class="gx-q-back"
              role="group"
              :aria-label="`Scommessa: ${d.titolo}`"
              :aria-hidden="betId !== d.id"
              @click.self="betId = null"
            >
              <span class="gx-q-back-title" @click="betId = null">Chi sarà?</span>
              <button
                v-for="o in BETS"
                :key="o.id"
                type="button"
                class="gx-q-bet"
                :class="[o.id, { on: d.mia === o.id }]"
                :disabled="!canBet(d)"
                :aria-pressed="d.mia === o.id"
                :tabindex="betId === d.id ? 0 : -1"
                @click="bet(d, o.id)"
              >
                <b aria-hidden="true">{{ o.emoji }}</b> {{ o.label }}
              </button>
            </div>
          </div>
        </li>
      </ol>
    </template>
  </div>
</template>
