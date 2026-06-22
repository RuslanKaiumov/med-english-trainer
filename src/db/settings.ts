// --- Глобальные настройки приложения ---
import { db } from './db'

export interface AppSettings {
  // показывать русскую подсказку (translation_ru). По умолчанию OFF → режим EN→EN.
  showRussianHint: boolean
}

const KEY = 'settings'
const DEFAULTS: AppSettings = { showRussianHint: false }

export async function getSettings(): Promise<AppSettings> {
  const rec = await db.meta.get(KEY)
  return { ...DEFAULTS, ...((rec?.value as Partial<AppSettings>) ?? {}) }
}

export async function updateSettings(
  patch: Partial<AppSettings>,
): Promise<AppSettings> {
  const next = { ...(await getSettings()), ...patch }
  await db.meta.put({ key: KEY, value: next })
  return next
}
