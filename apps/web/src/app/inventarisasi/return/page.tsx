'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Search,
  Eye,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Trash2,
  SlidersHorizontal,
  X,
  ArrowLeftRight,
} from 'lucide-react';
import { formatDate, type PaginatedResponse } from '@erp/shared';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';

type ReturnStatusVerifikasi = 'pending' | 'disetujui' | 'ditolak' | 'dibatalkan';
type AlasanReturKonsumen = 'rusak' | 'salah_kirim' | 'tidak_sesuai' | 'kelebihan' | 'lainnya';
type ReturnStatusBarang = 'dijual_kembali' | 'rusak' | 'ditukar';

interface ReturnRow {
  id: number;
  branchId: number;
  noRetur: string;
  tanggal: string;
  customerName: string;
  customerPhone: string | null;
  alasanRetur: AlasanReturKonsumen;
  alasanLainnya: string | null;
  catatan: string | null;
  statusVerifikasi: ReturnStatusVerifikasi;
  statusBarang: ReturnStatusBarang | null;
  totalNilai: number;
  totalQty: number;
  detailsCount: number;
  user?: { id: number; username: string } | null;
  approver?: { id: number; username: string } | null;
}

interface ReturnDetailItem {
  id: number;
  barangId: number;
  qtyReturn: number;
  hargaSatuan: number;
  subtotal: number;
  keterangan: string | null;
  isExchange: boolean;
  exchangeBarangId: number | null;
  exchangeQty: number;
  barang: { id: number; sku: string; nama: string; stok: number };
  exchangeBarang?: { id: number; sku: string; nama: string; stok: number } | null;
}

interface ReturnOrderDetail extends ReturnRow {
  details: ReturnDetailItem[];
}

interface CariBarangItem {
  id: number;
  sku: string;
  nama: string;
  stok: number;
  hargaJual: number;
  varian: string | null;
}

interface DraftDetailItem {
  barang: CariBarangItem;
  qtyReturn: number;
  hargaSatuan: number;
  keterangan: string;
  isExchange: boolean;
  exchangeBarang: CariBarangItem | null;
  exchangeQty: number;
}

