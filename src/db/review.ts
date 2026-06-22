// --- Применение ревью и дневной прогресс ---
import { db } from './db'
import { reviewSrs, type ReviewGrade } from '../lib/fsrs'
import { dayKey, dayNumber } from '../lib/dates'
import { ensureSprint, touchActiveDay, saveSprintState, sprintTag } from './sprint'
import type { Srs } from '../types/card'

const DAILY_KEY = 'daily_progress'
const STREAK_KEY = 'streak'

export interface StreakState {
  current: number // текущая серия активных дней подряд
  longest: number // рекорд
  lastDayNumber: number | null // номер последнего активного дня
}

export async function getStreak(): Promise<StreakState> {
  const rec = await db.meta.get(STREAK_KEY)
  return (rec?.value as StreakState | undefined) ?? { current: 0, longest: 0, lastDayNumber: null }
}

// Обновляет серию: тот же день — без изменений; вчера — +1; иначе — сброс до 1.
function bumpStreak(s: StreakState, now: Date): StreakState {
  const today = dayNumber(now)
  if (s.lastDayNumber === today) return s
  const current = s.lastDayNumber === today - 1 ? s.current + 1 : 1
  return {
    current,
    longest: Math.max(s.longest, current),
    lastDayNumber: today,
  }
}

export interface DailyProgress {
  date: string // YYYY-MM-DD (локальный)
  newActive: number // введено новых active за день
  newPassive: number // введено новых passive за день
  reviews: number // всего ответов за день
}

function emptyProgress(date: string): DailyProgress {
  return { date, newActive: 0, newPassive: 0, reviews: 0 }
}

// Текущий дневной прогресс. Если запись от прошлого дня — считаем день обнулённым.
export async function getDailyProgress(
  now: Date = new Date(),
): Promise<DailyProgress> {
  const today = dayKey(now)
  const rec = await db.meta.get(DAILY_KEY)
  const val = rec?.value as DailyProgress | undefined
  if (!val || val.date !== today) return emptyProgress(today)
  return val
}

// Применяет оценку к карточке: пересчёт FSRS, запись srs, обновление дневных счётчиков.
// Если карточка была "new" — увеличиваем дневной приток по её треку (для intake cap).
export async function applyReview(
  cardId: string,
  grade: ReviewGrade,
  now: Date = new Date(),
): Promise<Srs> {
  return db.transaction('rw', db.cards, db.meta, async () => {
    const card = await db.cards.get(cardId)
    if (!card) throw new Error(`Card not found: ${cardId}`)

    const sprint = await ensureSprint(now)
    const wasNew = card.srs.state === 'new'

    // первая встреча новой карточки → закрепляем за текущим спринтом (для Grand Review)
    if (wasNew) {
      const tag = sprintTag(sprint.index)
      if (!card.tags.includes(tag)) card.tags = [...card.tags, tag]
    }

    card.srs = reviewSrs(card.srs, grade, now)
    await db.cards.put(card)

    const prog = await getDailyProgress(now)
    if (wasNew) {
      if (card.track === 'active') prog.newActive += 1
      else prog.newPassive += 1
    }
    prog.reviews += 1
    await db.meta.put({ key: DAILY_KEY, value: prog })

    // учёт активного дня спринта (может перевести в grand_review на дне 50)
    touchActiveDay(sprint, now)
    await saveSprintState(sprint)

    // серия активных дней (streak)
    const streak = bumpStreak(await getStreak(), now)
    await db.meta.put({ key: STREAK_KEY, value: streak })

    return card.srs
  })
}
