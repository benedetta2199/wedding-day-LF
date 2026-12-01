<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import GameRegister from '@/components/game/GameRegister.vue'
import GamePredictions from '@/components/game/GamePredictions.vue'
import GameMissions from '@/components/game/GameMissions.vue'
import GameEvents from '@/components/game/GameEvents.vue'
import GameMalus from '@/components/game/GameMalus.vue'
import GameHome from '@/components/game/GameHome.vue'
import GameHint from '@/components/game/GameHint.vue'
import GameOnboarding from '@/components/game/GameOnboarding.vue'
import GameSposi from '@/components/game/GameSposi.vue'
import GamePlayerCard from '@/components/game/GamePlayerCard.vue'
import { FEATURES } from '@/config/gameFeatures'
import { TEAMS } from '@/config/gameSposi'
import AppIcon from '@/components/AppIcon.vue'
import {
  betQuestion, chooseTeam, chooseTeamName, fetchPlayerState, fetchTable, gameErrorMessage, readToken, register,
  report, sendMission, sendPrediction, storeToken, toggleEvent
} from '@/lib/gameApi'

// Font "pennarello" per i tocchi doodle (saluti, numeri grandi): caricato solo quando si apre il gioco
const DOODLE_FONTS = 'https://fonts.googleapis.com/css2?family=Caveat+Brush&display=swap'
if (typeof document !== 'undefined' && !document.getElementById('doodle-fonts')) {
  const link = document.createElement('link')
  link.id = 'doodle-fonts'
  link.rel = 'stylesheet'
  link.href = DOODLE_FONTS
  document.head.appendChild(link)
}

const REFRESH_MS = 45000
const REFRESH_RANKING_MS = 15000

const route = useRoute()
const router = useRouter()

const phase = ref('loading') // loading | noqr | register | play | error
const token = ref(readToken())
const stato = ref(null)
const table = ref(null) // { tavolo, ospiti, registrazioni } dal QR
const busy = ref(false)
const error = ref('')
const toast = ref('')
const tab = ref('home')
const eventiView = ref(FEATURES.eventi ? 'scommesse' : 'malus') // scheda Eventi: le mie scommesse | segnala malus

// Barra in basso (a portata di pollice): a sinistra le missioni, al centro "Home" (la plancia con la
// classifica), a destra il proprio team. Pronostici, eventi e malus si accendono/spengono in
// config/gameFeatures.js (se accesi, compaiono anche qui).
const TABS = (() => {
  const left = [
    FEATURES.pronostici && { id: 'pronostici', label: 'Pronostici', icon: 'ballot' },
    { id: 'missioni', label: 'Missioni', icon: 'target' }
  ].filter(Boolean)
  const right = [
    { id: 'sposi', label: 'Il tuo team', icon: 'users' },
    (FEATURES.eventi || FEATURES.malus) && { id: 'eventi', label: FEATURES.eventi ? 'Eventi' : 'Malus', icon: FEATURES.eventi ? 'sparkles' : 'flag' }
  ].filter(Boolean)
  return [...left, { id: 'home', label: 'Home', icon: 'user', center: true }, ...right]
})()

const TITLES = {
  home: 'Cosa fare adesso',
  pronostici: 'Pronostici',
  missioni: 'Missioni',
  sposi: 'Il tuo team',
  eventi: FEATURES.eventi ? 'Eventi e malus' : 'Malus',
  classifica: 'Classifica',
}

function openTab(id, sub) {
  tab.value = id
  if (id === 'eventi') eventiView.value = FEATURES.eventi ? sub || eventiView.value : 'malus'
  window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}

// ---------- Guida iniziale: al primo ingresso, poi su richiesta ----------
const GUIDE_KEY = 'gameGuideSeen'
const showGuide = ref(false)
function closeGuide() {
  showGuide.value = false
  try { localStorage.setItem(GUIDE_KEY, '1') } catch { /* storage non disponibile */ }
}
function maybeShowGuide() {
  let seen = false
  try { seen = localStorage.getItem(GUIDE_KEY) === '1' } catch { /* ignora */ }
  if (!seen) showGuide.value = true
}
const deadlineText = computed(() => {
  const ms = stato.value?.impostazioni.scadenzaPronostici
  return ms ? new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' }) : '14:00'
})

// ---------- Punteggio sul segnaposto: scorre fino al nuovo valore e mostra la variazione ----------
const shownScore = ref(0)
const scoreDelta = ref(0)
let scoreFrame
let deltaTimer
watch(() => stato.value?.profilo.totale, (to, from) => {
  if (to == null) return
  cancelAnimationFrame(scoreFrame)
  if (from == null || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    shownScore.value = to
    return
  }
  if (to === from) return
  scoreDelta.value = to - from
  clearTimeout(deltaTimer)
  deltaTimer = setTimeout(() => (scoreDelta.value = 0), 2600)
  const start = performance.now()
  const step = t => {
    const k = Math.min(1, (t - start) / 900)
    shownScore.value = k < 1 ? Math.round((from + (to - from) * (1 - Math.pow(1 - k, 3))) * 2) / 2 : to
    if (k < 1) scoreFrame = requestAnimationFrame(step)
  }
  scoreFrame = requestAnimationFrame(step)
}, { immediate: true })

const byType = tipo => computed(() => (stato.value ? stato.value.contenuti.filter(c => c.tipo === tipo) : []))
const pronostici = byType('pronostico')
const missioni = byType('missione')
const eventi = byType('evento')
const malus = byType('malus')
const azioni = byType('azione')
const domande = byType('domanda')
const aperto = computed(() => stato.value?.impostazioni.aperto !== false)

// Orologio allineato al server (il telefono potrebbe avere l'ora sbagliata):
// serve a bloccare le schedine esattamente alla scadenza, anche senza ricaricare.
const clockOffset = ref(0)
const now = ref(Date.now())
watch(stato, s => {
  if (!s?.aggiornato) return
  clockOffset.value = s.aggiornato - Date.now()
  tick()
})
const scadenza = computed(() => stato.value?.impostazioni.scadenzaPronostici ?? Infinity)
// Schedine chiuse: alla scadenza, oppure quando l'admin le blocca/sblocca a mano
const pronosticiChiusi = computed(() => {
  const forced = stato.value?.impostazioni.bloccoSchedine
  if (forced === 'chiuse') return true
  if (forced === 'aperte') return false
  return now.value >= scadenza.value
})

// Badge sulle schede: cose ancora da fare
const todo = computed(() => ({
  pronostici: !FEATURES.pronostici || pronosticiChiusi.value ? 0 : pronostici.value.filter(p => p.stato === 'aperto' && !p.esito && !p.mia).length,
  missioni: missioni.value.filter(m => m.stato === 'aperto' && !m.mia && !(m.scadenza && now.value > m.scadenza)).length,
  // eventi ancora da scegliere prima della chiusura
  eventi: !FEATURES.eventi || pronosticiChiusi.value || !eventi.value.length
    ? 0
    : Math.max(0, Math.min(stato.value.impostazioni.maxEventi, eventi.value.length) - eventi.value.filter(e => e.scelto).length),
  // il team va ancora scelto
  sposi: stato.value?.profilo.team ? 0 : 1
}))

let toastTimer
function showToast(message) {
  toast.value = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = ''), 4000)
}

async function start() {
  const { t, k } = route.query
  // Link di recupero dagli sposi (?k=token): questo telefono diventa il profilo indicato
  if (typeof k === 'string' && k) {
    storeToken(k)
    token.value = k
  }
  // Il codice del tavolo serve solo a registrarsi: si tiene da parte e si pulisce l'URL
  const code = typeof t === 'string' ? t.trim().toUpperCase() : ''
  if (t || k) router.replace({ query: {} })

  if (token.value) {
    try {
      stato.value = await fetchPlayerState(token.value)
      phase.value = 'play'
      maybeShowGuide()
      return
    } catch (e) {
      if (e.code !== 'non_registrato') return fail(e)
      storeToken('') // profilo eliminato dagli sposi: si può registrare di nuovo
      token.value = ''
    }
  }

  if (!code) {
    phase.value = 'noqr'
    return
  }
  try {
    table.value = await fetchTable(code)
    phase.value = 'register'
  } catch (e) {
    fail(e)
  }
}

function fail(e) {
  error.value = gameErrorMessage(e)
  phase.value = 'error'
}

async function onRegister({ nome, nickname, squadra, team }) {
  busy.value = true
  error.value = ''
  try {
    const result = await register(table.value.tavolo.codice, nome, nickname, squadra, token.value, team)
    storeToken(result.token)
    token.value = result.token
    stato.value = result.stato
    phase.value = 'play'
    maybeShowGuide()
    showToast(`Benvenuto in gioco, ${result.stato.profilo.nickname}!`)
  } catch (e) {
    error.value = gameErrorMessage(e)
    // la lista dei nomi liberi potrebbe essere cambiata
    if (e.code === 'nome_gia_registrato') table.value = await fetchTable(table.value.tavolo.codice).catch(() => table.value)
  } finally {
    busy.value = false
  }
}

// Ogni azione restituisce lo stato aggiornato del giocatore
async function act(request, success) {
  if (busy.value) return
  busy.value = true
  try {
    stato.value = await request()
    if (success) showToast(success)
  } catch (e) {
    showToast(gameErrorMessage(e))
    if (e.code === 'non_registrato') {
      storeToken('')
      token.value = ''
      phase.value = 'noqr'
    }
  } finally {
    busy.value = false
  }
}

const onAnswer = (p, valore) => act(() => sendPrediction(token.value, p.id, valore), 'Pronostico salvato')
// Missione con foto di prova: il caricamento può durare qualche secondo
async function sendMissionPhoto(m, file) {
  if (busy.value) return false
  busy.value = true
  try {
    stato.value = await sendMission(token.value, m.id, file)
    const mine = stato.value.contenuti.find(c => c.id === m.id)?.mia
    showToast(mine?.stato === 'confermata' ? `Missione completata! +${m.punti} punti` : 'Foto inviata: in attesa di verifica')
    return true
  } catch (e) {
    showToast(gameErrorMessage(e))
    return false
  } finally {
    busy.value = false
  }
}
// Se la squadra non ha ancora un nome (es. azzerato dagli sposi), lo sceglie chi arriva
const teamName = ref('')
const onTeamName = () => act(() => chooseTeamName(token.value, teamName.value.trim()), 'Nome della squadra salvato')
// "È successo!" / "Segnala": se si raggiunge la soglia, l'evento o il malus scatta subito
async function onReport(c, bersaglio) {
  if (busy.value) return
  busy.value = true
  try {
    const result = await report(token.value, c.id, bersaglio)
    stato.value = result.stato
    showToast(result.applicato
      ? (c.tipo === 'malus' ? 'Confermato: il malus è scattato!' : 'Confermato: è successo davvero!')
      : 'Segnalazione registrata, grazie!')
  } catch (e) {
    showToast(gameErrorMessage(e))
  } finally {
    busy.value = false
  }
}

// Team sposa o team sposo (una volta sola)
const onChooseTeam = t => act(() => chooseTeam(token.value, t), `Benvenuto nel ${TEAMS[t].label}!`)

// Scommessa su "sposo o sposa?"
const onBet = (d, valore) => act(() => betQuestion(token.value, d.id, valore), 'Scommessa piazzata!')

const onToggle = (e, scelto) => act(() => toggleEvent(token.value, e.id, scelto), scelto ? 'Evento scelto' : 'Evento tolto')

async function refresh() {
  if (phase.value !== 'play' || busy.value || document.hidden) return
  try {
    stato.value = await fetchPlayerState(token.value)
  } catch { /* si riprova al prossimo giro */ }
}

// Aggiornamento automatico: più frequente mentre si guarda la classifica
let timer
let clock
const tick = () => (now.value = Date.now() + clockOffset.value)
function schedule() {
  clearTimeout(timer)
  timer = setTimeout(async () => {
    await refresh()
    schedule()
  }, tab.value === 'home' ? REFRESH_RANKING_MS : REFRESH_MS)
}
watch(tab, t => {
  if (t === 'home') refresh()
  schedule()
})
const onVisible = () => !document.hidden && (tick(), refresh())
onMounted(() => {
  start()
  schedule()
  clock = setInterval(tick, 15000)
  document.addEventListener('visibilitychange', onVisible)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  clearInterval(clock)
  clearTimeout(toastTimer)
  clearTimeout(deltaTimer)
  cancelAnimationFrame(scoreFrame)
  document.removeEventListener('visibilitychange', onVisible)
})
</script>

