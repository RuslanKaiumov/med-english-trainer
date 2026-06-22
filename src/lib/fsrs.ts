// --- Адаптер FSRS ---
// Связывает нашу минимальную модель srs с движком ts-fsrs.
// Зачем: модель Card фиксирована (хранит только srs-поля спецификации),
// поэтому FSRS-карта реконструируется из этих полей на каждом ревью.
import { fsrs, createEmptyCard, State, Rating, type Grade } from 'ts-fsrs'
import type { Srs, SrsState } from '../types/card'

// Параметры по умолчанию (FSRS-6). Fuzz включён по умолчанию в движке.
const engine = fsrs()

// оценки ревью (без Manual)
export { Rating }
export type ReviewGrade = Grade

// бинарная оценка для passive (выбор варианта): верно/неверно
export function gradeFromCorrect(correct: boolean): ReviewGrade {
  return correct ? Rating.Good : Rating.Again
}

function toFsrsState(s: SrsState): State {
  switch (s) {
    case 'new':
      return State.New
    case 'learning':
      return State.Learning
    case 'review':
      return State.Review
  }
}

function fromFsrsState(s: State): SrsState {
  switch (s) {
    case State.New:
      return 'new'
    case State.Review:
      return 'review'
    // Learning и Relearning схлопываем в "learning"
    case State.Learning:
    case State.Relearning:
    default:
      return 'learning'
  }
}

// Реконструкция FSRS-карты из нашего srs.
function srsToFsrs(srs: Srs, now: Date) {
  const card = createEmptyCard(now)
  card.state = toFsrsState(srs.state)
  card.reps = srs.reps
  card.lapses = srs.lapses
  // для new движок инициализирует stability/difficulty сам; для прочих — восстанавливаем
  if (srs.state !== 'new') {
    if (srs.stability > 0) card.stability = srs.stability
    if (srs.difficulty > 0) card.difficulty = srs.difficulty
  }
  if (srs.due) card.due = new Date(srs.due)
  if (srs.last_seen) card.last_review = new Date(srs.last_seen)
  return card
}

// Главная функция: применяет оценку и возвращает новое srs-состояние.
export function reviewSrs(
  srs: Srs,
  grade: ReviewGrade,
  now: Date = new Date(),
): Srs {
  const card = srsToFsrs(srs, now)
  const { card: next } = engine.next(card, now, grade)
  return {
    state: fromFsrsState(next.state),
    due: next.due.toISOString(),
    stability: next.stability,
    difficulty: next.difficulty,
    reps: next.reps,
    lapses: next.lapses,
    last_seen: now.toISOString(),
  }
}

// Предпросмотр интервалов по всем оценкам (для подписей на кнопках Again/Hard/Good/Easy).
export function previewIntervals(
  srs: Srs,
  now: Date = new Date(),
): Record<ReviewGrade, Date> {
  const card = srsToFsrs(srs, now)
  const record = engine.repeat(card, now)
  return {
    [Rating.Again]: record[Rating.Again].card.due,
    [Rating.Hard]: record[Rating.Hard].card.due,
    [Rating.Good]: record[Rating.Good].card.due,
    [Rating.Easy]: record[Rating.Easy].card.due,
  } as Record<ReviewGrade, Date>
}
