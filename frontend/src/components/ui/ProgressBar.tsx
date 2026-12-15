type ProgressBarProps = {
  label: string
  max: number
  tone?: 'success' | 'danger' | 'neutral'
  value: number
}

export function ProgressBar({
  label,
  max,
  tone = 'neutral',
  value,
}: ProgressBarProps) {
  return (
    <progress
      aria-label={label}
      className={`ui-progress ui-progress--${tone} w-full`}
      max={max}
      value={value}
    />
  )
}
