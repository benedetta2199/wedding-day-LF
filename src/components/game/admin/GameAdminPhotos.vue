<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { driveThumb } from '@/lib/gameApi'
import { driveLink } from '@/lib/driveUrls'

// Moderazione della galleria: tutte le foto (anche quelle delle missioni) e tutti i pensieri.
// Togliere una foto la sposta nel cestino di Drive (recuperabile per 30 giorni);
// se era la prova di una missione, la missione viene rifiutata.
const props = defineProps({
  data: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  run: { type: Function, required: true },
  load: { type: Function, required: true } // () => Promise<{ foto, pensieri }>
})

const gallery = ref(null)
const error = ref('')
const view = ref('foto')
const loading = ref(false)

async function reload() {
  loading.value = true
  error.value = ''
  try {
    gallery.value = await props.load()
  } catch (e) {
    error.value = 'Galleria non disponibile: ' + (e.code || e.message)
  } finally {
    loading.value = false
  }
}
onMounted(reload)
// le operazioni di moderazione restituiscono la galleria aggiornata
watch(() => props.data.galleria, g => { if (g) gallery.value = g })

const captions = computed(() => {
  const map = {}
  ;(gallery.value?.pensieri || []).forEach(m => { if (m.foto && !map[m.foto]) map[m.foto] = m })
  return map
})
// foto che sono prove di missioni
const proofs = computed(() => {
  const map = {}
  const contents = Object.fromEntries(props.data.contenuti.map(c => [c.id, c]))
  props.data.giocate.forEach(g => { if (contents[g.contenuto]?.tipo === 'missione' && g.valore) map[g.valore] = { giocata: g, missione: contents[g.contenuto] } })
  return map
})
const plainMessages = computed(() => (gallery.value?.pensieri || []).filter(m => !m.foto))

function trash(id) {
  const proof = proofs.value[id]
  const extra = proof && proof.giocata.stato !== 'rifiutata' ? `\nÈ la prova della missione "${proof.missione.titolo}": verrà rifiutata e i punti tolti.` : ''
  if (confirm(`Togliere questa foto dalla galleria? Finisce nel cestino di Drive (recuperabile per 30 giorni).${extra}`)) {
    props.run('foto_cestino', { id }, 'Foto tolta dalla galleria')
  }
}

const toggleMessage = m => props.run('pensiero', { id: m.id, nascosto: !m.nascosto }, m.nascosto ? 'Pensiero di nuovo visibile' : 'Pensiero nascosto')
const time = t => (t ? new Date(t).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')
</script>

<template>
  <section class="card">
    <div class="card-head">
      <h2>Foto e pensieri della galleria</h2>
      <div class="form-actions">
        <button type="button" :aria-pressed="view === 'foto'" :class="{ primary: view === 'foto' }" @click="view = 'foto'">
          Foto <span class="count">{{ gallery?.foto.length ?? '…' }}</span>
        </button>
        <button type="button" :aria-pressed="view === 'pensieri'" :class="{ primary: view === 'pensieri' }" @click="view = 'pensieri'">
          Pensieri <span class="count">{{ plainMessages.length }}</span>
        </button>
        <button type="button" :disabled="loading" @click="reload">{{ loading ? 'Carico…' : 'Ricarica' }}</button>
      </div>
    </div>
    <p class="muted" style="margin: 0; font-size: .85rem">
      “Togli” sposta la foto nel cestino di Drive. “Nascondi” toglie dal sito un pensiero o la didascalia di una polaroid, senza cancellarlo.
    </p>
    <p v-if="error" class="error">{{ error }}</p>
  </section>

  <p v-if="!gallery && !error" class="empty">Caricamento…</p>

  <!-- Foto -->
  <div v-else-if="gallery && view === 'foto'" class="gphotos">
    <figure v-for="f in gallery.foto" :key="f.id" class="gphoto" :class="{ proof: proofs[f.id] }">
      <a :href="driveLink(f.id)" target="_blank" rel="noopener noreferrer">
        <img :src="driveThumb(f.id, 300)" :alt="f.v ? 'Video' : 'Foto'" loading="lazy">
        <span v-if="f.v" class="gbadge">▶ video</span>
      </a>
      <figcaption>
        <small>{{ time(f.t) }}</small>
        <small v-if="proofs[f.id]" class="gproof">🎯 {{ proofs[f.id].missione.titolo }} · {{ proofs[f.id].giocata.stato }}</small>
        <span v-if="captions[f.id]" :class="{ hidden: captions[f.id].nascosto }">
          “{{ captions[f.id].testo }}” <small>— {{ captions[f.id].nome }}</small>
        </span>
        <div class="form-actions">
          <button v-if="captions[f.id]" type="button" class="small" :disabled="busy" @click="toggleMessage(captions[f.id])">
            {{ captions[f.id].nascosto ? 'Mostra didascalia' : 'Nascondi didascalia' }}
          </button>
          <button type="button" class="small danger" :disabled="busy" @click="trash(f.id)">Togli</button>
        </div>
      </figcaption>
    </figure>
    <p v-if="!gallery.foto.length" class="empty">Nessuna foto.</p>
  </div>

  <!-- Pensieri -->
  <section v-else-if="gallery" class="card">
    <ul class="rows">
      <li v-for="m in plainMessages" :key="m.id" :class="{ hidden: m.nascosto }">
        <span class="grow">
          “{{ m.testo }}”
          <small>{{ m.nome || 'Anonimo' }} · {{ time(m.t) }}<template v-if="m.nascosto"> · NASCOSTO</template></small>
        </span>
        <button type="button" class="small" :class="{ danger: !m.nascosto }" :disabled="busy" @click="toggleMessage(m)">
          {{ m.nascosto ? 'Mostra' : 'Nascondi' }}
        </button>
      </li>
      <li v-if="!plainMessages.length" class="empty">Nessun pensiero.</li>
    </ul>
  </section>
</template>

<style>
.gadmin .gphotos { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
.gadmin .gphoto { display: grid; margin: 0; overflow: hidden; border: 1px solid var(--admin-line); border-radius: 12px; background: var(--admin-surface); }
.gadmin .gphoto.proof { border-color: var(--verde-line); }
.gadmin .gphoto a { position: relative; display: block; }
.gadmin .gphoto img { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; background: var(--admin-surface-2); }
.gadmin .gbadge { position: absolute; left: 8px; bottom: 8px; padding: 2px 8px; border-radius: 999px; background: rgba(0, 0, 0, .6); font-size: .72rem; color: #fff; }
.gadmin .gphoto figcaption { display: grid; gap: 4px; padding: 10px; font-size: .82rem; }
.gadmin .gphoto small { color: var(--admin-muted); }
.gadmin .gphoto .gproof { color: var(--admin-ok); font-weight: 600; }
.gadmin .hidden { opacity: .5; text-decoration: line-through; }
.gadmin li.hidden .grow { opacity: .55; }
</style>