<template>
  <main class="page game" :class="[{ playing: phase === 'play' }, `sec-${phase === 'play' ? tab : 'start'}`]">
    <div class="game-wrap">
      <div v-if="phase === 'loading'" class="game-loading" aria-busy="true">
        <span class="game-skeleton tall"></span>
        <span class="game-skeleton"></span>
        <span class="game-skeleton"></span>
        <span class="sr-only">Caricamento…</span>
      </div>

      <section v-else-if="phase === 'noqr'" class="game-card game-message">
        <span class="gx-art tone-verde" aria-hidden="true"><AppIcon name="table" :size="44" /></span>
        <h1>Si gioca dal tavolo</h1>
        <p>Per entrare nel gioco serve il QR code che trovi sul tuo tavolo.</p>
        <ol class="gx-howto">
          <li>Apri la <strong>fotocamera</strong> del telefono</li>
          <li>Inquadra il <strong>QR code</strong> sul tavolo</li>
          <li>Tocca il <strong>link</strong> che compare</li>
        </ol>
      </section>

      <section v-else-if="phase === 'error'" class="game-card game-message">
        <span class="gx-art tone-geranio" aria-hidden="true"><AppIcon name="alert" :size="44" /></span>
        <h1>Qualcosa non va</h1>
        <p>{{ error }}</p>
        <button class="btn primary" type="button" @click="phase = 'loading'; start()">Riprova</button>
      </section>

      <GameRegister
        v-else-if="phase === 'register'"
        :tavolo="table.tavolo"
        :ospiti="table.ospiti"
        :aperte="table.registrazioni"
        :busy="busy"
        :error="error"
        @register="onRegister"
      />

      <template v-else-if="phase === 'play'">
        <!-- Solo nella Home: chi sei, i punti, la tua squadra e il tuo team (si toccano per vedere i membri) -->
        <GamePlayerCard v-if="tab === 'home'" :stato="stato" :score="shownScore" :delta="scoreDelta" />

        <!-- Team sposa o team sposo: va scelto (una volta sola) -->
        <section v-if="!stato.profilo.team && (tab === 'home' || tab === 'sposi')" class="game-card gx-team-choose">
          <h2>Tifi per la sposa o per lo sposo?</h2>
          <p>Scegli il tuo team: prendi punti quando il tuo sposo o la tua sposa fa certe cose (e ne perdi con altre). Non si cambia più.</p>
          <div class="gx-team-options">
            <button type="button" class="gx-team-opt sposa" :disabled="busy" @click="onChooseTeam('sposa')">
              <span class="gx-team-emoji" aria-hidden="true">{{ TEAMS.sposa.emoji }}</span>
              <strong>{{ TEAMS.sposa.label }}</strong>
            </button>
            <button type="button" class="gx-team-opt sposo" :disabled="busy" @click="onChooseTeam('sposo')">
              <span class="gx-team-emoji" aria-hidden="true">{{ TEAMS.sposo.emoji }}</span>
              <strong>{{ TEAMS.sposo.label }}</strong>
            </button>
          </div>
        </section>

        <form v-if="!stato.profilo.tavolo.squadra" class="game-card game-team" @submit.prevent="onTeamName">
          <label for="game-team-name"><strong>La tua squadra non ha ancora un nome.</strong> Sceglilo tu: varrà per tutto il tavolo.</label>
          <div>
            <input id="game-team-name" v-model="teamName" type="text" minlength="2" maxlength="30" placeholder="Nome della squadra" required>
            <button class="btn primary" type="submit" :disabled="busy || teamName.trim().length < 2">Salva</button>
          </div>
        </form>

        <p v-if="!aperto" class="game-paused"><AppIcon name="clock" :size="18" /> Il gioco è in pausa: puoi guardare, ma non giocare.</p>

        <h2 v-if="!['home', 'missioni', 'sposi'].includes(tab)" class="game-section-title"><span>{{ TITLES[tab] }}</span></h2>

        <!-- Due righe su come funziona ogni sezione -->
        <GameHint v-if="tab === 'pronostici'" id="pronostici" icon="ballot">
          <p v-if="!pronosticiChiusi"><strong>Tocca la risposta</strong> che pensi giusta: si salva da sola e puoi cambiarla fino alle {{ deadlineText }}. La sera gli sposi svelano i risultati e chi indovina prende i punti.</p>
          <p v-else>Le risposte sono <strong>chiuse</strong>. La sera gli sposi svelano i risultati: chi ha indovinato prende i punti.</p>
        </GameHint>
        <GameHint v-else-if="tab === 'eventi' && eventiView === 'scommesse'" id="eventi" icon="sparkles">
          <p><strong v-if="!pronosticiChiusi">Scegli {{ stato.impostazioni.maxEventi }} eventi</strong><template v-if="!pronosticiChiusi"> che secondo te succederanno (entro le {{ deadlineText }}).</template><template v-else>Le scelte sono chiuse.</template> Quando ne vedi succedere uno, premi “È successo!”: se è confermato, chi l'aveva scelto prende i punti.</p>
        </GameHint>
        <GameHint v-else-if="tab === 'eventi'" id="malus" icon="flag">
          <p><strong>Hai visto qualcosa?</strong> Premi “Segnala” e scegli a chi è successo. Quando lo segnalano 3 persone diverse, il malus scatta da solo. Sempre per ridere!</p>
        </GameHint>

        <GameHome
          v-if="tab === 'home'"
          :stato="stato"
          :locked="pronosticiChiusi"
          :scadenza="scadenza"
          :now="now"
          @go="openTab"
          @guide="showGuide = true"
        />
        <GamePredictions
          v-else-if="tab === 'pronostici'"
          :items="pronostici"
          :busy="busy"
          :aperto="aperto"
          :scadenza="scadenza"
          :locked="pronosticiChiusi"
          :now="now"
          @answer="onAnswer"
        />
        <GameMissions
          v-else-if="tab === 'missioni'"
          :items="missioni"
          :summary="stato.missioni"
          :busy="busy"
          :aperto="aperto"
          :now="now"
          :send="sendMissionPhoto"
        />
        <template v-else-if="tab === 'eventi'">
          <div v-if="FEATURES.eventi && FEATURES.malus" class="game-segment gx-sub" role="tablist" aria-label="Eventi o malus">
            <button type="button" role="tab" :aria-selected="eventiView === 'scommesse'" @click="eventiView = 'scommesse'">
              <AppIcon name="sparkles" :size="17" /> Le mie scommesse
            </button>
            <button type="button" role="tab" :aria-selected="eventiView === 'malus'" @click="eventiView = 'malus'">
              <AppIcon name="flag" :size="17" /> Segnala un malus
            </button>
          </div>
          <GameEvents
            v-if="eventiView === 'scommesse'"
            :items="eventi"
            :max="stato.impostazioni.maxEventi"
            :busy="busy"
            :aperto="aperto"
            :scadenza="scadenza"
            :locked="pronosticiChiusi"
            :now="now"
            @toggle="onToggle"
            @report="e => onReport(e, '')"
          />
          <GameMalus
            v-else
            :items="malus"
            :classifica="stato.classifica"
            :cronaca="stato.cronaca || []"
            :me="stato.profilo"
            :busy="busy"
            :aperto="aperto"
            @report="onReport"
          />
        </template>
        <GameSposi
          v-else-if="tab === 'sposi'"
          :azioni="azioni"
          :domande="domande"
          :sfida="stato.sfida"
          :team="stato.profilo.team"
          :busy="busy"
          :aperto="aperto"
          @report="onReport"
          @bet="onBet"
        />

        <button class="game-refresh" type="button" :disabled="busy" @click="refresh">
          <AppIcon name="refresh" :size="16" /> Aggiorna
        </button>

        <!-- Navigazione in basso -->
        <nav class="game-dock" aria-label="Sezioni del gioco" :style="{ gridTemplateColumns: `repeat(${TABS.length}, 1fr)` }">
          <button
            v-for="t in TABS"
            :key="t.id"
            type="button"
            :class="{ center: t.center }"
            :aria-current="tab === t.id ? 'page' : undefined"
            @click="openTab(t.id)"
          >
            <span class="dock-icon">
              <AppIcon :name="t.icon" :size="22" />
            </span>
            <span class="dock-label">{{ t.label }}</span>
          </button>
        </nav>

        <GameOnboarding
          v-if="showGuide"
          :nickname="stato.profilo.nickname"
          :team="stato.profilo.tavolo.squadra || stato.profilo.tavolo.nome"
          :max-eventi="stato.impostazioni.maxEventi"
          :deadline="deadlineText"
          @close="closeGuide"
        />
      </template>
    </div>

    <p class="game-toast" :class="{ show: toast }" role="status" aria-live="polite">{{ toast }}</p>
  </main>
</template>

<style>
/* =====================================================================
   Gioco degli invitati — stile pulito bianco e verde, con tocchi doodle
   (non scoped: vale anche per components/game)
   Doodle solo come accento: sottolineature, stelline, spunte, illustrazioni della guida.
   Ogni sezione ha un colore (--accent) per titolo, icone e avanzamenti.
   ===================================================================== */
.game {
  --bg: #f4f8f3;
  --surface: #ffffff;
  --verde: #2f7a55;
  --verde-dark: #1e5a3e;
  --verde-soft: #e4f1e8;
  --verde-line: #d3e4d8;
  --ink: #1d2a21;
  --muted: #536257;
  --line: #e2ebe4;

  /* palette di accento: colore · fondo chiaro · testo scuro (AA) */
  --limone: #ffc83d;   --limone-soft: #fff4cf;   --limone-ink: #7a5600;
  --geranio: #ef4a6f;  --geranio-soft: #ffe1e8;  --geranio-ink: #ab1d44;
  --cielo: #4c8df6;    --cielo-soft: #e1ecff;    --cielo-ink: #1f4fae;
  --mandarino: #ff8a3d; --mandarino-soft: #ffe8d6; --mandarino-ink: #9c4509;
  --menta: var(--verde); --menta-soft: var(--verde-soft); --menta-ink: var(--verde-dark);

  --accent: var(--verde);
  --accent-soft: var(--verde-soft);
  --accent-ink: var(--verde-dark);

  --f-marker: "Caveat Brush", "Segoe Print", cursive;
  --r-lg: 20px;
  --r-md: 16px;
  --r-sm: 12px;
  --shadow: 0 1px 2px rgba(29, 42, 33, .05), 0 10px 26px -18px rgba(29, 42, 33, .3);
  --shadow-lift: 0 2px 4px rgba(29, 42, 33, .06), 0 16px 34px -18px rgba(29, 42, 33, .4);
  --dock-h: 68px;

  /* doodle (maschere: prendono il colore del background) */
  --dd-squiggle: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 14' fill='none' stroke='black' stroke-width='3.4' stroke-linecap='round'%3E%3Cpath d='M3 9C13 3 22 3 32 8s20 5 30-1 20-6 30-1 18 5 25-1'/%3E%3C/svg%3E");
  --dd-spark: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='M12 3v5M12 16v5M3 12h5M16 12h5M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18'/%3E%3C/svg%3E");
  --dd-star: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.9' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 2.5l2.6 6.4 6.9.6-5.3 4.4 1.7 6.8L12 17l-5.9 3.7 1.7-6.8-5.3-4.4 6.9-.6z'/%3E%3C/svg%3E");
  --dd-heart: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 20.5C4.5 15 2 10.5 5 6.8c2.4-2.8 5.4-1.6 7 1.2 1.7-2.9 4.8-4 7.1-1.2 3 3.7.4 8.1-7.1 13.7z'/%3E%3C/svg%3E");
  --dd-check: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='3.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3.5 13c2.3 1.4 4 3.6 5.3 6.5C11.6 12 15.6 7 20.5 3.5'/%3E%3C/svg%3E");
  --dd-loop: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 24' fill='none' stroke='black' stroke-width='2.4' stroke-linecap='round'%3E%3Cpath d='M2 18c8-1 14-6 15-11 1-4-3-5-5-2-3 5 4 11 12 10 9-1 14-9 20-10 4-1 8 1 12 3'/%3E%3C/svg%3E");

  min-height: 100svh;
  padding-bottom: 48px;
  background: var(--bg);
  color: var(--ink);
}

.game.sec-pronostici { --accent: var(--cielo); --accent-soft: var(--cielo-soft); --accent-ink: var(--cielo-ink); }
.game.sec-missioni { --accent: var(--mandarino); --accent-soft: var(--mandarino-soft); --accent-ink: var(--mandarino-ink); }
.game.sec-eventi { --accent: var(--limone); --accent-soft: var(--limone-soft); --accent-ink: var(--limone-ink); }
.game.sec-classifica { --accent: var(--geranio); --accent-soft: var(--geranio-soft); --accent-ink: var(--geranio-ink); }

.game.playing {
  padding-bottom: calc(var(--dock-h) + 44px + env(safe-area-inset-bottom));
}

.game-wrap {
  width: 100%;
  max-width: 600px;
  margin: 0 auto;
  padding: 20px var(--gutter) 0;
}

.game button {
  cursor: pointer;
}

.game :focus-visible {
  outline: 3px solid var(--cielo);
  outline-offset: 2px;
}

/* ---------- Superfici ---------- */
.game-card {
  padding: 18px;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  background: var(--surface);
  box-shadow: var(--shadow);
}

.game-list {
  display: grid;
  gap: 12px;
}

/* titolo di sezione con sottolineatura doodle nel colore della sezione */
.game .game-section-title {
  margin: 22px 0 16px !important;
  font-family: var(--f-marker) !important;
  font-size: 2.2rem;
  font-size-adjust: none !important;
  font-weight: 400 !important;
  line-height: 1.05;
  color: var(--verde-dark);
}

.game-section-title span {
  position: relative;
  display: inline-block;
}

.game-section-title span::after {
  content: "";
  position: absolute;
  left: 0;
  right: -6px;
  bottom: -9px;
  height: 10px;
  background: var(--accent);
  -webkit-mask: var(--dd-squiggle) center / 100% 100% no-repeat;
  mask: var(--dd-squiggle) center / 100% 100% no-repeat;
}

.game .game-subtitle {
  margin: 8px 0 2px !important;
  font-family: var(--font-body) !important;
  font-size: 1.05rem;
  font-size-adjust: none !important;
  font-weight: 600 !important;
  color: var(--ink);
}

.game-intro,
.game-hint {
  font-size: .9375rem;
  line-height: 1.55;
  color: var(--muted);
}

.game-hint {
  font-size: .8125rem;
}

.game-empty {
  padding: 28px 16px;
  border: 1.5px dashed var(--verde-line);
  border-radius: var(--r-md);
  background: var(--surface);
  font-size: .9375rem;
  color: var(--muted);
  text-align: center;
}

/* ---------- Spiegazione di sezione ---------- */
.gx-hint {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 12px;
  margin-bottom: 14px;
  padding: 14px 16px;
  border-radius: var(--r-md);
  background: var(--accent-soft);
  font-size: .9375rem;
  line-height: 1.5;
}

.gx-hint-icon {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--surface);
  color: var(--accent-ink);
}

.gx-hint-body {
  display: grid;
  justify-items: start;
  gap: 8px;
}

.gx-hint-ok {
  padding: 6px 14px;
  border: 0;
  border-radius: 999px;
  background: var(--surface);
  font-size: .875rem;
  font-weight: 600;
  color: var(--accent-ink);
}

.gx-hint-open {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: -4px 0 12px;
  padding: 4px 0;
  border: 0;
  background: none;
  font-size: .875rem;
  font-weight: 500;
  color: var(--muted);
}

/* ---------- Caricamento ---------- */
.game-loading {
  display: grid;
  gap: 12px;
}

.game-skeleton {
  display: block;
  height: 88px;
  border-radius: var(--r-md);
  background: linear-gradient(90deg, #e9f0ea, #f7faf7, #e9f0ea);
  background-size: 200% 100%;
  animation: skeleton 1.4s ease-in-out infinite;
}

.game-skeleton.tall {
  height: 150px;
  border-radius: var(--r-lg);
}

@keyframes skeleton {
  to { background-position: -200% 0; }
}

/* ---------- Messaggi (senza QR, errore) ---------- */
.game-message {
  display: grid;
  justify-items: center;
  gap: 10px;
  margin-top: 6vh;
  padding: 30px 22px;
  text-align: center;
}

.game .game-message h1 {
  font-family: var(--font-body) !important;
  font-size: 1.6rem;
  font-size-adjust: none !important;
  font-weight: 600 !important;
}

.game-message p {
  max-width: 34ch;
  color: var(--muted);
}

.gx-howto {
  display: grid;
  gap: 8px;
  width: 100%;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
  counter-reset: howto;
  text-align: left;
}

.gx-howto li {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: var(--r-sm);
  background: var(--verde-soft);
  counter-increment: howto;
}

.gx-howto li::before {
  content: counter(howto);
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--verde);
  font-weight: 700;
  color: #fff;
}

