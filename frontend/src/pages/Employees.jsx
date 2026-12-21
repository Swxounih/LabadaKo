import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, UserPlus, X, Shield, KeyRound } from 'lucide-react';
import { employeesApi } from '../services/api';
import { useApi } from '../hooks';
import { Button, Drawer, EmptyState, Input, PageHeader, Select, Skeleton, Switch, Table } from '../components/ui';
import { cn } from '../utils';

const ROLE_LABELS = {
  1: 'Owner',
  2: 'Employee',
};

function EmployeeDrawer({ employee, open, onClose, onSaved }) {
  const [form, setForm] = useState(() => {
    if (employee) {
      return {
        username: employee.username || '',
        givenName: employee.givenName || '',
        middleName: employee.middleName || '',
        surname: employee.surname || '',
        phone: employee.phone || '',
        roleId: String(employee.roleId || 2),
        active: employee.active !== false,
        password: '',
        confirmPassword: '',
      };
    }
    return {
      username: '',
      givenName: '',
      middleName: '',
      surname: '',
      phone: '',
      roleId: '2',
      active: true,
      password: '',
      confirmPassword: '',
    };
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const isEditing = Boolean(employee);

  const { mutate: saveEmployee, loading } = useApi(
    isEditing ? (data) => employeesApi.update(employee.id, data) : employeesApi.create,
    { immediate: false }
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.username.trim()) nextErrors.username = 'Username is required';
    if (!form.givenName.trim()) nextErrors.givenName = 'Given name is required';
    if (!form.surname.trim()) nextErrors.surname = 'Surname is required';
    if (!isEditing) {
      if (!form.password) nextErrors.password = 'Password is required';
      else if (form.password.length < 8) nextErrors.password = 'Password must be at least 8 characters';
      if (form.password !== form.confirmPassword) nextErrors.confirmPassword = 'Passwords do not match';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const phone = form.phone.trim() || null;
    const payload = isEditing
      ? { givenName: form.givenName, middleName: form.middleName, surname: form.surname, phone, roleId: Number(form.roleId), active: form.active }
      : { username: form.username, password: form.password, givenName: form.givenName, middleName: form.middleName, surname: form.surname, phone, roleId: Number(form.roleId), active: form.active };

    setBusy(true);
    setError(null);
    try {
      await saveEmployee(payload);
      onSaved?.();
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit employee' : 'New employee'}
      description={isEditing ? 'Update employee details and role.' : 'Add a new team member with their role.'}
      footer={
        <div className="flex items-center justify-end gap-2">
          {error && <p className="text-[12.5px] text-danger" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose} disabled={busy || loading}>
            Cancel
          </Button>
          <Button type="submit" form="employee-form" loading={busy || loading} disabled={busy || loading}>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            {isEditing ? 'Save changes' : 'Create employee'}
          </Button>
        </div>
      }
    >
      <form id="employee-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Username"
            name="username"
            value={form.username}
            onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
            error={errors.username}
            required={!isEditing}
            disabled={isEditing}
            autoFocus={!isEditing}
            placeholder="e.g., jsmith"
          />
          <Input
            label="Given name"
            name="givenName"
            value={form.givenName}
            onChange={(e) => setForm((p) => ({ ...p, givenName: e.target.value }))}
            error={errors.givenName}
            required
            autoFocus={isEditing}
          />
          <Input
            label="Middle name"
            name="middleName"
            value={form.middleName}
            onChange={(e) => setForm((p) => ({ ...p, middleName: e.target.value }))}
          />
          <Input
            label="Surname"
            name="surname"
            value={form.surname}
            onChange={(e) => setForm((p) => ({ ...p, surname: e.target.value }))}
            error={errors.surname}
            required
          />
          <Input
            label="Phone (optional)"
            name="phone"
            type="tel"
            value={form.phone}
            onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
            placeholder="+63 9XX XXX XXXX"
            helperText="Shown to customers when this staff member is their rider."
            className="sm:col-span-2"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Role"
            name="roleId"
            value={form.roleId}
            onChange={(e) => setForm((p) => ({ ...p, roleId: e.target.value }))}
            options={[
              { value: '2', label: 'Employee' },
              { value: '1', label: 'Owner' },
            ]}
          />
          <div className="flex items-center gap-3">
            <Switch
              name="active"
              checked={form.active}
              onChange={(checked) => setForm((p) => ({ ...p, active: checked }))}
              label="Active employee"
            />
          </div>
        </div>
        {!isEditing && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Password"
              name="password"
              type="password"
              value={form.password}
              onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
              error={errors.password}
              required
              minLength={8}
              placeholder="Min 8 characters"
              autoComplete="new-password"
            />
            <Input
              label="Confirm password"
              name="confirmPassword"
              type="password"
              value={form.confirmPassword}
              onChange={(e) => setForm((p) => ({ ...p, confirmPassword: e.target.value }))}
              error={errors.confirmPassword}
              required
              autoComplete="new-password"
            />
          </div>
        )}
      </form>
    </Drawer>
  );
}

function ResetPasswordDrawer({ employee, open, onClose }) {
  const [form, setForm] = useState({ newPassword: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.newPassword) nextErrors.newPassword = 'Enter a new password.';
    else if (form.newPassword.length < 8) nextErrors.newPassword = 'Password must be at least 8 characters.';
    if (form.newPassword !== form.confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setBusy(true);
    setError(null);
    try {
      await employeesApi.changePassword(employee.id, form.newPassword);
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Reset password"
      description={`Set a new temporary password for ${employee.fullName}. Share it privately — they will use it at their next sign-in.`}
      footer={
        <div className="flex items-center justify-end gap-2">
          {error && <p className="text-[12.5px] text-danger" role="alert">{error}</p>}
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {done ? 'Done' : 'Cancel'}
          </Button>
          {!done && (
            <Button type="submit" form="reset-password-form" loading={busy} disabled={busy}>
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              Reset password
            </Button>
          )}
        </div>
      }
    >
      <form id="reset-password-form" onSubmit={handleSubmit} className="space-y-4">
        {done ? (
          <p className="rounded-panel border border-line bg-cloth px-4 py-3.5 text-[13px] text-ink-2" role="status">
            Password reset for <strong className="text-ink">{employee.fullName}</strong>. Tell them to
            sign in with the new password (and change it from their Profile afterwards).
          </p>
        ) : (
          <>
            <Input
              label="New temporary password"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              value={form.newPassword}
              onChange={(e) => setForm((p) => ({ ...p, newPassword: e.target.value }))}
              error={errors.newPassword}
              helperText="At least 8 characters."
              autoFocus
              required
            />
            <Input
              label="Confirm new password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={(e) => setForm((p) => ({ ...p, confirmPassword: e.target.value }))}
              error={errors.confirmPassword}
              required
            />
          </>
        )}
      </form>
    </Drawer>
  );
}

export function Employees() {
  const [searchParams, setSearchParams] = useSearchParams();
  const searchRef = useRef(null);
  const searchTimer = useRef(null);

  const q = searchParams.get('q') || '';
  const page = Number(searchParams.get('page') || 1);

  const updateParams = useCallback(
    (changes) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          Object.entries(changes).forEach(([key, value]) => {
            if (value === '' || value === null || value === undefined) next.delete(key);
            else next.set(key, String(value));
          });
          if (!('page' in changes)) next.delete('page');
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const handleSearchInput = (event) => {
    const value = event.target.value;
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      updateParams({ q: value.trim() || '' }, { replace: true });
    }, 320);
  };

  useEffect(() => {
    if (searchRef.current && searchRef.current.value !== q) {
      searchRef.current.value = q;
    }
  }, [q]);

  useEffect(() => () => clearTimeout(searchTimer.current), []);

  const fetchEmployees = useCallback(
    () => employeesApi.list({ q, page, limit: 24 }),
    [q, page]
  );

  const { data, loading, refetch } = useApi(fetchEmployees, { immediate: true, deps: [fetchEmployees] });

  const employees = data?.users || [];
  const pagination = data?.pagination;

  const [selected, setSelected] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [resetOpen, setResetOpen] = useState(false);

  const handleSaved = () => {
    setDrawerOpen(false);
    refetch();
  };

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader
        eyebrow="Team"
        title="Employees"
        description="Your crew. Assign roles to control what each person can do."
        actions={
          <Button onClick={() => { setSelected(null); setDrawerOpen(true); }}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New employee
          </Button>
        }
      />

      <section className="rounded-panel border border-line bg-cloth p-3 shadow-panel sm:p-4">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1 sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              ref={searchRef}
              type="search"
              defaultValue={q}
              onChange={handleSearchInput}
              placeholder="Search name or username"
              aria-label="Search employees"
              className="h-9 w-full rounded-field border border-line bg-cloth pl-9 pr-9 text-[13.5px] text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
            {q && (
              <button
                type="button"
                onClick={() => {
                  if (searchRef.current) searchRef.current.value = '';
                  updateParams({ q: '' });
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted hover:text-ink"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="space-y-3 rounded-panel border border-line bg-cloth p-4">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      ) : employees.length === 0 ? (
        <EmptyState
          icon={UserPlus}
          title={q ? 'No employees match that search' : 'No employees yet'}
          description={
            q
              ? 'Try a different search term.'
              : 'Add your first employee to start building the team.'
          }
          action={
            <Button onClick={() => { setSelected(null); setDrawerOpen(true); }}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New employee
            </Button>
          }
        />
      ) : (
        <Table
          columns={[
            { key: 'fullName', header: 'Employee', render: (_, row) => (
              <div>
                <div className="font-medium text-ink">{row.fullName}</div>
                <div className="text-[12.5px] text-muted">
                  @{row.username}
                  {row.phone ? ` · ${row.phone}` : ''}
                </div>
              </div>
            )},
            { key: 'roleName', header: 'Role', className: 'hidden sm:table-cell', render: (_, row) => (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-medium text-brand capitalize">
                <Shield className="h-3 w-3" aria-hidden="true" />
                {ROLE_LABELS[row.roleId] || row.roleName || row.roleId}
              </span>
            )},
            { key: 'active', header: 'Status', className: 'hidden sm:table-cell', render: (_, row) => (
              <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', row.active ? 'bg-ready/10 text-ready' : 'bg-muted/10 text-muted')}>
                {row.active ? 'Active' : 'Inactive'}
              </span>
            )},
            { key: 'actions', header: '', align: 'right', className: 'no-print', render: (_, row) => (
              <span className="inline-flex items-center gap-1">
                <Button variant="ghost" size="sm" onClick={() => { setSelected(row); setDrawerOpen(true); }}>
                  Edit
                </Button>
                <Button variant="ghost" size="sm" onClick={() => { setResetTarget(row); setResetOpen(true); }}>
                  Reset password
                </Button>
              </span>
            )},
          ]}
          data={employees.map(e => ({ ...e, id: e.id }))}
          keyField="id"
          emptyMessage="No employees found."
        />
      )}

      {pagination && pagination.totalPages > 1 && (
        <nav
          className="flex flex-col items-center justify-between gap-3 border-t border-line pt-4 sm:flex-row"
          aria-label="Employee pages"
        >
          <p className="text-[12.5px] text-muted">
            Showing {(pagination.page - 1) * pagination.limit + 1}–
            {Math.min(pagination.page * pagination.limit, pagination.totalItems)} of {pagination.totalItems}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page <= 1}
              onClick={() => updateParams({ page: pagination.page - 1 })}
            >
              Previous
            </Button>
            <span className="tnum px-2 text-[12.5px] text-muted">
              {pagination.page} / {pagination.totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => updateParams({ page: pagination.page + 1 })}
            >
              Next
            </Button>
          </div>
        </nav>
      )}

      <EmployeeDrawer
        key={selected?.id ?? 'new'}
        employee={selected}
        open={drawerOpen}
        onClose={() => { setDrawerOpen(false); setSelected(null); }}
        onSaved={handleSaved}
      />

      {resetOpen && resetTarget && (
        <ResetPasswordDrawer
          key={resetTarget.id}
          employee={resetTarget}
          open={resetOpen}
          onClose={() => { setResetOpen(false); setResetTarget(null); }}
        />
      )}
    </div>
  );
}

export default Employees;