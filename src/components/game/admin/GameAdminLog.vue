<script setup>
import { computed, ref } from 'vue'

// Storico delle operazioni: modifiche dell'admin e momenti importanti del gioco (dal più recente).
const props = defineProps({
  data: { type: Object, required: true }
})

const LABELS = {
  impostazioni: 'Impostazioni',
  tavolo: 'Tavolo salvato',
  elimina_tavolo: 'Tavolo eliminato',
  contenuto: 'Contenuto salvato',
  elimina_contenuto: 'Contenuto eliminato',
  importa_pronostici: 'Pronostici importati',
  importa_missioni: 'Missioni importate',
  importa_eventi: 'Eventi e malus importati',
  esiti: 'Risultati pronostici',
  missione: 'Missione verificata',
  annulla_missione: 'Missione annullata (penalità)',
  punti: 'Bonus / malus manuale',
  elimina_punti: 'Punti tolti',
  attiva: 'Evento/malus confermato dall’admin',
  annulla_attivazione: 'Evento/malus annullato o ripristinato',
  scarta_segnalazioni: 'Segnalazioni scartate',
  nickname: 'Nickname cambiato',
  nuovo_accesso: 'Telefono scollegato',
  elimina_giocatore: 'Giocatore eliminato',
  foto_cestino: 'Foto tolta',
  pensiero: 'Pensiero nascosto/mostrato',
  registrazione: 'Nuovo giocatore',
  missione_inviata: 'Missione inviata',
  malus_scattato: 'Malus scattato (segnalazioni)',
  evento_confermato: 'Evento confermato (segnalazioni)'
}

const filter = ref('tutto')
const FILTERS = { tutto: 'Tutto', admin: 'Solo admin', gioco: 'Solo gioco' }

const rows = computed(() => (props.data.registro || []).filter(r =>
  filter.value === 'tutto' || (filter.value === 'admin' ? r.chi === 'admin' : r.chi !== 'admin')
))

const time = t => new Date(t).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })

// dettaglio JSON → testo breve leggibile
function detail(text) {
  try {
    const obj = JSON.parse(text)
    // i casi più comuni, in breve
    if (obj.contenuto?.titolo) return `${obj.contenuto.tipo || ''}: ${obj.contenuto.titolo}${obj.contenuto.stato ? ` (${obj.contenuto.stato})` : ''}`
    if (obj.tavolo?.nome) return `${obj.tavolo.emoji || ''} ${obj.tavolo.nome} · ${(obj.tavolo.ospiti || []).length} ospiti`
    if (obj.impostazioni) return Object.entries(obj.impostazioni).map(([k, v]) => `${k}: ${k === 'scadenzaPronostici' ? new Date(v).toLocaleString('it-IT') : v}`).join(' · ')
    if (obj.domande || obj.generali || obj.eventi) return 'contenuti suggeriti'
    return Object.entries(obj)
      .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
      .join(' · ')
      .slice(0, 300)
  } catch {
    return text
  }
}
</script>

<template>
  <section class="card">
    <div class="card-head">
      <h2>Storico delle operazioni <span class="count">{{ rows.length }}</span></h2>
      <div class="form-actions">
        <button v-for="(label, id) in FILTERS" :key="id" type="button" :class="{ primary: filter === id }" @click="filter = id">{{ label }}</button>
      </div>
    </div>
    <p class="muted" style="margin: 0 0 12px; font-size: .85rem">
      Le ultime 300 operazioni. L'elenco completo è nella scheda “Game Registro” del foglio Google.
    </p>
    <ul class="rows glog">
      <li v-for="r in rows" :key="r.id">
        <span class="gwho" :class="{ admin: r.chi === 'admin' }">{{ r.chi }}</span>
        <span class="grow">
          <strong>{{ LABELS[r.operazione] || r.operazione }}</strong>
          <small>{{ detail(r.dettaglio) }}</small>
        </span>
        <small class="muted">{{ time(r.data) }}</small>
      </li>
      <li v-if="!rows.length" class="empty">Nessuna operazione registrata.</li>
    </ul>
  </section>
</template>

<style>
.gadmin .glog li { align-items: flex-start; }
.gadmin .glog small { display: block; word-break: break-word; color: var(--admin-muted); }
.gadmin .gwho { flex-shrink: 0; min-width: 90px; padding: 1px 8px; border-radius: 999px; background: var(--admin-surface-2); font-size: .75rem; font-weight: 700; text-align: center; }
.gadmin .gwho.admin { background: var(--admin-ink); color: #fff; }
</style>
