import { Link } from 'react-router-dom';
import { Logo } from '../ui';

/**
 * PublicLayout — for customers: quieter chrome, no workspace navigation.
 */
export function PublicLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-col bg-cotton">
      <header className="border-b border-line bg-cloth">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" aria-label="LabadaKo home" className="rounded-md">
            <Logo />
          </Link>

          <nav className="flex items-center gap-1 sm:gap-2" aria-label="Public">
            <Link
              to="/#services"
              className="hidden rounded-field px-3 py-2 text-[13px] font-medium text-ink-2 transition-colors hover:bg-cloth-2 hover:text-ink sm:inline-flex"
            >
              Services
            </Link>
            <Link
              to="/track"
              className="rounded-field px-3 py-2 text-[13px] font-medium text-ink-2 transition-colors hover:bg-cloth-2 hover:text-ink"
            >
              Track order
            </Link>
            <Link
              to="/dashboard"
              className="rounded-field border border-line px-3 py-1.5 text-[12.5px] font-medium text-muted transition-colors hover:bg-cloth-2 hover:text-ink"
            >
              Staff
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6">{children}</main>

      <footer className="border-t border-line">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 text-[12.5px] text-muted sm:px-6">
          LabadaKo · Wash, dry, fold — and track it from anywhere.
        </div>
      </footer>
    </div>
  );
}

export default PublicLayout;
