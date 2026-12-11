import { cn } from '../../utils';

export function Skeleton({ className = '' }) {
  return <div className={cn('skeleton', className)} aria-hidden="true" />;
}

export function SkeletonLines({ count = 3, className = '' }) {
  return (
    <div className={cn('space-y-2', className)}>
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className={cn('h-3', i === count - 1 ? 'w-2/3' : 'w-full')} />
      ))}
    </div>
  );
}

export default Skeleton;