/* illustrazione tonda con scarabocchi (messaggi e guida) */
.gx-art,
.gx-guide-art {
  position: relative;
  display: grid;
  place-items: center;
  width: 92px;
  height: 92px;
  border-radius: 50%;
  background: var(--tone-soft, var(--verde-soft));
  color: var(--tone-ink, var(--verde-dark));
}

.tone-verde { --tone: var(--verde); --tone-soft: var(--verde-soft); --tone-ink: var(--verde-dark); }
.tone-cielo { --tone: var(--cielo); --tone-soft: var(--cielo-soft); --tone-ink: var(--cielo-ink); }
.tone-limone { --tone: var(--limone); --tone-soft: var(--limone-soft); --tone-ink: var(--limone-ink); }
.tone-mandarino { --tone: var(--mandarino); --tone-soft: var(--mandarino-soft); --tone-ink: var(--mandarino-ink); }
.tone-geranio { --tone: var(--geranio); --tone-soft: var(--geranio-soft); --tone-ink: var(--geranio-ink); }

/* ---------- Pulsanti ---------- */
.game .btn {
  min-height: 50px;
  border: 1.5px solid var(--verde-line);
  border-radius: 999px;
  background: var(--surface);
  font-weight: 600;
  color: var(--verde-dark);
  transition: background-color .2s, border-color .2s, transform .12s;
}

.game .btn:not(:disabled):hover {
  border-color: var(--verde);
  background: var(--verde-soft);
}

.game .btn.primary {
  border-color: var(--verde);
  background: var(--verde);
  color: #fff;
}

.game .btn.primary:not(:disabled):hover {
  border-color: var(--verde-dark);
  background: var(--verde-dark);
}

.game .btn:not(:disabled):active {
  transform: scale(.98);
}

.game .btn:disabled {
  opacity: .45;
}

/* ---------- Home, in alto: la sezione del giocatore (compatta) ----------
   [            🏆 8° su 9]  ← etichetta nell'angolo
   Zia Pina          7 punti
   [Tavolo 🫒]   [Team 👰]    ← riquadri colorati, emoji grande tagliata dal bordo */
.gx-me {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas:
    "name  score"
    "chips chips";
  align-items: end;
  gap: 10px 12px;
  padding: 30px 14px 14px 18px;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 24px;
  background: var(--surface);
  box-shadow: var(--shadow-lift);
}

/* scintilla e stellina doodle */
.gx-me::before,
.gx-me::after {
  content: "";
  position: absolute;
  pointer-events: none;
}

.gx-me::before {
  top: 10px;
  left: 14px;
  width: 18px;
  height: 18px;
  background: var(--geranio);
  -webkit-mask: var(--dd-spark) center / contain no-repeat;
  mask: var(--dd-spark) center / contain no-repeat;
}

.gx-me::after {
  top: 14px;
  left: 38px;
  width: 12px;
  height: 12px;
  background: var(--cielo);
  -webkit-mask: var(--dd-star) center / contain no-repeat;
  mask: var(--dd-star) center / contain no-repeat;
}

/* posizione: etichetta attaccata all'angolo in alto a destra */
.gx-me-rank {
  position: absolute;
  top: 0;
  right: 0;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin: 0;
  padding: 6px 14px 7px 12px;
  border-radius: 0 0 0 16px;
  background: var(--cielo);
  font-size: .8125rem;
  font-weight: 700;
  color: #fff;
}

.gx-me-rank.first {
  background: var(--limone);
  color: var(--ink);
}

.game .gx-me-name {
  grid-area: name;
  margin: 0 0 4px !important;
  overflow-wrap: anywhere;
  font-family: var(--f-marker) !important;
  font-size: clamp(2.1rem, 9.5vw, 2.7rem);
  font-size-adjust: none !important;
  font-weight: 400 !important;
  line-height: 1;
  color: var(--ink);
}

.game .gx-me-name.long { font-size: clamp(1.9rem, 8vw, 2.3rem); }
.game .gx-me-name.xlong { font-size: clamp(1.6rem, 6.6vw, 1.95rem); }

/* punti in grande, con l'evidenziatore giallo sotto */
.gx-me-score {
  grid-area: score;
  position: relative;
  display: grid;
  justify-items: end;
  margin: 0;
  line-height: .9;
}

.gx-me-score strong {
  position: relative;
  z-index: 0;
  font-family: var(--f-marker);
  font-size: clamp(3.4rem, 15vw, 4.2rem);
  font-weight: 400;
  color: var(--verde-dark);
  font-variant-numeric: tabular-nums;
}

.gx-me-score strong::after {
  content: "";
  position: absolute;
  left: -6px;
  right: -6px;
  bottom: 6px;
  z-index: -1;
  height: 18px;
  border-radius: 6px 12px 8px 14px;
  background: var(--limone);
  transform: rotate(-3deg);
}

.gx-me-score span {
  font-size: .8125rem;
  font-weight: 700;
  color: var(--muted);
}

.gx-me-score em {
  position: absolute;
  top: -14px;
  left: -26px;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--verde);
  font-size: .8125rem;
  font-style: normal;
  font-weight: 700;
  line-height: 1.4;
  color: #fff;
  transform: rotate(-4deg);
}

.gx-me-score em.neg {
  background: var(--geranio);
}

.delta-enter-active { transition: opacity .3s, transform .5s cubic-bezier(.34, 1.56, .64, 1); }
.delta-leave-active { transition: opacity .6s, transform .6s; }
.delta-enter-from { opacity: 0; transform: translateY(8px) scale(.7); }
.delta-leave-to { opacity: 0; transform: translateY(-10px); }

