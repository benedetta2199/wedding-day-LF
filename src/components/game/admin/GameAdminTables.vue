<script setup>
import { computed, reactive, ref, watch } from 'vue'
import QRCode from 'qrcode'
import { fmtPts, fmtSigned, tableUrl } from '@/lib/gameApi'

const props = defineProps({
  data: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  run: { type: Function, required: true }
})

const form = ref(null) // { codice?, nome, ospiti (testo, uno per riga) }
const qr = reactive({}) // codice → data URL del QR

// ---------- Bonus e malus collettivi (a tutta la squadra) ----------
const teamPoints = ref(null) // { codice, punti, motivo }
const teamEntries = codice => props.data.punti.filter(p => p.giocatore === `t:${codice}`).sort((a, b) => b.data - a.data)
const score = codice => props.data.classifica.tavoli.find(t => t.codice === codice)

async function saveTeamPoints() {
  const p = teamPoints.value
  const ok = await props.run('punti', { tavoli: [p.codice], punti: p.punti, motivo: p.motivo },
    p.punti > 0 ? 'Bonus di squadra assegnato' : 'Malus di squadra assegnato')
  if (ok) teamPoints.value = null
}

function removeTeamPoints(p) {
  if (confirm(`Togliere "${p.motivo}" (${p.punti})?`)) props.run('elimina_punti', { id: p.id }, 'Voce eliminata')
}

const registered = computed(() => {
  const map = {}
  props.data.giocatori.forEach(g => (map[g.tavolo] ||= []).push(g))
  return map
})

watch(
  () => props.data.tavoli.map(t => t.codice).join(),
  () => props.data.tavoli.forEach(async t => {
    if (qr[t.codice]) return
    qr[t.codice] = await QRCode.toDataURL(tableUrl(t.codice), {
      width: 600, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#1e5a3e', light: '#ffffff' }
    })
  }),
  { immediate: true }
)

const EMOJI = ['🌿', '🫒', '🍋', '🌻', '🌹', '🍷', '🥂', '🎉', '💃', '🕺', '🎶', '⭐', '🔥', '🦁', '🦊', '🐝', '🦋', '🍰', '🎈', '💍']

function edit(t) {
  form.value = t
    ? { codice: t.codice, nome: t.nome, emoji: t.emoji, squadra: t.squadra, ospiti: t.ospiti.join('\n') }
    : { nome: '', emoji: EMOJI.find(e => !props.data.tavoli.some(t => t.emoji === e)) || '', squadra: '', ospiti: '' }
}

async function save() {
  const f = form.value
  const tavolo = { codice: f.codice, nome: f.nome, emoji: f.emoji, squadra: f.squadra, ospiti: f.ospiti.split('\n') }
  const ok = await props.run('tavolo', { tavolo },
    f.codice ? 'Tavolo aggiornato' : 'Tavolo creato')
  if (ok) form.value = null
}

function remove(t) {
  if (confirm(`Eliminare il tavolo "${t.nome}"? Il suo QR smetterà di funzionare.`)) {
    props.run('elimina_tavolo', { codice: t.codice }, 'Tavolo eliminato')
  }
}

function download(t) {
  const a = document.createElement('a')
  a.href = qr[t.codice]
  a.download = `qr-${t.nome.replace(/[^\w\- ]+/g, '').trim() || t.codice}.png`
  a.click()
}

const isRegistered = (t, nome) => (registered.value[t.codice] || []).some(g => g.nome.toLowerCase() === nome.toLowerCase())

const printAll = () => window.print()

async function copy(text) {
  try { await navigator.clipboard.writeText(text) } catch { prompt('Copia il link:', text) }
}
</script>

