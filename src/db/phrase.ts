// --- Фраза дня ---
// 1 фиксированная рабочая фраза в день. Детерминированный выбор по номеру дня,
// чтобы в течение суток фраза не менялась и была одинаковой при перезагрузках.
import { db } from './db'
import { dayNumber } from '../lib/dates'
import { PHRASE_DOMAIN } from '../config'
import type { Card } from '../types/card'

export async function getPhraseOfTheDay(
  now: Date = new Date(),
): Promise<Card | null> {
  const phrases = await db.cards.where('domain').equals(PHRASE_DOMAIN).sortBy('id')
  if (phrases.length === 0) return null
  const idx = ((dayNumber(now) % phrases.length) + phrases.length) % phrases.length
  return phrases[idx]
}
