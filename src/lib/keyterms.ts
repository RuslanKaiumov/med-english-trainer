// --- Ключевые термины и покрытие ответа ---
// Для Explain-it: из эталонного определения извлекаем ключевые слова, которые
// должны прозвучать в ответе, и проверяем, какие из них пользователь упомянул.
// Это даёт обратную связь как на интервью: что сказано, что упущено.
import type { Card } from '../types/card'

// частые служебные слова, которые не несут смысла ответа
const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'into', 'than', 'then',
  'they', 'them', 'their', 'there', 'here', 'have', 'has', 'had', 'are', 'was',
  'were', 'will', 'would', 'can', 'could', 'should', 'may', 'might', 'such',
  'when', 'which', 'while', 'what', 'where', 'whose', 'about', 'above', 'below',
  'between', 'because', 'without', 'within', 'over', 'under', 'often', 'usually',
  'used', 'use', 'using', 'its', 'itself', 'each', 'other', 'more', 'most',
  'some', 'many', 'much', 'very', 'also', 'only', 'not', 'but',
])

// лёгкий стем: для длинных слов отбрасываем 2 последних буквы (плюрали/инфлексии)
function stem(word: string): string {
  return word.length > 5 ? word.slice(0, -2) : word
}

// Извлекает до `limit` ключевых терминов из term + definition карточки.
export function extractKeyTerms(card: Card, limit = 8): string[] {
  const text = `${card.term}. ${card.definition}`.toLowerCase()
  const words = text.match(/[a-z][a-z'-]+/g) ?? []
  const seen = new Set<string>()
  const out: string[] = []
  for (const w of words) {
    if (w.length <= 3 || STOPWORDS.has(w)) continue
    const key = stem(w)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(w)
    if (out.length >= limit) break
  }
  return out
}

export interface TermCoverage {
  term: string
  hit: boolean
}

// Проверяет, какие ключевые термины встречаются в ответе (по стему, регистр игнор.).
export function matchCoverage(answer: string, keyTerms: string[]): TermCoverage[] {
  const a = answer.toLowerCase()
  return keyTerms.map((t) => ({ term: t, hit: a.includes(stem(t)) }))
}

// Доля покрытых терминов 0..1.
export function coverageScore(coverage: TermCoverage[]): number {
  if (coverage.length === 0) return 0
  return coverage.filter((c) => c.hit).length / coverage.length
}
