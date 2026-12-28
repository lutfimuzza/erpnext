'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Search,
  Eye,
  RotateCcw,
  ArrowRight,
  Trash2,
  X,
  SlidersHorizontal,
} from 'lucide-react';
import { formatDate, type PaginatedResponse } from '@erp/shared';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';

interface TransferDetailRow {
  id: number;
  barangId: number;
  jumlah: number;
  barang: { id: number; sku: string; msku?: string; nama: string };
}

interface TransferRow {
  id: number;
  branchAsal: number;
  branchTujuan: number;
  userId: number;
  createdAt: string;
  asalBranch: { id: number; name: string };
  tujuanBranch: { id: number; name: string };
  user: { id: number; username: string };
  details: TransferDetailRow[];
  totalQty: number;
  totalItems: number;
}

interface CariBarangTransferItem {
  id: number;
  sku: string;
  msku: string | null;
  nama: string;
  stok: number;
  jenisBarang: string;
  varian: string | null;
}

interface DraftTransferItem {
  barang: CariBarangTransferItem;
  jumlah: number;
}

export default function TransferCabangPage() {
  const queryClient = useQueryClient();
  const { user, branches, activeBranchId, hasPermission } = useAuth();
  const isSuper = ['admin', 'owner', 'superadmin'].includes(
    (user?.roleName ?? '').toLowerCase(),
  );
  const canCreate = hasPermission('create_transfer');

  // Filters
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  // Detail modal
  const [detailRow, setDetailRow] = useState<TransferRow | null>(null);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [branchAsal, setBranchAsal] = useState<number | ''>('');
  const [branchTujuan, setBranchTujuan] = useState<number | ''>('');
  const [barangQuery, setBarangQuery] = useState('');
  const [draftItems, setDraftItems] = useState<DraftTransferItem[]>([]);
  const [formError, setFormError] = useState('');

  const listQuery = useQuery({
    queryKey: ['transfers', activeBranchId, search, startDate, endDate, page],
    queryFn: () => {
      const params = new URLSearchParams();
      if (activeBranchId) params.set('branchId', String(activeBranchId));
      if (search.trim()) params.set('search', search.trim());
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      params.set('page', String(page));
      params.set('limit', '20');
      return apiFetch<PaginatedResponse<TransferRow>>(
        `/inventarisasi/transfer?${params.toString()}`,
      );
    },
  });

  const searchBarangQuery = useQuery({
    queryKey: ['cari-barang-transfer', branchAsal, barangQuery],
    enabled: createOpen && Boolean(branchAsal) && barangQuery.trim().length >= 1,
    queryFn: () => {
      const params = new URLSearchParams({
        branchId: String(branchAsal),
        q: barangQuery.trim(),
      });
      return apiFetch<CariBarangTransferItem[]>(
        `/inventarisasi/transfer/cari-barang?${params.toString()}`,
      );
    },
  });

  const createMutation = useMutation({
    mutationFn: (payload: {
      branchAsal?: number;
      branchTujuan: number;
      items: { barangId: number; jumlah: number }[];
    }) =>
      apiFetch('/inventarisasi/transfer', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transfers'] });
      setCreateOpen(false);
    },
    onError: (err: Error) => setFormError(err.message || 'Gagal memproses transfer'),
  });

  function openCreateModal() {
    const defaultAsal = isSuper
      ? (activeBranchId ?? branches[0]?.id ?? '')
      : (user?.branchId ?? activeBranchId ?? '');
    const defaultTujuan = branches.find((b) => b.id !== defaultAsal)?.id ?? '';
    setBranchAsal(defaultAsal);
    setBranchTujuan(defaultTujuan);
    setBarangQuery('');
    setDraftItems([]);
    setFormError('');
    setCreateOpen(true);
  }

  function addBarangToDraft(item: CariBarangTransferItem) {
    setDraftItems((prev) => {
      const idx = prev.findIndex((d) => d.barang.id === item.id);
      if (idx >= 0) {
        return prev.map((d, i) =>
          i === idx
            ? { ...d, jumlah: Math.min(item.stok, d.jumlah + 1) }
            : d,
        );
      }
      return [...prev, { barang: item, jumlah: 1 }];
    });
    setBarangQuery('');
  }

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!branchAsal || !branchTujuan) {
      setFormError('Cabang asal dan cabang tujuan wajib dipilih.');
      return;
    }
    if (branchAsal === branchTujuan) {
      setFormError('Cabang asal dan cabang tujuan tidak boleh sama.');
      return;
    }
    if (draftItems.length === 0) {
      setFormError('Tambahkan minimal 1 barang yang akan ditransfer.');
      return;
    }
    for (const d of draftItems) {
      if (d.jumlah < 1 || d.jumlah > d.barang.stok) {
        setFormError(
          `Jumlah transfer "${d.barang.nama}" harus antara 1 dan ${d.barang.stok}.`,
        );
        return;
      }
    }

    createMutation.mutate({
      branchAsal: Number(branchAsal),
      branchTujuan: Number(branchTujuan),
      items: draftItems.map((d) => ({
        barangId: d.barang.id,
        jumlah: d.jumlah,
      })),
    });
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
              placeholder="Cari cabang, nama barang, atau SKU..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-sm outline-none focus:border-amber-400 focus:bg-white"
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
            {canCreate && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
                Buat Transfer
              </button>
            )}
          </div>
        </div>

        <div
          className={`mt-3 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-3 sm:grid-cols-3 ${
            showMobileFilters ? 'grid' : 'hidden md:grid'
          }`}
        >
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
            onClick={() => {
              setSearch('');
              setStartDate('');
              setEndDate('');
              setPage(1);
            }}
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
                <th className="px-4 py-3">Rute Cabang</th>
                <th className="px-4 py-3">Ringkasan Barang</th>
                <th className="px-4 py-3 text-right">Total Qty</th>
                <th className="px-4 py-3">Dibuat Oleh</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {listQuery.isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    Memuat data transfer cabang...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    Belum ada riwayat transfer antar cabang.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-700">
                      {formatDate(row.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                        <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-slate-700">
                          {row.asalBranch?.name}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-amber-600" />
                        <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-emerald-700">
                          {row.tujuanBranch?.name}
                        </span>
                      </div>
                    </td>
                    <td className="max-w-[300px] px-4 py-3 text-slate-600">
                      <div className="truncate">
                        {row.details
                          .slice(0, 2)
                          .map((d) => `${d.barang?.nama} (${d.jumlah})`)
                          .join(', ')}
                        {row.details.length > 2 && ` +${row.details.length - 2} lainnya`}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-slate-900">
                      {row.totalQty} pcs ({row.totalItems} item)
                    </td>
                    <td className="px-4 py-3 text-slate-600">{row.user?.username ?? '-'}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDetailRow(row)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Detail
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Cards */}
      <div className="space-y-2.5 md:hidden">
        {listQuery.isLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
            Memuat data transfer cabang...
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
            Belum ada riwayat transfer antar cabang.
          </div>
        ) : (
          rows.map((row) => (
            <div
              key={row.id}
              className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">{formatDate(row.createdAt)}</span>
                <span className="text-[11px] text-slate-500">Oleh: {row.user?.username}</span>
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold">
                <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-slate-700">
                  {row.asalBranch?.name}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-amber-600" />
                <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-emerald-700">
                  {row.tujuanBranch?.name}
                </span>
              </div>
              <div className="mt-2.5 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                <span className="text-slate-600">{row.totalItems} item</span>
                <span className="font-bold text-slate-900">{row.totalQty} pcs</span>
              </div>
              <div className="mt-2.5 flex justify-end">
                <button
                  type="button"
                  onClick={() => setDetailRow(row)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-700"
                >
                  <Eye className="h-3.5 w-3.5" /> Detail
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Pagination */}
      {meta && meta.totalPages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs">
          <span>
            Halaman {meta.page} dari {meta.totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Modal Detail Transfer */}
      {detailRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Detail Transfer #{detailRow.id}
                </h2>
                <p className="text-xs text-slate-500">
                  {detailRow.asalBranch?.name} → {detailRow.tujuanBranch?.name} ·{' '}
                  {formatDate(detailRow.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">SKU</th>
                    <th className="px-3 py-2.5">Nama Barang</th>
                    <th className="px-3 py-2.5 text-right">Jumlah</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detailRow.details.map((d) => (
                    <tr key={d.id}>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                        {d.barang?.sku}
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-900">{d.barang?.nama}</td>
                      <td className="px-3 py-2 text-right font-bold text-slate-900">
                        {d.jumlah} pcs
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal Create Transfer */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">Transfer Barang Antar Cabang</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4 text-xs">
              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Cabang Asal</label>
                  <select
                    value={branchAsal}
                    disabled={!isSuper}
                    onChange={(e) => {
                      const nextAsal = e.target.value ? Number(e.target.value) : '';
                      setBranchAsal(nextAsal);
                      setDraftItems([]);
                      setBarangQuery('');
                      if (nextAsal === branchTujuan) {
                        const alt = branches.find((b) => b.id !== nextAsal)?.id ?? '';
                        setBranchTujuan(alt);
                      }
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 outline-none disabled:bg-slate-100"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Cabang Tujuan</label>
                  <select
                    value={branchTujuan}
                    onChange={(e) =>
                      setBranchTujuan(e.target.value ? Number(e.target.value) : '')
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 outline-none focus:border-amber-400"
                  >
                    <option value="">-- Pilih Tujuan --</option>
                    {branches
                      .filter((b) => b.id !== branchAsal)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Cari Barang di Cabang Asal (SKU / Nama)
                </label>
                <input
                  type="text"
                  value={barangQuery}
                  onChange={(e) => setBarangQuery(e.target.value)}
                  placeholder="Ketik SKU atau nama barang..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-amber-400"
                />
                {barangQuery.trim().length >= 1 && (
                  <div className="mt-1.5 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                    {searchBarangQuery.isLoading ? (
                      <div className="p-3 text-center text-slate-400">Mencari barang...</div>
                    ) : (searchBarangQuery.data ?? []).length === 0 ? (
                      <div className="p-3 text-center text-slate-400">
                        Barang tidak ditemukan / stok 0 di cabang asal.
                      </div>
                    ) : (
                      (searchBarangQuery.data ?? []).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => addBarangToDraft(item)}
                          className="flex w-full items-center justify-between border-b border-slate-100 px-3 py-2 text-left last:border-0 hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium text-slate-900">{item.nama}</div>
                            <div className="text-[11px] text-slate-500">
                              SKU: {item.sku} {item.varian ? `· ${item.varian}` : ''}
                            </div>
                          </div>
                          <span className="ml-2 shrink-0 rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            Stok: {item.stok}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {draftItems.length > 0 && (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div className="font-semibold text-slate-700">
                    Barang yang Ditransfer ({draftItems.length} item)
                  </div>
                  {draftItems.map((d, idx) => (
                    <div
                      key={d.barang.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-slate-900">{d.barang.nama}</div>
                        <div className="text-[11px] text-slate-500">
                          SKU: {d.barang.sku} · Maks: {d.barang.stok}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={d.barang.stok}
                          value={d.jumlah}
                          onChange={(e) => {
                            const val = Math.max(
                              1,
                              Math.min(d.barang.stok, Number(e.target.value) || 1),
                            );
                            setDraftItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, jumlah: val } : row)),
                            );
                          }}
                          className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-right font-semibold"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-medium text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {createMutation.isPending ? 'Memproses...' : 'Proses Transfer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
