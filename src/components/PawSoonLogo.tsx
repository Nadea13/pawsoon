import React from 'react'

export interface PawSoonLogoProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'wordmark' | 'monogram'
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}

const WORDMARK_SIZE_CLASSES: Record<NonNullable<PawSoonLogoProps['size']>, string> = {
  sm: 'text-[1.125rem]',
  md: 'text-[1.375rem]',
  lg: 'text-[1.75rem]',
  xl: 'text-[2.25rem]',
}

const MONOGRAM_SIZE_CLASSES: Record<NonNullable<PawSoonLogoProps['size']>, string> = {
  sm: 'w-7 h-7 text-[0.95rem] rounded-lg',
  md: 'w-8 h-8 text-[1.1rem] rounded-lg',
  lg: 'w-11 h-11 text-[1.45rem] rounded-xl',
  xl: 'w-14 h-14 text-[1.85rem] rounded-2xl',
}

export function PawSoonLogo({
  variant = 'wordmark',
  size = 'md',
  className = '',
  ...props
}: PawSoonLogoProps) {
  if (variant === 'monogram') {
    return (
      <span
        aria-label="PawSoon"
        className={`inline-flex items-baseline justify-center bg-[#C2410C] text-[#FAF7F2] leading-none select-none shrink-0 shadow-sm pt-[0.18em] transition-[width,height,font-size,border-radius] duration-300 ease-out motion-reduce:transition-none ${MONOGRAM_SIZE_CLASSES[size]} ${className}`.trim()}
        {...props}
      >
        <span className="font-logo font-bold tracking-[-0.04em]">P</span>
        <span className="font-logo-accent font-normal text-[0.82em] -ml-[0.04em] text-[#FED7AA]">
          s
        </span>
      </span>
    )
  }

  return (
    <span
      aria-label="PawSoon"
      className={`inline-flex items-baseline leading-none select-none shrink-0 transition-[font-size] duration-300 ease-out motion-reduce:transition-none ${WORDMARK_SIZE_CLASSES[size]} ${className}`.trim()}
      {...props}
    >
      <span className="font-logo font-semibold tracking-[-0.02em] text-stone-900 dark:text-stone-100">
        Paw
      </span>
      <span className="font-logo-accent font-normal text-[1.05em] ml-[0.04em] text-[#C2410C] dark:text-[#FB923C]">
        Soon
      </span>
    </span>
  )
}
