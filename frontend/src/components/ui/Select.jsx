import { forwardRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../utils';

/**
 * Select — same field shell as Input, with a quiet chevron.
 */
const Select = forwardRef(({
  label,
  error,
  helperText,
  options = [],
  className = '',
  id,
  name,
  required = false,
  disabled = false,
  placeholder,
  value,
  ...props
}, ref) => {
  const fieldId = id || name || label?.toLowerCase().replace(/\s+/g, '-');
  const describedBy = error
    ? `${fieldId}-error`
    : helperText
      ? `${fieldId}-helper`
      : undefined;

  return (
    <div className={cn('w-full', className)}>
      {label && (
        <label htmlFor={fieldId} className="mb-1.5 block text-[13px] font-medium text-ink-2">
          {label}
          {required && <span className="ml-1 text-ticket" aria-hidden="true">*</span>}
        </label>
      )}
      <div className="relative">
        <select
          ref={ref}
          id={fieldId}
          name={name}
          disabled={disabled}
          className={cn(
            'h-10 w-full appearance-none rounded-field border bg-cloth pl-3 pr-9 text-[14px] text-ink',
            'transition-colors duration-150 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20',
            'disabled:cursor-not-allowed disabled:bg-cloth-2 disabled:text-muted',
            error ? 'border-danger focus:border-danger focus:ring-danger/20' : 'border-line'
          )}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={describedBy}
          // Null/undefined + placeholder = controlled empty, so the disabled
          // placeholder option shows instead of the browser picking option #1
          value={value ?? (placeholder ? '' : undefined)}
          {...props}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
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

Select.displayName = 'Select';

export default Select;