const STATUS_BADGE: Record<ReturnStatusVerifikasi, { label: string; cls: string }> = {
  pending: { label: 'Menunggu', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  disetujui: { label: 'Disetujui', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  ditolak: { label: 'Ditolak', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  dibatalkan: { label: 'Dibatalkan', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const ALASAN_LABEL: Record<AlasanReturKonsumen, string> = {
  rusak: 'Barang Rusak / Cacat',
  salah_kirim: 'Salah Kirim',
  tidak_sesuai: 'Tidak Sesuai Pesanan',
  kelebihan: 'Kelebihan Kirim',
  lainnya: 'Lainnya',
};

const STATUS_BARANG_LABEL: Record<ReturnStatusBarang, string> = {
  dijual_kembali: 'Dijual Kembali (+Stok)',
  rusak: 'Barang Rusak (Tidak Masuk Stok)',
  ditukar: 'Ditukar Barang Lain',
};

function formatRp(val: number): string {
  return `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(val || 0))}`;
}

function todayInput(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function ReturKonsumenPage() {
  const queryClient = useQueryClient();
  const { user, activeBranchId } = useAuth();
  const isAdminOrOwner = ['admin', 'owner', 'superadmin'].includes(
    (user?.roleName ?? '').toLowerCase(),
  );

  // Filters
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | ReturnStatusVerifikasi>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [noRetur, setNoRetur] = useState('');
  const [tanggal, setTanggal] = useState(todayInput());
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [alasanRetur, setAlasanRetur] = useState<AlasanReturKonsumen>('rusak');
  const [alasanLainnya, setAlasanLainnya] = useState('');
  const [catatan, setCatatan] = useState('');
  const [draftItems, setDraftItems] = useState<DraftDetailItem[]>([]);
  const [barangQuery, setBarangQuery] = useState('');
  const [exchangeSearchIdx, setExchangeSearchIdx] = useState<number | null>(null);
  const [exchangeQuery, setExchangeQuery] = useState('');
  const [formError, setFormError] = useState('');

  // Detail modal
  const [detailId, setDetailId] = useState<number | null>(null);

  // Approve modal
  const [approveTarget, setApproveTarget] = useState<ReturnRow | null>(null);
  const [statusBarang, setStatusBarang] = useState<ReturnStatusBarang>('dijual_kembali');
  const [approveCatatan, setApproveCatatan] = useState('');
  const [actionError, setActionError] = useState('');

  // Reject modal
  const [rejectTarget, setRejectTarget] = useState<ReturnRow | null>(null);
  const [rejectCatatan, setRejectCatatan] = useState('');

  const listQuery = useQuery({
    queryKey: ['retur-konsumen', activeBranchId, status, search, startDate, endDate, page],
    queryFn: () => {
      const params = new URLSearchParams();
      if (activeBranchId) params.set('branchId', String(activeBranchId));
      if (status !== 'all') params.set('status', status);
      if (search.trim()) params.set('search', search.trim());
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      params.set('page', String(page));
      params.set('limit', '20');
      return apiFetch<PaginatedResponse<ReturnRow>>(
        `/inventarisasi/return?${params.toString()}`,
      );
    },
  });

  const detailQuery = useQuery({
    queryKey: ['retur-konsumen-detail', detailId],
    enabled: detailId !== null,
    queryFn: () => apiFetch<ReturnOrderDetail>(`/inventarisasi/return/${detailId}`),
  });

  const searchBarangQuery = useQuery({
    queryKey: ['cari-barang-retur-konsumen', activeBranchId, barangQuery],
    enabled: createOpen && barangQuery.trim().length >= 1,
    queryFn: () => {
      const params = new URLSearchParams();
      if (activeBranchId) params.set('branchId', String(activeBranchId));
      params.set('q', barangQuery.trim());
      return apiFetch<CariBarangItem[]>(`/inventarisasi/pembelian/cari-barang?${params.toString()}`);
    },
  });

  const searchExchangeQuery = useQuery({
    queryKey: ['cari-barang-exchange', activeBranchId, exchangeQuery],
    enabled: createOpen && exchangeSearchIdx !== null && exchangeQuery.trim().length >= 1,
    queryFn: () => {
      const params = new URLSearchParams();
      if (activeBranchId) params.set('branchId', String(activeBranchId));
      params.set('q', exchangeQuery.trim());
      return apiFetch<CariBarangItem[]>(`/inventarisasi/pembelian/cari-barang?${params.toString()}`);
    },
  });

  const createMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiFetch('/inventarisasi/return', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['retur-konsumen'] });
      setCreateOpen(false);
    },
    onError: (err: Error) => setFormError(err.message || 'Gagal menyimpan retur konsumen'),
  });

  const approveMutation = useMutation({
    mutationFn: ({ id, sb, cat }: { id: number; sb: ReturnStatusBarang; cat: string }) =>
      apiFetch(`/inventarisasi/return/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ statusBarang: sb, catatan: cat || undefined }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['retur-konsumen'] });
      queryClient.invalidateQueries({ queryKey: ['retur-konsumen-detail'] });
      setApproveTarget(null);
      setActionError('');
    },
    onError: (err: Error) => setActionError(err.message || 'Gagal menyetujui retur'),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, cat }: { id: number; cat: string }) =>
      apiFetch(`/inventarisasi/return/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ catatan: cat || undefined }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['retur-konsumen'] });
      queryClient.invalidateQueries({ queryKey: ['retur-konsumen-detail'] });
      setRejectTarget(null);
      setRejectCatatan('');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/inventarisasi/return/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['retur-konsumen'] });
      queryClient.invalidateQueries({ queryKey: ['retur-konsumen-detail'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/inventarisasi/return/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['retur-konsumen'] });
    },
  });

  async function openCreateModal() {
    setFormError('');
    setTanggal(todayInput());
    setCustomerName('');
    setCustomerPhone('');
    setAlasanRetur('rusak');
    setAlasanLainnya('');
    setCatatan('');
    setDraftItems([]);
    setBarangQuery('');
    setExchangeSearchIdx(null);
    setExchangeQuery('');
    setNoRetur('');
    setCreateOpen(true);

    if (activeBranchId) {
      try {
        const res = await apiFetch<{ noRetur: string }>(
          `/inventarisasi/return/next-no-retur?branchId=${activeBranchId}`,
        );
        setNoRetur(res.noRetur);
      } catch {
        // biarkan backend auto-generate saat submit
      }
    }
  }

  function addBarangToDraft(item: CariBarangItem) {
    setDraftItems((prev) => {
      const existingIdx = prev.findIndex((d) => d.barang.id === item.id);
      if (existingIdx >= 0) {
        return prev.map((d, idx) =>
          idx === existingIdx ? { ...d, qtyReturn: d.qtyReturn + 1 } : d,
        );
      }
      return [
        ...prev,
        {
          barang: item,
          qtyReturn: 1,
          hargaSatuan: item.hargaJual || 0,
          keterangan: '',
          isExchange: false,
          exchangeBarang: null,
          exchangeQty: 1,
        },
      ];
    });
    setBarangQuery('');
  }

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!activeBranchId) {
      setFormError('Pilih cabang aktif terlebih dahulu.');
      return;
    }
    if (!customerName.trim()) {
      setFormError('Nama konsumen wajib diisi.');
      return;
    }
    if (draftItems.length === 0) {
      setFormError('Tambahkan minimal 1 barang yang diretur.');
      return;
    }
    for (const item of draftItems) {
      if (item.isExchange && !item.exchangeBarang) {
        setFormError(`Pilih barang pengganti untuk ${item.barang.nama}.`);
        return;
      }
    }

    createMutation.mutate({
      branchId: activeBranchId,
      noRetur: noRetur.trim() || undefined,
      tanggal,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim() || undefined,
      alasanRetur,
      alasanLainnya: alasanRetur === 'lainnya' ? alasanLainnya.trim() : undefined,
      catatan: catatan.trim() || undefined,
      details: draftItems.map((d) => ({
        barangId: d.barang.id,
        qtyReturn: d.qtyReturn,
        hargaSatuan: d.hargaSatuan,
        keterangan: d.keterangan.trim() || undefined,
        isExchange: d.isExchange,
        exchangeBarangId: d.isExchange ? d.exchangeBarang?.id : null,
        exchangeQty: d.isExchange ? d.exchangeQty : 0,
      })),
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
  const totalDraftNilai = draftItems.reduce(
    (acc, item) => acc + item.qtyReturn * item.hargaSatuan,
    0,
  );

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
              placeholder="Cari no. retur, nama konsumen, atau telepon..."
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
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              Buat Retur Konsumen
            </button>
          </div>
        </div>

        <div
          className={`mt-3 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-3 sm:grid-cols-4 ${
            showMobileFilters ? 'grid' : 'hidden md:grid'
          }`}
        >
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as 'all' | ReturnStatusVerifikasi);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-amber-400"
          >
            <option value="all">Semua Status</option>
            <option value="pending">Menunggu (Pending)</option>
            <option value="disetujui">Disetujui</option>
            <option value="ditolak">Ditolak</option>
            <option value="dibatalkan">Dibatalkan</option>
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
                <th className="px-4 py-3">No. Retur / Tanggal</th>
                <th className="px-4 py-3">Konsumen</th>
                <th className="px-4 py-3">Alasan</th>
                <th className="px-4 py-3 text-right">Qty / Nilai</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Penanganan Barang</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {listQuery.isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    Memuat data retur konsumen...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    Belum ada data retur konsumen.
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const st = STATUS_BADGE[row.statusVerifikasi];
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="font-semibold text-slate-900">{row.noRetur}</div>
                        <div className="text-[11px] text-slate-500">{formatDate(row.tanggal)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{row.customerName}</div>
                        <div className="text-[11px] text-slate-500">{row.customerPhone ?? '-'}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        <div>{ALASAN_LABEL[row.alasanRetur]}</div>
                        {row.alasanLainnya && (
                          <div className="text-[11px] text-slate-400">{row.alasanLainnya}</div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="font-semibold text-slate-900">{formatRp(row.totalNilai)}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.totalQty} pcs ({row.detailsCount} item)
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${st.cls}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600">
                        {row.statusBarang ? STATUS_BARANG_LABEL[row.statusBarang] : '-'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title="Detail Retur"
                            onClick={() => setDetailId(row.id)}
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {isAdminOrOwner && row.statusVerifikasi === 'pending' && (
                            <>
                              <button
                                type="button"
                                title="Setujui Retur"
                                onClick={() => {
                                  setApproveTarget(row);
                                  setStatusBarang('dijual_kembali');
                                  setApproveCatatan('');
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
                                  setRejectTarget(row);
                                  setRejectCatatan('');
                                }}
                                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                              >
                                <XCircle className="h-4 w-4" />
                              </button>
                            </>
                          )}
                          {isAdminOrOwner && row.statusVerifikasi === 'disetujui' && (
                            <button
                              type="button"
                              title="Batalkan Retur & Kembalikan Mutasi Stok"
                              onClick={() => {
                                if (confirm(`Batalkan retur ${row.noRetur} dan kembalikan mutasi stok?`)) {
                                  cancelMutation.mutate(row.id);
                                }
                              }}
                              className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50"
                            >
                              <RotateCcw className="h-4 w-4" />
                            </button>
                          )}
                          {row.statusVerifikasi !== 'disetujui' && (
                            <button
                              type="button"
                              title="Hapus"
                              onClick={() => {
                                if (confirm(`Hapus retur ${row.noRetur}?`)) {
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
            Memuat data retur konsumen...
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
            Belum ada data retur konsumen.
          </div>
        ) : (
          rows.map((row) => {
            const st = STATUS_BADGE[row.statusVerifikasi];
            return (
              <div
                key={row.id}
                className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-amber-700">{row.noRetur}</div>
                    <h3 className="truncate text-sm font-semibold text-slate-900">
                      {row.customerName}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {formatDate(row.tanggal)} · {ALASAN_LABEL[row.alasanRetur]}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${st.cls}`}
                  >
                    {st.label}
                  </span>
                </div>

                <div className="mt-2.5 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <span className="text-slate-500">
                    {row.totalQty} pcs ({row.detailsCount} item)
                  </span>
                  <span className="font-bold text-slate-900">{formatRp(row.totalNilai)}</span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <button
                    type="button"
                    onClick={() => setDetailId(row.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700"
                  >
                    <Eye className="h-3.5 w-3.5" /> Detail
                  </button>
                  <div className="flex items-center gap-1.5">
                    {isAdminOrOwner && row.statusVerifikasi === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setApproveTarget(row);
                            setStatusBarang('dijual_kembali');
                            setApproveCatatan('');
                            setActionError('');
                          }}
                          className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700"
                        >
                          Setujui
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectTarget(row);
                            setRejectCatatan('');
                          }}
                          className="rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700"
                        >
                          Tolak
                        </button>
                      </>
                    )}
                    {isAdminOrOwner && row.statusVerifikasi === 'disetujui' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Batalkan retur ${row.noRetur}?`)) {
                            cancelMutation.mutate(row.id);
                          }
                        }}
                        className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700"
                      >
                        Batalkan
                      </button>
                    )}
                    {row.statusVerifikasi !== 'disetujui' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Hapus retur ${row.noRetur}?`)) {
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

      {/* Modal Create Retur Konsumen */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">Buat Retur Konsumen</h2>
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

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">No. Retur</label>
                  <input
                    type="text"
                    value={noRetur}
                    onChange={(e) => setNoRetur(e.target.value)}
                    placeholder="Auto-generate"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Tanggal</label>
                  <input
                    type="date"
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Alasan Retur</label>
                  <select
                    value={alasanRetur}
                    onChange={(e) => setAlasanRetur(e.target.value as AlasanReturKonsumen)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-amber-400"
                  >
                    <option value="rusak">Barang Rusak / Cacat</option>
                    <option value="salah_kirim">Salah Kirim</option>
                    <option value="tidak_sesuai">Tidak Sesuai Pesanan</option>
                    <option value="kelebihan">Kelebihan Kirim</option>
                    <option value="lainnya">Lainnya</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Nama Konsumen</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    required
                    placeholder="Nama pelanggan..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    No. HP / WhatsApp (Opsional)
                  </label>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="08..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {alasanRetur === 'lainnya' && (
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Detail Alasan Lainnya
                  </label>
                  <input
                    type="text"
                    value={alasanLainnya}
                    onChange={(e) => setAlasanLainnya(e.target.value)}
                    placeholder="Jelaskan alasan retur..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-amber-400"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Tambah Barang Diretur (Ketik SKU atau Nama)
                </label>
                <input
                  type="text"
                  value={barangQuery}
                  onChange={(e) => setBarangQuery(e.target.value)}
                  placeholder="Cari barang..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-amber-400"
                />
                {barangQuery.trim().length >= 1 && (
                  <div className="mt-1.5 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                    {searchBarangQuery.isLoading ? (
                      <div className="p-3 text-center text-slate-400">Mencari barang...</div>
                    ) : (searchBarangQuery.data ?? []).length === 0 ? (
                      <div className="p-3 text-center text-slate-400">Barang tidak ditemukan.</div>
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
                              SKU: {item.sku} · Harga: {formatRp(item.hargaJual)}
                            </div>
                          </div>
                          <span className="ml-2 shrink-0 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold">
                            Stok: {item.stok}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Draft Items */}
              {draftItems.length > 0 && (
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700">
                      Daftar Barang ({draftItems.length} item)
                    </span>
                    <span className="font-bold text-slate-900">
                      Total Nilai: {formatRp(totalDraftNilai)}
                    </span>
                  </div>

                  {draftItems.map((item, idx) => (
                    <div
                      key={item.barang.id}
                      className="rounded-xl border border-slate-200 bg-white p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900">{item.barang.nama}</div>
                          <div className="text-[11px] text-slate-500">SKU: {item.barang.sku}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-rose-500 hover:text-rose-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        <div>
                          <label className="mb-0.5 block text-[11px] text-slate-500">Qty</label>
                          <input
                            type="number"
                            min={1}
                            value={item.qtyReturn}
                            onChange={(e) =>
                              setDraftItems((prev) =>
                                prev.map((d, i) =>
                                  i === idx
                                    ? { ...d, qtyReturn: Math.max(1, Number(e.target.value) || 1) }
                                    : d,
                                ),
                              )
                            }
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[11px] text-slate-500">
                            Harga Satuan
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={item.hargaSatuan}
                            onChange={(e) =>
                              setDraftItems((prev) =>
                                prev.map((d, i) =>
                                  i === idx
                                    ? { ...d, hargaSatuan: Math.max(0, Number(e.target.value) || 0) }
                                    : d,
                                ),
                              )
                            }
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                          />
                        </div>
                        <div className="col-span-2 sm:col-span-1">
                          <label className="mb-0.5 block text-[11px] text-slate-500">
                            Keterangan Item
                          </label>
                          <input
                            type="text"
                            value={item.keterangan}
                            onChange={(e) =>
                              setDraftItems((prev) =>
                                prev.map((d, i) =>
                                  i === idx ? { ...d, keterangan: e.target.value } : d,
                                ),
                              )
                            }
                            placeholder="Opsional..."
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                          />
                        </div>
                      </div>

                      {/* Exchange toggle */}
                      <div className="border-t border-slate-100 pt-2">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-medium text-slate-700">
                          <input
                            type="checkbox"
                            checked={item.isExchange}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setDraftItems((prev) =>
                                prev.map((d, i) =>
                                  i === idx
                                    ? {
                                        ...d,
                                        isExchange: checked,
                                        exchangeBarang: checked ? d.exchangeBarang : null,
                                      }
                                    : d,
                                ),
                              );
                              if (checked) {
                                setExchangeSearchIdx(idx);
                                setExchangeQuery('');
                              } else if (exchangeSearchIdx === idx) {
                                setExchangeSearchIdx(null);
                              }
                            }}
                          />
                          <ArrowLeftRight className="h-3.5 w-3.5 text-amber-600" />
                          Tukar dengan barang lain
                        </label>

                        {item.isExchange && (
                          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <div className="sm:col-span-2">
                              {item.exchangeBarang ? (
                                <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5">
                                  <span className="truncate font-medium text-slate-800">
                                    {item.exchangeBarang.nama} (Stok: {item.exchangeBarang.stok})
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDraftItems((prev) =>
                                        prev.map((d, i) =>
                                          i === idx ? { ...d, exchangeBarang: null } : d,
                                        ),
                                      );
                                      setExchangeSearchIdx(idx);
                                      setExchangeQuery('');
                                    }}
                                    className="ml-2 text-[11px] font-semibold text-rose-600"
                                  >
                                    Ganti
                                  </button>
                                </div>
                              ) : (
                                <div>
                                  <input
                                    type="text"
                                    value={exchangeSearchIdx === idx ? exchangeQuery : ''}
                                    onFocus={() => setExchangeSearchIdx(idx)}
                                    onChange={(e) => {
                                      setExchangeSearchIdx(idx);
                                      setExchangeQuery(e.target.value);
                                    }}
                                    placeholder="Cari barang pengganti..."
                                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                                  />
                                  {exchangeSearchIdx === idx && exchangeQuery.trim().length >= 1 && (
                                    <div className="mt-1 max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-md">
                                      {(searchExchangeQuery.data ?? []).map((ex) => (
                                        <button
                                          key={ex.id}
                                          type="button"
                                          onClick={() => {
                                            setDraftItems((prev) =>
                                              prev.map((d, i) =>
                                                i === idx ? { ...d, exchangeBarang: ex } : d,
                                              ),
                                            );
                                            setExchangeQuery('');
                                            setExchangeSearchIdx(null);
                                          }}
                                          className="flex w-full items-center justify-between border-b border-slate-100 px-2.5 py-1.5 text-left last:border-0 hover:bg-slate-50"
                                        >
                                          <span className="truncate">{ex.nama}</span>
                                          <span className="ml-2 shrink-0 text-[10px] text-slate-500">
                                            Stok: {ex.stok}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                            <div>
                              <input
                                type="number"
                                min={1}
                                value={item.exchangeQty}
                                onChange={(e) =>
                                  setDraftItems((prev) =>
                                    prev.map((d, i) =>
                                      i === idx
                                        ? {
                                            ...d,
                                            exchangeQty: Math.max(1, Number(e.target.value) || 1),
                                          }
                                        : d,
                                    ),
                                  )
                                }
                                placeholder="Qty Tukar"
                                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div>
                <label className="mb-1 block font-semibold text-slate-700">Catatan</label>
                <textarea
                  rows={2}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Catatan tambahan (opsional)..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-amber-400"
                />
              </div>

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
                  {createMutation.isPending ? 'Menyimpan...' : 'Simpan Retur'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detail Retur Konsumen */}
      {detailId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Detail Retur {detailQuery.data?.noRetur ?? ''}
                </h2>
                {detailQuery.data && (
                  <p className="text-xs text-slate-500">
                    {detailQuery.data.customerName} · {formatDate(detailQuery.data.tanggal)}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailId(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {detailQuery.isLoading ? (
              <div className="py-10 text-center text-xs text-slate-400">Memuat detail...</div>
            ) : detailQuery.data ? (
              <div className="mt-4 space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-3">
                  <div>
                    <div className="text-slate-400">Status</div>
                    <div className="mt-0.5 font-semibold text-slate-900">
                      {STATUS_BADGE[detailQuery.data.statusVerifikasi].label}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Alasan</div>
                    <div className="mt-0.5 font-semibold text-slate-900">
                      {ALASAN_LABEL[detailQuery.data.alasanRetur]}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Penanganan Barang</div>
                    <div className="mt-0.5 font-semibold text-slate-900">
                      {detailQuery.data.statusBarang
                        ? STATUS_BARANG_LABEL[detailQuery.data.statusBarang]
                        : '-'}
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Barang</th>
                        <th className="px-3 py-2 text-right">Qty</th>
                        <th className="px-3 py-2 text-right">Harga</th>
                        <th className="px-3 py-2 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailQuery.data.details.map((d) => (
                        <tr key={d.id}>
                          <td className="px-3 py-2">
                            <div className="font-medium text-slate-900">{d.barang.nama}</div>
                            <div className="text-[11px] text-slate-500">SKU: {d.barang.sku}</div>
                            {d.isExchange && d.exchangeBarang && (
                              <div className="mt-0.5 text-[11px] font-medium text-amber-700">
                                Tukar ke: {d.exchangeBarang.nama} ({d.exchangeQty} pcs)
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold">{d.qtyReturn}</td>
                          <td className="px-3 py-2 text-right">{formatRp(d.hargaSatuan)}</td>
                          <td className="px-3 py-2 text-right font-semibold">
                            {formatRp(d.subtotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {detailQuery.data.catatan && (
                  <div className="rounded-xl bg-slate-50 p-3 text-slate-600">
                    <strong>Catatan:</strong> {detailQuery.data.catatan}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Modal Approve Retur Konsumen */}
      {approveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <h2 className="text-base font-bold text-slate-900">
              Setujui Retur {approveTarget.noRetur}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Pilih penanganan stok barang yang diretur oleh {approveTarget.customerName}.
            </p>

            {actionError && (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {actionError}
              </div>
            )}

            <div className="mt-3 space-y-2 text-xs">
              {(['dijual_kembali', 'rusak', 'ditukar'] as ReturnStatusBarang[]).map((sb) => (
                <label
                  key={sb}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 ${
                    statusBarang === sb
                      ? 'border-emerald-500 bg-emerald-50/70'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="statusBarang"
                    checked={statusBarang === sb}
                    onChange={() => setStatusBarang(sb)}
                  />
                  <span className="font-medium text-slate-800">{STATUS_BARANG_LABEL[sb]}</span>
                </label>
              ))}
            </div>

            <textarea
              rows={2}
              value={approveCatatan}
              onChange={(e) => setApproveCatatan(e.target.value)}
              placeholder="Catatan verifikasi (opsional)..."
              className="mt-3 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-emerald-500"
            />

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={approveMutation.isPending}
                onClick={() =>
                  approveMutation.mutate({
                    id: approveTarget.id,
                    sb: statusBarang,
                    cat: approveCatatan.trim(),
                  })
                }
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {approveMutation.isPending ? 'Memproses...' : 'Setujui Retur'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Reject Retur Konsumen */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <h2 className="text-base font-bold text-slate-900">
              Tolak Retur {rejectTarget.noRetur}
            </h2>
            <textarea
              rows={3}
              value={rejectCatatan}
              onChange={(e) => setRejectCatatan(e.target.value)}
              placeholder="Alasan penolakan (opsional)..."
              className="mt-3 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-rose-400"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={rejectMutation.isPending}
                onClick={() =>
                  rejectMutation.mutate({
                    id: rejectTarget.id,
                    cat: rejectCatatan.trim(),
                  })
                }
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {rejectMutation.isPending ? 'Memproses...' : 'Tolak Retur'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
