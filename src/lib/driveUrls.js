// Indirizzi delle foto su Google Drive (anteprime e link al file).
// In modalità prova (npm run dev:test) VITE_DRIVE_FILES_URL punta al finto Drive locale,
// così le foto caricate si vedono davvero anche senza Google.
const mock = (import.meta.env.VITE_DRIVE_FILES_URL || '').replace(/\/$/, '')

export const driveThumbUrl = (id, width = 400) =>
  mock
    ? `${mock}/${encodeURIComponent(id)}`
    : `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${width}`

export const driveLink = id =>
  mock ? `${mock}/${encodeURIComponent(id)}` : `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`
