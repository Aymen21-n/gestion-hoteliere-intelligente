import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react'

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: ReactNode
  hint?: ReactNode
  error?: ReactNode
  wrapperClassName?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  function Input(
    { label, hint, error, id, className = '', wrapperClassName = '', ...props },
    ref,
  ) {
    const inputId = id ?? props.name
    const hintId = inputId && hint ? `${inputId}-hint` : undefined
    const errorId = inputId && error ? `${inputId}-error` : undefined

    return (
      <div className={`ui-field ${wrapperClassName}`.trim()}>
        {label && inputId && <label htmlFor={inputId}>{label}</label>}
        <input
          ref={ref}
          id={inputId}
          className={`ui-input ${className}`.trim()}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
          {...props}
        />
        {hint && <span className="ui-field__hint" id={hintId}>{hint}</span>}
        {error && <span className="ui-field__error" id={errorId}>{error}</span>}
      </div>
    )
  },
)
