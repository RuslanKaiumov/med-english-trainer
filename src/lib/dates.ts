// --- Утилиты дат ---
// Единая трактовка "дня" по локальному времени устройства.

// Ключ дня YYYY-MM-DD (локальная дата) — для дневных счётчиков и стриков.
export function dayKey(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

// Номер локального дня (целые сутки от эпохи) — для детерминированного выбора
// "фразы дня" и т.п. Стабилен в пределах одних суток.
export function dayNumber(d: Date = new Date()): number {
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  return Math.floor(start / 86_400_000)
}
