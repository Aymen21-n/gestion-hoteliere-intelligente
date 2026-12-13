import { useEffect } from 'react'
import { AlertCircle, CheckCircle2, Info, X, type LucideIcon } from 'lucide-react'

type ToastProps = {
  message: string
  tone?: 'success' | 'danger' | 'info'
  onClose: () => void
  duration?: number
}

const toastIcons: Record<NonNullable<ToastProps['tone']>, LucideIcon> = {
  success: CheckCircle2,
  danger: AlertCircle,
  info: Info,
}

export function Toast({
  message,
  tone = 'info',
  onClose,
  duration = 5000,
}: ToastProps) {
  useEffect(() => {
    if (duration <= 0) return
    const timer = window.setTimeout(onClose, duration)
    return () => window.clearTimeout(timer)
  }, [duration, onClose])

  const Icon = toastIcons[tone]
  return (
    <div
      className={`ui-toast ui-toast--${tone}`}
      role={tone === 'danger' ? 'alert' : 'status'}
      aria-live={tone === 'danger' ? 'assertive' : 'polite'}
    >
      <Icon size={19} aria-hidden="true" />
      <span>{message}</span>
      <button type="button" aria-label="Fermer la notification" onClick={onClose}>
        <X size={17} />
      </button>
    </div>
  )
}
