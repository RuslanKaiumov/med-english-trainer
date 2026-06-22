// --- TTS через Web Speech API (speechSynthesis) ---
// Озвучка audio_text карточек. Доступно офлайн на большинстве платформ.

export function isTTSAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

// Голоса грузятся асинхронно; выбираем английский (предпочтительно en-US).
function pickEnglishVoice(): SpeechSynthesisVoice | null {
  if (!isTTSAvailable()) return null
  const voices = window.speechSynthesis.getVoices()
  if (!voices.length) return null
  return (
    voices.find((v) => v.lang === 'en-US') ??
    voices.find((v) => v.lang?.toLowerCase().startsWith('en')) ??
    null
  )
}

export interface SpeakOptions {
  rate?: number
  lang?: string
}

export function speak(text: string, opts: SpeakOptions = {}): void {
  if (!isTTSAvailable() || !text) return
  const synth = window.speechSynthesis
  synth.cancel() // прерываем предыдущее произношение
  const u = new SpeechSynthesisUtterance(text)
  u.lang = opts.lang ?? 'en-US'
  u.rate = opts.rate ?? 1
  const voice = pickEnglishVoice()
  if (voice) u.voice = voice
  synth.speak(u)
}

export function cancelSpeak(): void {
  if (isTTSAvailable()) window.speechSynthesis.cancel()
}

// Прогрев списка голосов (в некоторых браузерах getVoices пуст до события).
export function warmUpVoices(): void {
  if (!isTTSAvailable()) return
  window.speechSynthesis.getVoices()
}
