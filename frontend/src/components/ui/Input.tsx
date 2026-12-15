import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react'

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: ReactNode
  hint?: ReactNode
  error?: ReactNode
  endAdornment?: ReactNode
  wrapperClassName?: string
}

/**
 * Saisit une valeur dans un contrôle texte avec libellé et retours facultatifs.
 * Utilise hint et error pour annoncer l'aide et l'état de validation.
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(
  function Input(
    { label, hint, error, endAdornment, id, className = '', wrapperClassName = '', style, ...props },
    ref,
  ) {
    const inputId = id ?? props.name
    const hintId = inputId && hint ? `${inputId}-hint` : undefined
    const errorId = inputId && error ? `${inputId}-error` : undefined

    return (
      <div className={`ui-field ${wrapperClassName}`.trim()}>
        {label && inputId && <label htmlFor={inputId}>{label}</label>}
        {endAdornment ? (
          <div className="ui-field__control" style={{ position: 'relative' }}>
            <input
              ref={ref}
              id={inputId}
              className={`ui-input ${className}`.trim()}
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
              style={{ ...style, paddingInlineEnd: 'var(--space-12)' }}
              {...props}
            />
            <span
              className="ui-field__end-adornment"
              style={{
                position: 'absolute',
                insetInlineEnd: 'var(--space-2)',
                top: '50%',
                transform: 'translateY(-50%)',
              }}
            >
              {endAdornment}
            </span>
          </div>
        ) : (
          <input
            ref={ref}
            id={inputId}
            className={`ui-input ${className}`.trim()}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
            {...props}
          />
        )}
        {hint && <span className="ui-field__hint" id={hintId}>{hint}</span>}
        {error && <span className="ui-field__error" id={errorId}>{error}</span>}
      </div>
    )
  },
)
