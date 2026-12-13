import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react'

type SliderProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: ReactNode
  hint?: ReactNode
}

export const Slider = forwardRef<HTMLInputElement, SliderProps>(
  function Slider({ label, hint, id, name, ...props }, ref) {
    const inputId = id ?? name
    const hintId = inputId && hint ? `${inputId}-hint` : undefined

    return (
      <div className="ui-field">
        {inputId && <label htmlFor={inputId}>{label}</label>}
        <input
          {...props}
          ref={ref}
          id={inputId}
          name={name}
          type="range"
          className="w-full accent-[var(--color-accent)]"
          aria-describedby={hintId}
        />
        {hint && (
          <span className="ui-field__hint" id={hintId}>
            {hint}
          </span>
        )}
      </div>
    )
  },
)
