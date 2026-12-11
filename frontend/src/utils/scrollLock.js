/**
 * Reference-counted body scroll lock.
 *
 * Multiple overlays (e.g. the intake drawer handing off to the order
 * detail drawer on create) can hold the lock at the same time. Only the
 * first lock saves the body's previous overflow and only the last
 * unlock restores it, so overlapping open/close in any order can never
 * leave the page stuck at `overflow: hidden` (or unlock it early).
 */
let lockCount = 0;
let previousOverflow = '';

export function lockScroll() {
  if (typeof document === 'undefined') return;
  if (lockCount === 0) {
    previousOverflow = document.body.style.overflow;
  }
  lockCount += 1;
  document.body.style.overflow = 'hidden';
}

export function unlockScroll() {
  if (typeof document === 'undefined') return;
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount === 0) {
    document.body.style.overflow = previousOverflow;
  }
}