/* tavolo e team */
.gx-me-chips {
  grid-area: chips;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.gx-me-chip {
  --chip-bg: #ffe39a;
  --chip-ink: var(--limone-ink);
  position: relative;
  display: grid;
  align-content: center;
  gap: 1px;
  min-width: 0;
  min-height: 66px;
  padding: 10px 46px 10px 12px;
  overflow: hidden;
  border: 0;
  border-radius: 16px;
  background: var(--chip-bg);
  color: var(--ink);
  text-align: left;
  transition: transform .12s, box-shadow .2s;
}

.gx-me-chip.sposa { --chip-bg: #ffc9d5; --chip-ink: var(--sposa-ink); }
.gx-me-chip.sposo { --chip-bg: #c7dbff; --chip-ink: var(--sposo-ink); }

.gx-me-chip.pending {
  --chip-bg: var(--surface);
  --chip-ink: var(--muted);
  border: 1.5px dashed var(--verde-line);
}

button.gx-me-chip:hover {
  box-shadow: 0 8px 16px -10px rgba(29, 42, 33, .5);
}

button.gx-me-chip:active {
  transform: scale(.97);
}

.gx-me-chip small {
  font-size: .72rem;
  font-weight: 700;
  color: var(--chip-ink);
}

.gx-me-chip strong {
  display: -webkit-box;
  overflow: hidden;
  font-size: .9375rem;
  font-weight: 700;
  line-height: 1.2;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

/* emoji grande, tagliata dal bordo del riquadro */
.gx-me-chip-art {
  position: absolute;
  right: -10px;
  bottom: -14px;
  font-size: 3.6rem;
  line-height: 1;
  transform: rotate(-12deg);
  pointer-events: none;
}

/* finestra dei membri */
.gx-members-head {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 14px;
  padding-right: 40px;
}

.gx-members-emoji {
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  border: 3px solid var(--tone);
  border-radius: 50%;
  background: var(--tone-soft);
  font-size: 2rem;
}

.game .gx-members h2 {
  margin: 0 !important;
  font-family: var(--f-marker) !important;
  font-size: 1.8rem;
  font-size-adjust: none !important;
  font-weight: 400 !important;
  line-height: 1.05;
  color: var(--ink);
}

.gx-members-head p {
  margin-top: 2px;
  font-size: .875rem;
  color: var(--muted);
}

.gx-members-pts {
  padding: 10px 14px;
  border-radius: var(--r-sm);
  background: var(--tone-soft);
  font-size: .9375rem;
  color: var(--tone-ink);
}

.gx-members-pts strong {
  font-family: var(--f-marker);
  font-size: 1.6rem;
  font-weight: 400;
  line-height: 1;
  color: var(--ink);
}

.gx-members-list {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.gx-members-list li {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px 8px 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
}

.gx-members-list li.me {
  border-color: var(--verde);
  background: var(--verde-soft);
}

.gx-members-list li.empty {
  justify-content: center;
  padding: 18px;
  border-style: dashed;
  color: var(--muted);
}

.gx-members-avatar {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: var(--tone-soft);
  font-family: var(--f-marker);
  font-size: 1.2rem;
  line-height: 1;
  color: var(--tone-ink);
}

.gx-members-name {
  display: grid;
  flex: 1;
  min-width: 0;
  line-height: 1.3;
}

.gx-members-name strong,
.gx-members-name small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gx-members-name strong {
  font-weight: 600;
}

.gx-members-name small {
  font-size: .75rem;
  color: var(--muted);
}

.gx-members-score {
  flex-shrink: 0;
  font-family: var(--f-marker);
  font-size: 1.5rem;
  line-height: 1;
}

.gx-members-score.neg {
  color: var(--geranio-ink);
}

/* ---------- Avvisi ---------- */
.game-paused {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  padding: 12px 14px;
  border-radius: var(--r-sm);
  background: var(--limone-soft);
  font-size: .9375rem;
  color: var(--limone-ink);
}

.game-team {
  display: grid;
  gap: 10px;
  margin-top: 12px;
  border-color: var(--limone);
  background: var(--limone-soft);
  font-size: .9375rem;
}

.game-team div,
.game-target {
  display: flex;
  gap: 8px;
}

.game-team input,
.game-target select,
.game .field input {
  flex: 1;
  min-width: 0;
  min-height: 50px;
  padding: 0 14px;
  border: 1.5px solid var(--verde-line);
  border-radius: var(--r-sm);
  background: #fff;
  font-size: 1rem;
  color: var(--ink);
}

.game .field input:focus,
.game-team input:focus,
.game-target select:focus {
  outline: none;
  border-color: var(--verde);
  box-shadow: 0 0 0 4px var(--verde-soft);
}

.game-team .btn,
.game-target .btn {
  min-height: 50px;
  padding: 0 20px;
}

/* ---------- Barra in basso ---------- */
.game-dock {
  position: fixed;
  left: 50%;
  bottom: calc(10px + env(safe-area-inset-bottom));
  z-index: 45;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  width: min(560px, calc(100% - 20px));
  height: var(--dock-h);
  padding: 6px;
  border: 1px solid var(--line);
  border-radius: 22px;
  background: rgba(255, 255, 255, .95);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  box-shadow: 0 14px 34px -16px rgba(29, 42, 33, .45);
  transform: translateX(-50%);
}

.game-dock button {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 2px;
  min-width: 0;
  border: 0;
  border-radius: 16px;
  background: none;
  color: var(--muted);
  transition: color .2s, background-color .2s;
}

.dock-icon {
  position: relative;
  display: grid;
  place-items: center;
  width: 46px;
  height: 28px;
  border-radius: 999px;
  transition: background-color .2s;
}

.game-dock button[aria-current="page"] {
  color: var(--verde-dark);
}

.game-dock button[aria-current="page"] .dock-icon {
  background: var(--verde-soft);
}

.game-dock button[aria-current="page"] .dock-icon svg {
  stroke-width: 2;
}

.dock-badge {
  position: absolute;
  top: -5px;
  right: -2px;
  display: grid;
  place-items: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border: 2px solid #fff;
  border-radius: 999px;
  background: var(--geranio);
  font-size: .6875rem;
  font-weight: 700;
  line-height: 1;
  color: #fff;
}

.game-dock button.center {
  color: var(--verde-dark);
}

.game-dock button.center .dock-icon {
  width: 58px;
  height: 58px;
  margin-top: -30px;
  border-radius: 50%;
  background: var(--verde);
  box-shadow: 0 0 0 5px #fff, 0 12px 22px -8px rgba(30, 90, 62, .75);
  color: #fff;
}

.game-dock button.center[aria-current="page"] .dock-icon {
  background: var(--verde-dark);
}

.dock-label {
  max-width: 100%;
  overflow: hidden;
  font-size: .72rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ---------- Home ---------- */
.gx-hello {
  margin-top: 14px;
  padding: 2px 2px 4px;
}

.game .gx-hello h2 {
  position: relative;
  display: inline-block;
  font-family: var(--f-marker) !important;
  font-size: 2.2rem;
  font-size-adjust: none !important;
  font-weight: 400 !important;
  line-height: 1.1;
  color: var(--verde-dark);
}

.gx-hello h2::after {
  content: "";
  position: absolute;
  top: -6px;
  right: -26px;
  width: 22px;
  height: 22px;
  background: var(--limone);
  -webkit-mask: var(--dd-spark) center / contain no-repeat;
  mask: var(--dd-spark) center / contain no-repeat;
}

.gx-hello p {
  margin-top: 4px;
  color: var(--muted);
}

.gx-hello strong {
  color: var(--ink);
}

/* la prossima mossa */
.gx-next {
  position: relative;
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 16px;
  overflow: hidden;
  border: 1.5px solid var(--tone);
  border-radius: var(--r-lg);
  background: var(--tone-soft);
  color: var(--ink);
  text-align: left;
}

.gx-next::after {
  content: "";
  position: absolute;
  top: 10px;
  right: 12px;
  width: 26px;
  height: 26px;
  background: var(--tone);
  -webkit-mask: var(--dd-spark) center / contain no-repeat;
  mask: var(--dd-spark) center / contain no-repeat;
}

.gx-next-icon {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: var(--surface);
  color: var(--tone-ink);
}

.gx-next-body {
  display: grid;
  gap: 2px;
  padding-right: 28px;
}

.gx-next-body strong {
  font-size: 1.125rem;
  font-weight: 600;
  line-height: 1.25;
}

.gx-next-body small {
  font-size: .875rem;
  color: var(--tone-ink);
}

.gx-next-cta {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 50px;
  border-radius: 999px;
  background: var(--verde);
  font-weight: 600;
  color: #fff;
  transition: background-color .2s;
}

.gx-next:hover .gx-next-cta {
  background: var(--verde-dark);
}

/* plancia: un riquadro per sezione */
.gx-dash {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.gx-tile {
  position: relative;
  display: grid;
  align-content: start;
  gap: 8px;
  min-height: 156px;
  padding: 14px;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
  color: var(--ink);
  text-align: left;
  transition: transform .12s, box-shadow .2s, border-color .2s;
}

/* macchia di colore nell'angolo */
.gx-tile::before {
  content: "";
  position: absolute;
  top: -30px;
  right: -30px;
  width: 86px;
  height: 86px;
  border-radius: 46% 54% 50% 50%;
  background: var(--tone-soft);
}

.gx-tile > * {
  position: relative;
}

.gx-tile:hover {
  border-color: var(--tone);
  box-shadow: var(--shadow-lift);
}

.gx-tile:active {
  transform: scale(.98);
}

.gx-tile-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: .875rem;
  font-weight: 600;
  color: var(--tone-ink);
}

.gx-tile-num {
  font-size: .9375rem;
  color: var(--muted);
}

.gx-tile-num strong {
  font-family: var(--f-marker);
  font-size: 2.5rem;
  font-weight: 400;
  line-height: .9;
  color: var(--ink);
}

.gx-tile small {
  font-size: .8125rem;
  line-height: 1.35;
  color: var(--muted);
}

.gx-tile .gx-tile-secret {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-weight: 600;
  color: var(--verde-dark);
}

.gx-tile .gx-bar {
  margin-top: 0;
}

.gx-tile .gx-tile-flag {
  position: absolute;
  top: 12px;
  right: 10px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--geranio);
  font-size: .6875rem;
  font-weight: 700;
  color: #fff;
}

.gx-minibingo {
  display: grid;
  grid-template-columns: repeat(5, 14px);
  gap: 4px;
}

.gx-minibingo span {
  display: grid;
  place-items: center;
  height: 14px;
  border: 1.5px solid #d8e2da;
  border-radius: 4px;
  background: #fff;
}

.gx-minibingo .is-confermata {
  border-color: var(--verde);
  background: var(--verde);
}

.gx-minibingo .is-in_attesa {
  border-color: var(--mandarino);
  background: var(--mandarino-soft);
}

.gx-minibingo svg {
  width: 80%;
  height: 80%;
  fill: none;
  stroke: #fff;
  stroke-width: 3.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* riquadro missioni largo: contatore a sinistra, mini-schedina a destra */
.gx-tile-miss.wide::before {
  display: none;
}

.gx-tile-miss.wide {
  min-height: 0;
  gap: 10px;
}

.gx-tile-miss.wide .gx-miss-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.gx-tile-miss.wide .gx-minibingo {
  grid-template-columns: repeat(5, 26px);
  gap: 6px;
  padding: 8px;
  border-radius: 12px;
  background: var(--mandarino-soft);
  transform: rotate(-2deg);
}

.gx-tile-miss.wide .gx-minibingo span {
  height: 26px;
  border-radius: 7px;
}

.gx-miss-count {
  display: grid;
}

.gx-miss-count .gx-tile-num strong {
  font-size: 3rem;
}

.gx-miss-count small {
  font-size: .8125rem;
  color: var(--muted);
}

.gx-miss-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.gx-miss-foot .gx-tile-secret {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--verde-soft);
  font-size: .8125rem;
  font-weight: 600;
  color: var(--verde-dark);
}

.gx-miss-go {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-left: auto;
  padding: 6px 12px 6px 14px;
  border-radius: 999px;
  background: var(--mandarino);
  font-size: .875rem;
  font-weight: 600;
  color: #fff;
}

.gx-top {
  display: grid;
  gap: 3px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: .8125rem;
}

.gx-top li {
  display: flex;
  gap: 6px;
  min-width: 0;
  color: var(--muted);
}

.gx-top .pos {
  flex-shrink: 0;
  width: 12px;
  font-weight: 700;
  color: var(--tone-ink);
}

.gx-top .name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gx-top li.me {
  font-weight: 600;
  color: var(--ink);
}

/* azione rapida: segnala */
.gx-quick {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 14px 16px;
  border: 1.5px dashed var(--geranio);
  border-radius: var(--r-lg);
  background: var(--surface);
  color: var(--ink);
  text-align: left;
}

.gx-quick-icon {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--geranio-soft);
  color: var(--geranio-ink);
}

.gx-quick-body {
  display: grid;
  gap: 1px;
}

.gx-quick-body strong {
  font-weight: 600;
}

.gx-quick-body small {
  font-size: .8125rem;
  color: var(--muted);
}

/* ultime dalla festa */
.gx-feed {
  padding: 14px 16px 6px;
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
}

.gx-feed header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.game .gx-feed h3 {
  margin: 0 !important;
  font-family: var(--font-body) !important;
  font-size: 1rem;
  font-size-adjust: none !important;
  font-weight: 600 !important;
}

.gx-link {
  padding: 8px 0;
  border: 0;
  background: none;
  font-size: .875rem;
  font-weight: 600;
  color: var(--verde-dark);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.gx-feed ul {
  display: grid;
  margin: 2px 0 0;
  padding: 0;
  list-style: none;
}

.gx-feed li {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  border-top: 1px solid var(--line);
}

.gx-feed li:first-child {
  border-top: 0;
}

.gx-feed-icon {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--tone-soft);
  font-size: 1.1rem;
  color: var(--tone-ink);
}

.gx-feed-what {
  display: grid;
  font-size: .9rem;
  line-height: 1.35;
}

.gx-feed-what small {
  font-size: .75rem;
  color: var(--muted);
}

.gx-bar {
  display: block;
  height: 6px;
  margin-top: 6px;
  overflow: hidden;
  border-radius: 999px;
  background: #edf2ee;
}

.gx-bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--tone);
  transition: width .5s var(--ease);
}

.gx-guide-open {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 48px;
  border: 1.5px dashed var(--verde-line);
  border-radius: var(--r-md);
  background: transparent;
  font-size: .9375rem;
  font-weight: 600;
  color: var(--verde-dark);
}

/* ---------- Guida iniziale ---------- */
.gx-guide {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: end center;
  padding: 12px;
  background: rgba(20, 35, 26, .55);
  -webkit-backdrop-filter: blur(4px);
  backdrop-filter: blur(4px);
  animation: gx-fade .25s ease-out;
}

@keyframes gx-fade {
  from { opacity: 0; }
}

.gx-guide-card {
  position: relative;
  display: grid;
  gap: 18px;
  width: min(460px, 100%);
  max-height: calc(100svh - 24px);
  padding: 28px 22px 20px;
  overflow-y: auto;
  border-radius: 26px;
  background: var(--surface);
  box-shadow: 0 30px 60px -20px rgba(0, 0, 0, .45);
  animation: gx-up .35s var(--ease);
}

.gx-guide-card:focus {
  outline: none;
}

@keyframes gx-up {
  from { transform: translateY(30px); opacity: 0; }
}

.gx-guide-skip {
  position: absolute;
  top: 14px;
  right: 14px;
  padding: 8px 12px;
  border: 0;
  border-radius: 999px;
  background: #f1f5f2;
  font-size: .8125rem;
  font-weight: 600;
  color: var(--muted);
}

.gx-guide-step {
  display: grid;
  justify-items: center;
  gap: 8px;
  text-align: center;
}

.gx-guide-art {
  width: 120px;
  height: 120px;
  margin-bottom: 6px;
}

/* scarabocchi intorno all'illustrazione */
.gx-doodle {
  position: absolute;
  background: var(--tone);
}

.gx-doodle.d1 {
  top: -6px;
  right: -14px;
  width: 30px;
  height: 30px;
  -webkit-mask: var(--dd-spark) center / contain no-repeat;
  mask: var(--dd-spark) center / contain no-repeat;
}

.gx-doodle.d2 {
  left: -22px;
  bottom: 4px;
  width: 26px;
  height: 26px;
  -webkit-mask: var(--dd-star) center / contain no-repeat;
  mask: var(--dd-star) center / contain no-repeat;
  transform: rotate(-14deg);
}

.gx-guide-count {
  font-size: .8125rem;
  font-weight: 600;
  color: var(--muted);
}

.game .gx-guide h2 {
  font-family: var(--font-body) !important;
  font-size: 1.5rem;
  font-size-adjust: none !important;
  font-weight: 600 !important;
  line-height: 1.2;
}

.gx-guide-text {
  max-width: 36ch;
  font-size: 1.0625rem;
  line-height: 1.55;
  color: var(--ink);
}

.gx-guide-note {
  font-family: var(--f-marker);
  font-size: 1.25rem;
  line-height: 1.2;
  color: var(--verde);
}

.gx-guide-dots {
  display: flex;
  justify-content: center;
  gap: 6px;
}

.gx-guide-dots span {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--verde-line);
  transition: width .25s, background-color .25s;
}

.gx-guide-dots span.on {
  width: 22px;
  background: var(--verde);
}

.gx-guide-actions {
  display: flex;
  gap: 10px;
}

.gx-guide-actions .btn {
  flex: 1;
}

.gx-step-enter-active,
.gx-step-leave-active {
  transition: opacity .2s, transform .25s var(--ease);
}

.gx-step-enter-from { opacity: 0; transform: translateX(18px); }
.gx-step-leave-to { opacity: 0; transform: translateX(-18px); }

@media (min-width: 600px) {
  .gx-guide {
    place-items: center;
  }
}

/* ---------- Registrazione ---------- */
.game-register {
  margin-top: 12px;
  padding: 26px 20px 22px;
  border-radius: var(--r-lg);
  text-align: center;
}

.game .game-register h1 {
  font-family: var(--f-marker) !important;
  font-size: clamp(2.4rem, 10vw, 3rem);
  font-size-adjust: none !important;
  font-weight: 400 !important;
  color: var(--verde-dark);
}

.game-register .eyebrow {
  display: block;
  color: var(--muted);
}

.game-emoji {
  display: block;
  margin-bottom: 4px;
  font-size: 2.6rem;
  line-height: 1.2;
}

.gx-reg-intro {
  margin-top: 6px;
  color: var(--muted);
}

.game-register form {
  display: grid;
  gap: 22px;
  margin-top: 22px;
  text-align: left;
}

.gx-reg-step {
  display: grid;
  gap: 8px;
}

.gx-reg-step > .gx-step-label,
.game-names legend {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 4px;
  font-family: var(--font-body) !important;
  font-size: 1rem;
  font-size-adjust: none !important;
  font-weight: 600 !important;
  color: var(--ink);
}

.gx-num {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--verde);
  font-size: .8125rem;
  font-weight: 700;
  color: #fff;
}

.game-names {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  border: 0;
}

/* ---------- Scelte (nomi, risposte) ---------- */
.game-name,
.game-option {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 54px;
  padding: 10px 16px;
  border: 1.5px solid var(--line);
  border-radius: var(--r-sm);
  background: #fff;
  font-size: 1rem;
  font-weight: 500;
  text-align: left;
  color: var(--ink);
  transition: border-color .2s, background-color .2s, box-shadow .2s;
}

.game-name {
  cursor: pointer;
}

.game-name::after,
.game-option::after {
  content: "";
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  border: 2px solid var(--verde-line);
  border-radius: 50%;
  background: #fff;
  transition: background-color .2s, border-color .2s;
}

.game-name input {
  position: absolute;
  opacity: 0;
}

.game-option:not(:disabled):hover,
.game-name:not(.taken):hover {
  border-color: var(--verde);
}

.game-option:disabled {
  cursor: default;
}

.game-option.mine,
.game-name.selected {
  border-color: var(--verde);
  background: var(--verde-soft);
  box-shadow: 0 0 0 1px var(--verde);
}

/* spunta doodle che si disegna */
.game-option.mine::after,
.game-name.selected::after {
  border-color: var(--verde);
  background:
    var(--verde) center / 0 no-repeat;
  background-color: var(--verde);
  -webkit-mask: none;
  mask: none;
  box-shadow: inset 0 0 0 0 #fff;
}

.game-option.mine::before,
.game-name.selected::before {
  content: "";
  position: absolute;
  right: 20px;
  top: 50%;
  z-index: 1;
  width: 16px;
  height: 16px;
  margin-top: -8px;
  background: #fff;
  -webkit-mask: var(--dd-check) center / contain no-repeat;
  mask: var(--dd-check) center / contain no-repeat;
  animation: draw-check .3s ease-out;
}

@keyframes draw-check {
  from { transform: scale(0) rotate(-20deg); }
}

.game-option.right {
  border-color: var(--verde);
  background: var(--verde-soft);
}

.game-option.right::after {
  border-color: var(--verde);
  background: var(--verde);
}

.game-option.right::before {
  content: "";
  position: absolute;
  right: 20px;
  top: 50%;
  width: 16px;
  height: 16px;
  margin-top: -8px;
  background: #fff;
  -webkit-mask: var(--dd-check) center / contain no-repeat;
  mask: var(--dd-check) center / contain no-repeat;
}

.game-option.wrong {
  border-color: var(--geranio);
  background: var(--geranio-soft);
  color: var(--geranio-ink);
}

.game-option.wrong::after {
  border-color: var(--geranio);
}

.game-name:has(input:focus-visible) {
  outline: 3px solid var(--cielo);
  outline-offset: 2px;
}

.game-name.taken {
  background: #f6f8f6;
  color: var(--muted);
  cursor: not-allowed;
}

.game-name.taken::after {
  display: none;
}

.game-name small {
  font-size: .8125rem;
  color: var(--muted);
}

.game-warning,
.game-note {
  font-size: .875rem;
  color: var(--muted);
}

.game-note {
  margin-top: 16px;
}

.game-error {
  padding: 10px 12px;
  border-radius: var(--r-sm);
  background: var(--geranio-soft);
  font-size: .9375rem;
  color: var(--geranio-ink);
}

/* ---------- Elementi di gioco ---------- */
.game-item-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.game .game-item h3,
.game .game-chronicle h2 {
  font-family: var(--font-body) !important;
  font-size: 1.08rem;
  font-size-adjust: none !important;
  font-weight: 600 !important;
  line-height: 1.35;
  color: var(--ink);
}

.game-points {
  flex-shrink: 0;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--verde-soft);
  font-size: .8125rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--verde-dark);
}

.game-points.neg {
  background: var(--geranio-soft);
  color: var(--geranio-ink);
}

.game-desc {
  margin-top: 4px;
  font-size: .9375rem;
  color: var(--muted);
}

.game-status {
  margin-top: 12px;
  font-size: .875rem;
  color: var(--muted);
}

.game-status:empty {
  display: none;
}

.game-status .ok {
  color: var(--verde-dark);
}

.game-qn {
  margin-right: 2px;
  color: var(--accent-ink);
}

.game-options {
  display: grid;
  gap: 8px;
  margin-top: 14px;
}

/* ---------- Schedina (pronostici ed eventi) ---------- */
.game-slip {
  display: grid;
  gap: 6px;
  border-color: transparent;
  background: var(--accent-soft);
  box-shadow: none;
  font-size: .9375rem;
}

.game-slip strong {
  font-size: 1.05rem;
}

.game-slip p {
  color: var(--ink);
}

.game-slip.locked {
  background: #eef2ef;
}

.game-slip.resolved {
  background: var(--verde-soft);
}

