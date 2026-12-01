// Aspetto "tutto diverso" delle tessere (missioni, azioni degli sposi):
// da 1 a 3 doodle colorati con forma, colore, dimensione, rotazione e posizione variabili,
// e il lato del disegno principale. Dipende solo dall'id, quindi la stessa tessera resta sempre uguale.

const KINDS = ['star', 'heart', 'spark', 'dot', 'squiggle', 'loop']
const COLORS = ['limone', 'geranio', 'cielo', 'mandarino', 'white']

function hashOf(text) {
  let h = 2166136261
  for (let k = 0; k < text.length; k++) h = Math.imul(h ^ text.charCodeAt(k), 16777619)
  return h >>> 0
}

// opzioni: area verticale (in %) in cui mettere i doodle
export function doodleLook(id, { top = 44, span = 36 } = {}) {
  let h = hashOf(String(id)) || 1
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296
  const artLeft = rnd() < 0.4
  const n = 1 + Math.floor(rnd() * 3)
  const decos = Array.from({ length: n }, () => {
    const kind = KINDS[Math.floor(rnd() * KINDS.length)]
    return {
      kind,
      color: COLORS[Math.floor(rnd() * COLORS.length)],
      // nella metà libera dal disegno
      x: (artLeft ? 50 : 6) + rnd() * 38,
      y: top + rnd() * span,
      size: kind === 'dot' ? 6 + rnd() * 6 : 11 + rnd() * 10,
      rot: Math.round(-35 + rnd() * 70)
    }
  })
  return { artLeft, decos }
}

export const decoStyle = d => ({
  left: `${d.x}%`,
  top: `${d.y}%`,
  width: `${d.kind === 'squiggle' || d.kind === 'loop' ? d.size * 2.2 : d.size}px`,
  height: `${d.size}px`,
  background: d.color === 'white' ? '#fff' : `var(--${d.color})`,
  transform: `rotate(${d.rot}deg)`
})
