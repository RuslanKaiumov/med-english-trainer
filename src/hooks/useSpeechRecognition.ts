// --- React-хук распознавания речи ---
// Обёртка над SpeechRecognition: управление прослушиванием, накопление транскрипта
// (финального) и промежуточного (interim) текста, ошибки. Online-only.
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getRecognitionCtor,
  isSTTAvailable,
  type SpeechRecognitionLike,
} from '../lib/stt'

export interface SpeechRecognitionState {
  supported: boolean
  listening: boolean
  transcript: string // финальный накопленный текст
  interim: string // текущий промежуточный фрагмент
  error: string | null
  start: () => void
  stop: () => void
  reset: () => void
}

export function useSpeechRecognition(lang = 'en-US'): SpeechRecognitionState {
  const supported = isSTTAvailable()
  const recRef = useRef<SpeechRecognitionLike | null>(null)
  const finalRef = useRef('')
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [interim, setInterim] = useState('')
  const [error, setError] = useState<string | null>(null)

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor()
    if (!Ctor) return
    const rec = new Ctor()
    rec.lang = lang
    rec.interimResults = true
    rec.continuous = true
    rec.maxAlternatives = 1

    rec.onresult = (e) => {
      let intr = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]
        const text = res[0].transcript
        if (res.isFinal) finalRef.current += text + ' '
        else intr += text
      }
      setTranscript(finalRef.current.trim())
      setInterim(intr)
    }
    rec.onerror = (e) => {
      // no-speech / aborted — не считаем фатальной ошибкой UI
      if (e.error !== 'aborted') setError(e.error)
      setListening(false)
    }
    rec.onend = () => {
      setListening(false)
      setInterim('')
    }

    recRef.current = rec
    setError(null)
    setListening(true)
    rec.start()
  }, [lang])

  const stop = useCallback(() => {
    recRef.current?.stop()
  }, [])

  const reset = useCallback(() => {
    finalRef.current = ''
    setTranscript('')
    setInterim('')
    setError(null)
  }, [])

  // подчистка при размонтировании
  useEffect(() => {
    return () => {
      recRef.current?.abort()
    }
  }, [])

  return { supported, listening, transcript, interim, error, start, stop, reset }
}
