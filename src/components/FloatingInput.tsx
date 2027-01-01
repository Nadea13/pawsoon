'use client'

import React, { useId } from 'react'

type FloatingSurface = 'card' | 'tinted'

interface FloatingInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'placeholder'> {
  label: string
  icon?: React.ReactNode
  suffix?: React.ReactNode
  inputClassName?: string
  surface?: FloatingSurface
}

interface FloatingTextareaProps
  extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'placeholder'> {
  label: string
  icon?: React.ReactNode
  inputClassName?: string
  surface?: FloatingSurface
}

const NOTCH_BG: Record<FloatingSurface, string> = {
  card: 'bg-white dark:bg-[#1E1B18] peer-focus:bg-white dark:peer-focus:bg-[#1E1B18]',
  tinted:
    'bg-[linear-gradient(to_bottom,#FAF7F2_50%,#FFFFFF_50%)] dark:bg-[linear-gradient(to_bottom,#161412_50%,#1E1B18_50%)] peer-focus:bg-[linear-gradient(to_bottom,#FAF7F2_50%,#FFFFFF_50%)] dark:peer-focus:bg-[linear-gradient(to_bottom,#161412_50%,#1E1B18_50%)]',
}

const FIELD_INTERACTION =
  'border border-stone-900/15 dark:border-stone-100/15 hover:border-stone-900/30 dark:hover:border-stone-100/30 focus:border-[#C2410C] dark:focus:border-[#FB923C] focus:shadow-[inset_0_0_0_0.5px_#C2410C] dark:focus:shadow-[inset_0_0_0_0.5px_#FB923C] focus:outline-none focus-visible:outline-none caret-[#C2410C] dark:caret-[#FB923C] transition-[border-color,box-shadow,background-color] duration-150'

export function FloatingInput({
  label,
  icon,
  suffix,
  inputClassName,
  className,
  id,
  required,
  surface = 'card',
  ...props
}: FloatingInputProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId

  return (
    <div className={`group relative ${className || ''}`}>
      {icon && (
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-stone-400 dark:text-stone-500 group-focus-within:text-[#C2410C] dark:group-focus-within:text-[#FB923C] transition-colors duration-150">
          {icon}
        </div>
      )}
      <input
        id={inputId}
        placeholder=" "
        required={required}
        {...props}
        className={`peer w-full h-12 rounded-xl bg-white dark:bg-[#1E1B18] text-sm text-stone-900 dark:text-stone-100 ${FIELD_INTERACTION} ${
          icon ? 'pl-10' : 'pl-3'
        } ${suffix ? 'pr-12' : 'pr-3'} ${inputClassName || ''}`}
      />
      {suffix && (
        <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-xs text-stone-400 dark:text-stone-500">
          {suffix}
        </div>
      )}
      <label
        htmlFor={inputId}
        className={`absolute top-0 -translate-y-1/2 left-3 text-[11px] font-medium leading-[1.2] py-0.5 px-1.5 rounded-sm text-stone-500 dark:text-stone-400 ${NOTCH_BG[surface]} peer-placeholder-shown:top-1/2 peer-placeholder-shown:-translate-y-1/2 ${
          icon ? 'peer-placeholder-shown:left-10' : 'peer-placeholder-shown:left-3'
        } peer-placeholder-shown:text-sm peer-placeholder-shown:font-normal peer-placeholder-shown:text-stone-400 dark:peer-placeholder-shown:text-stone-500 peer-placeholder-shown:bg-none peer-placeholder-shown:bg-transparent peer-placeholder-shown:px-0 peer-placeholder-shown:py-0 peer-focus:top-0 peer-focus:-translate-y-1/2 peer-focus:left-3 peer-focus:text-[11px] peer-focus:font-medium peer-focus:px-1.5 peer-focus:py-0.5 peer-focus:text-[#C2410C] dark:peer-focus:text-[#FB923C] transition-[top,left,transform,font-size,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none select-none truncate max-w-[calc(100%-24px)]`}
      >
        {label}
        {required && <span className="text-rose-500 ml-0.5">*</span>}
      </label>
    </div>
  )
}

export function FloatingTextarea({
  label,
  icon,
  inputClassName,
  className,
  id,
  required,
  rows = 2,
  surface = 'card',
  ...props
}: FloatingTextareaProps) {
  const generatedId = useId()
  const textareaId = id ?? generatedId

  return (
    <div className={`group relative ${className || ''}`}>
      {icon && (
        <div className="absolute top-3.5 left-0 pl-3 pointer-events-none text-stone-400 dark:text-stone-500 group-focus-within:text-[#C2410C] dark:group-focus-within:text-[#FB923C] transition-colors duration-150">
          {icon}
        </div>
      )}
      <textarea
        id={textareaId}
        placeholder=" "
        required={required}
        rows={rows}
        {...props}
        className={`peer resize-none w-full rounded-xl bg-white dark:bg-[#1E1B18] text-sm text-stone-900 dark:text-stone-100 py-3 ${FIELD_INTERACTION} ${
          icon ? 'pl-10 pr-3' : 'px-3'
        } ${inputClassName || ''}`}
      />
      <label
        htmlFor={textareaId}
        className={`absolute top-0 -translate-y-1/2 left-3 text-[11px] font-medium leading-[1.2] py-0.5 px-1.5 rounded-sm text-stone-500 dark:text-stone-400 ${NOTCH_BG[surface]} peer-placeholder-shown:top-3.5 peer-placeholder-shown:translate-y-0 ${
          icon ? 'peer-placeholder-shown:left-10' : 'peer-placeholder-shown:left-3'
        } peer-placeholder-shown:text-sm peer-placeholder-shown:font-normal peer-placeholder-shown:text-stone-400 dark:peer-placeholder-shown:text-stone-500 peer-placeholder-shown:bg-none peer-placeholder-shown:bg-transparent peer-placeholder-shown:px-0 peer-placeholder-shown:py-0 peer-focus:top-0 peer-focus:-translate-y-1/2 peer-focus:left-3 peer-focus:text-[11px] peer-focus:font-medium peer-focus:px-1.5 peer-focus:py-0.5 peer-focus:text-[#C2410C] dark:peer-focus:text-[#FB923C] transition-[top,left,transform,font-size,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none select-none truncate max-w-[calc(100%-24px)]`}
      >
        {label}
        {required && <span className="text-rose-500 ml-0.5">*</span>}
      </label>
    </div>
  )
}