<template>
  <section class="card">
    <div class="card-head">
      <h2>Tavoli <span class="count">{{ data.tavoli.length }}</span></h2>
      <div class="form-actions">
        <button type="button" :disabled="!data.tavoli.length" @click="printAll">Stampa tutti i QR</button>
        <button type="button" class="primary" @click="edit(null)">Nuovo tavolo</button>
      </div>
    </div>
    <p class="muted" style="margin: 0; font-size: .85rem">
      Ogni tavolo ha un QR con il suo codice: chi lo inquadra si registra scegliendo il proprio nome dalla lista.
      Un ospite può stare in un solo tavolo.
    </p>
  </section>

  <section v-if="form" class="card">
    <h2>{{ form.codice ? `Modifica ${form.nome}` : 'Nuovo tavolo' }}</h2>
    <form class="form" @submit.prevent="save">
      <div class="form-row">
        <label class="f">Nome del tavolo <input v-model="form.nome" required maxlength="80" placeholder="Es. Tavolo Ulivo"></label>
        <label class="f">Emoji della squadra <input v-model="form.emoji" maxlength="16" placeholder="🌿" style="font-size: 1.2rem"></label>
      </div>
      <div class="gemoji" role="group" aria-label="Scegli un'emoji">
        <button
          v-for="e in EMOJI"
          :key="e"
          type="button"
          :aria-pressed="form.emoji === e"
          :title="data.tavoli.some(t => t.emoji === e && t.codice !== form.codice) ? 'Già usata da un altro tavolo' : ''"
          :class="{ used: data.tavoli.some(t => t.emoji === e && t.codice !== form.codice) }"
          @click="form.emoji = e"
        >{{ e }}</button>
      </div>
      <label v-if="form.codice" class="f">
        Nome della squadra (lo sceglie il primo giocatore; correggilo o svuotalo per farlo scegliere di nuovo)
        <input v-model="form.squadra" maxlength="30">
      </label>
      <label class="f">
        Ospiti (uno per riga, come vuoi che compaiano nella lista)
        <textarea v-model="form.ospiti" rows="8" placeholder="Mario Rossi&#10;Giulia Bianchi"></textarea>
      </label>
      <div class="form-actions">
        <button type="submit" class="primary" :disabled="busy">Salva</button>
        <button type="button" class="ghost" @click="form = null">Annulla</button>
      </div>
    </form>
  </section>

  <div class="gtables">
    <article v-for="t in data.tavoli" :key="t.codice" class="card gtable">
      <img v-if="qr[t.codice]" class="gqr" :src="qr[t.codice]" :alt="`QR del ${t.nome}`" width="140" height="140">
      <div class="gtable-body">
        <h2>{{ t.emoji }} {{ t.nome }}</h2>
        <p :class="t.squadra ? '' : 'muted'">
          Squadra: <strong v-if="t.squadra">{{ t.squadra }}</strong><em v-else>non ancora scelta</em>
        </p>
        <p class="muted">
          Codice <code>{{ t.codice }}</code> ·
          {{ (registered[t.codice] || []).length }}/{{ t.ospiti.length }} registrati
        </p>
        <ul class="gguests">
          <li v-for="o in t.ospiti" :key="o" :class="{ on: isRegistered(t, o) }">{{ o }}</li>
        </ul>
        <p v-if="score(t.codice)">
          <strong>{{ fmtPts(score(t.codice).punti) }} punti</strong>
          <span class="muted"> · giocatori {{ score(t.codice).giocatoriPunti }}<template v-if="score(t.codice).collettivi"> · collettivi {{ score(t.codice).collettivi > 0 ? '+' : '' }}{{ score(t.codice).collettivi }}</template></span>
        </p>
        <ul v-if="teamEntries(t.codice).length" class="gteam-points">
          <li v-for="p in teamEntries(t.codice)" :key="p.id">
            <span :class="{ neg: p.punti < 0 }">{{ p.punti > 0 ? '+' : '' }}{{ p.punti }}</span> {{ p.motivo }}
            <button type="button" class="small ghost danger" :disabled="busy" @click="removeTeamPoints(p)">Togli</button>
          </li>
        </ul>
        <form v-if="teamPoints?.codice === t.codice" class="form-actions" @submit.prevent="saveTeamPoints">
          <input v-model.number="teamPoints.punti" type="number" min="-1000" max="1000" required style="width: 90px" aria-label="Punti (negativi = malus)">
          <input v-model="teamPoints.motivo" maxlength="200" required placeholder="Motivo" style="width: 160px" aria-label="Motivo">
          <button type="submit" class="small primary" :disabled="busy || !teamPoints.punti">Assegna</button>
          <button type="button" class="small ghost" @click="teamPoints = null">Annulla</button>
        </form>
        <div class="form-actions">
          <button type="button" class="small" @click="teamPoints = { codice: t.codice, punti: 10, motivo: '' }">Bonus/Malus squadra</button>
          <button type="button" class="small" @click="edit(t)">Modifica</button>
          <button type="button" class="small" :disabled="!qr[t.codice]" @click="download(t)">Scarica QR</button>
          <button type="button" class="small" @click="copy(tableUrl(t.codice))">Copia link</button>
          <button type="button" class="small danger" :disabled="busy || !!(registered[t.codice] || []).length" @click="remove(t)">Elimina</button>
        </div>
      </div>
    </article>
  </div>

  <!-- Solo in stampa: un QR per tavolo, da ritagliare -->
  <div class="gprint" aria-hidden="true">
    <div v-for="t in data.tavoli" :key="t.codice" class="gprint-card">
      <span v-if="t.emoji" class="gprint-emoji">{{ t.emoji }}</span>
      <img :src="qr[t.codice]" alt="">
      <strong>{{ t.nome }}</strong>
      <span>Inquadra per entrare nel gioco</span>
    </div>
  </div>
