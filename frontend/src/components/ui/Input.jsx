import { forwardRef } from 'react';
import { cn } from '../../utils';

/**
 * Input — one field shell for input and textarea.
 */
const Input = forwardRef(({
  label,
  error,
  helperText,
  className = '',
  id,
  name,
  required = false,
  disabled = false,
  icon,
  as = 'input',
  rows = 3,
  ...props
}, ref) => {
  const fieldId = id || name || label?.toLowerCase().replace(/\s+/g, '-');
  const describedBy = error
    ? `${fieldId}-error`
    : helperText
      ? `${fieldId}-helper`
      : undefined;

  const fieldClasses = cn(
    'w-full rounded-field border bg-cloth px-3 text-[14px] text-ink placeholder:text-muted',
    'transition-colors duration-150 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20',
    'disabled:cursor-not-allowed disabled:bg-cloth-2 disabled:text-muted',
    as === 'textarea' ? 'min-h-[76px] py-2.5 leading-relaxed' : 'h-10',
    icon && as !== 'textarea' ? 'pl-10' : '',
    error ? 'border-danger focus:border-danger focus:ring-danger/20' : 'border-line'
  );

  return (
    <div className={cn('w-full', className)}>
      {label && (
        <label htmlFor={fieldId} className="mb-1.5 block text-[13px] font-medium text-ink-2">
          {label}
          {required && <span className="ml-1 text-ticket" aria-hidden="true">*</span>}
        </label>
      )}
      <div className="relative">
        {icon && (
          <div
            className={cn(
              'pointer-events-none absolute left-3 w-4 text-muted',
              as === 'textarea' ? 'top-3' : 'top-1/2 -translate-y-1/2'
            )}
            aria-hidden="true"
          >
            {icon}
          </div>
        )}
        {as === 'textarea' ? (
          <textarea
            ref={ref}
            id={fieldId}
            name={name}
            rows={rows}
            disabled={disabled}
            className={fieldClasses}
            aria-invalid={error ? 'true' : 'false'}
            aria-describedby={describedBy}
            {...props}
          />
        ) : (
          <input
            ref={ref}
            id={fieldId}
            name={name}
            disabled={disabled}
            className={fieldClasses}
            aria-invalid={error ? 'true' : 'false'}
            aria-describedby={describedBy}
            {...props}
          />
        )}
      </div>
      {error && (
        <p id={`${fieldId}-error`} className="mt-1.5 text-[12.5px] text-danger" role="alert">
          {error}
        </p>
      )}
      {helperText && !error && (
        <p id={`${fieldId}-helper`} className="mt-1.5 text-[12.5px] text-muted">
          {helperText}
        </p>
      )}
    </div>
  );
});

Input.displayName = 'Input';

export default Input;
