<script setup>
import { computed } from 'vue'

// Illustrazioni "a mano" per le caselle delle missioni.
// Si sceglie il disegno dall'icona della missione (emoji) o, in mancanza, da parole del titolo.
const props = defineProps({
  icona: { type: String, default: '' },
  titolo: { type: String, default: '' },
  seed: { type: Number, default: 0 } // varia la macchia di colore dietro al disegno
})

const ART = {
  phone: '<path d="M21 13c0-3 2-5 5-5h12c3 0 5 2 5 5v38c0 3-2 5-5 5H26c-3 0-5-2-5-5z"/><path d="M29 12.5h6"/><path d="M25.5 33c.5-5 3-8 6.5-8s6 3 6.5 8"/><circle cx="32" cy="20" r="4.5"/><path d="M27 44c3 2 7 2 10 0"/><path d="M50 9l2.5-4M53 15.5l5-1M51.5 12.2l4.5-3"/>',
  headphones: '<path d="M13 39v-7c0-11 8.5-19 19-19s19 8 19 19v7"/><path d="M11.5 38c0-2.4 1.8-4 4-4H19v16h-3.5c-2.2 0-4-1.8-4-4z"/><path d="M52.5 38c0-2.4-1.8-4-4-4H45v16h3.5c2.2 0 4-1.8 4-4z"/><path d="M29 46V35l7-2v11"/><circle cx="27" cy="46.5" r="2.4"/><circle cx="34" cy="44.5" r="2.4"/>',
  disco: '<path d="M32 5v10"/><path d="M32 15.5c10 0 18.5 8 18 18.5-.5 10-8.5 17.5-18.5 17.5S13.5 43.5 14 33 22 15.5 32 15.5z"/><path d="M15.5 26.5h33M14 36.5h36M32 16c-6 7-6.5 28 0 35M32 16c6 7 6.5 28 0 35"/><path d="M53 9v7M49.5 12.5h7M10 47v6M7 50h6"/>',
  dance: '<circle cx="35" cy="12" r="5"/><path d="M34 18c-1.5 7-2.5 13-1.5 20"/><path d="M34 22c-6-1.5-10-5.5-12.5-10.5M34 23.5c6 .5 10.5-2.5 13.5-7.5"/><path d="M32.5 38c-4 5-8 8-13 9M32.5 38c3 5.5 4.5 10.5 3.5 16"/><path d="M45 42c3-1 6 0 8 2.5M46 49c2 0 4 1 5.5 3"/><path d="M14 25v-9l7-1.5V23"/><circle cx="12" cy="25.5" r="2.4"/><circle cx="19" cy="23.5" r="2.4"/>',
  train: '<path d="M12 43V30h21v13"/><path d="M33 43V21.5h14V43"/><path d="M30.5 21.5h19"/><path d="M16.5 30v-8h6v8"/><path d="M37.5 26h5v5.5h-5z"/><circle cx="18" cy="46" r="4"/><circle cx="29" cy="46" r="4"/><circle cx="42" cy="46" r="4"/><path d="M6 53.5h52"/><path d="M18 16c-3.5 0-4-4.5-.5-5 0-3.5 5.5-3.5 5.5 0 3.5-.5 5 3 2.5 4.5"/>',
  mic: '<circle cx="35" cy="17" r="8.5"/><path d="M29 14.5l9 8.5M32 10l9.5 8.5"/><path d="M29.5 23.5L17 46c-1.2 2.3.8 4.5 3 3.2l15-21"/><path d="M46 44v-9l7-2v9"/><circle cx="44" cy="44.5" r="2.4"/><circle cx="51" cy="42.5" r="2.4"/><path d="M12 15l3 2M10 22h4"/>',
  group: '<circle cx="19" cy="23" r="5.5"/><circle cx="45" cy="23" r="5.5"/><circle cx="32" cy="18" r="6.5"/><path d="M9 47c0-8.5 4.5-14 10-14 3 0 5 1 7 3"/><path d="M55 47c0-8.5-4.5-14-10-14-3 0-5 1-7 3"/><path d="M20 51c0-10 5-17.5 12-17.5S44 41 44 51"/>',
  cheers: '<g transform="rotate(-16 22 30)"><path d="M16.5 9h11l-1.2 15c-.3 3-2 5-4.3 5s-4-2-4.3-5z"/><path d="M22 29v14M16.5 44h11"/><path d="M18 17h8"/></g><g transform="rotate(16 42 30)"><path d="M36.5 9h11l-1.2 15c-.3 3-2 5-4.3 5s-4-2-4.3-5z"/><path d="M42 29v14M36.5 44h11"/><path d="M38 17h8"/></g><path d="M32 3v5M27 5l2 3.5M37 5l-2 3.5"/>',
  heart: '<path d="M30 52C14 42 8 31 12 23c3.5-7 12.5-8 18-1 6-7.5 15-6 18 1 4 8-2 19-18 29z"/><path d="M49 13.5c-3.5-2.5-5-5-4-7 1-1.6 3-1.6 4 0 1-1.6 3-1.6 4 0 1 2-.5 4.5-4 7z"/><path d="M20 28c1-3 3.5-4.5 6-4.5"/>',
  bottle: '<path d="M28 7h8v9c0 3 6 6 6 14v24c0 2-2 4-4 4H26c-2 0-4-2-4-4V30c0-8 6-11 6-14z"/><path d="M22.5 34h19M22.5 46h19"/><path d="M27 7.5h10"/><path d="M41 5l5.5-3M43 10h7"/><circle cx="48" cy="15" r="1.6"/><circle cx="52" cy="6" r="1.4"/>',
  globe: '<path d="M32 12c11 0 20 9 20 20s-9 20-20 20-20-9-20-20 9-20 20-20z"/><path d="M13 27h38M13 37h38M32 12c-8 8-8 32 0 40M32 12c8 8 8 32 0 40"/><path d="M5 43c8 10 40 6 54-14" stroke-dasharray="3 5"/>',
  music: '<path d="M22 46V17l25-6v29"/><path d="M22 25l25-6"/><path d="M22 46c0 3-2.5 5-5.5 5S11 49 11 46s2.5-5 5.5-5S22 43 22 46z"/><path d="M47 40c0 3-2.5 5-5.5 5S36 43 36 40s2.5-5 5.5-5S47 37 47 40z"/>',
  smile: '<path d="M32 13c10.5 0 19 8.5 19 19s-8.5 19-19 19-19-8.5-19-19 8.5-19 19-19z"/><path d="M23.5 27c2-2.2 4.5-2.2 6.5 0"/><circle cx="39" cy="26.5" r="2.2"/><path d="M23 36.5c5 6.5 13 6.5 18 0"/><path d="M29.5 40.5c0 4.5 6 4.5 6 0"/><path d="M53 11l3-3M55 17l4.5-.5"/>',
  camera: '<path d="M10 23c0-2.5 2-4.5 4.5-4.5H22l3-5h14l3 5h7.5c2.5 0 4.5 2 4.5 4.5v21c0 2.5-2 4.5-4.5 4.5h-35C12 48.5 10 46.5 10 44z"/><path d="M32 25c5 0 9 3.8 9 8.7S37 42.5 32 42.5s-9-3.8-9-8.8S27 25 32 25z"/><path d="M28.5 32c.5-2 2-3.3 4-3.5"/><path d="M45.5 25h3"/>',
  cake: '<path d="M10 52.5h44"/><path d="M15 52V39c0-2 1.5-3.5 3.5-3.5h27c2 0 3.5 1.5 3.5 3.5v13"/><path d="M15 43.5c4 3 7.5 3 11 0s7.5-3 11 0 7.5 3 12 0"/><path d="M22 35.5V27c0-1.5 1-2.5 2.5-2.5h15c1.5 0 2.5 1 2.5 2.5v8.5"/><path d="M32 24.5V16"/><path d="M32 12.5c-2.2-2-1.2-4.8 0-6.5 1.2 1.7 2.2 4.5 0 6.5z"/>',
  sunglasses: '<path d="M7 25.5h50"/><path d="M10 26c0 8 3.5 13 10 13s9-5 9-13"/><path d="M35 26c0 8 2.5 13 9 13s10-5 10-13"/><path d="M29 28.5c1.5-1.6 4.5-1.6 6 0"/><path d="M15 31l4.5-3.5M40 31l4.5-3.5"/><path d="M50 13l3-4M54 17l4-1"/>',
  flower: '<circle cx="32" cy="12.5" r="5.5"/><circle cx="41.5" cy="19" r="5.5"/><circle cx="38" cy="29.5" r="5.5"/><circle cx="26" cy="29.5" r="5.5"/><circle cx="22.5" cy="19" r="5.5"/><circle cx="32" cy="21.5" r="3.5"/><path d="M32 35c0 7-1 12 0 19"/><path d="M32 46c-6-1-10-5-11-9.5 6 0 10 3.5 11 9.5z"/>',
  letter: '<path d="M10 22c0-2 1.5-3.5 3.5-3.5h37c2 0 3.5 1.5 3.5 3.5v24c0 2-1.5 3.5-3.5 3.5h-37C11.5 49.5 10 48 10 46z"/><path d="M11 21l21 15 21-15"/><path d="M11 48l15-12M53 48 38 36"/><path d="M52 13c-3.5-2.4-5-4.8-4-6.6.9-1.5 2.9-1.5 4 0 1.1-1.5 3.1-1.5 4 0 1 1.8-.5 4.2-4 6.6z"/>',
  baby: '<path d="M32 14c9.5 0 17 7.5 17 17s-7.5 17-17 17-17-7.5-17-17 7.5-17 17-17z"/><path d="M30 14c-1-3 1-6 4-5.5"/><circle cx="26" cy="29" r="1.8"/><circle cx="38" cy="29" r="1.8"/><path d="M27 38c3 2.5 7 2.5 10 0"/><path d="M28 38.5c0 4 8 4 8 0"/><path d="M14 30c-3 0-4.5 2-4 4.5M50 30c3 0 4.5 2 4 4.5"/><path d="M51 12l2.5-3M54 17l4-.5"/>',
  elder: '<path d="M32 16c8.5 0 15 7 15 15.5S40.5 47 32 47s-15-7-15-15.5S23.5 16 32 16z"/><path d="M24 15.5c0-4.5 3.5-7.5 8-7.5s8 3 8 7.5"/><circle cx="26" cy="30" r="4.2"/><circle cx="38" cy="30" r="4.2"/><path d="M30.2 30h3.6"/><path d="M27 39c3 2 7 2 10 0"/><path d="M48 46v10M48 46c0-3 4-3 4 0"/><path d="M12 22l3 2M10 29h4"/>',
  house: '<path d="M10 31 32 12l22 19"/><path d="M15 27v24h34V27"/><path d="M28 51V39h8v12"/><path d="M32 34.5c-3.5-2.4-5-4.8-4-6.6.9-1.5 2.9-1.5 4 0 1.1-1.5 3.1-1.5 4 0 1 1.8-.5 4.2-4 6.6z" transform="translate(0 -6)"/><path d="M43 18v-6h5v10"/>',
  star: '<path d="M32 9l6.2 13.6 14.8 1.6-11 10 3.2 14.6L32 41.4l-13.2 7.4 3.2-14.6-11-10 14.8-1.6z"/><path d="M52 44l3 3M55 40.5l4-1M10 12l3 3M8 19l4-.5"/>'
}

