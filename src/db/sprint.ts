// --- Логика спринтов ---
// 50-дневный цикл. День спринта = число активных дней (с >=1 ответом),
// чтобы прогресс двигался по факту занятий, а не по календарю простоя.
// На дне 50 — пауза новых карточек и Grand Review (с подмешиванием прошлых спринтов).
import { db } from './db'
import { dayKey } from '../lib/dates'
import {
  SPRINT_LENGTH_DAYS,
  SPRINT_PASS_THRESHOLD,
  CROSS_SPRINT_SAMPLE_RATIO,
  themeForSprint,
} from '../config'
import type { Card } from '../types/card'

const SPRINT_KEY = 'sprint_state'

export type SprintStatus = 'active' | 'grand_review' | 'completed'

export interface SprintState {
  index: number // 1-based номер спринта
  theme: string // домен текущей ротационной темы
  unlocked: number // максимальный разблокированный спринт
  activeDays: number // пройдено активных дней (1..50)
  lastActiveDay: string | null // YYYY-MM-DD последнего активного дня
  status: SprintStatus
  themesHistory: string[]
}

export function sprintTag(index: number): string {
  return `sprint:${index}`
}

async function readState(): Promise<SprintState | null> {
  const rec = await db.meta.get(SPRINT_KEY)
  return (rec?.value as SprintState | undefined) ?? null
}

async function writeState(state: SprintState): Promise<void> {
  await db.meta.put({ key: SPRINT_KEY, value: state })
}

// Создаёт стартовый спринт при первом запуске. Идемпотентно.
export async function ensureSprint(now: Date = new Date()): Promise<SprintState> {
  const existing = await readState()
  if (existing) return existing
  const theme = themeForSprint(1)
  const state: SprintState = {
    index: 1,
    theme,
    unlocked: 1,
    activeDays: 1,
    lastActiveDay: dayKey(now),
    status: 'active',
    themesHistory: [theme],
  }
  await writeState(state)
  return state
}

export async function getSprintState(): Promise<SprintState | null> {
  return readState()
}

// Сохранение состояния (вызывается из транзакции applyReview после touchActiveDay).
export async function saveSprintState(state: SprintState): Promise<void> {
  await writeState(state)
}

// Учёт активного дня. Вызывается при ответе пользователя (в транзакции applyReview).
// При новом календарном дне с активностью увеличивает день спринта; на дне 50 —
// переводит спринт в режим grand_review (пауза новых карточек).
// Мутирует переданный объект и НЕ пишет в БД (запись делает вызывающая транзакция).
export function touchActiveDay(state: SprintState, now: Date = new Date()): SprintState {
  if (state.status !== 'active') return state
  const today = dayKey(now)
  if (state.lastActiveDay !== today) {
    state.activeDays += 1
    state.lastActiveDay = today
  }
  if (state.activeDays >= SPRINT_LENGTH_DAYS) {
    state.status = 'grand_review'
  }
  return state
}

// --- Grand Review ---

export interface GrandReview {
  sprintIndex: number
  current: Card[] // карточки текущего спринта
  crossSprint: Card[] // случайная выборка из всех прошлых спринтов
  all: Card[] // объединённый перемешанный набор для теста
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Собирает набор Grand Review: все карточки текущего спринта + случайная доля
// (CROSS_SPRINT_SAMPLE_RATIO) карточек из всех предыдущих спринтов.
export async function buildGrandReview(
  sprintIndex?: number,
): Promise<GrandReview> {
  const state = await ensureSprint()
  const index = sprintIndex ?? state.index

  const all = await db.cards.toArray()
  const inSprint = (c: Card, n: number) => c.tags.includes(sprintTag(n))

  const current = all.filter((c) => inSprint(c, index))
  const previous = all.filter((c) =>
    c.tags.some((t) => {
      const m = /^sprint:(\d+)$/.exec(t)
      return m ? Number(m[1]) < index : false
    }),
  )

  const sampleSize = Math.ceil(current.length * CROSS_SPRINT_SAMPLE_RATIO)
  const crossSprint = shuffle(previous).slice(0, sampleSize)

  return {
    sprintIndex: index,
    current,
    crossSprint,
    all: shuffle([...current, ...crossSprint]),
  }
}

export interface GrandReviewOutcome {
  passed: boolean
  accuracy: number
  unlockedNext: boolean
  state: SprintState
}

// Фиксирует результат Grand Review. При accuracy > порога разблокирует и стартует
// следующий спринт (ротация темы, сброс дней). При провале — спринт остаётся в
// режиме grand_review (можно перепройти).
export async function gradeGrandReview(
  correct: number,
  total: number,
  now: Date = new Date(),
): Promise<GrandReviewOutcome> {
  const state = await ensureSprint()
  const accuracy = total > 0 ? correct / total : 0
  const passed = accuracy >= SPRINT_PASS_THRESHOLD

  if (!passed) {
    return { passed, accuracy, unlockedNext: false, state }
  }

  // помечаем текущий завершённым и запускаем следующий
  const nextIndex = state.index + 1
  const nextTheme = themeForSprint(nextIndex)
  const next: SprintState = {
    index: nextIndex,
    theme: nextTheme,
    unlocked: Math.max(state.unlocked, nextIndex),
    activeDays: 1,
    lastActiveDay: dayKey(now),
    status: 'active',
    themesHistory: [...state.themesHistory, nextTheme],
  }
  await writeState(next)
  return { passed, accuracy, unlockedNext: true, state: next }
}
