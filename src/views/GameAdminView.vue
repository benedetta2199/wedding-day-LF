<script setup>
import { computed, onMounted, ref } from 'vue'
import GameAdminOverview from '@/components/game/admin/GameAdminOverview.vue'
import GameAdminEvents from '@/components/game/admin/GameAdminEvents.vue'
import GameAdminPredictions from '@/components/game/admin/GameAdminPredictions.vue'
import GameAdminTables from '@/components/game/admin/GameAdminTables.vue'
import GameAdminContents from '@/components/game/admin/GameAdminContents.vue'
import GameAdminPlayers from '@/components/game/admin/GameAdminPlayers.vue'
import GameAdminPhotos from '@/components/game/admin/GameAdminPhotos.vue'
import GameAdminLog from '@/components/game/admin/GameAdminLog.vue'
import GameAdminSposi from '@/components/game/admin/GameAdminSposi.vue'
import { adminCall, gameErrorMessage } from '@/lib/gameApi'
import { wedding } from '@/config/wedding'
import { FEATURES } from '@/config/gameFeatures'

// Font "pennarello" del gioco per i titoli (come nella pagina /game)
if (typeof document !== 'undefined' && !document.getElementById('doodle-fonts')) {
  const link = document.createElement('link')
  link.id = 'doodle-fonts'
  link.rel = 'stylesheet'
  link.href = 'https://fonts.googleapis.com/css2?family=Caveat+Brush&display=swap'
  document.head.appendChild(link)
}
import AppIcon from '@/components/AppIcon.vue'

// Stessa password (e stessa memoria di sessione) della dashboard /admin
const STORAGE_KEY = 'smAdminPassword'

const password = ref('')
const data = ref(null)
const busy = ref(false)
const error = ref('')
const notice = ref('')
const tab = ref('panoramica')

const pending = computed(() => (data.value ? data.value.giocate.filter(g => g.stato === 'in_attesa').length : 0))
// segnalazioni di eventi/malus non ancora diventate attivazioni (gruppi contenuto + bersaglio)
const reportsOf = tipi => {
  if (!data.value) return 0
  const ids = new Set(data.value.contenuti.filter(c => tipi.includes(c.tipo)).map(c => c.id))
  return new Set(data.value.segnalazioni.filter(s => !s.attivazione && ids.has(s.contenuto)).map(s => `${s.contenuto}|${s.bersaglio}`)).size
}
const reports = computed(() => reportsOf(['evento', 'malus']))
const reportsSposi = computed(() => reportsOf(['azione']))

// Sezioni della sala di regia, raggruppate: il gioco in corso, i contenuti, gli strumenti
const TABS = computed(() => [
  { id: 'panoramica', label: 'Panoramica', icon: 'grid', group: 'Gioco', badge: pending.value, hint: 'missioni da verificare' },
  { id: 'giocatori', label: 'Giocatori', icon: 'users', group: 'Gioco' },
  { id: 'tavoli', label: 'Tavoli e QR', icon: 'table', group: 'Gioco' },
  { id: 'pronostici', label: 'Pronostici', icon: 'ballot', group: 'Contenuti', off: !FEATURES.pronostici },
  { id: 'contenuti', label: 'Missioni', icon: 'target', group: 'Contenuti' },
  { id: 'sposi', label: 'Team sposi', icon: 'heart', group: 'Contenuti', badge: reportsSposi.value, hint: 'segnalazioni in corso' },
  { id: 'eventi', label: 'Eventi e malus', icon: 'sparkles', group: 'Contenuti', badge: reports.value, hint: 'segnalazioni in corso', off: !FEATURES.eventi && !FEATURES.malus },
  { id: 'foto', label: 'Foto', icon: 'image', group: 'Strumenti' },
  { id: 'registro', label: 'Registro', icon: 'history', group: 'Strumenti' }
])
const GROUPS = ['Gioco', 'Contenuti', 'Strumenti']
const current = computed(() => TABS.value.find(t => t.id === tab.value))

function openTab(id) {
  tab.value = id
  window.scrollTo({ top: 0 })
}

// Galleria completa per la moderazione (letta a parte: non fa parte dello stato del gioco)
const loadGallery = async () => (await adminCall(password.value, 'galleria')).galleria