// emoji → disegno
const BY_EMOJI = {
  '🤳': 'phone', '📱': 'phone', '🎧': 'headphones', '🪩': 'disco', '💃': 'dance', '🕺': 'dance',
  '🚂': 'train', '🚃': 'train', '🎤': 'mic', '👥': 'group', '👯': 'group', '🥂': 'cheers', '🍷': 'cheers',
  '❤️': 'heart', '💕': 'heart', '👨‍👩‍👧': 'house', '👪': 'house', '🍾': 'bottle', '🌍': 'globe', '🌎': 'globe',
  '🎶': 'music', '🎵': 'music', '🤪': 'smile', '😜': 'smile', '😂': 'smile', '📸': 'camera', '📷': 'camera', '⭐': 'star',
  '🎂': 'cake', '🍰': 'cake', '🕶️': 'sunglasses', '😎': 'sunglasses', '💐': 'flower', '🌸': 'flower', '💌': 'letter', '✉️': 'letter',
  '🤝': 'group', '👯': 'group', '👥': 'group', '🙌': 'dance', '👠': 'dance', '🥳': 'smile', '👔': 'smile', '🎩': 'smile',
  '🧑‍🍳': 'smile', '👵': 'elder', '🧓': 'elder', '👶': 'baby', '💞': 'heart', '🍷': 'cheers'
}
// parole del titolo → disegno (per missioni create a mano senza emoji riconosciuta)
const BY_WORD = [
  [/selfie/i, 'phone'], [/tort|dolce|fetta/i, 'cake'], [/occhial/i, 'sunglasses'], [/fior|centrotavol/i, 'flower'], [/dedica|letter/i, 'letter'], [/\bdj\b|music|canzon/i, 'headphones'], [/trenin/i, 'train'], [/cant|karaoke|microf/i, 'mic'],
  [/pista|disco/i, 'disco'], [/ball|danz|coreograf/i, 'dance'], [/brind|calic|bicchier/i, 'cheers'],
  [/bottigl|spumant|champagne/i, 'bottle'], [/famigl/i, 'house'], [/nonn|anzian|saggi/i, 'elder'], [/bimb|giovane|neonat/i, 'baby'], [/cuor|amor|bacio/i, 'heart'], [/gruppo|amici|invitat/i, 'group'],
  [/mondo|ovunque/i, 'globe'], [/posa|faccia|smorf/i, 'smile'], [/foto|scatt/i, 'camera']
]

const name = computed(() => {
  const emoji = (props.icona || '').trim()
  if (BY_EMOJI[emoji]) return BY_EMOJI[emoji]
  const hit = BY_WORD.find(([re]) => re.test(props.titolo))
  return hit ? hit[1] : 'star'
})

// macchie di colore (dietro al disegno, leggermente spostate come un pennarello che "sborda")
const BLOBS = [
  'M30 12c13-2 25 6 25 19s-9 23-23 23S8 46 9 32s8-18 21-20z',
  'M34 10c11 1 20 10 19 23-1 12-11 20-23 20S10 44 11 31c1-12 11-22 23-21z',
  'M28 13c12-4 27 3 27 17 0 15-11 24-25 23S8 43 10 30c1-9 9-15 18-17z'
]
const blob = computed(() => BLOBS[Math.abs(props.seed) % BLOBS.length])
</script>

<template>
  <svg class="gx-doodle-art" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <path class="blob" :d="blob" transform="translate(3 3)" />
    <g class="ink" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" v-html="ART[name]"></g>
  </svg>
</template>
