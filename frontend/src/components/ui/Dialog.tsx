import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'

type ModalFrameProps = {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  variant: 'dialog' | 'drawer'
  closeLabel?: string
}

export function ModalFrame({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  variant,
  closeLabel = 'Fermer',
}: ModalFrameProps) {
  const titleId = useId()
  const descriptionId = useId()
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panelRef.current?.focus()

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
      if (event.key !== 'Tab') return

      const focusableElements = panelRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )
      const focusable = Array.from(focusableElements ?? []).filter(
        (element) => element.offsetParent !== null,
      )
      if (focusable.length === 0) {
        event.preventDefault()
        panelRef.current?.focus()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (document.activeElement === last || !panelRef.current?.contains(document.activeElement))) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
      previousFocus?.focus()
    }
  }, [open, onClose])

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className={`ui-overlay ui-overlay--${variant}`}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose()
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <motion.section
            ref={panelRef}
            className={`ui-modal ui-modal--${variant}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descriptionId : undefined}
            tabIndex={-1}
            initial={variant === 'drawer' ? { x: 28, opacity: 0 } : { y: 12, opacity: 0 }}
            animate={{ x: 0, y: 0, opacity: 1 }}
            exit={variant === 'drawer' ? { x: 28, opacity: 0 } : { y: 12, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
            <header className="ui-modal__header">
              <div>
                <h2 id={titleId}>{title}</h2>
                {description && <p id={descriptionId}>{description}</p>}
              </div>
              <button
                className="ui-icon-button"
                type="button"
                aria-label={closeLabel}
                onClick={onClose}
              >
                <X size={19} />
              </button>
            </header>
            <div className="ui-modal__body">{children}</div>
            {footer && <footer className="ui-modal__footer">{footer}</footer>}
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export type DialogProps = Omit<ModalFrameProps, 'variant'>

export function Dialog(props: DialogProps) {
  return <ModalFrame {...props} variant="dialog" />
}