function readStored() {
  try { return sessionStorage.getItem(STORAGE_KEY) || '' } catch { return '' }
}
function store(value) {
  try {
    if (value) sessionStorage.setItem(STORAGE_KEY, value)
    else sessionStorage.removeItem(STORAGE_KEY)
  } catch { /* storage non disponibile */ }
}

async function login(pw = password.value) {
  if (!pw || busy.value) return
  busy.value = true
  error.value = ''
  try {
    data.value = await adminCall(pw, 'stato')
    password.value = pw
    store(pw)
  } catch (e) {
    error.value = gameErrorMessage(e)
    if (e.code === 'unauthorized') store('')
  } finally {
    busy.value = false
  }
}

// Ogni operazione admin restituisce lo stato completo aggiornato.
// Restituisce true se è andata bene (i form possono chiudersi).
async function run(op, payload = {}, success = '') {
  if (busy.value) return false
  busy.value = true
  error.value = ''
  try {
    data.value = await adminCall(password.value, op, payload)
    if (success) flash(success)
    return true
  } catch (e) {
    error.value = gameErrorMessage(e)
    if (e.code === 'unauthorized') logout()
    return false
  } finally {
    busy.value = false
  }
}

let noticeTimer
function flash(message) {
  notice.value = message
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (notice.value = ''), 3000)
}

function logout() {
  store('')
  password.value = ''
  data.value = null
}

const time = t => (t ? new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '')

onMounted(() => {
  const saved = readStored()
  if (saved) login(saved)
})
</script>

<template>
  <main class="admin gadmin">
    <!-- Accesso -->
    <section v-if="!data" class="glogin">
      <div class="glogin-card">
        <img class="glogin-logo" :src="wedding.logo" alt="" width="64" height="64">
        <h1>Sala di regia</h1>
        <p class="muted">Area riservata agli sposi. Usa la password della dashboard RSVP.</p>
        <form @submit.prevent="login()">
          <label class="f" for="game-admin-password">Password</label>
          <div class="glogin-field">
            <AppIcon name="lock" :size="18" />
            <input id="game-admin-password" v-model="password" type="password" autocomplete="current-password" required>
          </div>
          <button type="submit" class="primary big" :disabled="busy">{{ busy ? 'Verifica…' : 'Entra' }}</button>
        </form>
        <p class="error" role="alert">{{ error }}</p>
      </div>
    </section>

    <div v-else class="gshell">
      <!-- Navigazione: laterale su desktop, in alto su telefono -->
      <aside class="gside">
        <div class="gbrand">
          <img :src="wedding.logo" alt="" width="36" height="36">
          <span>
            <strong>Gioco degli invitati</strong>
            <small>{{ wedding.names }}</small>
          </span>
        </div>

        <nav class="gnav" aria-label="Sezioni">
          <template v-for="g in GROUPS" :key="g">
            <span class="gnav-group">{{ g }}</span>
            <button
              v-for="t in TABS.filter(x => x.group === g)"
              :key="t.id"
              type="button"
              :aria-current="tab === t.id ? 'page' : undefined"
              @click="openTab(t.id)"
            >
              <AppIcon :name="t.icon" :size="19" />
              <span class="gnav-label">{{ t.label }}</span>
              <span v-if="t.badge" class="gnav-badge" :aria-label="`${t.badge} ${t.hint}`">{{ t.badge }}</span>
              <span v-else-if="t.off" class="gnav-off" title="Nascosto ai giocatori (config/gameFeatures.js)">nascosto</span>
            </button>
          </template>
        </nav>

        <div class="gside-foot">
          <RouterLink class="gside-link" to="/admin"><AppIcon name="heart" :size="17" /> Risposte RSVP</RouterLink>
          <button type="button" class="gside-link" @click="logout"><AppIcon name="logout" :size="17" /> Esci</button>
        </div>
      </aside>

      <div class="gmain">
        <header class="gtop">
          <div>
            <h1>{{ current.label }}</h1>
            <p class="muted">
              <span class="glive" aria-hidden="true"></span>
              Dati aggiornati alle {{ time(data.aggiornato) }}
            </p>
          </div>
          <button type="button" class="gtop-refresh" :disabled="busy" @click="run('stato')">
            <AppIcon name="refresh" :size="17" :class="{ spin: busy }" />
            {{ busy ? 'Aggiorno…' : 'Aggiorna' }}
          </button>
        </header>

        <p v-if="error" class="error banner" role="alert"><AppIcon name="alert" :size="18" /> {{ error }}</p>

        <div class="body">
          <GameAdminOverview v-if="tab === 'panoramica'" :data="data" :busy="busy" :run="run" />
          <GameAdminPredictions v-else-if="tab === 'pronostici'" :data="data" :busy="busy" :run="run" />
          <GameAdminTables v-else-if="tab === 'tavoli'" :data="data" :busy="busy" :run="run" />
          <GameAdminContents v-else-if="tab === 'contenuti'" :data="data" :busy="busy" :run="run" />
          <GameAdminSposi v-else-if="tab === 'sposi'" :data="data" :busy="busy" :run="run" />
          <GameAdminEvents v-else-if="tab === 'eventi'" :data="data" :busy="busy" :run="run" />
          <GameAdminPhotos v-else-if="tab === 'foto'" :data="data" :busy="busy" :run="run" :load="loadGallery" />
          <GameAdminLog v-else-if="tab === 'registro'" :data="data" />
          <GameAdminPlayers v-else :data="data" :busy="busy" :run="run" />
        </div>
      </div>
    </div>

    <p class="notice" :class="{ show: notice }" role="status"><AppIcon name="check" :size="17" /> {{ notice }}</p>
  </main>