</template>

<style>
.gadmin .gtables { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 14px; }
.gadmin .gtable { display: flex; gap: 16px; align-items: flex-start; }
.gadmin .gtable h2 { margin: 0; font-size: 1.05rem; }
.gadmin .gtable-body { display: grid; gap: 8px; min-width: 0; }
.gadmin .gtable p { margin: 0; font-size: .85rem; }
.gadmin .gqr { flex-shrink: 0; width: 120px; height: 120px; border-radius: 8px; border: 1px solid var(--admin-line); }
.gadmin .gguests { display: flex; flex-wrap: wrap; gap: 4px; margin: 0; padding: 0; list-style: none; }
.gadmin .gguests li { padding: 1px 8px; border-radius: 999px; background: var(--admin-surface-2); font-size: .78rem; color: var(--admin-muted); }
.gadmin .gguests li.on { background: var(--verde-soft); color: var(--admin-ok); font-weight: 600; }
.gadmin .gteam-points { display: grid; gap: 2px; margin: 0; padding: 0; list-style: none; font-size: .82rem; }
.gadmin .gteam-points li { display: flex; align-items: center; gap: 6px; }
.gadmin .gteam-points span { font-weight: 700; color: var(--admin-ok); }
.gadmin .gteam-points span.neg { color: var(--admin-bad); }
.gadmin .gemoji { display: flex; flex-wrap: wrap; gap: 4px; }
.gadmin .gemoji button { padding: 4px 8px; font-size: 1.2rem; line-height: 1.2; }
.gadmin .gemoji button[aria-pressed="true"] { border-color: var(--admin-ink); background: var(--admin-surface-2); box-shadow: inset 0 0 0 1px var(--admin-ink); }
.gadmin .gemoji button.used { opacity: .4; }
.gprint { display: none; }

@media (max-width: 480px) {
  .gadmin .gtables { grid-template-columns: 1fr; }
  .gadmin .gtable { flex-direction: column; }
}

@media print {
  .gadmin .gside, .gadmin .gtop, .gadmin .notice, .gadmin .error.banner,
  .gadmin .body > *:not(.gprint) { display: none !important; }
  .gadmin { padding: 0; background: #fff; }
  .gadmin .gshell { display: block; }
  .gadmin .gmain { padding: 0; }
  .gprint { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12mm; }
  .gprint-card {
    display: grid;
    justify-items: center;
    gap: 4mm;
    padding: 8mm;
    border: 1px dashed #999;
    break-inside: avoid;
    font-family: Manrope, system-ui, sans-serif;
    text-align: center;
  }
  .gprint-card img { width: 60mm; height: 60mm; }
  .gprint-card strong { font-size: 16pt; }
  .gprint-emoji { font-size: 28pt; line-height: 1; }
  .gprint-card span { font-size: 10pt; color: #555; }
}
</style>
