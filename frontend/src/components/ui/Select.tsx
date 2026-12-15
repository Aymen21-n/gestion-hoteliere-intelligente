import {
  forwardRef,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react'

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: ReactNode
  hint?: ReactNode
  error?: ReactNode
  wrapperClassName?: string
}

/**
 * Propose un choix natif avec libellé, aide et retour de validation.
 * Les options sont fournies comme enfants du composant.
 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  function Select(
    { label, hint, error, id, className = '', wrapperClassName = '', children, ...props },
    ref,
  ) {
    const selectId = id ?? props.name
    const hintId = selectId && hint ? `${selectId}-hint` : undefined
    const errorId = selectId && error ? `${selectId}-error` : undefined

    return (
      <div className={`ui-field ${wrapperClassName}`.trim()}>
        {label && selectId && <label htmlFor={selectId}>{label}</label>}
        <select
          ref={ref}
          id={selectId}
          className={`ui-select ${className}`.trim()}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
          {...props}
        >
          {children}
        </select>
        {hint && <span className="ui-field__hint" id={hintId}>{hint}</span>}
        {error && <span className="ui-field__error" id={errorId}>{error}</span>}
      </div>
    )
  },
)
