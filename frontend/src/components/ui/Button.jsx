import { forwardRef } from 'react';
import { cn } from '../../utils';

/**
 * Button — the action layer of the POS.
 * Primary is indigo, everything else stays quiet.
 */
const Button = forwardRef(({
  children,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  fullWidth = false,
  type = 'button',
  className = '',
  onClick,
  ...props
}, ref) => {
  const variants = {
    primary: 'bg-brand text-white border border-transparent hover:bg-brand-hover',
    secondary: 'bg-cloth text-ink border border-line hover:bg-cloth-2',
    ghost: 'bg-transparent text-ink-2 border border-transparent hover:bg-cloth-2 hover:text-ink',
    outline: 'bg-transparent text-ink border border-line hover:bg-cloth-2',
    danger: 'bg-danger text-white border border-transparent hover:opacity-90',
    quiet: 'bg-brand-soft text-brand border border-transparent hover:border-brand-line',
  };

  const sizes = {
    sm: 'h-8 px-3 text-[13px] gap-1.5',
    md: 'h-10 px-4 text-[14px] gap-2',
    lg: 'h-11 px-5 text-[15px] gap-2',
    icon: 'h-9 w-9 p-0',
  };

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      className={cn(
        'inline-flex select-none items-center justify-center rounded-field font-medium transition-colors duration-150',
        'disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        sizes[size],
        fullWidth && 'w-full',
        className
      )}
      {...props}
    >
      {loading && (
        <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" aria-hidden="true">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
          <path
            className="opacity-80"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      )}
      {children}
    </button>
  );
});

Button.displayName = 'Button';

export default Button;
