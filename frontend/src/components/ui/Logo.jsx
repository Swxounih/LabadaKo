import { cn } from '../../utils';
import logoImg from '../../assets/logo.jpg';

export function LogoMark({ className = 'h-8 w-8' }) {
  return (
    <img
      src={logoImg}
      alt=""
      aria-hidden="true"
      className={cn(className, 'rounded-[26%] object-cover ring-1 ring-ink/10')}
    />
  );
}

export default function Logo({ showWordmark = true, className = '' }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark className="h-8 w-8 shrink-0" />
      {showWordmark && (
        <span className="font-display text-[19px] font-semibold tracking-[-0.01em] text-ink">
          LabadaKo
        </span>
      )}
    </span>
  );
}