.game-counter {
  display: inline-block;
  margin-left: 4px;
  padding: 0 9px;
  border-radius: 999px;
  background: #fff;
  font-weight: 700;
  white-space: nowrap;
  color: var(--accent-ink);
}

.game-warn {
  font-weight: 700;
  color: var(--geranio-ink) !important;
}

.game-progress {
  height: 8px;
  margin-top: 6px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(255, 255, 255, .8);
}

.game-progress span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--accent);
  transition: width .5s var(--ease);
}

/* ---------- Missioni: cartella del bingo ---------- */
.gx-bingo-card {
  padding: 10px;
  border: 1px solid #ffd5b8;
  border-radius: 24px;
  background: #ffd5b8;
  box-shadow: var(--shadow-lift);
}

.gx-bingo-card .gx-cell.light .gx-cell-front {
  box-shadow: inset 0 0 0 1px rgba(163, 67, 27, .12);
}

.game .gx-bingo-card:not(.secret) .gx-bingo-head h2,
.gx-bingo-card:not(.secret) .gx-bingo-count {
  color: var(--mandarino-ink);
}

.gx-bingo-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding: 0 6px 10px;
}

.game .gx-bingo-head h2 {
  margin: 0 !important;
  font-family: var(--f-marker) !important;
  font-size: 1.65rem;
  font-size-adjust: none !important;
  font-weight: 400 !important;
  line-height: 1.1;
  color: var(--verde-dark);
}

.gx-bingo-count {
  font-size: .8125rem;
  font-weight: 600;
  color: var(--muted);
  white-space: nowrap;
}

/* contatore nelle schede Missioni / Segrete */
.gx-seg-count {
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(29, 42, 33, .07);
  font-size: .75rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

/* missioni segrete: cartella "scura", come un fascicolo riservato */
.gx-bingo-card.secret {
  border-color: var(--verde-dark);
  background:
    radial-gradient(circle at 100% 0, rgba(255, 255, 255, .08) 0 70px, transparent 71px),
    var(--verde-dark);
}

.game .gx-bingo-card.secret .gx-bingo-head h2 {
  color: #fff;
}

.gx-bingo-card.secret .gx-bingo-count {
  color: rgba(255, 255, 255, .75);
}

.gx-bingo-card.secret .gx-cell.is-confermata {
  box-shadow: inset 0 0 0 2px var(--limone);
}

.gx-bingo-card.secret .gx-cell-filler span {
  border-color: rgba(255, 255, 255, .25);
}

.gx-bingo-card.secret .gx-cell-filler span::after {
  background: rgba(255, 255, 255, .3);
}

.gx-bingo-card.secret .game-empty {
  border-color: rgba(255, 255, 255, .3);
  background: transparent;
  color: rgba(255, 255, 255, .85);
}

/* compagni di tavolo: quante segrete hanno fatto */
.gx-team {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0 0 12px;
  padding: 0 6px;
  list-style: none;
}

.gx-team li {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px 4px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, .12);
  font-size: .8125rem;
  color: #fff;
}

.gx-team li.me .who {
  font-weight: 700;
}

.gx-team .n {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, .16);
  font-size: .75rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.gx-team li.ok .n {
  background: var(--limone);
  color: var(--ink);
}

/* casella premio: bonus della schedina / punti doppi */
.gx-prize {
  display: flex;
}

.gx-prize > div {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-height: 140px;
  padding: 20px 8px 10px;
  border: 2px dashed var(--limone);
  border-radius: 14px;
  background: var(--limone-soft);
  text-align: center;
}

.gx-prize > div::before {
  content: "";
  position: absolute;
  top: 10px;
  left: 10px;
  width: 20px;
  height: 20px;
  background: var(--limone);
  -webkit-mask: var(--dd-star) center / contain no-repeat;
  mask: var(--dd-star) center / contain no-repeat;
}

.gx-prize strong {
  font-family: var(--f-marker);
  font-size: 2.4rem;
  font-weight: 400;
  line-height: 1;
  color: var(--limone-ink);
}

.gx-prize span:not(.gx-prize-badge):not(.gx-tick) {
  font-size: .75rem;
  font-weight: 600;
  line-height: 1.25;
  color: var(--limone-ink);
}

.gx-prize-badge {
  position: absolute;
  top: 6px;
  right: 6px;
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: #fff;
  color: var(--limone-ink);
}

.gx-prize.won > div {
  border-style: solid;
  background: var(--limone);
}

.gx-prize.won strong,
.gx-prize.won span:not(.gx-prize-badge):not(.gx-tick) {
  color: var(--ink);
}

.gx-prize.won > div::before {
  background: #fff;
}

.gx-prize.won .gx-prize-badge {
  background: var(--verde);
}

.gx-bingo {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.gx-bingo li {
  display: flex;
}

/* tessere del bingo, in stile "bingo disegnato a mano":
   tonalità scura e chiara alternate a scacchiera, titolo a pennarello, disegno a tratto nello
   stesso colore del testo, piccoli doodle colorati. Da fare = sbiadita con cucitura tratteggiata;
   fatta = piena, con adesivo verde. Toccandola si gira: sul retro descrizione e foto. */
.gx-bingo-card {
  --t-dark: #a3431b;
  --t-light: #fff1e6;
}

.gx-bingo-card.secret {
  --t-dark: #0f3a26;
  --t-light: #d4ecdd;
}

.gx-cell {
  --t-bg: var(--t-dark);
  --t-fg: var(--t-light);
  --t-deco: var(--limone);
  --b-deco: var(--geranio);
  position: relative;
  width: 100%;
  height: 140px;
  perspective: 900px;
}

.gx-cell.light {
  --t-bg: var(--t-light);
  --t-fg: var(--t-dark);
  --t-deco: var(--geranio);
  --b-deco: var(--limone);
}

.gx-cell-flip {
  position: relative;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  transition: transform .55s var(--ease);
}

.gx-cell.flipped .gx-cell-flip {
  transform: rotateY(180deg);
}

.gx-cell-front,
.gx-cell-back {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: 14px;
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
}

/* ---------- fronte ---------- */
.gx-cell-front {
  display: block;
  padding: 10px;
  border: 0;
  background: var(--t-bg);
  color: var(--t-fg);
  text-align: left;
  opacity: .5;
  transition: opacity .25s, transform .12s;
}

.gx-cell-front:hover { opacity: .75; }
.gx-cell-front:active { transform: scale(.97); }

/* cucitura tratteggiata: la tessera è ancora da fare */
.gx-cell-front::before,
.gx-cell-back::before {
  content: "";
  position: absolute;
  inset: 5px;
  border: 1.5px dashed currentColor;
  border-radius: 10px;
  opacity: .45;
  pointer-events: none;
}

/* doodle colorati: da 1 a 3 per tessera, forma, colore e posizione cambiano (vedi looks in GameMissions) */
.gx-deco {
  position: absolute;
  z-index: 0;
  pointer-events: none;
  -webkit-mask: var(--dd-star) center / contain no-repeat;
  mask: var(--dd-star) center / contain no-repeat;
}

.gx-deco.heart { -webkit-mask-image: var(--dd-heart); mask-image: var(--dd-heart); }
.gx-deco.spark { -webkit-mask-image: var(--dd-spark); mask-image: var(--dd-spark); }
.gx-deco.squiggle { -webkit-mask-image: var(--dd-squiggle); mask-image: var(--dd-squiggle); -webkit-mask-size: 100% 100%; mask-size: 100% 100%; }
.gx-deco.loop { -webkit-mask-image: var(--dd-loop); mask-image: var(--dd-loop); }
.gx-deco.dot { border-radius: 50%; -webkit-mask: none; mask: none; }

.gx-cell-title {
  position: relative;
  z-index: 1;
  display: block;
  padding: 2px 0 0 2px;
  font-family: var(--f-marker);
  font-size: 1.25rem;
  line-height: 1;
  overflow-wrap: normal;
  hyphens: manual;
}

/* spazio per l'adesivo dei punti solo sulla prima riga */
.gx-cell-title::before {
  content: "";
  float: right;
  width: 32px;
  height: 30px;
}

.gx-cell-pts {
  position: absolute;
  top: 7px;
  right: 7px;
  z-index: 2;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--limone);
  box-shadow: 0 2px 5px rgba(0, 0, 0, .18);
  font-family: var(--f-marker);
  font-size: 1.05rem;
  line-height: 1;
  color: var(--ink);
  transform: rotate(8deg);
}

.gx-cell.light .gx-cell-pts {
  background: var(--geranio);
  color: #fff;
  transform: rotate(-8deg);
}

/* disegno a tratto, inclinato nell'angolo, con una macchia colorata dietro */
.gx-cell-art {
  position: absolute;
  right: -6px;
  bottom: -6px;
  width: 58px;
  height: 58px;
  color: inherit;
  transform: rotate(-12deg);
  pointer-events: none;
}

.gx-cell.art-left .gx-cell-art {
  right: auto;
  left: -6px;
  transform: rotate(12deg);
}

.gx-cell.art-left .gx-cell-sticker {
  left: auto;
  right: 8px;
}

.gx-cell-art > .gx-doodle-art,
.gx-cell-art img {
  width: 100%;
  height: 100%;
}

.gx-cell-art img {
  border-radius: 12px;
  object-fit: cover;
}

.gx-doodle-art {
  width: 100%;
  height: 100%;
  overflow: visible;
}

.gx-doodle-art .blob {
  fill: var(--t-deco, var(--tone, var(--verde)));
  opacity: .35;
}

/* adesivo di stato (fatta, in verifica, scaduta…) */
.gx-cell-sticker {
  position: absolute;
  left: 8px;
  bottom: 8px;
  z-index: 2;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border: 2px solid #fff;
  border-radius: 50%;
  background: var(--verde);
  box-shadow: 0 2px 6px rgba(0, 0, 0, .2);
  font-weight: 700;
  color: #fff;
  transform: rotate(-8deg);
}

.gx-tick {
  width: 16px;
  height: 16px;
  background: #fff;
  -webkit-mask: var(--dd-check) center / contain no-repeat;
  mask: var(--dd-check) center / contain no-repeat;
}

/* fatta: piena, senza cucitura */
.gx-cell.is-confermata .gx-cell-front {
  opacity: 1;
}

.gx-cell.is-confermata .gx-cell-front::before {
  display: none;
}

.gx-cell.is-in_attesa .gx-cell-front { opacity: .85; }
.gx-cell.is-in_attesa .gx-cell-sticker { background: var(--mandarino); }
.gx-cell.is-rifiutata .gx-cell-sticker,
.gx-cell.is-annullata .gx-cell-sticker { background: var(--geranio); }
.gx-cell-when.is-bad { color: var(--geranio-ink); font-weight: 600; }

.gx-cell.is-scaduta .gx-cell-front,
.gx-cell.is-chiusa .gx-cell-front {
  opacity: .3;
  filter: grayscale(1);
}

.gx-cell.is-scaduta .gx-cell-sticker,
.gx-cell.is-chiusa .gx-cell-sticker {
  background: var(--muted);
}

/* ---------- retro (colori invertiti) ---------- */
.gx-cell-back {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 11px 11px 10px;
  background: var(--t-fg) center / cover no-repeat;
  color: var(--t-bg);
  box-shadow: 0 10px 20px -14px rgba(29, 42, 33, .5);
  transform: rotateY(180deg);
  cursor: pointer;
}

/* scintilla colorata nell'angolo */
.gx-cell-back::after {
  content: "";
  position: absolute;
  top: 8px;
  right: 9px;
  width: 18px;
  height: 18px;
  background: var(--b-deco);
  -webkit-mask: var(--dd-spark) center / contain no-repeat;
  mask: var(--dd-spark) center / contain no-repeat;
}

.gx-cell-back > * {
  position: relative;
  z-index: 1;
}

.gx-cell-back-title {
  max-width: 82%;
  font-family: var(--f-marker);
  font-size: .98rem;
  line-height: 1.05;
}

.gx-cell-desc {
  display: -webkit-box;
  flex: 1;
  margin: 0;
  overflow: hidden;
  font-size: .72rem;
  line-height: 1.3;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
}

.gx-cell-when {
  font-size: .6875rem;
  font-weight: 700;
}

.gx-cell-upload {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  width: 100%;
  min-height: 34px;
  border-radius: 999px;
  background: var(--t-bg);
  font-size: .75rem;
  font-weight: 700;
  color: var(--t-fg);
  cursor: pointer;
}

.gx-cell-upload input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}

.gx-cell-upload:has(input:focus-visible) {
  outline: 3px solid var(--cielo);
  outline-offset: 2px;
}

.gx-cell-upload.busy {
  opacity: .6;
}

.gx-cell-state {
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--t-bg);
  font-size: .6875rem;
  font-weight: 700;
  color: var(--t-fg);
}

/* missione fatta: sul retro la foto di prova, col testo sopra */
.gx-cell-back.photo {
  color: #fff;
}

.gx-cell-back.photo::before {
  inset: 0;
  border: 0;
  border-radius: 0;
  background: linear-gradient(180deg, rgba(20, 35, 26, .78), rgba(20, 35, 26, .3) 60%, rgba(20, 35, 26, .72));
  opacity: 1;
}

.gx-cell-back.photo .gx-cell-state {
  background: var(--verde);
  color: #fff;
}

@media (prefers-reduced-motion: reduce) {
  .gx-cell-flip { transition: none; }
}

/* caselle decorative per chiudere l'ultima riga */
.gx-cell-filler span {
  position: relative;
  flex: 1;
  min-height: 140px;
  border: 2px dashed rgba(163, 67, 27, .3);
  border-radius: 14px;
  background: rgba(255, 241, 230, .45);
}

.gx-cell-filler span::after {
  content: "";
  position: absolute;
  inset: 0;
  margin: auto;
  width: 30px;
  height: 30px;
  background: rgba(156, 69, 9, .3);
  -webkit-mask: var(--dd-heart) center / contain no-repeat;
  mask: var(--dd-heart) center / contain no-repeat;
}

/* come si vince di più (+30 e ×2) */
.gx-rules {
  display: grid;
  gap: 10px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: 24px;
  background: var(--surface);
  box-shadow: var(--shadow);
}

.game .gx-rules h3 {
  margin: 0 0 2px !important;
  font-family: var(--f-marker) !important;
  font-size: 1.45rem;
  font-size-adjust: none !important;
  font-weight: 400 !important;
  color: var(--verde-dark);
}

.gx-rule {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: start;
  gap: 12px;
  padding: 12px;
  border-radius: 16px;
}

