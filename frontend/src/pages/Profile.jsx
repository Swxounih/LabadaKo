import { useEffect, useState } from 'react';
import { CircleAlert, KeyRound } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { authApi } from '../services/api';
import { Button, Input, PageHeader } from '../components/ui';

/**
 * Profile — self-service for every signed-in user: edit your own name and
 * change your own password (current password required). Password *recovery*
 * is owner-assisted: staff who forgot their password ask the owner to reset
 * it from the Employees page; there is deliberately no self-service reset.
 */
export function Profile() {
  const { user, loading } = useAuth();
  const [form, setForm] = useState({ givenName: '', middleName: '', surname: '', phone: '' });
  const [initialized, setInitialized] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [savedMsg, setSavedMsg] = useState(null);

  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwErrors, setPwErrors] = useState({});
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState(null);
  const [pwDone, setPwDone] = useState(false);

  useEffect(() => {
    if (user && !initialized) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setForm({
        givenName: user.givenName || '',
        middleName: user.middleName || '',
        surname: user.surname || '',
        phone: user.phone || '',
      });
      setInitialized(true);
    }
  }, [user, initialized]);

  const handleSaveDetails = async (e) => {
    e.preventDefault();
    setSaveError(null);
    setSavedMsg(null);
    if (!form.givenName.trim() || !form.surname.trim()) {
      setSaveError('Given name and surname are required.');
      return;
    }
    setSaveBusy(true);
    try {
      await authApi.updateMe({
        givenName: form.givenName.trim(),
        middleName: form.middleName.trim() || null,
        surname: form.surname.trim(),
        phone: form.phone.trim() || null,
      });
      window.dispatchEvent(new Event('labadako:auth-changed'));
      setSavedMsg('Your name has been updated.');
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaveBusy(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!pwForm.currentPassword) nextErrors.currentPassword = 'Enter your current password.';
    if (!pwForm.newPassword) nextErrors.newPassword = 'Enter a new password.';
    else if (pwForm.newPassword.length < 8) nextErrors.newPassword = 'Password must be at least 8 characters.';
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      nextErrors.confirmPassword = 'New passwords do not match.';
    }
    setPwErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setPwBusy(true);
    setPwError(null);
    setPwDone(false);
    try {
      await authApi.changeMyPassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwDone(true);
    } catch (err) {
      setPwError(err.message);
    } finally {
      setPwBusy(false);
    }
  };

  if (loading && !user) {
    return (
      <div className="flex items-center justify-center py-16" aria-hidden="true">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader
        eyebrow="Your account"
        title="Profile"
        description="Update your name and password. Visible to you only — staff recovery is handled by the shop owner."
      />

      <section aria-labelledby="profile-details-heading" className="rounded-panel border border-line bg-cloth p-5 shadow-panel">
        <h3 id="profile-details-heading" className="text-[14px] font-semibold text-ink">
          Personal details
        </h3>
        <p className="mt-1 text-[12px] text-muted">
          @{user?.username} · {user?.roleName}
        </p>
        <form id="profile-form" onSubmit={handleSaveDetails} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Given name"
              name="givenName"
              value={form.givenName}
              onChange={(e) => setForm((p) => ({ ...p, givenName: e.target.value }))}
              placeholder="Juan"
              required
            />
            <Input
              label="Surname"
              name="surname"
              value={form.surname}
              onChange={(e) => setForm((p) => ({ ...p, surname: e.target.value }))}
              placeholder="Dela Cruz"
              required
            />
            <Input
              label="Middle name (optional)"
              name="middleName"
              value={form.middleName}
              onChange={(e) => setForm((p) => ({ ...p, middleName: e.target.value }))}
              placeholder="Santos"
            />
            <Input
              label="Phone (optional)"
              name="phone"
              type="tel"
              value={form.phone}
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              placeholder="+63 9XX XXX XXXX"
              helperText="Shown to customers when you are their assigned rider."
            />
          </div>
          {saveError && (
            <p className="text-[12.5px] text-danger" role="alert">
              {saveError}
            </p>
          )}
          {savedMsg && (
            <p className="text-[12.5px] font-medium text-ready" role="status">
              {savedMsg}
            </p>
          )}
          <Button type="submit" form="profile-form" loading={saveBusy} disabled={saveBusy}>
            Save details
          </Button>
        </form>
      </section>

      <section aria-labelledby="profile-password-heading" className="rounded-panel border border-line bg-cloth p-5 shadow-panel">
        <h3 id="profile-password-heading" className="flex items-center gap-2 text-[14px] font-semibold text-ink">
          <KeyRound className="h-4 w-4 text-brand" aria-hidden="true" />
          Change password
        </h3>
        <form id="password-form" onSubmit={handleChangePassword} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Current password"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
              error={pwErrors.currentPassword}
              required
            />
            <span className="hidden sm:block" />
            <Input
              label="New password"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              value={pwForm.newPassword}
              onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
              error={pwErrors.newPassword}
              helperText="At least 8 characters."
              required
            />
            <Input
              label="Confirm new password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={pwForm.confirmPassword}
              onChange={(e) => setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))}
              error={pwErrors.confirmPassword}
              required
            />
          </div>
          <p className="flex items-start gap-2 rounded-panel bg-brand-soft/60 px-3.5 py-3 text-[12px] leading-snug text-brand">
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Forgot your password? Ask the shop owner to reset it for you from the Employees page —
              there is no self-service password recovery.
            </span>
          </p>
          {pwError && (
            <p className="text-[12.5px] text-danger" role="alert">
              {pwError}
            </p>
          )}
          {pwDone && (
            <p className="text-[12.5px] font-medium text-ready" role="status">
              Password changed. You are still signed in.
            </p>
          )}
          <Button type="submit" form="password-form" loading={pwBusy} disabled={pwBusy}>
            Change password
          </Button>
        </form>
      </section>
    </div>
  );
}

export default Profile;
