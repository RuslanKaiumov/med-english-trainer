// --- STT через Web Speech API (SpeechRecognition) ---
// Распознавание речи для режима Explain-it. ОНЛАЙН-ONLY, целевая платформа —
// Android Chrome (webkitSpeechRecognition). На неподдерживаемых платформах
// обязателен текстовый fallback (см. компонент ExplainIt).

// Минимальные типы (webkit-вариант отсутствует в стандартном lib.dom).
interface SRAlternative {
  transcript: string
  confidence: number
}
interface SRResult {
  readonly isFinal: boolean
  readonly length: number
  [index: number]: SRAlternative
}
interface SRResultList {
  readonly length: number
  [index: number]: SRResult
}
export interface SpeechRecognitionEventLike extends Event {
  readonly resultIndex: number
  readonly results: SRResultList
}
export interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string
  readonly message: string
}
export interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: SpeechRecognitionEventLike) => void) | null
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike

export function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function isSTTAvailable(): boolean {
  return getRecognitionCtor() !== null
}