.gx-rule.miss { background: #fff0e4; }
.gx-rule.secret { background: var(--verde-soft); }

.gx-rule-badge {
  display: grid;
  place-items: center;
  min-width: 54px;
  height: 46px;
  padding: 0 8px;
  border-radius: 14px;
  font-family: var(--f-marker);
  font-size: 1.6rem;
  line-height: 1;
  transform: rotate(-5deg);
}

.gx-rule.miss .gx-rule-badge { background: #ffd5b8; color: var(--mandarino-ink); }
.gx-rule.secret .gx-rule-badge { background: var(--verde-dark); color: var(--limone); }

.gx-rule p {
  font-size: .875rem;
  line-height: 1.5;
  color: var(--ink);
}

.gx-rule strong {
  display: block;
  font-weight: 700;
}

/* finestra della missione */
.gx-mdialog {
  width: min(480px, calc(100% - 16px));
  max-width: none;
  max-height: calc(100svh - 16px);
  margin: auto auto 8px;
  padding: 0;
  overflow-y: auto;
  border: 0;
  border-radius: 26px;
  background: var(--surface);
  box-shadow: 0 30px 60px -20px rgba(0, 0, 0, .45);
  color: var(--ink);
  overscroll-behavior: contain;
}

.gx-mdialog[open] {
  animation: gx-up .3s var(--ease);
}

.gx-mdialog::backdrop {
  background: rgba(20, 35, 26, .55);
  -webkit-backdrop-filter: blur(4px);
  backdrop-filter: blur(4px);
}

@media (min-width: 640px) {
  .gx-mdialog {
    margin: auto;
  }
}

.gx-mdialog-card {
  position: relative;
  display: grid;
  gap: 16px;
  padding: 22px 18px calc(18px + env(safe-area-inset-bottom));
}

.gx-mdialog-x {
  position: absolute;
  top: 10px;
  right: 10px;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 50%;
  background: #f1f5f2;
  color: var(--ink);
}

.gx-mdialog-top {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 14px;
  padding-right: 40px;
}

.gx-mdialog-art {
  display: grid;
  place-items: center;
  width: 88px;
  height: 88px;
  padding: 10px;
  border-radius: 24px;
  background: var(--tone-soft);
  color: var(--ink);
}

.gx-mdialog-art img {
  width: 100%;
  height: 100%;
  border-radius: 16px;
  object-fit: cover;
}

.gx-mdialog-kind {
  font-size: .75rem;
  font-weight: 600;
  color: var(--tone-ink);
}

.game .gx-mdialog h2 {
  margin: 2px 0 8px !important;
  font-family: var(--font-body) !important;
  font-size: 1.3rem;
  font-size-adjust: none !important;
  font-weight: 600 !important;
  line-height: 1.2;
}

.gx-mdialog-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.gx-pts,
.gx-state {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: .8125rem;
  font-weight: 700;
}

.gx-pts {
  background: var(--limone);
  color: var(--ink);
}

.gx-state {
  background: #eef2ef;
  font-weight: 600;
  color: var(--muted);
}

.gx-state.is-confermata { background: var(--verde-soft); color: var(--verde-dark); }
.gx-state.is-in_attesa { background: var(--mandarino-soft); color: var(--mandarino-ink); }
.gx-state.is-rifiutata,
.gx-state.is-annullata { background: var(--geranio-soft); color: var(--geranio-ink); }

.gx-goal {
  padding: 14px 16px;
  border-radius: var(--r-md);
  background: var(--tone-soft);
}

.game .gx-goal h3 {
  margin: 0 0 2px !important;
  font-family: var(--f-marker) !important;
  font-size: 1.35rem;
  font-size-adjust: none !important;
  font-weight: 400 !important;
  color: var(--tone-ink);
}

.gx-goal p {
  font-size: 1.0625rem;
  line-height: 1.5;
}

.gx-goal .gx-goal-time {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  font-size: .875rem;
  font-weight: 600;
  color: var(--tone-ink);
}

.game .gx-upload-title {
  margin: 0 !important;
  font-family: var(--font-body) !important;
  font-size: 1rem;
  font-size-adjust: none !important;
  font-weight: 600 !important;
}

.gx-note {
  padding: 12px 14px;
  border-radius: var(--r-sm);
  background: #f1f5f2;
  font-size: .9375rem;
  color: var(--muted);
}

.gx-note.warn {
  background: var(--geranio-soft);
  color: var(--geranio-ink);
}

.game-proof {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 10px 10px 12px;
  border-radius: 6px;
  background: #fff;
  box-shadow: 0 8px 22px -12px rgba(29, 42, 33, .5);
  transform: rotate(-1deg);
}

.game-proof img {
  width: 100%;
  max-height: 320px;
  border-radius: 3px;
  object-fit: cover;
  background: #eef2ef;
}

.game-proof figcaption {
  font-size: .875rem;
  color: var(--muted);
}

.game-upload {
  display: grid;
  gap: 8px;
}

.game-pick {
  position: relative;
  display: grid;
  place-items: center;
  gap: 6px;
  min-height: 160px;
  overflow: hidden;
  border: 2px dashed var(--accent);
  border-radius: var(--r-md);
  background: var(--accent-soft);
  font-weight: 600;
  color: var(--accent-ink);
  text-align: center;
  cursor: pointer;
}

.game-pick input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}

.game-pick:has(input:focus-visible) {
  outline: 3px solid var(--cielo);
  outline-offset: 2px;
}

.game-pick img {
  width: 100%;
  max-height: 320px;
  object-fit: cover;
}

.game-pick.has {
  border-style: solid;
  background: #fff;
}

.game-pick-empty {
  display: grid;
  justify-items: center;
  gap: 6px;
  padding: 16px;
}

.game-upload-actions {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 8px;
}

/* ---------- Eventi e malus ---------- */
.gx-sub {
  margin-bottom: 14px;
}

.gx-sub button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.game .game-event h3,
.game .game-malus-item h3 {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  text-wrap: pretty;
}

.game-eicon {
  display: inline-grid;
  flex-shrink: 0;
  place-items: center;
  width: 1.5em;
  height: 1.5em;
  font-size: 1em;
  line-height: 1;
  color: var(--accent-ink);
}

.game-eicon img {
  width: 1.4em;
  height: 1.4em;
  border-radius: 6px;
  object-fit: cover;
}

.game-event.chosen {
  border-color: var(--verde);
  box-shadow: 0 0 0 1px var(--verde), var(--shadow);
}

.game-event.happened.chosen {
  background: var(--verde-soft);
}

.game-event-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 14px;
}

.game-toggle,
.game-report {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 18px;
  border-radius: 999px;
  font-size: .9375rem;
  font-weight: 600;
  transition: background-color .2s, color .2s, border-color .2s;
}

.game-toggle {
  margin-left: auto;
  border: 1.5px solid var(--verde);
  background: #fff;
  color: var(--verde-dark);
}

.game-toggle[aria-pressed="true"] {
  background: var(--verde);
  color: #fff;
}

.game-report {
  border: 1.5px solid var(--line);
  background: #fff;
  color: var(--ink);
}

.game-report:not(:disabled):hover {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.game-toggle:disabled,
.game-report:disabled {
  opacity: .45;
  cursor: default;
}

.game-chosen-tag {
  flex-shrink: 0;
  margin-left: auto;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--verde-soft);
  font-size: .8125rem;
  font-weight: 700;
  color: var(--verde-dark);
}

.game-pending {
  display: grid;
  gap: 6px;
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}

.game-pending li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 8px 8px 12px;
  border-radius: var(--r-sm);
  background: var(--limone-soft);
  font-size: .875rem;
}

.game-pending .game-report {
  min-height: 38px;
  padding: 0 14px;
}

.game-target {
  margin-top: 12px;
}

.game-chronicle ul,
.game-history {
  display: grid;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.game-chronicle li,
.game-history li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 0;
  border-bottom: 1px solid var(--line);
}

.game-chronicle li:last-child,
.game-history li:last-child {
  border-bottom: 0;
}

.game-chronicle .what,
.game-history .what {
  display: grid;
  flex: 1;
  min-width: 0;
  font-size: .9375rem;
}

.game-chronicle small,
.game-history small {
  font-size: .8125rem;
  color: var(--muted);
}

/* ---------- Classifiche ---------- */
.game-segment {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 4px;
  border-radius: 14px;
  background: #e8efe9;
}

.game-segment.three {
  grid-template-columns: repeat(3, 1fr);
}

.game-segment button {
  min-height: 42px;
  padding: 0 8px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  font-size: .875rem;
  font-weight: 600;
  color: var(--muted);
  white-space: nowrap;
  transition: background-color .2s, color .2s, box-shadow .2s;
}

.game-segment button[aria-selected="true"] {
  background: #fff;
  box-shadow: 0 1px 3px rgba(29, 42, 33, .15);
  color: var(--verde-dark);
}

.game-live {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: .75rem;
  color: var(--muted);
}

.game-live span {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--verde);
  animation: live 2s infinite;
}

@keyframes live {
  50% { opacity: .25; }
}

/* classifica: frase "come sto andando", podio colorato con corona doodle, righe pulite */
.gx-lb {
  display: grid;
  gap: 14px;
}

.gx-you {
  flex-shrink: 0;
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--verde);
  font-size: .6875rem;
  font-weight: 700;
  line-height: 1.5;
  color: #fff;
}

/* ---------- Podio ---------- */
.gx-podium {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: end;
  gap: 6px;
  margin: 18px 0 0;
  padding: 0;
  list-style: none;
}

.gx-podium li {
  --tone: var(--cielo);
  --tone-soft: var(--cielo-soft);
  --tone-ink: var(--cielo-ink);
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  min-width: 0;
  text-align: center;
}

.gx-podium li.p1 { --tone: var(--limone); --tone-soft: var(--limone-soft); --tone-ink: var(--limone-ink); }
.gx-podium li.p3 { --tone: var(--mandarino); --tone-soft: var(--mandarino-soft); --tone-ink: var(--mandarino-ink); }

/* scintille doodle intorno al primo */
.gx-podium li.p1::before,
.gx-podium li.p1::after {
  content: "";
  position: absolute;
  background: var(--limone);
}

.gx-podium li.p1::before {
  top: 4px;
  left: 2px;
  width: 20px;
  height: 20px;
  -webkit-mask: var(--dd-spark) center / contain no-repeat;
  mask: var(--dd-spark) center / contain no-repeat;
}

.gx-podium li.p1::after {
  top: 26px;
  right: 4px;
  width: 16px;
  height: 16px;
  background: var(--geranio);
  -webkit-mask: var(--dd-star) center / contain no-repeat;
  mask: var(--dd-star) center / contain no-repeat;
}

.gx-podium-avatar {
  position: relative;
  display: grid;
  place-items: center;
  width: 58px;
  height: 58px;
  margin-bottom: 2px;
  border: 3px solid var(--tone);
  border-radius: 50%;
  background: var(--tone-soft);
  font-family: var(--f-marker);
  font-size: 1.7rem;
  line-height: 1;
  color: var(--tone-ink);
}

.gx-podium li.p1 .gx-podium-avatar {
  width: 72px;
  height: 72px;
  margin-top: 26px;
  font-size: 2.1rem;
}

.gx-podium li.me .gx-podium-avatar {
  box-shadow: 0 0 0 3px #fff, 0 0 0 6px var(--verde);
}