</template>

<style>
/* =====================================================================
   Sala di regia del gioco (non scoped: vale anche per components/game/admin)
   Stesso stile della pagina /game: bianco e verde, accenti colorati, titoli a pennarello,
   angoli morbidi, pulsanti a pillola, qualche doodle. Barra laterale verde bosco.
   ===================================================================== */
.gadmin {
  /* palette del gioco */
  --verde: #2f7a55;
  --verde-dark: #1e5a3e;
  --verde-soft: #e4f1e8;
  --verde-line: #d3e4d8;
  --limone: #ffc83d;   --limone-soft: #fff4cf;   --limone-ink: #7a5600;
  --geranio: #ef4a6f;  --geranio-soft: #ffe1e8;  --geranio-ink: #ab1d44;
  --cielo: #4c8df6;    --cielo-soft: #e1ecff;    --cielo-ink: #1f4fae;
  --mandarino: #ff8a3d; --mandarino-soft: #ffe8d6; --mandarino-ink: #9c4509;
  --f-marker: "Caveat Brush", "Segoe Print", cursive;
  --dd-squiggle: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 14' fill='none' stroke='black' stroke-width='3.4' stroke-linecap='round'%3E%3Cpath d='M3 9C13 3 22 3 32 8s20 5 30-1 20-6 30-1 18 5 25-1'/%3E%3C/svg%3E");
  --dd-spark: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='M12 3v5M12 16v5M3 12h5M16 12h5M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18'/%3E%3C/svg%3E");
  --dd-star: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.9' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 2.5l2.6 6.4 6.9.6-5.3 4.4 1.7 6.8L12 17l-5.9 3.7 1.7-6.8-5.3-4.4 6.9-.6z'/%3E%3C/svg%3E");
  --dd-loop: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 24' fill='none' stroke='black' stroke-width='2.4' stroke-linecap='round'%3E%3Cpath d='M2 18c8-1 14-6 15-11 1-4-3-5-5-2-3 5 4 11 12 10 9-1 14-9 20-10 4-1 8 1 12 3'/%3E%3C/svg%3E");

  /* token dell'admin, mappati sulla palette del gioco */
  --admin-bg: #f4f8f3;
  --admin-surface: #ffffff;
  --admin-surface-2: #f2f7f3;
  --admin-ink: #1d2a21;
  --admin-ink-2: #3d4d42;
  --admin-muted: #536257;
  --admin-line: #e2ebe4;
  --admin-line-2: #d3e4d8;
  --admin-ok: var(--verde);
  --admin-ok-bg: var(--verde-soft);
  --admin-warn: var(--mandarino-ink);
  --admin-warn-bg: var(--mandarino-soft);
  --admin-bad: var(--geranio-ink);
  --admin-bad-bg: var(--geranio-soft);
  --admin-side: var(--verde-dark);
  --admin-honey: var(--limone);
  --admin-shadow: 0 1px 2px rgba(29, 42, 33, .05), 0 10px 26px -18px rgba(29, 42, 33, .3);

  min-height: 100vh;
  background: var(--admin-bg);
  font-family: var(--font-body);
  font-size: .95rem;
  line-height: 1.5;
  color: var(--admin-ink);
}

