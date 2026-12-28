'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Users,
  Shield,
  KeyRound,
  Building2,
  Activity,
  Plus,
  Pencil,
  Trash2,
  Check,
  Search,
  X,
} from 'lucide-react';
import { formatDateTime } from '@erp/shared';
import { apiFetch } from '@/lib/api';

type AdminTab = 'users' | 'roles' | 'permissions' | 'branches' | 'logs';

interface BranchRow {
  id: number;
  name: string;
  address: string | null;
  _count?: { users: number; barang: number; banks: number };
}

interface RoleRow {
  id: number;
  name: string;
  description: string | null;
  _count: { users: number; rolePermissions: number };
  rolePermissions: { permissionId: number }[];
}

interface PermissionRow {
  id: number;
  name: string;
  displayName: string;
  description: string | null;
  category: string | null;
}

interface UserRow {
  id: number;
  username: string;
  roleId: number;
  branchId: number | null;
  active: boolean;
  role: { id: number; name: string };
  branch: { id: number; name: string } | null;
}

interface ActivityLogRow {
  id: string;
  username: string;
  role: string;
  action: string;
  method: string;
  statusCode: number;
  createdAt: string;
}

export default function AdminPage() {
  const [tab, setTab] = useState<AdminTab>('users');
  const queryClient = useQueryClient();

  // Queries
  const { data: users = [], isLoading: loadingUsers } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => apiFetch<UserRow[]>('/admin/users'),
  });

  const { data: roles = [] } = useQuery({
    queryKey: ['admin-roles'],
    queryFn: () => apiFetch<RoleRow[]>('/admin/roles'),
  });

  const { data: permissions = [] } = useQuery({
    queryKey: ['admin-permissions'],
    queryFn: () => apiFetch<PermissionRow[]>('/admin/permissions'),
  });

  const { data: branches = [] } = useQuery({
    queryKey: ['branches'],
    queryFn: () => apiFetch<BranchRow[]>('/branches'),
  });

  const [logSearch, setLogSearch] = useState('');
  const { data: logs = [] } = useQuery({
    queryKey: ['admin-logs', logSearch],
    queryFn: () =>
      apiFetch<ActivityLogRow[]>(
        `/admin/activity-logs?limit=50${logSearch.trim() ? `&search=${encodeURIComponent(logSearch.trim())}` : ''}`,
      ),
    enabled: tab === 'logs',
  });

  // ==================== USER MODAL STATE ====================
  const [userModal, setUserModal] = useState<null | { mode: 'create' | 'edit'; item?: UserRow }>(null);
  const [uForm, setUForm] = useState({
    username: '',
    password: '',
    roleId: 0,
    branchId: '' as string,
    active: true,
  });

  const openUserModal = (mode: 'create' | 'edit', item?: UserRow) => {
    setUForm({
      username: item?.username ?? '',
      password: '',
      roleId: item?.roleId ?? roles[0]?.id ?? 1,
      branchId: item?.branchId ? String(item.branchId) : '',
      active: item?.active ?? true,
    });
    setUserModal({ mode, item });
  };

  const saveUser = useMutation({
    mutationFn: () => {
      const payload = {
        username: uForm.username,
        ...(uForm.password ? { password: uForm.password } : {}),
        roleId: Number(uForm.roleId),
        branchId: uForm.branchId ? Number(uForm.branchId) : null,
        active: uForm.active,
      };
      if (userModal?.mode === 'edit' && userModal.item) {
        return apiFetch(`/admin/users/${userModal.item.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch('/admin/users', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      setUserModal(null);
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
  });

  const deleteUser = useMutation({
    mutationFn: (id: number) => apiFetch(`/admin/users/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  // ==================== ROLE & MATRIX STATE ====================
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const activeRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null,
    [roles, selectedRoleId],
  );
  const [draftPermIds, setDraftPermIds] = useState<number[] | null>(null);
  const [permMessage, setPermMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const currentPermIds = useMemo(() => {
    if (draftPermIds !== null) return draftPermIds;
    return activeRole?.rolePermissions.map((rp) => rp.permissionId) ?? [];
  }, [draftPermIds, activeRole]);

  const [roleModal, setRoleModal] = useState<null | { mode: 'create' | 'edit'; item?: RoleRow }>(null);
  const [rForm, setRForm] = useState({ name: '', description: '' });

  const saveRole = useMutation({
    mutationFn: () => {
      if (roleModal?.mode === 'edit' && roleModal.item) {
        return apiFetch(`/admin/roles/${roleModal.item.id}`, {
          method: 'PATCH',
          body: JSON.stringify(rForm),
        });
      }
      return apiFetch('/admin/roles', { method: 'POST', body: JSON.stringify(rForm) });
    },
    onSuccess: () => {
      setRoleModal(null);
      void queryClient.invalidateQueries({ queryKey: ['admin-roles'] });
    },
  });

  const deleteRole = useMutation({
    mutationFn: (id: number) => apiFetch(`/admin/roles/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-roles'] }),
  });

  const syncPerms = useMutation({
    mutationFn: () => {
      if (!activeRole) throw new Error('Pilih role terlebih dahulu');
      return apiFetch<{ roleId: number; count: number; permissionIds: number[] }>(
        `/admin/roles/${activeRole.id}/permissions`,
        {
          method: 'PATCH',
          body: JSON.stringify({ permissionIds: currentPermIds }),
        },
      );
    },
    onSuccess: (res) => {
      setDraftPermIds(null);
      setPermMessage({
        type: 'ok',
        text: `Berhasil menyimpan ${res.count ?? currentPermIds.length} izin untuk role "${activeRole?.name}".`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin-roles'] });
    },
    onError: (err: Error) => {
      setPermMessage({
        type: 'err',
        text: err.message || 'Gagal menyimpan permission',
      });
    },
  });

  const groupedPermissions = useMemo(() => {
    const map = new Map<string, PermissionRow[]>();
    for (const p of permissions) {
      const cat = p.category || 'Lainnya';
      const list = map.get(cat) ?? [];
      list.push(p);
      map.set(cat, list);
    }
    return Array.from(map.entries());
  }, [permissions]);

  // ==================== PERMISSION CRUD STATE ====================
  const [permModal, setPermModal] = useState<null | { mode: 'create' | 'edit'; item?: PermissionRow }>(null);
  const [pForm, setPForm] = useState({ name: '', displayName: '', category: '', description: '' });

  const savePerm = useMutation({
    mutationFn: () => {
      if (permModal?.mode === 'edit' && permModal.item) {
        return apiFetch(`/admin/permissions/${permModal.item.id}`, {
          method: 'PATCH',
          body: JSON.stringify(pForm),
        });
      }
      return apiFetch('/admin/permissions', { method: 'POST', body: JSON.stringify(pForm) });
    },
    onSuccess: () => {
      setPermModal(null);
      void queryClient.invalidateQueries({ queryKey: ['admin-permissions'] });
    },
  });

  const deletePerm = useMutation({
    mutationFn: (id: number) => apiFetch(`/admin/permissions/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-permissions'] }),
  });

  // ==================== BRANCH CRUD STATE ====================
  const [branchModal, setBranchModal] = useState<null | { mode: 'create' | 'edit'; item?: BranchRow }>(null);
  const [bForm, setBForm] = useState({ name: '', address: '' });

  const saveBranch = useMutation({
    mutationFn: () => {
      if (branchModal?.mode === 'edit' && branchModal.item) {
        return apiFetch(`/branches/${branchModal.item.id}`, {
          method: 'PATCH',
          body: JSON.stringify(bForm),
        });
      }
      return apiFetch('/branches', { method: 'POST', body: JSON.stringify(bForm) });
    },
    onSuccess: () => {
      setBranchModal(null);
      void queryClient.invalidateQueries({ queryKey: ['branches'] });
    },
  });

  const deleteBranch = useMutation({
    mutationFn: (id: number) => apiFetch(`/branches/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['branches'] }),
  });

  const tabs: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'users', label: 'Pengguna', icon: Users },
    { id: 'roles', label: 'Role & Matrix', icon: Shield },
    { id: 'permissions', label: 'Permissions', icon: KeyRound },
    { id: 'branches', label: 'Cabang', icon: Building2 },
    { id: 'logs', label: 'Activity Logs', icon: Activity },
  ];

  return (
    <div className="space-y-5">
      {/* Tab Bar */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-2xs">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                active ? 'bg-slate-950 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-amber-300' : ''}`} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: USERS */}
      {tab === 'users' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/60 px-5 py-3.5">
            <span className="text-sm font-semibold text-slate-900">Manajemen Pengguna ({users.length})</span>
            <button
              onClick={() => openUserModal('create')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5 text-amber-300" />
              Tambah User
            </button>
          </div>
          <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/40 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Username</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Cabang Default</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingUsers ? (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-center text-slate-400">
                    Memuat pengguna...
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="transition hover:bg-slate-50/80">
                    <td className="px-5 py-3 font-semibold text-slate-900">{u.username}</td>
                    <td className="px-5 py-3">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium capitalize text-slate-700">
                        {u.role.name}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-600">{u.branch?.name ?? 'Semua / Pusat'}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          u.active
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {u.active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          onClick={() => openUserModal('edit', u)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Hapus user "${u.username}"?`)) deleteUser.mutate(u.id);
                          }}
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* TAB 2: ROLES & PERMISSION MATRIX */}
      {tab === 'roles' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs lg:col-span-4">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/60 px-4 py-3">
              <span className="text-sm font-semibold text-slate-900">Daftar Role</span>
              <button
                onClick={() => {
                  setRForm({ name: '', description: '' });
                  setRoleModal({ mode: 'create' });
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5 text-amber-300" />
                Role
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {roles.map((r) => {
                const isSelected = activeRole?.id === r.id;
                return (
                  <div
                    key={r.id}
                    onClick={() => {
                      setSelectedRoleId(r.id);
                      setDraftPermIds(null);
                      setPermMessage(null);
                    }}
                    className={`flex cursor-pointer items-center justify-between px-4 py-3 transition ${
                      isSelected
                        ? 'border-l-4 border-amber-400 bg-slate-900 text-white'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div
                        className={`text-sm font-semibold capitalize ${
                          isSelected ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {r.name}
                      </div>
                      <div className={`text-xs ${isSelected ? 'text-amber-300' : 'text-slate-500'}`}>
                        {r._count.users} user · {r._count.rolePermissions} izin
                      </div>
                    </div>
                    <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => {
                          setRForm({ name: r.name, description: r.description ?? '' });
                          setRoleModal({ mode: 'edit', item: r });
                        }}
                        className={`rounded p-1.5 ${
                          isSelected
                            ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                            : 'text-slate-500 hover:bg-slate-200/60'
                        }`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Hapus role "${r.name}"?`)) deleteRole.mutate(r.id);
                        }}
                        className={`rounded p-1.5 ${
                          isSelected
                            ? 'text-rose-300 hover:bg-rose-500/20'
                            : 'text-rose-500 hover:bg-rose-50'
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/60 px-5 py-3">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  Matriks Permission:{' '}
                  <span className="capitalize text-amber-700">{activeRole?.name ?? '-'}</span>
                </div>
                <div className="text-xs text-slate-500">
                  Centang hak akses yang diizinkan untuk role ini.
                </div>
              </div>
              {activeRole && (
                <button
                  onClick={() => syncPerms.mutate()}
                  disabled={syncPerms.isPending || draftPermIds === null}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-40"
                >
                  <Check className="h-3.5 w-3.5 text-amber-300" />
                  {syncPerms.isPending ? 'Menyimpan...' : 'Simpan Permission'}
                </button>
              )}
            </div>

            <div className="max-h-[540px] space-y-5 overflow-y-auto p-5">
              {permMessage && (
                <div
                  className={`rounded-xl border px-4 py-3 text-xs font-medium ${
                    permMessage.type === 'ok'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-700'
                  }`}
                >
                  {permMessage.text}
                </div>
              )}
              {activeRole &&
                ['admin', 'superadmin'].includes(activeRole.name.toLowerCase()) && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                    Role <strong>{activeRole.name}</strong> otomatis memiliki akses penuh ke seluruh
                    fitur. Untuk membatasi akses user tertentu (misalnya <strong>SO</strong>,{' '}
                    <strong>Kasir</strong>, <strong>Gudang</strong>), pilih role tersebut di panel{' '}
                    <strong>Daftar Role</strong> sebelah kiri terlebih dahulu.
                  </div>
                )}
              {groupedPermissions.map(([cat, perms]) => {
                const allChecked = perms.every((p) => currentPermIds.includes(p.id));
                return (
                  <div key={cat} className="rounded-xl border border-slate-200/80 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-bold tracking-wider text-slate-700 uppercase">
                        {cat}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const catIds = perms.map((p) => p.id);
                          const next = allChecked
                            ? currentPermIds.filter((id) => !catIds.includes(id))
                            : Array.from(new Set([...currentPermIds, ...catIds]));
                          setDraftPermIds(next);
                        }}
                        className="text-xs font-semibold text-amber-700 hover:underline"
                      >
                        {allChecked ? 'Hapus Semua' : 'Pilih Semua'}
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {perms.map((p) => {
                        const checked = currentPermIds.includes(p.id);
                        return (
                          <label
                            key={p.id}
                            className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-xs transition ${
                              checked
                                ? 'border-slate-900/20 bg-slate-50'
                                : 'border-slate-100 hover:bg-slate-50/60'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? [...currentPermIds, p.id]
                                  : currentPermIds.filter((id) => id !== p.id);
                                setDraftPermIds(next);
                              }}
                              className="mt-0.5 accent-slate-950"
                            />
                            <div>
                              <div className="font-semibold text-slate-800">{p.displayName}</div>
                              <div className="font-mono text-[10px] text-slate-400">{p.name}</div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MASTER PERMISSIONS */}
      {tab === 'permissions' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/60 px-5 py-3.5">
            <span className="text-sm font-semibold text-slate-900">
              Master Permissions ({permissions.length})
            </span>
            <button
              onClick={() => {
                setPForm({ name: '', displayName: '', category: '', description: '' });
                setPermModal({ mode: 'create' });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5 text-amber-300" />
              Tambah Permission
            </button>
          </div>
          <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/40 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3">Kategori</th>
                  <th className="px-5 py-3">Key Permission</th>
                  <th className="px-5 py-3">Display Name</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {permissions.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-2.5 text-xs font-semibold uppercase text-slate-500">
                      {p.category ?? '-'}
                    </td>
                    <td className="px-5 py-2.5 font-mono text-xs text-slate-800">{p.name}</td>
                    <td className="px-5 py-2.5 text-slate-900">{p.displayName}</td>
                    <td className="px-5 py-2.5 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          onClick={() => {
                            setPForm({
                              name: p.name,
                              displayName: p.displayName,
                              category: p.category ?? '',
                              description: p.description ?? '',
                            });
                            setPermModal({ mode: 'edit', item: p });
                          }}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Hapus permission "${p.name}"?`)) deletePerm.mutate(p.id);
                          }}
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: CABANG */}
      {tab === 'branches' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/60 px-5 py-3.5">
            <span className="text-sm font-semibold text-slate-900">Manajemen Cabang ({branches.length})</span>
            <button
              onClick={() => {
                setBForm({ name: '', address: '' });
                setBranchModal({ mode: 'create' });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5 text-amber-300" />
              Tambah Cabang
            </button>
          </div>
          <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/40 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Nama Cabang</th>
                <th className="px-5 py-3">Alamat</th>
                <th className="px-5 py-3 text-right">User</th>
                <th className="px-5 py-3 text-right">Barang</th>
                <th className="px-5 py-3 text-right">Bank</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {branches.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/80">
                  <td className="px-5 py-3 font-semibold text-slate-900">{b.name}</td>
                  <td className="px-5 py-3 text-xs text-slate-600">{b.address || '-'}</td>
                  <td className="px-5 py-3 text-right text-xs font-medium">{b._count?.users ?? 0}</td>
                  <td className="px-5 py-3 text-right text-xs font-medium">{b._count?.barang ?? 0}</td>
                  <td className="px-5 py-3 text-right text-xs font-medium">{b._count?.banks ?? 0}</td>
                  <td className="px-5 py-3 text-right">
                    <div className="inline-flex gap-1.5">
                      <button
                        onClick={() => {
                          setBForm({ name: b.name, address: b.address ?? '' });
                          setBranchModal({ mode: 'edit', item: b });
                        }}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Hapus cabang "${b.name}"?`)) deleteBranch.mutate(b.id);
                        }}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* TAB 5: ACTIVITY LOGS */}
      {tab === 'logs' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/60 px-5 py-3.5">
            <span className="text-sm font-semibold text-slate-900">Activity Logs</span>
            <div className="relative">
              <Search className="absolute top-2 left-3 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Filter username / aksi..."
                className="rounded-lg border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/40 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Waktu</th>
                <th className="px-5 py-3">User</th>
                <th className="px-5 py-3">Aksi</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/80">
                  <td className="px-5 py-2.5 text-slate-500">{formatDateTime(log.createdAt)}</td>
                  <td className="px-5 py-2.5 font-medium text-slate-800">
                    {log.username} <span className="text-slate-400">({log.role})</span>
                  </td>
                  <td className="px-5 py-2.5 font-mono text-slate-700">{log.action}</td>
                  <td className="px-5 py-2.5 font-mono font-semibold text-slate-700">{log.statusCode}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* MODAL: USER */}
      {userModal && (
        <Modal
          title={userModal.mode === 'create' ? 'Tambah User Baru' : `Edit User: ${userModal.item?.username}`}
          onClose={() => setUserModal(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveUser.mutate();
            }}
            className="space-y-3"
          >
            <Input
              label="Username"
              required
              value={uForm.username}
              onChange={(v) => setUForm({ ...uForm, username: v })}
            />
            <Input
              label={userModal.mode === 'create' ? 'Password' : 'Password Baru (opsional)'}
              type="password"
              required={userModal.mode === 'create'}
              value={uForm.password}
              onChange={(v) => setUForm({ ...uForm, password: v })}
            />
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Role</label>
              <select
                value={uForm.roleId}
                onChange={(e) => setUForm({ ...uForm, roleId: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Cabang Default</label>
              <select
                value={uForm.branchId}
                onChange={(e) => setUForm({ ...uForm, branchId: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Semua / Pusat</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={uForm.active}
                onChange={(e) => setUForm({ ...uForm, active: e.target.checked })}
              />
              Akun Aktif
            </label>
            <ModalFooter saving={saveUser.isPending} onCancel={() => setUserModal(null)} />
          </form>
        </Modal>
      )}

      {/* MODAL: ROLE */}
      {roleModal && (
        <Modal
          title={roleModal.mode === 'create' ? 'Tambah Role Baru' : `Edit Role: ${roleModal.item?.name}`}
          onClose={() => setRoleModal(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveRole.mutate();
            }}
            className="space-y-3"
          >
            <Input
              label="Nama Role"
              required
              value={rForm.name}
              onChange={(v) => setRForm({ ...rForm, name: v })}
            />
            <Input
              label="Deskripsi"
              value={rForm.description}
              onChange={(v) => setRForm({ ...rForm, description: v })}
            />
            <ModalFooter saving={saveRole.isPending} onCancel={() => setRoleModal(null)} />
          </form>
        </Modal>
      )}

      {/* MODAL: PERMISSION */}
      {permModal && (
        <Modal
          title={permModal.mode === 'create' ? 'Tambah Permission' : 'Edit Permission'}
          onClose={() => setPermModal(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              savePerm.mutate();
            }}
            className="space-y-3"
          >
            <Input
              label="Key Permission (contoh: manage_users)"
              required
              value={pForm.name}
              onChange={(v) => setPForm({ ...pForm, name: v })}
            />
            <Input
              label="Display Name"
              required
              value={pForm.displayName}
              onChange={(v) => setPForm({ ...pForm, displayName: v })}
            />
            <Input
              label="Kategori"
              value={pForm.category}
              onChange={(v) => setPForm({ ...pForm, category: v })}
            />
            <Input
              label="Deskripsi"
              value={pForm.description}
              onChange={(v) => setPForm({ ...pForm, description: v })}
            />
            <ModalFooter saving={savePerm.isPending} onCancel={() => setPermModal(null)} />
          </form>
        </Modal>
      )}

      {/* MODAL: BRANCH */}
      {branchModal && (
        <Modal
          title={branchModal.mode === 'create' ? 'Tambah Cabang' : 'Edit Cabang'}
          onClose={() => setBranchModal(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveBranch.mutate();
            }}
            className="space-y-3"
          >
            <Input
              label="Nama Cabang"
              required
              value={bForm.name}
              onChange={(v) => setBForm({ ...bForm, name: v })}
            />
            <Input
              label="Alamat"
              value={bForm.address}
              onChange={(v) => setBForm({ ...bForm, address: v })}
            />
            <ModalFooter saving={saveBranch.isPending} onCancel={() => setBranchModal(null)} />
          </form>
        </Modal>
      )}
    </div>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Input({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-semibold text-slate-600">{label}</label>
      <input
        type={type}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
      />
    </div>
  );
}

function ModalFooter({ saving, onCancel }: { saving: boolean; onCancel: () => void }) {
  return (
    <div className="flex justify-end gap-2 pt-2">
      <button
        type="button"
        onClick={onCancel}
        className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
      >
        Batal
      </button>
      <button
        type="submit"
        disabled={saving}
        className="rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
      >
        {saving ? 'Menyimpan...' : 'Simpan'}
      </button>
    </div>
  );
}
