<script setup>
import AppIcon from '@/components/AppIcon.vue'
import GameDoodle from '@/components/game/GameDoodle.vue'
import { computed, ref } from 'vue'
import { driveThumb, iconIsImage } from '@/lib/gameApi'
import { decoStyle, doodleLook } from '@/lib/doodleLooks'

// Missioni come cartelle del bingo, in due schede:
//   Missioni → la schedina personale (estratta a sorte): completandola tutta si prende un bonus
//   Segrete  → le missioni del tavolo: se le completano tutti i giocatori del tavolo, i punti valgono doppio
// Toccando una casella si apre una finestra con l'obiettivo e lo spazio per la foto di prova (obbligatoria).
const props = defineProps({
  items: { type: Array, required: true },
  summary: { type: Object, default: null }, // stato.missioni: { schedina, segrete }
  busy: { type: Boolean, default: false },
  aperto: { type: Boolean, default: true },
  now: { type: Number, required: true },
  send: { type: Function, required: true } // (missione, file) => Promise<boolean>
})

const STATUS = {
  todo: 'Da fare',
  in_attesa: 'In verifica dagli sposi',
  confermata: 'Completata',
  rifiutata: 'Foto non approvata',
  annullata: 'Missione annullata',
  scaduta: 'Tempo scaduto',
  chiusa: 'Non disponibile'
}
const TONES = ['cielo', 'limone', 'geranio', 'mandarino', 'verde']
const COLS = 3

const expired = m => !!m.scadenza && props.now > m.scadenza
function status(m) {
  if (m.mia) return m.mia.stato
  if (expired(m)) return 'scaduta'
  if (m.stato !== 'aperto') return 'chiusa'
  return 'todo'
}
const canComplete = m => props.aperto && m.stato === 'aperto' && !expired(m) && (!m.mia || ['rifiutata', 'annullata'].includes(m.mia.stato))
const isDone = m => m.mia?.stato === 'confermata'

const view = ref('schedina') // schedina | segrete
const card = computed(() => props.items.filter(m => !m.segreta))
const secrets = computed(() => props.items.filter(m => m.segreta))
const list = computed(() => (view.value === 'schedina' ? card.value : secrets.value))

const sum = computed(() => props.summary || { schedina: { bonus: 0 }, segrete: { giocatori: [] } })
const cardDone = computed(() => card.value.filter(isDone).length)
const secretDone = computed(() => secrets.value.filter(isDone).length)
const cardWon = computed(() => card.value.length > 0 && cardDone.value === card.value.length)
const team = computed(() => sum.value.segrete.giocatori || [])
const teamReady = computed(() => team.value.filter(p => secrets.value.length && p.fatte === secrets.value.length).length)
const doubled = computed(() => !!sum.value.segrete.completa)
const hasPrize = computed(() => (view.value === 'schedina' ? sum.value.schedina.bonus > 0 : sum.value.segrete.raddoppio))
// caselle decorative per chiudere l'ultima riga (la casella premio conta come una casella)
const fillers = computed(() => {
  const n = list.value.length + (hasPrize.value ? 1 : 0)
  return (COLS - (n % COLS)) % COLS
})

const tone = m => {
  const i = (m.segreta ? secrets.value : card.value).indexOf(m)
  return TONES[(Math.max(0, i) + (m.segreta ? 2 : 0)) % TONES.length]
}
const seed = m => props.items.indexOf(m)

const time = ms => new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' })
const cellLabel = m => `${m.titolo}: ${STATUS[status(m)]}, ${m.punti} punti${m.scadenza && status(m) === 'todo' ? `, entro le ${time(m.scadenza)}` : ''}`

// ---------- Tessere "tutte diverse": doodle colorati in numero e posizione variabili ----------
const looks = computed(() => Object.fromEntries(props.items.map(m => [m.id, doodleLook(m.id)])))

// ---------- Carta che si gira: sul retro la descrizione e il pulsante per la foto ----------
const flipId = ref(null) // missione girata (una alla volta)
const sendingId = ref(null) // missione di cui si sta inviando la foto
const flip = m => { if (!sendingId.value) flipId.value = flipId.value === m.id ? null : m.id }
const proof = m => (m.mia?.foto && !['rifiutata', 'annullata'].includes(m.mia.stato) ? driveThumb(m.mia.foto) : '')

