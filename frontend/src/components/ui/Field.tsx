import type { ReactNode } from 'react'

type FieldProps = {
  label: ReactNode
  children: ReactNode
  id?: string
  help?: ReactNode
  error?: ReactNode
  className?: string
}

/**
 * Regroupe un libellé, un contrôle, une aide et une erreur.
 * Fournis `id` pour associer le libellé au contrôle enfant.
 */
export function Field({
  label,
  children,
  id,
  help,
  error,
  className = '',
}: FieldProps) {
  const helpId = id && help ? `${id}-hint` : undefined
  const errorId = id && error ? `${id}-error` : undefined
  const describedBy = [helpId, errorId].filter(Boolean).join(' ') || undefined

  return (
    <div
      className={`ui-field ${className}`.trim()}
      role={id ? 'group' : undefined}
      aria-labelledby={id ? `${id}-label` : undefined}
      aria-describedby={describedBy}
    >
      <label className="ui-field__label" id={id ? `${id}-label` : undefined} htmlFor={id}>
        {label}
      </label>
      {children}
      {help && <span className="ui-field__hint" id={helpId}>{help}</span>}
      {error && <span className="ui-field__error" id={errorId}>{error}</span>}
    </div>
  )
}
