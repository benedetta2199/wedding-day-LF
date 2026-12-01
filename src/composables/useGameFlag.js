import { ref, readonly } from 'vue'

// Flag persistente che sblocca la voce "Game" nel menu.
// Predefinito: false. Diventa true al primo accesso a /game.
const KEY = 'gameEnabled'

function read() {
  try { return localStorage.getItem(KEY) === 'true' } catch { return false }
}

// Stato condiviso da tutta l'app (singleton a livello di modulo).
const enabled = ref(read())

// Sincronizza tra schede/finestre aperte sullo stesso sito.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => {
    if (e.key === KEY || e.key === null) enabled.value = read()
  })
}

export function enableGame() {
  enabled.value = true
  try { localStorage.setItem(KEY, 'true') } catch {}
}

export function useGameFlag() {
  return { gameEnabled: readonly(enabled), enableGame }
}