async function upload(m, e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file || sendingId.value) return
  sendingId.value = m.id
  const ok = await props.send(m, file)
  sendingId.value = null
  if (ok) flipId.value = null // la carta torna sul fronte, ora fatta (o in verifica)
}
</script>

<template>
  <div class="game-list gx-missions">
    <!-- Intestazione nello stile della Home: etichetta nell'angolo, numero grande, riquadri colorati (= schede) -->
    <section class="gx-me gx-phead" aria-label="Missioni">
      <p class="gx-me-rank" :class="{ first: view === 'schedina' ? cardWon : doubled }">
        <template v-if="view === 'schedina'">{{ cardWon ? 'Bonus vinto!' : `Bonus +${sum.schedina.bonus}` }}</template>
        <template v-else>{{ doubled ? 'Punti raddoppiati!' : 'Punti ×2 se le fate tutti' }}</template>
      </p>
      <h2 class="gx-me-name">Missioni</h2>
      <p class="gx-me-score" aria-hidden="true">
        <strong>{{ view === 'schedina' ? cardDone : secretDone }}</strong>
        <span>su {{ list.length }} fatte</span>
      </p>
      <div class="gx-me-chips" role="tablist" aria-label="Tipo di missioni">
        <button type="button" role="tab" class="gx-me-chip miss" :aria-selected="view === 'schedina'" @click="view = 'schedina'; flipId = null">
          <small>La tua schedina</small>
          <strong>{{ cardDone }}/{{ card.length }} fatte</strong>
          <span class="gx-me-chip-art" aria-hidden="true">🎯</span>
        </button>
        <button type="button" role="tab" class="gx-me-chip secret" :aria-selected="view === 'segrete'" @click="view = 'segrete'; flipId = null">
          <small>Solo il tuo tavolo</small>
          <strong>Segrete {{ secretDone }}/{{ secrets.length }}</strong>
          <span class="gx-me-chip-art" aria-hidden="true">🔒</span>
        </button>
      </div>
    </section>

    <section class="gx-bingo-card" :class="{ secret: view === 'segrete' }" :aria-label="view === 'schedina' ? 'La tua schedina' : 'Missioni segrete'">

      <!-- Segrete: a che punto sono i compagni di tavolo -->
      <ul v-if="view === 'segrete' && secrets.length && team.length" class="gx-team" aria-label="I tuoi compagni di tavolo">
        <li v-for="p in team" :key="p.nickname" :class="{ ok: p.fatte === secrets.length, me: p.io }">
          <span class="who">{{ p.io ? 'Tu' : p.nickname }}</span>
          <span class="n">
            <AppIcon v-if="p.fatte === secrets.length" name="check" :size="13" />
            {{ p.fatte }}/{{ secrets.length }}
          </span>
        </li>
      </ul>

      <p v-if="!list.length" class="game-empty">
        {{ view === 'schedina' ? 'La tua schedina arriva a breve: torna più tardi!' : 'Le missioni segrete del tuo tavolo arrivano a breve.' }}
      </p>

      <ul v-else class="gx-bingo">
        <li v-for="(m, i) in list" :key="m.id">
          <!-- tessera del bingo: tonalità scura e chiara alternate a scacchiera -->
          <div class="gx-cell" :class="[`is-${status(m)}`, i % 2 ? 'light' : 'dark', { flipped: flipId === m.id, 'art-left': looks[m.id]?.artLeft }]">
            <div class="gx-cell-flip">
              <!-- fronte -->
              <button
                type="button"
                class="gx-cell-front"
                :aria-label="cellLabel(m)"
                :aria-expanded="flipId === m.id"
                :tabindex="flipId === m.id ? -1 : 0"
                @click="flip(m)"
              >
                <span class="gx-cell-title">{{ m.titolo }}</span>
                <span class="gx-cell-pts" aria-hidden="true">+{{ m.punti }}</span>
                <span
                  v-for="(d, k) in looks[m.id]?.decos || []"
                  :key="k"
                  class="gx-deco"
                  :class="d.kind"
                  :style="decoStyle(d)"
                  aria-hidden="true"
                ></span>
                <span class="gx-cell-art" aria-hidden="true">
                  <img v-if="iconIsImage(m.icona)" :src="m.icona" alt="">
                  <GameDoodle v-else :icona="m.icona" :titolo="m.titolo" :seed="seed(m)" />
                </span>
                <span v-if="status(m) !== 'todo'" class="gx-cell-sticker" aria-hidden="true">
                  <span v-if="status(m) === 'confermata'" class="gx-tick"></span>
                  <AppIcon v-else-if="status(m) === 'in_attesa'" name="clock" :size="15" />
                  <AppIcon v-else-if="status(m) === 'scaduta' || status(m) === 'chiusa'" name="lock" :size="14" />
                  <template v-else>!</template>
                </span>
              </button>

              <!-- retro: cosa fare e la foto di prova. Si rigira toccandolo. -->
              <div
                class="gx-cell-back"
                :class="{ photo: proof(m) }"
                :style="proof(m) ? { backgroundImage: `url(${proof(m)})` } : null"
                :aria-hidden="flipId !== m.id"
                role="button"
                :tabindex="flipId === m.id ? 0 : -1"
                aria-label="Gira di nuovo la tessera"
                @click="flip(m)"
                @keydown.enter.self.prevent="flip(m)"
                @keydown.space.self.prevent="flip(m)"
              >
                <span class="gx-cell-back-title">{{ m.titolo }}</span>
                <p class="gx-cell-desc">{{ m.descrizione || 'Fai una foto come prova!' }}</p>
                <small v-if="m.scadenza && status(m) === 'todo'" class="gx-cell-when">Entro le {{ time(m.scadenza) }}</small>
                <small v-if="status(m) === 'annullata'" class="gx-cell-when is-bad">Foto non valida: annullata, con penalità</small>
                <label v-if="canComplete(m)" class="gx-cell-upload" :class="{ busy: sendingId === m.id }" @click.stop>
                  <input
                    type="file"
                    accept="image/*"
                    :disabled="!!sendingId || busy"
                    :tabindex="flipId === m.id ? 0 : -1"
                    @change="e => upload(m, e)"
                  >
                  <AppIcon name="camera" :size="15" /> {{ sendingId === m.id ? 'Invio…' : m.mia && ['rifiutata', 'annullata'].includes(m.mia.stato) ? 'Riprova' : 'Carica foto' }}
                </label>
                <span v-else class="gx-cell-state">{{ STATUS[status(m)] }}</span>
              </div>
            </div>
          </div>
        </li>

        <!-- Casella premio: bonus schedina / punti doppi -->
        <li v-if="hasPrize" class="gx-prize" :class="{ won: view === 'schedina' ? cardWon : doubled }">
          <div>
            <span class="gx-prize-badge" aria-hidden="true">
              <span v-if="view === 'schedina' ? cardWon : doubled" class="gx-tick"></span>
              <AppIcon v-else name="lock" :size="13" />
            </span>
            <strong>{{ view === 'schedina' ? `+${sum.schedina.bonus}` : '×2' }}</strong>
            <span v-if="view === 'schedina'">{{ cardWon ? 'Bonus vinto!' : 'Bonus se le fai tutte' }}</span>
            <span v-else>{{ doubled ? 'Punti raddoppiati!' : `Punti doppi se le fate tutti · ${teamReady}/${team.length}` }}</span>
          </div>
        </li>

        <li v-for="n in fillers" :key="`f${n}`" class="gx-cell-filler" aria-hidden="true">
          <span></span>
        </li>
      </ul>
    </section>

    <!-- Come si vince di più -->
    <section class="gx-rules" aria-labelledby="gx-rules-title">
      <h3 id="gx-rules-title">Come si vince di più</h3>
      <div class="gx-rule miss">
        <span class="gx-rule-badge">+{{ sum.schedina.bonus || 30 }}</span>
        <p><strong>Bonus della schedina.</strong> Completa tutte le {{ card.length || 10 }} missioni della tua schedina: ricevi {{ sum.schedina.bonus || 30 }} punti in più, oltre a quelli di ogni missione.</p>
      </div>
      <div class="gx-rule secret">
        <span class="gx-rule-badge">×2</span>
        <p><strong>Punti doppi per il tavolo.</strong> Le {{ secrets.length || 5 }} missioni segrete sono solo per il tuo tavolo. Se <em>tutti</em> i giocatori del tavolo le completano, i punti delle segrete valgono il doppio per ognuno di voi.</p>
      </div>
    </section>

  </div>
</template>