.gadmin h1,
.gadmin h2,
.gadmin h3 {
  font-family: var(--font-body);
  font-weight: 600;
  letter-spacing: -.01em;
}

.gadmin .muted { color: var(--admin-muted); }
.gadmin .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
.gadmin :focus-visible { outline: 3px solid var(--cielo); outline-offset: 2px; }

.gadmin .error { min-height: 1.4em; margin: 12px 0 0; color: var(--admin-bad); font-size: .9rem; }
.gadmin .error.banner {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 14px;
  padding: 12px 16px;
  border: 0;
  border-radius: 16px;
  background: var(--admin-bad-bg);
}

/* ---------- Controlli: pillole come nel gioco ---------- */
.gadmin button,
.gadmin .button-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 0 16px;
  border: 1.5px solid var(--admin-line-2);
  border-radius: 999px;
  background: var(--admin-surface);
  font: 600 .86rem/1.2 var(--font-body);
  color: var(--verde-dark);
  cursor: pointer;
  transition: background-color .15s, border-color .15s, color .15s, transform .12s;
}

.gadmin button:hover:not(:disabled) { border-color: var(--verde); background: var(--verde-soft); }
.gadmin button:active:not(:disabled) { transform: scale(.98); }
.gadmin button:disabled { opacity: .45; cursor: default; }
.gadmin button.primary { border-color: var(--verde); background: var(--verde); color: #fff; }
.gadmin button.primary:hover:not(:disabled) { border-color: var(--verde-dark); background: var(--verde-dark); }
.gadmin button.ok { border-color: var(--verde); background: var(--verde-soft); color: var(--verde-dark); }
.gadmin button.danger { color: var(--geranio-ink); }
.gadmin button.danger:hover:not(:disabled) { border-color: var(--geranio); background: var(--geranio-soft); }
.gadmin button.ghost { border-color: transparent; background: transparent; }
.gadmin button.small { min-height: 32px; padding: 0 12px; font-size: .8rem; }
.gadmin button.big { min-height: 50px; font-size: 1rem; }

.gadmin input,
.gadmin select,
.gadmin textarea {
  width: 100%;
  min-height: 44px;
  padding: 8px 14px;
  border: 1.5px solid var(--admin-line-2);
  border-radius: 12px;
  background: #fff;
  font: inherit;
  color: inherit;
  transition: border-color .15s, box-shadow .15s;
}

.gadmin textarea { min-height: 96px; resize: vertical; }
.gadmin input[type="checkbox"],
.gadmin input[type="radio"] { width: 18px; min-height: 0; height: 18px; padding: 0; accent-color: var(--verde); }

.gadmin input:focus,
.gadmin select:focus,
.gadmin textarea:focus { outline: none; border-color: var(--verde); box-shadow: 0 0 0 4px var(--verde-soft); }

.gadmin label.f { display: grid; gap: 5px; font-size: .82rem; font-weight: 600; color: var(--admin-ink-2); }
.gadmin label.f small { font-weight: 500; }
.gadmin label.check { display: inline-flex; align-items: center; gap: 8px; min-height: 32px; font-weight: 600; cursor: pointer; }

/* ---------- Accesso ---------- */
.gadmin .glogin {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 100vh;
  padding: 24px 16px;
  overflow: hidden;
  background: var(--verde-soft);
}

/* doodle sullo sfondo */
.gadmin .glogin::before,
.gadmin .glogin::after {
  content: "";
  position: absolute;
  pointer-events: none;
}

.gadmin .glogin::before {
  top: 12%;
  left: 12%;
  width: 46px;
  height: 46px;
  background: var(--limone);
  -webkit-mask: var(--dd-star) center / contain no-repeat;
  mask: var(--dd-star) center / contain no-repeat;
  transform: rotate(-14deg);
}

.gadmin .glogin::after {
  right: 10%;
  bottom: 14%;
  width: 200px;
  height: 80px;
  background: var(--geranio);
  opacity: .5;
  -webkit-mask: var(--dd-loop) center / contain no-repeat;
  mask: var(--dd-loop) center / contain no-repeat;
}

.gadmin .glogin-card {
  position: relative;
  z-index: 1;
  width: min(400px, 100%);
  padding: 36px 30px 28px;
  border-radius: 28px;
  background: var(--admin-surface);
  box-shadow: 0 30px 60px -30px rgba(30, 90, 62, .45);
}

.gadmin .glogin-logo { border-radius: 50%; box-shadow: 0 0 0 3px var(--verde-soft); }
.gadmin .glogin h1 {
  margin: 16px 0 6px;
  font-family: var(--f-marker);
  font-size: 2.4rem;
  font-weight: 400;
  line-height: 1.05;
  color: var(--verde-dark);
}
.gadmin .glogin p.muted { margin: 0; font-size: .92rem; }
.gadmin .glogin form { display: grid; gap: 10px; margin-top: 24px; }
.gadmin .glogin-field { position: relative; }
.gadmin .glogin-field svg { position: absolute; left: 14px; top: 50%; color: var(--admin-muted); transform: translateY(-50%); }
.gadmin .glogin-field input { min-height: 50px; padding-left: 42px; }

/* ---------- Struttura ---------- */
.gadmin .gshell {
  display: grid;
  grid-template-columns: 252px minmax(0, 1fr);
  min-height: 100vh;
}

.gadmin .gside {
  position: sticky;
  top: 0;
  display: flex;
  flex-direction: column;
  gap: 18px;
  height: 100vh;
  padding: 20px 14px;
  overflow: hidden;
  background: linear-gradient(170deg, var(--verde-dark), #174a32);
  color: #e3f0e8;
}

/* ricciolo doodle sul fondo della barra */
.gadmin .gside::after {
  content: "";
  position: absolute;
  left: -20px;
  bottom: 70px;
  width: 200px;
  height: 70px;
  background: rgba(255, 255, 255, .08);
  -webkit-mask: var(--dd-loop) center / contain no-repeat;
  mask: var(--dd-loop) center / contain no-repeat;
  pointer-events: none;
}

.gadmin .gbrand { display: flex; align-items: center; gap: 10px; padding: 0 6px; }
.gadmin .gbrand img { border-radius: 50%; background: #fff; }
.gadmin .gbrand span { display: grid; line-height: 1.15; }
.gadmin .gbrand strong { font-family: var(--f-marker); font-size: 1.35rem; font-weight: 400; color: #fff; }
.gadmin .gbrand small { font-size: .78rem; color: #a9cdb9; }

.gadmin .gnav { position: relative; z-index: 1; display: grid; gap: 2px; overflow-y: auto; }
.gadmin .gnav-group { margin: 14px 10px 4px; font-size: .74rem; font-weight: 600; color: #8fbba2; }
.gadmin .gnav-group:first-child { margin-top: 0; }

.gadmin .gnav button {
  justify-content: flex-start;
  gap: 10px;
  min-height: 42px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  font-weight: 500;
  color: #d6e9de;
}

.gadmin .gnav button:hover:not(:disabled) { background: rgba(255, 255, 255, .08); color: #fff; }
.gadmin .gnav button[aria-current="page"] { background: #fff; color: var(--verde-dark); font-weight: 700; }
.gadmin .gnav-label { flex: 1; text-align: left; white-space: nowrap; }
.gadmin .gnav-badge {
  min-width: 22px;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--limone);
  font-size: .74rem;
  font-weight: 700;
  color: var(--admin-ink);
  text-align: center;
}
.gadmin .gnav-off {
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, .12);
  font-size: .66rem;
  font-weight: 600;
  color: #a9cdb9;
}
.gadmin .gnav button[aria-current="page"] .gnav-off { background: var(--verde-soft); color: var(--verde-dark); }

.gadmin .gside-foot { position: relative; z-index: 1; display: grid; gap: 2px; margin-top: auto; padding-top: 12px; border-top: 1px solid rgba(255, 255, 255, .12); }
.gadmin .gside-link {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
  min-height: 40px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  font: 500 .88rem var(--font-body);
  color: #c4dfcf;
  text-decoration: none;
  cursor: pointer;
}
.gadmin .gside-link:hover { background: rgba(255, 255, 255, .08); color: #fff; }
.gadmin button.gside-link:hover:not(:disabled) { border-color: transparent; background: rgba(255, 255, 255, .08); }

.gadmin .gmain { min-width: 0; padding: 26px clamp(16px, 3vw, 40px) 64px; }

.gadmin .gtop {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  max-width: 1180px;
  margin: 0 auto 22px;
}

/* titolo della sezione: a pennarello, con la sottolineatura ondulata */
.gadmin .gtop h1 {
  position: relative;
  display: inline-block;
  margin: 0 0 10px;
  font-family: var(--f-marker);
  font-size: 2.5rem;
  font-weight: 400;
  line-height: 1;
  color: var(--verde-dark);
}
.gadmin .gtop h1::after {
  content: "";
  position: absolute;
  left: 0;
  right: -6px;
  bottom: -10px;
  height: 10px;
  background: var(--mandarino);
  -webkit-mask: var(--dd-squiggle) center / 100% 100% no-repeat;
  mask: var(--dd-squiggle) center / 100% 100% no-repeat;
}
.gadmin .gtop p { display: flex; align-items: center; gap: 8px; margin: 8px 0 0; font-size: .86rem; }
.gadmin .glive { width: 8px; height: 8px; border-radius: 50%; background: var(--verde); box-shadow: 0 0 0 3px var(--verde-soft); animation: glive 2s infinite; }
@keyframes glive { 50% { opacity: .35; } }
.gadmin .gtop-refresh .spin { animation: gspin 1s linear infinite; }
@keyframes gspin { to { transform: rotate(360deg); } }

.gadmin .body { display: grid; gap: 16px; max-width: 1180px; margin: 0 auto; }

/* sotto-schede dentro le sezioni: come le schede del gioco */
.gadmin .tabs { display: flex; gap: 4px; padding: 4px; overflow-x: auto; border-radius: 14px; background: #e8efe9; width: fit-content; max-width: 100%; }
.gadmin .tabs button { flex-shrink: 0; min-height: 38px; border: 0; border-radius: 10px; background: transparent; color: var(--admin-muted); }
.gadmin .tabs button:hover:not(:disabled) { border: 0; background: rgba(255, 255, 255, .6); }
.gadmin .tabs button[aria-selected="true"] { background: #fff; box-shadow: 0 1px 3px rgba(29, 42, 33, .15); color: var(--verde-dark); }

/* ---------- Superfici ---------- */
.gadmin .grid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }

.gadmin .card {
  padding: 20px 22px;
  border: 1px solid var(--admin-line);
  border-radius: 22px;
  background: var(--admin-surface);
  box-shadow: var(--admin-shadow);
}

.gadmin .card > h2,
.gadmin .card-head h2 {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-family: var(--f-marker);
  font-size: 1.6rem;
  font-weight: 400;
  line-height: 1.1;
  color: var(--verde-dark);
}
.gadmin .card > h2 { margin: 0 0 14px; }
.gadmin .card > h2 .muted,
.gadmin .card-head h2 .muted { font-family: var(--font-body); font-size: .82rem !important; }

.gadmin .card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
}
.gadmin .card-head h2 { margin: 0; }

.gadmin .count {
  padding: 1px 9px;
  border: 0;
  border-radius: 999px;
  background: #eef2ef;
  font-family: var(--font-body);
  font-size: .74rem;
  font-weight: 700;
  color: var(--admin-muted);
}
.gadmin .count.alert { background: var(--limone); color: var(--admin-ink); }

.gadmin .pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 1px 10px;
  border-radius: 999px;
  background: #eef2ef;
  font-size: .74rem;
  font-weight: 600;
  color: var(--admin-muted);
}
.gadmin .pill::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.gadmin .pill.aperto { background: var(--verde-soft); color: var(--verde-dark); }
.gadmin .pill.chiuso { background: var(--mandarino-soft); color: var(--mandarino-ink); }

.gadmin .rows { display: grid; margin: 0; padding: 0; list-style: none; }
.gadmin .rows > li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
  padding: 12px 0;
  border-bottom: 1px solid var(--admin-line);
}
.gadmin .rows > li:last-child { border-bottom: 0; }
.gadmin .rows .grow { flex: 1 1 220px; min-width: 0; }
.gadmin .rows small { display: block; color: var(--admin-muted); }
.gadmin .pts { font-family: var(--f-marker); font-size: 1.35rem; font-weight: 400; line-height: 1; font-variant-numeric: tabular-nums; color: var(--verde-dark); }
.gadmin .pts.neg { color: var(--geranio-ink); }

.gadmin .form { display: grid; gap: 12px; }
.gadmin .form-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; }
.gadmin .form-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }

/* ---------- Numeri: riquadri colorati come nella Home del gioco ---------- */
.gadmin .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
.gadmin .kpi {
  --k-bg: var(--verde-soft);
  --k-ink: var(--verde-dark);
  position: relative;
  display: grid;
  align-content: start;
  gap: 2px;
  min-height: 128px;
  padding: 16px 18px;
  overflow: hidden;
  border: 0;
  border-radius: 22px;
  background: var(--k-bg);
  box-shadow: var(--admin-shadow);
}
.gadmin .kpi.tone-mandarino { --k-bg: #ffe2cc; --k-ink: var(--mandarino-ink); }
.gadmin .kpi.tone-cielo { --k-bg: #d9e7ff; --k-ink: var(--cielo-ink); }
.gadmin .kpi.tone-geranio { --k-bg: #ffd9e2; --k-ink: var(--geranio-ink); }
.gadmin .kpi.tone-limone { --k-bg: #fff0c2; --k-ink: var(--limone-ink); }
.gadmin .kpi.tone-sfida { --k-ink: var(--admin-ink); background: linear-gradient(135deg, #ffd9e2 0 50%, #d9e7ff 50% 100%); }
.gadmin .kpi > * { position: relative; z-index: 1; }
.gadmin .kpi span { max-width: 80%; font-size: .82rem; font-weight: 700; color: var(--k-ink); }
.gadmin .kpi span + strong + span { font-weight: 500; color: var(--admin-ink-2); }
.gadmin .kpi strong {
  margin: 2px 0;
  font-family: var(--f-marker);
  font-size: 3rem;
  font-weight: 400;
  line-height: 1;
  color: var(--admin-ink);
  font-variant-numeric: tabular-nums;
}
.gadmin .kpi strong small { font-size: 1.4rem; color: var(--admin-muted); }
/* emoji grande, inclinata e tagliata dal bordo */
.gadmin .kpi .kpi-art {
  position: absolute;
  right: -10px;
  bottom: -14px;
  z-index: 0;
  max-width: none;
  font-size: 4rem;
  line-height: 1;
  transform: rotate(-12deg);
  opacity: .9;
}

.gadmin .kpi.tone-sfida .kpi-art { font-size: 2.8rem; letter-spacing: -8px; opacity: .75; }

.gadmin .empty { margin: 0; padding: 14px 0; color: var(--admin-muted); font-size: .92rem; }

/* classifiche della panoramica: medaglie e prima riga nei colori del gioco */
.gadmin.admin .gmedal.m1 { background: var(--limone); color: var(--admin-ink); }
.gadmin.admin .gmedal.m2 { background: #e3e8ee; color: #3d4a57; }
.gadmin.admin .gmedal.m3 { background: var(--mandarino-soft); color: var(--mandarino-ink); }
.gadmin.admin .granking tr.p1 td { background: var(--limone-soft); }
.gadmin.admin .granking td.pts { font-family: var(--f-marker); font-size: 1.25rem; font-weight: 400; }

.gadmin .notice {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 18px;
  border-radius: 999px;
  background: var(--verde-dark);
  box-shadow: 0 16px 30px -14px rgba(30, 90, 62, .7);
  color: #fff;
  font-size: .9rem;
  font-weight: 600;
  opacity: 0;
  pointer-events: none;
  transform: translateY(8px);
  transition: opacity .2s, transform .2s;
}
.gadmin .notice.show { opacity: 1; transform: none; }

/* ---------- Telefono e tablet: navigazione in alto ---------- */
@media (max-width: 900px) {
  .gadmin .gshell { grid-template-columns: 1fr; }
  .gadmin .gside {
    position: sticky;
    z-index: 5;
    flex-direction: row;
    align-items: center;
    gap: 10px;
    height: auto;
    padding: 10px 12px;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .gadmin .gside::after,
  .gadmin .gbrand span,
  .gadmin .gnav-group,
  .gadmin .gside-foot { display: none; }
  .gadmin .gbrand { flex-shrink: 0; padding: 0; }
  .gadmin .gnav { display: flex; gap: 4px; overflow: visible; }
  .gadmin .gnav button { flex-shrink: 0; }
  .gadmin .gnav-label { white-space: nowrap; }
  .gadmin .gmain { padding-top: 18px; }
  .gadmin .gtop h1 { font-size: 2rem; }
  .gadmin .grid2 { grid-template-columns: 1fr; }
  .gadmin .notice { left: 16px; right: 16px; justify-content: center; }
}

@media (prefers-reduced-motion: reduce) {
  .gadmin .gtop-refresh .spin,
  .gadmin .glive { animation: none; }
  .gadmin .notice { transition: none; }
}
</style>
