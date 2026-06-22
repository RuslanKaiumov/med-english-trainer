// --- Хук свайпа/драга для карточек ---
// Pointer-события (работают и на тач, и на мыши). Возвращает обработчики, текущее
// смещение dx и флаг dragging. Горизонтальный свайп за порог → onLeft/onRight,
// короткое касание без смещения → onTap.
import { useCallback, useRef, useState } from 'react'

export interface SwipeHandlers {
  onLeft?: () => void
  onRight?: () => void
  onTap?: () => void
  threshold?: number
  enabled?: boolean
}

export function useSwipe({
  onLeft,
  onRight,
  onTap,
  threshold = 90,
  enabled = true,
}: SwipeHandlers) {
  const startX = useRef(0)
  const startY = useRef(0)
  const active = useRef(false)
  const [dx, setDx] = useState(0)
  const [dragging, setDragging] = useState(false)

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!enabled) return
      active.current = true
      startX.current = e.clientX
      startY.current = e.clientY
      setDragging(true)
      ;(e.target as Element).setPointerCapture?.(e.pointerId)
    },
    [enabled],
  )

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!active.current) return
    setDx(e.clientX - startX.current)
  }, [])

  const onPointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (!active.current) return
      active.current = false
      setDragging(false)
      const moveX = e.clientX - startX.current
      const moveY = e.clientY - startY.current
      setDx(0)
      if (Math.abs(moveX) >= threshold && Math.abs(moveX) > Math.abs(moveY)) {
        if (moveX < 0) onLeft?.()
        else onRight?.()
      } else if (Math.abs(moveX) < 10 && Math.abs(moveY) < 10) {
        onTap?.()
      }
    },
    [onLeft, onRight, onTap, threshold],
  )

  return {
    dx,
    dragging,
    handlers: { onPointerDown, onPointerMove, onPointerUp },
  }
}