/* corona disegnata a mano */
.gx-crown {
  position: absolute;
  top: -31px;
  left: 50%;
  width: 46px;
  height: 33px;
  overflow: visible;
  transform: translateX(-50%) rotate(-9deg);
  fill: none;
  stroke: var(--ink);
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.gx-crown .fill {
  fill: var(--limone);
  stroke: none;
  transform: translate(2px, 2px);
}

.gx-crown circle {
  fill: var(--geranio);
}

.gx-podium-badge {
  position: absolute;
  right: -6px;
  bottom: -4px;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(29, 42, 33, .2);
  font-family: var(--font-body);
  font-size: .8rem;
}

.gx-podium-name {
  display: -webkit-box;
  max-width: 100%;
  overflow: hidden;
  font-size: .875rem;
  font-weight: 600;
  line-height: 1.25;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.gx-podium-pts {
  font-family: var(--f-marker);
  font-size: 1.55rem;
  line-height: 1;
}

.gx-podium-pts small {
  font-family: var(--font-body);
  font-size: .6875rem;
  color: var(--muted);
}

.gx-podium-step {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  height: 64px;
  margin-top: 6px;
  border-radius: 16px 16px 4px 4px;
  background: var(--tone);
}

.gx-podium li.p1 .gx-podium-step { height: 96px; }
.gx-podium li.p3 .gx-podium-step { height: 48px; }

/* bordo superiore "a pennarello" sul gradino */
.gx-podium-step::before {
  content: "";
  position: absolute;
  top: 8px;
  left: 14%;
  right: 14%;
  height: 8px;
  background: rgba(255, 255, 255, .55);
  -webkit-mask: var(--dd-squiggle) center / 100% 100% no-repeat;
  mask: var(--dd-squiggle) center / 100% 100% no-repeat;
}

.gx-podium-step b {
  margin-top: 8px;
  font-family: var(--f-marker);
  font-size: 2.3rem;
  font-weight: 400;
  line-height: 1;
  color: #fff;
}

.gx-podium li.p1 .gx-podium-step b {
  font-size: 2.9rem;
  color: var(--ink);
}

.gx-podium li.p3 .gx-podium-step b {
  color: var(--ink);
}

.gx-podium li {
  animation: gx-rise .5s var(--ease) both;
}

.gx-podium li.p1 { animation-delay: .12s; }
.gx-podium li.p3 { animation-delay: .22s; }

@keyframes gx-rise {
  from { opacity: 0; transform: translateY(16px); }
}

/* ---------- Gli altri ---------- */
.gx-rows {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.gx-rows li {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 58px;
  padding: 8px 12px 8px 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  background: var(--surface);
}

.gx-rows li.me {
  border-color: var(--verde);
  background: var(--verde-soft);
}

.gx-rows li.gap {
  margin-top: 16px;
}

.gx-rows li.gap::before {
  content: "···";
  position: absolute;
  top: -18px;
  left: 18px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: 2px;
  color: var(--muted);
}

.gx-rows-pos {
  flex-shrink: 0;
  width: 30px;
  font-family: var(--f-marker);
  font-size: 1.3rem;
  line-height: 1;
  text-align: center;
  color: var(--muted);
}

.gx-rows-pos small {
  font-size: .8rem;
}

.gx-rows-avatar {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: var(--tone-soft);
  font-family: var(--f-marker);
  font-size: 1.2rem;
  line-height: 1;
  color: var(--tone-ink);
}

.gx-rows li.me .gx-rows-avatar {
  background: var(--verde);
  color: #fff;
}

.gx-rows-name {
  display: grid;
  flex: 1;
  min-width: 0;
  line-height: 1.3;
}

.gx-rows-name strong,
.gx-rows-name small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gx-rows-name strong {
  font-weight: 600;
}

.gx-rows-name small {
  font-size: .75rem;
  color: var(--muted);
}

.gx-rows li.mate .gx-rows-name strong {
  color: var(--verde-dark);
}

.gx-rows-mv {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  font-size: .75rem;
  font-weight: 700;
}

.gx-rows-mv.up { color: var(--verde); }
.gx-rows-mv.down { color: var(--geranio-ink); }

.gx-rows-pts {
  flex-shrink: 0;
  min-width: 2ch;
  font-family: var(--f-marker);
  font-size: 1.6rem;
  line-height: 1;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.gx-rows-pts.neg {
  color: var(--geranio-ink);
}

.gx-rows li.flash {
  animation: gx-flash 1.6s ease-out;
}

@keyframes gx-flash {
  0% { background: var(--limone-soft); }
}

@media (prefers-reduced-motion: reduce) {
  .gx-podium li,
  .gx-rows li.flash { animation: none; }
}

.gx-lb-more {
  justify-self: center;
}

.rank-move { transition: transform .5s var(--ease); }
.rank-enter-active, .rank-leave-active { transition: opacity .3s; }
.rank-enter-from, .rank-leave-to { opacity: 0; }

/* classifica dentro la Home */
.gx-home-rank {
  display: grid;
  gap: 10px;
  padding: 16px 14px 14px;
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
}

.gx-home-rank > header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.game .gx-home-rank h2 {
  position: relative;
  display: inline-block;
  margin: 0 !important;
  font-family: var(--f-marker) !important;
  font-size: 1.7rem;
  font-size-adjust: none !important;
  font-weight: 400 !important;
  line-height: 1.1;
  color: var(--verde-dark);
}

.gx-home-rank > header small {
  font-size: .8125rem;
  font-weight: 600;
  color: var(--muted);
}

/* ---------- Profilo ---------- */
.game-profile dl {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  margin: 0;
}

.game-profile dt {
  font-size: .8125rem;
  color: var(--muted);
}

.game-profile dd {
  margin: 0;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.game-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.game-stat {
  display: grid;
  gap: 4px;
  padding: 16px;
}

.game-stat strong {
  font-family: var(--f-marker);
  font-size: 2.4rem;
  font-weight: 400;
  line-height: 1;
  color: var(--verde-dark);
}

.game-stat span {
  font-size: .8125rem;
  color: var(--muted);
}

/* ---------- Varie ---------- */
.game-refresh {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 26px auto 0;
  padding: 10px 16px;
  border: 0;
  border-radius: 999px;
  background: none;
  font-size: .875rem;
  font-weight: 500;
  color: var(--muted);
}

.game-refresh:hover {
  background: #e8efe9;
}

.game-toast {
  position: fixed;
  left: 50%;
  bottom: calc(var(--dock-h) + 24px + env(safe-area-inset-bottom));
  z-index: 60;
  max-width: calc(100% - 32px);
  padding: 12px 18px;
  border-radius: 14px;
  background: var(--verde-dark);
  box-shadow: 0 14px 30px -14px rgba(0, 0, 0, .5);
  font-size: .9375rem;
  font-weight: 500;
  color: #fff;
  text-align: center;
  opacity: 0;
  pointer-events: none;
  transform: translate(-50%, 12px);
  transition: opacity .25s, transform .25s var(--ease);
}

.game:not(.playing) .game-toast {
  bottom: 24px;
}

.game-toast.show {
  opacity: 1;
  transform: translate(-50%, 0);
}

@media (min-width: 700px) {
  .game-wrap {
    padding-top: 32px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rank-move,
  .rank-enter-active,
  .rank-leave-active,
  .delta-enter-active,
  .delta-leave-active,
  .gx-step-enter-active,
  .gx-step-leave-active,
  .gx-guide,
  .gx-guide-card,
  .game-podium li,
  .game-rank li.flash,
  .game-live span,
  .game-skeleton,
  .game-option.mine::before,
  .game-name.selected::before {
    transition: none;
    animation: none;
  }
}
.gx-home {
  margin-top: 14px;
}

/* ---------- Team sposa / team sposo ---------- */
.game {
  --sposa: #ef4a6f;
  --sposa-soft: #ffe1e8;
  --sposa-ink: #ab1d44;
  --sposo: #4c8df6;
  --sposo-soft: #e1ecff;
  --sposo-ink: #1f4fae;
}

.game.sec-sposi { --accent: var(--cielo); --accent-soft: var(--cielo-soft); --accent-ink: var(--cielo-ink); }

/* scelta del team (registrazione e pagina Inizio) */
.gx-team-choose {
  display: grid;
  gap: 10px;
  margin-top: 12px;
  border: 1.5px solid var(--limone);
  background: var(--limone-soft);
}

.game .gx-team-choose h2 {
  margin: 0 !important;
  font-family: var(--f-marker) !important;
  font-size: 1.6rem;
  font-size-adjust: none !important;
  font-weight: 400 !important;
  line-height: 1.1;
  color: var(--ink);
}

.gx-team-choose p {
  font-size: .9375rem;
  color: var(--muted);
}

.gx-team-pick {
  margin: 0;
  padding: 0;
  border: 0;
}

.gx-team-options {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.gx-team-opt {
  position: relative;
  display: grid;
  justify-items: center;
  gap: 4px;
  min-height: 104px;
  padding: 14px 8px;
  border: 2px solid var(--line);
  border-radius: var(--r-md);
  background: var(--surface);
  color: var(--ink);
  text-align: center;
  cursor: pointer;
  transition: border-color .2s, background-color .2s, transform .12s;
}

.gx-team-opt input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.gx-team-opt:has(input:focus-visible) {
  outline: 3px solid var(--cielo);
  outline-offset: 2px;
}

.gx-team-opt:active {
  transform: scale(.98);
}

.gx-team-emoji {
  font-size: 2.2rem;
  line-height: 1.1;
}

.gx-team-opt strong {
  font-weight: 600;
}

.gx-team-opt.sposa:hover,
.gx-team-opt.sposa.selected {
  border-color: var(--sposa);
  background: var(--sposa-soft);
}

.gx-team-opt.sposo:hover,
.gx-team-opt.sposo.selected {
  border-color: var(--sposo);
  background: var(--sposo-soft);
}

.gx-team-opt.selected::after {
  content: "";
  position: absolute;
  top: 8px;
  right: 8px;
  width: 20px;
  height: 20px;
  background: var(--verde);
  -webkit-mask: var(--dd-check) center / contain no-repeat;
  mask: var(--dd-check) center / contain no-repeat;
}

/* la sfida, nello stile della Home: etichetta nell'angolo, metà colorate con emoji tagliata, corda */
.gx-duel {
  position: relative;
  display: grid;
  gap: 10px;
  padding: 30px 14px 14px;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 24px;
  background: var(--surface);
  box-shadow: var(--shadow-lift);
}

.game .gx-duel-title {
  grid-area: auto;
  margin: 0 4px !important;
}

.gx-duel-sides {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.gx-duel-side {
  position: relative;
  display: grid;
  align-content: start;
  justify-items: start;
  gap: 0;
  min-height: 122px;
  padding: 12px 14px;
  overflow: hidden;
  border-radius: 18px;
  text-align: left;
}

.gx-duel-side.sposa { background: #ffc9d5; color: var(--sposa-ink); }
.gx-duel-side.sposo { background: #c7dbff; color: var(--sposo-ink); }
.gx-duel-side.sposa.me { box-shadow: inset 0 0 0 2.5px var(--sposa); }
.gx-duel-side.sposo.me { box-shadow: inset 0 0 0 2.5px var(--sposo); }
.gx-duel-side.sposo {
  justify-items: end;
  text-align: right;
}

/* chi è in testa ha la stellina accanto al nome */
.gx-duel-side.lead .gx-duel-name::after {
  content: "";
  display: inline-block;
  width: 14px;
  height: 14px;
  margin: 0 4px;
  background: currentColor;
  vertical-align: -2px;
  -webkit-mask: var(--dd-star) center / contain no-repeat;
  mask: var(--dd-star) center / contain no-repeat;
}

.gx-duel-side.sposo.lead .gx-duel-name::after {
  order: -1;
}

.gx-duel-name {
  font-size: .75rem;
  font-weight: 700;
}

.gx-duel-side strong {
  position: relative;
  z-index: 0;
  margin-top: 2px;
  font-family: var(--f-marker);
  font-size: 3.2rem;
  font-weight: 400;
  line-height: 1;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

/* pennellata bianca sotto il numero */
.gx-duel-side strong::after {
  content: "";
  position: absolute;
  left: -5px;
  right: -5px;
  bottom: 4px;
  z-index: -1;
  height: 14px;
  border-radius: 6px 12px 8px 14px;
  background: rgba(255, 255, 255, .7);
  transform: rotate(-3deg);
}

.gx-duel-side small {
  font-size: .75rem;
  font-weight: 600;
}

/* emoji grande, tagliata dal bordo */
.gx-duel-emoji {
  position: absolute;
  bottom: -16px;
  font-size: 4.4rem;
  line-height: 1;
  pointer-events: none;
}

/* speculari: le due emoji stanno verso il centro e si guardano */
.gx-duel-side.sposa .gx-duel-emoji { right: -12px; transform: rotate(-12deg); }
.gx-duel-side.sposo .gx-duel-emoji { left: -12px; transform: scaleX(-1) rotate(-12deg); }

/* VS disegnato al centro, tra le due metà */
.gx-duel-vs {
  position: absolute;
  top: 30px;
  left: 50%;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border: 3px solid #fff;
  border-radius: 50%;
  background: var(--ink);
  font-family: var(--f-marker);
  font-size: 1.1rem;
  color: var(--limone);
  transform: translate(-50%, -50%) rotate(-8deg);
}

/* tiro alla fune: la parte rosa è la quota della sposa */
.gx-duel-rope {
  position: relative;
  height: 12px;
  margin: 6px 8px 0;
  border-radius: 999px;
  background: var(--sposo);
}

.gx-duel-rope .sposa {
  display: block;
  height: 100%;
  border-radius: 999px 0 0 999px;
  background: var(--sposa);
  transition: width .8s var(--ease);
}

.gx-duel-rope .knot {
  position: absolute;
  top: 50%;
  width: 22px;
  height: 22px;
  border: 3px solid var(--ink);
  border-radius: 50%;
  background: var(--limone);
  transform: translate(-50%, -50%);
  transition: left .8s var(--ease);
}

.gx-duel-me {
  font-size: .875rem;
  font-weight: 600;
  text-align: center;
  color: var(--muted);
}

/* intestazione delle Missioni: i riquadri colorati fanno da schede */
.gx-me-chip.miss { --chip-bg: #ffd5b8; --chip-ink: var(--mandarino-ink); }
.gx-me-chip.secret { --chip-bg: var(--verde-dark); --chip-ink: rgba(255, 255, 255, .8); color: #fff; }

.gx-me-chip[aria-selected="false"] {
  opacity: .6;
}

.gx-me-chip[aria-selected="true"] {
  box-shadow: 0 0 0 2.5px var(--surface), 0 0 0 5px var(--ink);
}

.gx-phead .gx-me-score span {
  white-space: nowrap;
}

/* azioni degli sposi: tessere del bingo, come quelle delle missioni.
   Cartella colorata per gruppo (verde = fanno guadagnare, lampone = fanno perdere),
   tessere scure e chiare alternate, testo a mano, doodle variabili, emoji inclinata nell'angolo.
   In alto: punti a sinistra, bandierina "è successo!" a destra. */
.gx-acts {
  --a-dark: #1e5a3e;
  --a-light: #effaf3;
  display: grid;
  gap: 10px;
  padding: 10px;
  border-radius: 24px;
  background: #cfe8d8;
  box-shadow: var(--shadow-lift);
}

.gx-acts.neg {
  --a-dark: #8f1d3b;
  --a-light: #fff0f3;
  background: #ffd3dd;
}

.gx-acts + .gx-acts {
  margin-top: 6px;
}

.game .gx-acts-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 2px 6px 0 !important;
  font-family: var(--f-marker) !important;
  font-size: 1.45rem;
  font-size-adjust: none !important;
  font-weight: 400 !important;
  color: var(--a-dark);
}

.gx-acts-title::before {
  content: "";
  width: 18px;
  height: 18px;
  background: currentColor;
  -webkit-mask: var(--dd-spark) center / contain no-repeat;
  mask: var(--dd-spark) center / contain no-repeat;
}

.gx-acts-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.gx-act {
  --t-bg: var(--a-dark);
  --t-fg: var(--a-light);
  position: relative;
  height: 162px;
  padding: 10px;
  overflow: hidden;
  border-radius: 14px;
  background: var(--t-bg);
  color: var(--t-fg);
}

.gx-act.light {
  --t-bg: var(--a-light);
  --t-fg: var(--a-dark);
}

/* cucitura tratteggiata */
.gx-act::before {
  content: "";
  position: absolute;
  inset: 5px;
  border: 1.5px dashed currentColor;
  border-radius: 10px;
  opacity: .4;
  pointer-events: none;
}

/* punti: adesivo tondo in alto a sinistra */
.gx-act-pts {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 2;
  display: grid;
  place-items: center;
  min-width: 36px;
  height: 36px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--limone);
  box-shadow: 0 2px 5px rgba(0, 0, 0, .18);
  font-family: var(--f-marker);
  font-size: 1.1rem;
  line-height: 1;
  color: var(--ink);
  transform: rotate(-8deg);
}

.gx-act.light .gx-act-pts {
  background: var(--geranio);
  color: #fff;
  transform: rotate(8deg);
}

/* è successo!: solo icona, in alto a destra */
.gx-act-flag {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border: 0;
  border-radius: 50%;
  background: var(--t-fg);
  box-shadow: 0 2px 6px rgba(0, 0, 0, .2);
  color: var(--t-bg);
  transition: transform .12s;
}

.gx-act-flag:not(:disabled):active { transform: scale(.92); }
.gx-act-flag:disabled { opacity: .5; }
.gx-act.asking .gx-act-flag { box-shadow: 0 0 0 3px var(--limone); }

/* il testo, scritto a mano */
.gx-act-text {
  position: relative;
  z-index: 1;
  display: -webkit-box;
  margin: 46px 0 0;
  padding: 0 2px;
  overflow: hidden;
  font-family: var(--f-marker);
  font-size: 1.12rem;
  line-height: 1.05;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
}

/* emoji grande, inclinata, nell'angolo (a destra o a sinistra) */
.gx-act-art {
  position: absolute;
  right: -8px;
  bottom: -10px;
  z-index: 0;
  display: grid;
  place-items: center;
  width: 70px;
  height: 70px;
  font-size: 3.2rem;
  line-height: 1;
  color: inherit;
  transform: rotate(-12deg);
  pointer-events: none;
}

.gx-act.art-left .gx-act-art {
  right: auto;
  left: -8px;
  transform: rotate(12deg);
}

.gx-act-art img {
  width: 58px;
  height: 58px;
  border-radius: 14px;
  object-fit: cover;
}

/* segnalazioni in corso: striscia in basso */
.gx-act-pending {
  position: absolute;
  left: 7px;
  right: 7px;
  bottom: 7px;
  z-index: 3;
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.gx-act-pending li {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 4px 4px 4px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, .92);
  font-size: .7rem;
  color: var(--ink);
}

.gx-act-pending .who {
  overflow: hidden;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gx-dots {
  display: flex;
  gap: 3px;
  margin-right: auto;
}

.gx-dots i {
  width: 7px;
  height: 7px;
  border: 1.5px solid var(--limone-ink);
  border-radius: 50%;
}

.gx-dots i.on {
  background: var(--limone-ink);
}

.gx-act-confirm {
  min-height: 26px;
  padding: 0 8px;
  border: 0;
  border-radius: 999px;
  background: var(--limone);
  font-size: .68rem;
  font-weight: 700;
  color: var(--ink);
}

.gx-act-done {
  padding-right: 6px;
  font-weight: 700;
  color: var(--verde-dark);
}

/* chi l'ha fatto: due pulsanti con le icone in basso, la tessera non cambia dimensione */
.gx-act-choose {
  position: absolute;
  left: 7px;
  right: 7px;
  bottom: 7px;
  z-index: 4;
  display: flex;
  justify-content: center;
  gap: 6px;
  padding: 5px;
  border-radius: 999px;
  background: rgba(255, 255, 255, .95);
  box-shadow: 0 4px 12px -4px rgba(0, 0, 0, .3);
}

.gx-act-choose button {
  display: grid;
  place-items: center;
  width: 44px;
  height: 36px;
  border: 0;
  border-radius: 999px;
  font-size: 1.3rem;
  line-height: 1;
  transition: transform .12s;
}

.gx-act-choose button:active { transform: scale(.94); }
.gx-act-choose .sposa { background: #ffc9d5; box-shadow: inset 0 0 0 2px var(--sposa); }
.gx-act-choose .sposo { background: #c7dbff; box-shadow: inset 0 0 0 2px var(--sposo); }

.gx-act-choose .x {
  width: 30px;
  background: #eef2ef;
  color: var(--muted);
}

/* sposo o sposa? */
.gx-q-head {
  display: grid;
  gap: 6px;
  padding: 0 4px;
  font-size: .9375rem;
  color: var(--muted);
}

.gx-q-head strong {
  color: var(--ink);
}

.gx-q-head .gx-bar span {
  background: linear-gradient(90deg, var(--sposa), var(--sposo));
}

/* le carte: a mezza larghezza dentro una cartella, neutre finché gli sposi non rispondono.
   Prima della risposta si girano: sul retro si scommette (sposa, sposo, in disaccordo). */
.gx-q-rules {
  font-size: .8125rem;
  color: var(--muted);
}

.gx-q-rules strong {
  color: var(--ink);
}

.gx-questions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin: 0;
  padding: 10px;
  border-radius: 24px;
  background: #e6ebe7;
  box-shadow: var(--shadow-lift);
  list-style: none;
}

.gx-q {
  --q-bg: #f7f8f7;
  --q-fg: #5b6a60;
  position: relative;
  height: 164px;
  perspective: 900px;
}

.gx-q.is-sposa { --q-bg: #ffc9d5; --q-fg: var(--sposa-ink); }
.gx-q.is-sposo { --q-bg: #c7dbff; --q-fg: var(--sposo-ink); }
.gx-q.is-entrambi { --q-fg: var(--ink); }

.gx-q-flip {
  position: relative;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  transition: transform .55s var(--ease);
}

.gx-q.flipped .gx-q-flip {
  transform: rotateY(180deg);
}

.gx-q-front,
.gx-q-back {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: 14px;
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
}

/* ---------- fronte ---------- */
.gx-q-front {
  display: block;
  padding: 10px;
  border: 0;
  background: var(--q-bg);
  color: var(--q-fg);
  text-align: left;
  transition: background-color .4s, color .4s, transform .12s;
}

.gx-q.is-attesa .gx-q-front:active { transform: scale(.97); }
.gx-q:not(.is-attesa) .gx-q-front { cursor: default; }

.gx-q.is-entrambi .gx-q-front {
  background: linear-gradient(135deg, #ffc9d5 0 50%, #c7dbff 50% 100%);
}

/* in disaccordo: resta neutra, con un tratteggio diagonale */
.gx-q.is-disaccordo .gx-q-front {
  background:
    repeating-linear-gradient(135deg, transparent 0 9px, rgba(29, 42, 33, .05) 9px 18px),
    var(--q-bg);
}

/* cucitura tratteggiata: ancora da svelare */
.gx-q-front::before,
.gx-q-back::before {
  content: "";
  position: absolute;
  inset: 5px;
  border: 1.5px dashed currentColor;
  border-radius: 10px;
  opacity: .35;
  pointer-events: none;
}

.gx-q.is-sposa .gx-q-front::before,
.gx-q.is-sposo .gx-q-front::before,
.gx-q.is-entrambi .gx-q-front::before {
  display: none;
}

/* punti: adesivo tondo in alto a sinistra */
.gx-q-pts {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 2;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: #e3e8e4;
  font-family: var(--f-marker);
  font-size: 1.05rem;
  line-height: 1;
  color: var(--muted);
  transform: rotate(-8deg);
}

.gx-q:not(.is-attesa):not(.is-disaccordo) .gx-q-pts {
  background: #fff;
  box-shadow: 0 2px 5px rgba(0, 0, 0, .15);
  color: var(--q-fg);
}

/* "+2 per te": adesivo in alto a destra */
.gx-q-me {
  position: absolute;
  top: 10px;
  right: 8px;
  z-index: 2;
  padding: 3px 8px;
  border-radius: 999px;
  background: var(--verde);
  font-size: .6875rem;
  font-weight: 700;
  color: #fff;
  transform: rotate(5deg);
}

.gx-q-me.neg {
  background: var(--geranio);
}

.gx-q-text {
  position: relative;
  z-index: 1;
  display: -webkit-box;
  margin-top: 38px;
  padding: 0 2px;
  overflow: hidden;
  font-family: var(--f-marker);
  font-size: 1.15rem;
  line-height: 1.05;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  max-height: 3.2em;
}

.gx-q.is-attesa .gx-q-text,
.gx-q.is-disaccordo .gx-q-text {
  color: var(--ink);
  opacity: .8;
}

.gx-q-result {
  position: absolute;
  left: 10px;
  bottom: 10px;
  z-index: 2;
  max-width: 72%;
  overflow: hidden;
  font-size: .72rem;
  font-weight: 700;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gx-q-result b {
  margin-left: 2px;
  font-size: .85rem;
}

.gx-q:not(.is-attesa):not(.is-disaccordo) .gx-q-result {
  padding: 3px 9px;
  border-radius: 10px;
  background: rgba(255, 255, 255, .88);
}

.gx-q.is-attesa .gx-q-result {
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--ink);
  color: #fff;
}

.gx-q-result b.win { color: var(--verde); }
.gx-q-result b.lose { color: var(--geranio); }

/* icona grande inclinata: ? (o la tua scommessa) in attesa, poi 👰 / 🤵 / tutti e due / 🤷 */
.gx-q-art {
  position: absolute;
  right: -8px;
  bottom: -10px;
  z-index: 0;
  font-size: 3.2rem;
  line-height: 1;
  transform: rotate(-12deg);
  pointer-events: none;
}

.gx-q.is-attesa .gx-q-art {
  opacity: .5;
}

.gx-q.is-entrambi .gx-q-art {
  font-size: 2.4rem;
  letter-spacing: -10px;
}

.gx-q.is-disaccordo .gx-q-art {
  opacity: .55;
  filter: grayscale(.4);
}

/* ---------- retro: la scommessa ---------- */
.gx-q-back {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 10px;
  background: var(--ink);
  color: #fff;
  transform: rotateY(180deg);
}

/* scintilla gialla nell'angolo */
.gx-q-back::after {
  content: "";
  position: absolute;
  top: 9px;
  right: 10px;
  width: 18px;
  height: 18px;
  background: var(--limone);
  -webkit-mask: var(--dd-spark) center / contain no-repeat;
  mask: var(--dd-spark) center / contain no-repeat;
}

.gx-q-back > * {
  position: relative;
  z-index: 1;
}

.gx-q-back-title {
  margin: 0 0 1px 2px;
  font-family: var(--f-marker);
  font-size: 1.1rem;
  line-height: 1;
  color: var(--limone);
  cursor: pointer;
}

.gx-q-bet {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding: 0 10px;
  border: 0;
  border-radius: 999px;
  background: rgba(255, 255, 255, .12);
  font-size: .78rem;
  font-weight: 700;
  color: #fff;
  text-align: left;
  transition: background-color .2s, transform .12s;
}

.gx-q-bet b {
  font-size: 1.05rem;
  font-weight: 400;
}

.gx-q-bet:not(:disabled):active { transform: scale(.97); }
.gx-q-bet.sposa.on { background: #ffc9d5; color: var(--sposa-ink); }
.gx-q-bet.sposo.on { background: #c7dbff; color: var(--sposo-ink); }
.gx-q-bet.disaccordo.on { background: #fff; color: var(--ink); }
.gx-q-bet:disabled { opacity: .5; }

@media (prefers-reduced-motion: reduce) {
  .gx-q-flip { transition: none; }
}

/* pagina Inizio: riquadro della sfida, azioni rapide */
.gx-hello-note {
  margin-top: 12px;
  color: var(--muted);
}

.gx-tile.wide {
  grid-column: 1 / -1;
  min-height: 0;
}

.gx-mini-duel {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 1.1rem;
}

.gx-mini-duel strong {
  font-family: var(--f-marker);
  font-size: 2rem;
  font-weight: 400;
  line-height: 1;
}

.gx-mini-duel .me strong {
  text-decoration: underline;
  text-decoration-color: var(--limone);
  text-decoration-thickness: 4px;
  text-underline-offset: 3px;
}

.gx-mini-duel .vs {
  font-family: var(--f-marker);
  font-size: .95rem;
  color: var(--muted);
}

.gx-quick-wrap {
  display: grid;
  gap: 8px;
}

.game .gx-quick-wrap h3 {
  margin: 4px 2px 0 !important;
  font-family: var(--font-body) !important;
  font-size: 1rem;
  font-size-adjust: none !important;
  font-weight: 600 !important;
}

.gx-quick-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.gx-quick-row.single {
  grid-template-columns: 1fr;
}

.gx-quick-row .gx-quick {
  grid-template-columns: auto 1fr;
  gap: 10px;
  padding: 12px;
}

.gx-quick-icon.sposi {
  width: auto;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--cielo-soft);
  font-size: 1.05rem;
  letter-spacing: -2px;
}

.gx-quick-row .gx-quick:first-child {
  border-color: var(--cielo);
}

/* ---------- Intestazioni compatte (Missioni e Il tuo team) ---------- */
.gx-head,
.gx-score {
  display: grid;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 20px;
  background: var(--surface);
  box-shadow: var(--shadow);
}

/* schede delle missioni: due pillole */
.gx-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

.gx-tabs button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 10px;
  border: 1.5px solid var(--line);
  border-radius: 14px;
  background: var(--surface);
  font-size: .875rem;
  font-weight: 600;
  color: var(--muted);
  transition: background-color .2s, border-color .2s, color .2s;
}

.gx-tabs b {
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(29, 42, 33, .07);
  font-size: .75rem;
  font-variant-numeric: tabular-nums;
}

.gx-tabs .miss[aria-selected="true"] {
  border-color: #ffd5b8;
  background: #ffd5b8;
  color: var(--mandarino-ink);
}

.gx-tabs .secret[aria-selected="true"] {
  border-color: var(--verde-dark);
  background: var(--verde-dark);
  color: #fff;
}

.gx-tabs [aria-selected="true"] b {
  background: rgba(255, 255, 255, .55);
  color: inherit;
}

.gx-tabs .secret[aria-selected="true"] b {
  background: rgba(255, 255, 255, .18);
}

.gx-head-progress {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0 2px;
}

.gx-head-progress .gx-bar {
  margin: 0;
}

.gx-head-progress.schedina .gx-bar span { background: var(--mandarino); }
.gx-head-progress.segrete .gx-bar span { background: var(--verde); }

.gx-head-progress small {
  font-size: .8125rem;
  color: var(--muted);
}

.gx-head-progress strong {
  color: var(--ink);
}

/* tabellone del team: una riga, speculare */
.gx-score-row {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 38px;
}

.gx-score-side {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 8px 10px;
  border-radius: 14px;
}

.gx-score-side.sposa { background: #ffe1e8; color: var(--sposa-ink); }
.gx-score-side.sposo { justify-content: flex-end; background: #e1ecff; color: var(--sposo-ink); text-align: right; }
.gx-score-side.sposa.me { box-shadow: inset 0 0 0 2px var(--sposa); }
.gx-score-side.sposo.me { box-shadow: inset 0 0 0 2px var(--sposo); }

.gx-score-emoji {
  flex-shrink: 0;
  font-size: 1.6rem;
  line-height: 1;
}

.gx-score-name {
  display: grid;
  flex: 1;
  min-width: 0;
  line-height: 1.15;
}

.gx-score-name strong {
  overflow: hidden;
  font-size: .875rem;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gx-score-name small {
  font-size: .6875rem;
  opacity: .8;
}

.gx-score-pts {
  flex-shrink: 0;
  font-family: var(--f-marker);
  font-size: 2rem;
  font-weight: 400;
  line-height: 1;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

/* chi è in testa: numero sottolineato in giallo */
.gx-score-side.lead .gx-score-pts {
  text-decoration: underline;
  text-decoration-color: var(--limone);
  text-decoration-thickness: 4px;
  text-underline-offset: 3px;
}

.gx-score-vs {
  position: absolute;
  top: 50%;
  left: 50%;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border: 2px solid #fff;
  border-radius: 50%;
  background: var(--ink);
  font-family: var(--f-marker);
  font-size: .85rem;
  color: var(--limone);
  transform: translate(-50%, -50%);
}

.gx-score .gx-duel-rope {
  height: 6px;
  margin: 2px 4px;
}

.gx-score .gx-duel-rope .knot {
  width: 14px;
  height: 14px;
  border-width: 2.5px;
}

.gx-score-foot {
  margin: 0;
  font-size: .8125rem;
  text-align: center;
  color: var(--muted);
}

.gx-score-foot strong {
  color: var(--ink);
}

</style>
