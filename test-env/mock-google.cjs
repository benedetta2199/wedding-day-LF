// Finto ambiente Google Apps Script: esegue il VERO google/apps-script.gs in Node, con
// fogli (SpreadsheetApp), Drive, cache, proprietà e lock simulati.
// Usato da `npm run dev:test` (sito di prova) e `npm run test:backend` (test automatici).
//
// Con `dataDir` lo stato (fogli, proprietà, file di Drive) viene salvato su disco e ritrovato
// al riavvio; senza, resta in memoria.
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

// Le date nei fogli diventano { $d: ms } nel JSON e tornano Date al caricamento
const replacer = function (key, value) {
  const raw = this[key]
  return raw instanceof Date ? { $d: raw.getTime() } : value
}
const reviver = (key, value) => (value && typeof value === 'object' && '$d' in value ? new Date(value.$d) : value)

// clock: { t: ms | null } → se t è un numero, lo script vede quell'ora (per provare finestre di tempo)
function makeEnv({ scriptPath, dataDir = null, password = 'pw', clock = null } = {}) {
  const stateFile = dataDir && path.join(dataDir, 'stato.json')
  const filesDir = dataDir && path.join(dataDir, 'drive')
  if (dataDir) fs.mkdirSync(filesDir, { recursive: true })

  const saved = stateFile && fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8'), reviver) : null
  const state = saved || { sheets: {}, props: { ADMIN_PASSWORD: password }, drive: [] }
  const cache = {}
  const drive = state.drive // [{ id, name, mime, created, trashed, desc }]

  function persist() {
    if (stateFile) fs.writeFileSync(stateFile, JSON.stringify(state, replacer))
  }

  // ---------- Fogli ----------
  const sheetApis = {}
  function sheetApi(name) {
    if (sheetApis[name]) return sheetApis[name]
    const rows = state.sheets[name]
    const sheet = {
      rows,
      getName: () => name,
      getLastRow: () => rows.length,
      getLastColumn: () => Math.max(0, ...rows.map(r => r.length)),
      appendRow: r => rows.push(r.slice()),
      deleteRow: n => rows.splice(n - 1, 1),
      setFrozenRows() {},
      setColumnWidth() {},
      getDataRange: () => sheet.getRange(1, 1, rows.length, sheet.getLastColumn()),
      getRange(r, c, nr = 1, nc = 1) {
        const range = {
          getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => {
            const v = rows[r - 1 + i]?.[c - 1 + j]
            return v === undefined || v === null ? '' : v
          })),
          getValue: () => rows[r - 1]?.[c - 1] ?? '',
          setValues(vals) {
            vals.forEach((row, i) => {
              rows[r - 1 + i] ||= []
              row.forEach((v, j) => {
                // come Google: l'apostrofo iniziale (testo forzato) non resta nel valore
                rows[r - 1 + i][c - 1 + j] = typeof v === 'string' && v.startsWith("'") ? v.slice(1) : v
              })
            })
            return range
          },
          setValue(v) { return range.setValues([[v]]) },
          setFontWeight() { return range },
          insertCheckboxes() { return range },
          createTextFinder(text) {
            return { matchEntireCell: () => ({ findNext: () => {
              for (let i = 0; i < nr; i++) if (String(rows[r - 1 + i]?.[c - 1]) === text) return { getRow: () => r + i }
              return null
            } }) }
          }
        }
        return range
      }
    }
    sheetApis[name] = sheet
    return sheet
  }

  const spreadsheet = {
    getName: () => 'Foglio di prova',
    getSheets: () => Object.keys(state.sheets).map(sheetApi),
    getSheetByName: n => (state.sheets[n] ? sheetApi(n) : null),
    insertSheet: n => {
      state.sheets[n] = []
      return sheetApi(n)
    }
  }

  // ---------- Drive ----------
  const fileApi = f => ({
    getId: () => f.id,
    getMimeType: () => f.mime,
    isTrashed: () => f.trashed,
    getDateCreated: () => new Date(f.created),
    setDescription: d => (f.desc = d),
    setTrashed: v => (f.trashed = v)
  })
  const iterator = list => {
    let i = 0
    return { hasNext: () => i < list.length, next: () => list[i++] }
  }
  const folder = {
    createFile: blob => {
      const f = { id: 'f' + crypto.randomUUID().replace(/-/g, '').slice(0, 16), name: blob.name, mime: blob.mime, created: Date.now(), trashed: false, desc: '' }
      const bytes = Buffer.from(blob.bytes.map(b => b & 255))
      if (filesDir) fs.writeFileSync(path.join(filesDir, f.id), bytes)
      else f.bytes = bytes
      drive.push(f)
      return fileApi(f)
    },
    getFiles: () => iterator(drive.map(fileApi)),
    getFolders: () => iterator([]),
    getName: () => 'Foto di prova',
    getSharingAccess: () => 'ANYONE_WITH_LINK',
    getSharingPermission: () => 'VIEW'
  }

  // Date "finta": con clock.t impostato, new Date() e Date.now() restituiscono quell'ora
  const RealDate = Date
  class ClockDate extends RealDate {
    constructor(...args) { super(...(args.length ? args : [clock && clock.t != null ? clock.t : RealDate.now()])) }
    static now() { return clock && clock.t != null ? clock.t : RealDate.now() }
  }
  const env = {
    Date: ClockDate,
    SpreadsheetApp: { openById: () => spreadsheet },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => state.props[k] ?? null, setProperty: (k, v) => (state.props[k] = v) }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => (cache[k] = v), remove: k => delete cache[k] }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      sleep() {},
      getUuid: () => crypto.randomUUID(),
      computeDigest: (_, s) => [...crypto.createHash('sha256').update(s).digest()].map(b => (b > 127 ? b - 256 : b)),
      DigestAlgorithm: { SHA_256: 'sha' },
      formatDate: d => new Date(d).toISOString().replace('T', ' ').slice(0, 19),
      base64Decode: s => [...Buffer.from(s, 'base64')],
      newBlob: (bytes, mime, name) => ({ bytes, mime, name })
    },
    ContentService: { createTextOutput: s => ({ setMimeType: () => JSON.parse(s) }), MimeType: { JSON: 'json' } },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'prova@locale' }) },
    Logger: { log() {} },
    DriveApp: {
      getFolderById: () => folder,
      getFileById: id => {
        const f = drive.find(x => x.id === id)
        if (!f) throw new Error('File non trovato: ' + id)
        return fileApi(f)
      },
      Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK', ANYONE: 'ANYONE' }
    }
  }

  const code = fs.readFileSync(scriptPath, 'utf8')
  const names = Object.keys(env)
  const { doPost } = new Function(...names, code + '\nreturn { doPost };')(...names.map(n => env[n]))

  return {
    post(data) {
      const result = doPost({ postData: { contents: JSON.stringify(data) } })
      persist()
      return result
    },
    // contenuto di un file del finto Drive (per mostrare le foto nel sito di prova)
    file(id) {
      const f = drive.find(x => x.id === id)
      if (!f) return null
      const bytes = f.bytes || (filesDir && fs.existsSync(path.join(filesDir, f.id)) ? fs.readFileSync(path.join(filesDir, f.id)) : null)
      return bytes && { mime: f.mime, bytes, trashed: f.trashed }
    },
    sheets: new Proxy({}, { get: (_, n) => (state.sheets[n] ? sheetApi(n) : undefined) }),
    drive,
    isNew: !saved
  }
}

module.exports = { makeEnv }
