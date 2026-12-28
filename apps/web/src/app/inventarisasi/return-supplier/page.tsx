'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Trash2,
  SlidersHorizontal,
  X,
  Package,
} from 'lucide-react';
import { formatDate, type PaginatedResponse } from '@erp/shared';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';

type ReturSupplierStatus = 'pending' | 'approved' | 'rejected' | 'canceled';

interface ReturSupplierRow {
  id: number;
  branchId: number;
  barangId: number;
  userId: number;
  jumlah: number;
  alasan: string;
  tanggal: string;
  status: ReturSupplierStatus;
  kembaliBarang: 'ya' | 'tidak' | null;
  qtyKembali: number;
  alasanReject: string | null;
  createdAt: string;
  barang: {
    id: number;
    sku: string;
    nama: string;
    stok: number;
    supplier?: { id: number; nama: string } | null;
  };
  user?: { id: number; username: string } | null;
  approver?: { id: number; username: string } | null;
}

interface CariBarangItem {
  id: number;
  sku: string;
  msku: string | null;
  nama: string;
  stok: number;
  hargaBeli: number;
  hargaJual: number;
  supplierNama: string | null;
  varian: string | null;
}

const STATUS_BADGE: Record<ReturSupplierStatus, { label: string; cls: string }> = {
  pending: { label: 'Menunggu', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  approved: { label: 'Disetujui', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { label: 'Ditolak', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  canceled: { label: 'Dibatalkan', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

function todayInput(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function ReturSupplierPage() {
  const queryClient = useQueryClient();
  const { user, activeBranchId } = useAuth();
  const isAdminOrOwner = ['admin', 'owner', 'superadmin'].includes(
    (user?.roleName ?? '').toLowerCase(),
  );

  // Filters
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | ReturSupplierStatus>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [barangQuery, setBarangQuery] = useState('');
  const [selectedBarang, setSelectedBarang] = useState<CariBarangItem | null>(null);
  const [jumlah, setJumlah] = useState('1');
  const [alasan, setAlasan] = useState('');
  const [tanggal, setTanggal] = useState(todayInput());
  const [formError, setFormError] = useState('');

  // Approve modal
  const [approveTarget, setApproveTarget] = useState<ReturSupplierRow | null>(null);
  const [kembaliBarang, setKembaliBarang] = useState<'ya' | 'tidak'>('tidak');
  const [qtyKembali, setQtyKembali] = useState('0');
  const [actionError, setActionError] = useState('');

  // Reject / Cancel modal
  const [reasonTarget, setReasonTarget] = useState<{
    row: ReturSupplierRow;
    mode: 'reject' | 'cancel';
  } | null>(null);
  const [reasonText, setReasonText] = useState('');

  const listQuery = useQuery({
    queryKey: ['retur-supplier', activeBranchId, status, search, startDate, endDate, page],
    queryFn: () => {
      const params = new URLSearchParams();
      if (activeBranchId) params.set('branchId', String(activeBranchId));
      if (status !== 'all') params.set('status', status);
      if (search.trim()) params.set('search', search.trim());
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      params.set('page', String(page));
      params.set('limit', '20');
      return apiFetch<PaginatedResponse<ReturSupplierRow>>(
        `/inventarisasi/return-supplier?${params.toString()}`,
      );
    },
  });

  const searchBarangQuery = useQuery({
    queryKey: ['cari-barang-retur-supplier', activeBranchId, barangQuery],
    enabled: createOpen && barangQuery.trim().length >= 1,
    queryFn: () => {
      const params = new URLSearchParams();
      if (activeBranchId) params.set('branchId', String(activeBranchId));
      params.set('q', barangQuery.trim());
      return apiFetch<CariBarangItem[]>(`/inventarisasi/pembelian/cari-barang?${params.toString()}`);
    },
  });

  const createMutation = useMutation({
    mutationFn: (payload: {
      branchId: number;
      barangId: number;
      jumlah: number;
      alasan: string;
      tanggal: string;
    }) =>
      apiFetch('/inventarisasi/return-supplier', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['retur-supplier'] });
      setCreateOpen(false);
      resetCreateForm();
    },
    onError: (err: Error) => setFormError(err.message || 'Gagal membuat retur supplier'),
  });

  const approveMutation = useMutation({
    mutationFn: ({
      id,
      kembaliBarang: kb,
      qtyKembali: qk,
    }: {
      id: number;
      kembaliBarang: 'ya' | 'tidak';
      qtyKembali: number;
    }) =>
      apiFetch(`/inventarisasi/return-supplier/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ kembaliBarang: kb, qtyKembali: qk }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['retur-supplier'] });
      setApproveTarget(null);
      setActionError('');
    },
    onError: (err: Error) => setActionError(err.message || 'Gagal menyetujui retur'),
  });

  const reasonMutation = useMutation({
    mutationFn: ({
      id,
      mode,
      reason,
    }: {
      id: number;
      mode: 'reject' | 'cancel';
      reason: string;
    }) =>
      apiFetch(`/inventarisasi/return-supplier/${id}/${mode}`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['retur-supplier'] });
      setReasonTarget(null);
      setReasonText('');
      setActionError('');
    },
    onError: (err: Error) => setActionError(err.message || 'Gagal memproses retur'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/inventarisasi/return-supplier/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['retur-supplier'] });
    },
  });

  function resetCreateForm() {
    setBarangQuery('');
    setSelectedBarang(null);
    setJumlah('1');
    setAlasan('');
    setTanggal(todayInput());
    setFormError('');
  }

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!activeBranchId) {
      setFormError('Pilih cabang aktif terlebih dahulu.');
      return;
    }
    if (!selectedBarang) {
      setFormError('Pilih barang yang akan diretur.');
      return;
    }
    const qtyNum = Number(jumlah);
    if (!qtyNum || qtyNum < 1) {
      setFormError('Jumlah retur minimal 1.');
      return;
    }
    if (!alasan.trim()) {
      setFormError('Alasan retur wajib diisi.');
      return;
    }
    createMutation.mutate({
      branchId: activeBranchId,
      barangId: selectedBarang.id,
      jumlah: qtyNum,
      alasan: alasan.trim(),
      tanggal,
    });
  }

  function handleApproveSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!approveTarget) return;
    setActionError('');
    const qk = kembaliBarang === 'ya' ? Math.max(0, Number(qtyKembali) || 0) : 0;
    if (kembaliBarang === 'ya' && qk > approveTarget.jumlah) {
      setActionError(`Qty kembali tidak boleh lebih besar dari jumlah retur (${approveTarget.jumlah}).`);
      return;
    }
    approveMutation.mutate({
      id: approveTarget.id,
      kembaliBarang,
      qtyKembali: qk,
    });
  }

  function handleResetFilters() {
    setSearch('');
    setStatus('all');
    setStartDate('');
    setEndDate('');
    setPage(1);
  }

  const rows = listQuery.data?.data ?? [];
  const meta = listQuery.data?.meta;

  return (
    <div className="space-y-4">
      {/* Toolbar & Filters */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama barang, SKU, atau alasan..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-sm text-slate-800 outline-none focus:border-amber-400 focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowMobileFilters((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 md:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filter
            </button>
            <button
              type="button"
              onClick={() => {
                resetCreateForm();
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              Buat Retur Supplier
            </button>
          </div>
        </div>

        {/* Desktop & Collapsible Mobile Filters */}
        <div
          className={`mt-3 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-3 sm:grid-cols-4 ${
            showMobileFilters ? 'grid' : 'hidden md:grid'
          }`}
        >
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as 'all' | ReturSupplierStatus);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-amber-400"
          >
            <option value="all">Semua Status</option>
            <option value="pending">Menunggu (Pending)</option>
            <option value="approved">Disetujui (Approved)</option>
            <option value="rejected">Ditolak (Rejected)</option>
            <option value="canceled">Dibatalkan (Canceled)</option>
          </select>

          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-amber-400"
          />

          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-amber-400"
          />

          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Filter
          </button>
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Barang</th>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3">Alasan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Pengaju / Verifikator</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {listQuery.isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    Memuat data retur supplier...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    Belum ada data retur supplier.
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const st = STATUS_BADGE[row.status];
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-700">
                        {formatDate(row.tanggal)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{row.barang?.nama}</div>
                        <div className="text-[11px] text-slate-500">
                          SKU: {row.barang?.sku} · Stok: {row.barang?.stok ?? 0}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {row.barang?.supplier?.nama ?? '-'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-900">
                        {row.jumlah}
                        {row.status === 'approved' && row.kembaliBarang === 'ya' && (
                          <div className="text-[10px] font-normal text-emerald-600">
                            Kembali: {row.qtyKembali}
                          </div>
                        )}
                      </td>
                      <td className="max-w-[220px] px-4 py-3 text-slate-600">
                        <p className="line-clamp-2">{row.alasan}</p>
                        {row.alasanReject && (
                          <p className="mt-0.5 text-[11px] text-rose-600">
                            Catatan: {row.alasanReject}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${st.cls}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-500">
                        <div>Oleh: {row.user?.username ?? '-'}</div>
                        {row.approver && <div>Verif: {row.approver.username}</div>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {isAdminOrOwner && row.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                title="Setujui Retur"
                                onClick={() => {
                                  setApproveTarget(row);
                                  setKembaliBarang('tidak');
                                  setQtyKembali('0');
                                  setActionError('');
                                }}
                                className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Tolak Retur"
                                onClick={() => {
                                  setReasonTarget({ row, mode: 'reject' });
                                  setReasonText('');
                                  setActionError('');
                                }}
                                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                              >
                                <XCircle className="h-4 w-4" />
                              </button>
                            </>
                          )}
                          {isAdminOrOwner && row.status === 'approved' && (
                            <button
                              type="button"
                              title="Batalkan Retur & Kembalikan Stok"
                              onClick={() => {
                                setReasonTarget({ row, mode: 'cancel' });
                                setReasonText('');
                                setActionError('');
                              }}
                              className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50"
                            >
                              <RotateCcw className="h-4 w-4" />
                            </button>
                          )}
                          {row.status !== 'approved' && (
                            <button
                              type="button"
                              title="Hapus"
                              onClick={() => {
                                if (confirm('Hapus pengajuan retur supplier ini?')) {
                                  deleteMutation.mutate(row.id);
                                }
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Cards */}
      <div className="space-y-2.5 md:hidden">
        {listQuery.isLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
            Memuat data retur supplier...
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
            Belum ada data retur supplier.
          </div>
        ) : (
          rows.map((row) => {
            const st = STATUS_BADGE[row.status];
            return (
              <div
                key={row.id}
                className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-400">{formatDate(row.tanggal)}</div>
                    <h3 className="truncate text-sm font-semibold text-slate-900">
                      {row.barang?.nama}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      SKU: {row.barang?.sku} · {row.barang?.supplier?.nama ?? 'Tanpa Supplier'}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${st.cls}`}
                  >
                    {st.label}
                  </span>
                </div>

                <div className="mt-2.5 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <span className="text-slate-500">Jumlah Retur</span>
                  <span className="font-bold text-slate-900">{row.jumlah} pcs</span>
                </div>

                <p className="mt-2 text-xs text-slate-600">{row.alasan}</p>
                {row.alasanReject && (
                  <p className="mt-1 text-[11px] text-rose-600">Catatan: {row.alasanReject}</p>
                )}

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                  <span className="text-[11px] text-slate-400">
                    Oleh: {row.user?.username ?? '-'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {isAdminOrOwner && row.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setApproveTarget(row);
                            setKembaliBarang('tidak');
                            setQtyKembali('0');
                            setActionError('');
                          }}
                          className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700"
                        >
                          Setujui
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReasonTarget({ row, mode: 'reject' });
                            setReasonText('');
                            setActionError('');
                          }}
                          className="rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700"
                        >
                          Tolak
                        </button>
                      </>
                    )}
                    {isAdminOrOwner && row.status === 'approved' && (
                      <button
                        type="button"
                        onClick={() => {
                          setReasonTarget({ row, mode: 'cancel' });
                          setReasonText('');
                          setActionError('');
                        }}
                        className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700"
                      >
                        Batalkan
                      </button>
                    )}
                    {row.status !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm('Hapus pengajuan retur supplier ini?')) {
                            deleteMutation.mutate(row.id);
                          }
                        }}
                        className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      {meta && meta.totalPages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs text-slate-600">
          <span>
            Halaman {meta.page} dari {meta.totalPages} ({meta.total} data)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </div>
      )}

      {/* Modal Create Retur Supplier */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">Buat Retur Supplier</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-3.5">
              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {formError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Cari Barang (SKU / Nama)
                </label>
                {selectedBarang ? (
                  <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-900">
                        {selectedBarang.nama}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        SKU: {selectedBarang.sku} · Stok: {selectedBarang.stok} · Supplier:{' '}
                        {selectedBarang.supplierNama ?? '-'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBarang(null);
                        setBarangQuery('');
                      }}
                      className="ml-2 text-xs font-medium text-rose-600 hover:underline"
                    >
                      Ganti
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <input
                      type="text"
                      value={barangQuery}
                      onChange={(e) => setBarangQuery(e.target.value)}
                      placeholder="Ketik SKU atau nama barang..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-amber-400"
                    />
                    {barangQuery.trim().length >= 1 && (
                      <div className="mt-1.5 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                        {searchBarangQuery.isLoading ? (
                          <div className="p-3 text-center text-xs text-slate-400">
                            Mencari barang...
                          </div>
                        ) : (searchBarangQuery.data ?? []).length === 0 ? (
                          <div className="p-3 text-center text-xs text-slate-400">
                            Barang tidak ditemukan.
                          </div>
                        ) : (
                          (searchBarangQuery.data ?? []).map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setSelectedBarang(item);
                                setBarangQuery('');
                              }}
                              className="flex w-full items-center justify-between border-b border-slate-100 px-3 py-2 text-left text-xs last:border-0 hover:bg-slate-50"
                            >
                              <div className="min-w-0">
                                <div className="truncate font-medium text-slate-900">
                                  {item.nama}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  SKU: {item.sku} · {item.supplierNama ?? 'Tanpa Supplier'}
                                </div>
                              </div>
                              <span className="ml-2 shrink-0 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                Stok: {item.stok}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Tanggal</label>
                  <input
                    type="date"
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Jumlah Retur
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={jumlah}
                    onChange={(e) => setJumlah(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Alasan Retur
                </label>
                <textarea
                  rows={3}
                  value={alasan}
                  onChange={(e) => setAlasan(e.target.value)}
                  placeholder="Contoh: Cacat jahitan / salah kirim ukuran dari supplier"
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-amber-400"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {createMutation.isPending ? 'Menyimpan...' : 'Ajukan Retur'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Approve Retur Supplier */}
      {approveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Package className="h-5 w-5 text-emerald-600" />
              <h2 className="text-base font-bold text-slate-900">Verifikasi Retur Supplier</h2>
            </div>

            <form onSubmit={handleApproveSubmit} className="mt-4 space-y-3.5 text-xs">
              {actionError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                  {actionError}
                </div>
              )}

              <div className="rounded-xl bg-slate-50 p-3">
                <div className="font-semibold text-slate-900">{approveTarget.barang?.nama}</div>
                <div className="mt-0.5 text-slate-500">
                  Jumlah Diretur: <strong>{approveTarget.jumlah}</strong> · Stok Saat Ini:{' '}
                  <strong>{approveTarget.barang?.stok}</strong>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block font-semibold text-slate-700">
                  Apakah ada barang pengganti yang kembali dari supplier?
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setKembaliBarang('tidak');
                      setQtyKembali('0');
                    }}
                    className={`rounded-xl border px-3 py-2 font-medium ${
                      kembaliBarang === 'tidak'
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    Tidak (Potong {approveTarget.jumlah})
                  </button>
                  <button
                    type="button"
                    onClick={() => setKembaliBarang('ya')}
                    className={`rounded-xl border px-3 py-2 font-medium ${
                      kembaliBarang === 'ya'
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    Ya, Ada Kembali
                  </button>
                </div>
              </div>

              {kembaliBarang === 'ya' && (
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Jumlah Barang Kembali (maks {approveTarget.jumlah})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={approveTarget.jumlah}
                    value={qtyKembali}
                    onChange={(e) => setQtyKembali(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-emerald-500"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Stok akan berkurang sebesar{' '}
                    <strong>{Math.max(0, approveTarget.jumlah - (Number(qtyKembali) || 0))}</strong>{' '}
                    pcs.
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setApproveTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-medium text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={approveMutation.isPending}
                  className="rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {approveMutation.isPending ? 'Memproses...' : 'Setujui Retur'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Reject / Cancel */}
      {reasonTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <h2 className="text-base font-bold text-slate-900">
              {reasonTarget.mode === 'reject' ? 'Tolak Retur Supplier' : 'Batalkan Retur Supplier'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {reasonTarget.mode === 'cancel'
                ? 'Stok yang sudah terpotong akan dikembalikan otomatis.'
                : 'Pengajuan retur akan ditandai sebagai ditolak.'}
            </p>
            {actionError && (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {actionError}
              </div>
            )}
            <textarea
              rows={3}
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder="Catatan / alasan (opsional)..."
              className="mt-3 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-rose-400"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReasonTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={reasonMutation.isPending}
                onClick={() =>
                  reasonMutation.mutate({
                    id: reasonTarget.row.id,
                    mode: reasonTarget.mode,
                    reason: reasonText.trim(),
                  })
                }
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {reasonMutation.isPending
                  ? 'Memproses...'
                  : reasonTarget.mode === 'reject'
                    ? 'Tolak Retur'
                    : 'Batalkan Retur'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
