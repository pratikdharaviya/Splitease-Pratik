import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

const CONTROL_BASE =
  'w-full rounded-md border border-border bg-surface px-3 text-sm text-ink placeholder:text-muted/70 transition-colors focus:border-ink focus:outline-none disabled:cursor-not-allowed disabled:bg-canvas disabled:text-muted';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Input({ label, error, hint, id, className = '', ...rest }: InputProps) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-ink">
          {label}
        </label>
      )}
      <input
        id={id}
        className={`${CONTROL_BASE} h-9 ${error ? 'border-negative focus:border-negative' : ''} ${className}`}
        {...rest}
      />
      {error && <p className="text-xs text-negative">{error}</p>}
      {!error && hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Select({ label, error, hint, id, className = '', children, ...rest }: SelectProps) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-ink">
          {label}
        </label>
      )}
      <select
        id={id}
        className={`${CONTROL_BASE} h-9 ${error ? 'border-negative focus:border-negative' : ''} ${className}`}
        {...rest}
      >
        {children}
      </select>
      {error && <p className="text-xs text-negative">{error}</p>}
      {!error && hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export function Textarea({ label, error, id, className = '', ...rest }: TextareaProps) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-ink">
          {label}
        </label>
      )}
      <textarea
        id={id}
        className={`${CONTROL_BASE} py-2 ${error ? 'border-negative focus:border-negative' : ''} ${className}`}
        {...rest}
      />
      {error && <p className="text-xs text-negative">{error}</p>}
    </div>
  );
}
