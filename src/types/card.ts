// --- Модель данных Card ---
// Поля строго по спецификации задания. Менять состав полей нельзя:
// от них зависят merge-логика, FSRS-движок и генератор карточек.

export type Track = 'active' | 'passive'
export type SrsState = 'new' | 'learning' | 'review'

export interface Srs {
  state: SrsState
  // due/last_seen — ISO-строки. null = карточка ещё не планировалась (state "new").
  due: string | null
  stability: number
  difficulty: number
  reps: number
  lapses: number
  last_seen: string | null
}

export interface Card {
  id: string
  domain: string
  track: Track
  term: string
  definition: string
  example: string
  context_sentence: string
  // translation_ru опционально и по умолчанию скрыт (режим EN→EN)
  translation_ru?: string
  audio_text: string
  // пустая строка = обычная карточка; непустая = режим Explain-it
  explain_prompt: string
  tags: string[]
  srs: Srs
}

// Формат seed/выгрузок генератора
export interface CardBundle {
  schema_version: number
  generated_for?: string
  sprint_theme?: string
  cards: Card[]
}
