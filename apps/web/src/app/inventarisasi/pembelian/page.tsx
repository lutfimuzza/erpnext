'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Plus,
  CheckCircle2,
  XCircle,
  Eye,
  Pencil,
  Printer,
  Save,
  Trash2,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { formatDate, formatRupiah, type PaginatedResponse } from '@erp/shared';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';
import { BarcodePrintModal, type BarcodeLabelItem } from '@/components/BarcodePrintModal';

interface PembelianRow {
  id: number;
  branchId: number | null;
  noFaktur: string;
  tanggal: string;
  total?: number;
  totalBeli?: number;
  totalJual: number;
  totalQty: number;
  statusVerifikasi: 'pending' | 'disetujui' | 'ditolak';
  catatan: string | null;
  metodePembayaran: number | null;
  metodePembayaranNama?: string | null;
  verifiedBy: string | null;
  verifiedAt: string | null;
  _count?: { details: number };
}

interface PembelianDetailRow {
  id: number;
  barangId: number;
  sku: string | null;
  skuSupplier: string | null;
  namaBarang: string | null;
  supplierNama?: string | null;
  hargaBeli?: number;
  hargaJual: number;
  qty: number;
  subtotal?: number;
  subtotalJual: number;
  jenisPembelian: string;
}

interface PembelianDetailFull extends PembelianRow {
  details: PembelianDetailRow[];
}

interface BarangCariOption {
  id: number;
  sku: string;
  msku: string;
  skuSupplier: string | null;
  jenisBarang?: 'single' | 'variasi' | 'master';
  nama: string;
  stok: number;
  hargaBeli: number;
  hargaJual: number;
  supplierId: number | null;
  varian: string | null;
}

interface BankOption {
  id: number;
  namaBank: string;
  jenis: string;
}

interface DraftItem {
  key: string;
  searchQuery: string;
  barangId: number | null;
  sku: string;
  msku: string;
  skuSupplier: string;
  nama: string;
  varian: string | null;
  qty: number;
  hargaBeli: number;
  hargaJual: number;
  jenisPembelian: 'restok' | 'barang_baru';
}

export default function PembelianPage() {
  const { user, activeBranchId } = useAuth();
  const queryClient = useQueryClient();
  const roleLower = user?.roleName?.toLowerCase() ?? '';
  const isAdminOrOwner = roleLower === 'admin' || roleLower === 'owner' || roleLower === 'superadmin';

  const [search, setSearch] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [status, setStatus] = useState<'all' | 'pending' | 'disetujui' | 'ditolak'>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const [detailId, setDetailId] = useState<number | null>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [editHeader, setEditHeader] = useState({ metodePembayaran: '', catatan: '' });
  const [editRows, setEditRows] = useState<
    Record<number, { skuSupplier: string; hargaBeli: string; hargaJual: string; qty: string }>
  >({});
  const [barcodeTarget, setBarcodeTarget] = useState<{ title: string; items: BarcodeLabelItem[] } | null>(
    null,
  );
  const [createOpen, setCreateOpen] = useState(false);

  // Create form state
  const [noFaktur, setNoFaktur] = useState('');
  const [tanggal, setTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [metodePembayaran, setMetodePembayaran] = useState('');
  const [catatan, setCatatan] = useState('');
  const [barangQuery, setBarangQuery] = useState('');
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);

  const resetFilters = () => {
    setSearch('');
    setSupplierFilter('');
    setStatus('all');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const { data: supplierList = [] } = useQuery({
    queryKey: ['master-data', 'supplier'],
    queryFn: () => apiFetch<{ id: number; nama: string }[]>('/master-data/supplier'),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['pembelian', activeBranchId, search, supplierFilter, status, startDate, endDate, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '25', status });
      if (activeBranchId) params.set('branchId', String(activeBranchId));
      if (search.trim()) params.set('search', search.trim());
      if (supplierFilter) params.set('supplierId', supplierFilter);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      return apiFetch<PaginatedResponse<PembelianRow>>(`/inventarisasi/pembelian?${params.toString()}`);
    },
  });

  const { data: detailData } = useQuery({
    queryKey: ['pembelian-detail', detailId],
    queryFn: () => apiFetch<PembelianDetailFull>(`/inventarisasi/pembelian/${detailId}`),
    enabled: Boolean(detailId),
  });

  const { data: editData } = useQuery({
    queryKey: ['pembelian-edit', editId],
    queryFn: () => apiFetch<PembelianDetailFull>(`/inventarisasi/pembelian/${editId}`),
    enabled: Boolean(editId),
  });

  const editTotals = editData
    ? editData.details.reduce(
        (acc, d) => {
          const rowState = editRows[d.id] ?? {
            skuSupplier: d.skuSupplier ?? '',
            hargaBeli: String(d.hargaBeli ?? 0),
            hargaJual: String(d.hargaJual ?? 0),
            qty: String(d.qty),
          };
          const qty = Number(rowState.qty) || 0;
          const beli = Number(rowState.hargaBeli) || 0;
          const jual = Number(rowState.hargaJual) || 0;
          acc.qty += qty;
          acc.beli += beli * qty;
          acc.jual += jual * qty;
          return acc;
        },
        { qty: 0, beli: 0, jual: 0 },
      )
    : { qty: 0, beli: 0, jual: 0 };

  const openEditModal = async (id: number) => {
    setEditId(id);
    const full = await apiFetch<PembelianDetailFull>(`/inventarisasi/pembelian/${id}`);
    setEditHeader({
      metodePembayaran: full.metodePembayaran ? String(full.metodePembayaran) : '',
      catatan: full.catatan ?? '',
    });
    const map: Record<number, { skuSupplier: string; hargaBeli: string; hargaJual: string; qty: string }> = {};
    for (const d of full.details) {
      map[d.id] = {
        skuSupplier: d.skuSupplier ?? '',
        hargaBeli: String(d.hargaBeli ?? 0),
        hargaJual: String(d.hargaJual ?? 0),
        qty: String(d.qty),
      };
    }
    setEditRows(map);
  };

  const { data: banks = [] } = useQuery({
    queryKey: ['banks', activeBranchId],
    queryFn: () =>
      apiFetch<BankOption[]>(`/banks${activeBranchId ? `?branchId=${activeBranchId}` : ''}`),
    enabled: createOpen || Boolean(editId),
  });

  const { data: cariBarangList = [] } = useQuery({
    queryKey: ['pembelian-cari-barang', activeBranchId, barangQuery],
    queryFn: () =>
      apiFetch<BarangCariOption[]>(
        `/inventarisasi/pembelian/cari-barang?branchId=${activeBranchId ?? 1}&q=${encodeURIComponent(
          barangQuery,
        )}`,
      ),
    enabled: createOpen && barangQuery.trim().length >= 1,
  });

  const openCreateModal = async () => {
    const res = await apiFetch<{ noFaktur: string }>(
      `/inventarisasi/pembelian/next-faktur?branchId=${activeBranchId ?? 1}`,
    );
    setNoFaktur(res.noFaktur);
    setTanggal(new Date().toISOString().slice(0, 10));
    setMetodePembayaran('');
    setCatatan('');
    setBarangQuery('');
    setDraftItems([]);
    setCreateOpen(true);
  };

  const addDraftBarang = (b: BarangCariOption) => {
    setDraftItems((prev) => {
      const existing = prev.find((i) => i.barangId === b.id);
      if (existing) {
        return prev.map((i) => (i.barangId === b.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [
        ...prev,
        {
          key: `${Date.now()}-${b.id}`,
          searchQuery: b.nama,
          barangId: b.id,
          sku: b.sku,
          msku: b.msku,
          skuSupplier: b.skuSupplier ?? '',
          nama: b.nama,
          varian: b.varian,
          qty: 1,
          hargaBeli: b.hargaBeli,
          hargaJual: b.hargaJual,
          jenisPembelian: 'restok',
        },
      ];
    });
  };

  const validDraftItems = draftItems.filter((d): d is DraftItem & { barangId: number } => Boolean(d.barangId));

  const createPembelian = useMutation({
    mutationFn: () =>
      apiFetch('/inventarisasi/pembelian', {
        method: 'POST',
        body: JSON.stringify({
          branchId: activeBranchId ?? 1,
          noFaktur,
          tanggal,
          catatan: catatan || undefined,
          metodePembayaran: metodePembayaran ? Number(metodePembayaran) : null,
          items: validDraftItems.map((d) => ({
            barangId: d.barangId,
            qty: d.qty,
            hargaBeli: d.hargaBeli,
            hargaJual: d.hargaJual,
            jenisPembelian: d.jenisPembelian,
            skuSupplier: d.skuSupplier.trim() || null,
          })),
        }),
      }),
    onSuccess: () => {
      setCreateOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['pembelian'] });
      void queryClient.invalidateQueries({ queryKey: ['barang'] });
    },
  });

  const verifikasiMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/inventarisasi/pembelian/${id}/verifikasi`, { method: 'POST' }),
    onSuccess: () => {
      setDetailId(null);
      void queryClient.invalidateQueries({ queryKey: ['pembelian'] });
      void queryClient.invalidateQueries({ queryKey: ['barang'] });
    },
  });

  const bulkVerifikasiMutation = useMutation({
    mutationFn: () =>
      apiFetch('/inventarisasi/pembelian/verifikasi-bulk', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedIds }),
      }),
    onSuccess: () => {
      setSelectedIds([]);
      void queryClient.invalidateQueries({ queryKey: ['pembelian'] });
      void queryClient.invalidateQueries({ queryKey: ['barang'] });
    },
  });

  const tolakMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/inventarisasi/pembelian/${id}/tolak`, { method: 'POST' }),
    onSuccess: () => {
      setDetailId(null);
      void queryClient.invalidateQueries({ queryKey: ['pembelian'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/inventarisasi/pembelian/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pembelian'] });
      void queryClient.invalidateQueries({ queryKey: ['barang'] });
    },
  });

  const updateDetailMutation = useMutation({
    mutationFn: ({
      detailRowId,
      skuSupplier,
      qty,
      hargaBeli,
      hargaJual,
    }: {
      detailRowId: number;
      skuSupplier?: string;
      qty?: number;
      hargaBeli?: number;
      hargaJual?: number;
    }) =>
      apiFetch(`/inventarisasi/pembelian/detail/${detailRowId}`, {
        method: 'POST',
        body: JSON.stringify({ skuSupplier, qty, hargaBeli, hargaJual }),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['pembelian-detail', detailId] }),
        queryClient.invalidateQueries({ queryKey: ['pembelian-edit', editId] }),
        queryClient.invalidateQueries({ queryKey: ['pembelian'] }),
        queryClient.invalidateQueries({ queryKey: ['barang'] }),
      ]);
      if (editId) {
        const refreshed = await apiFetch<PembelianDetailFull>(`/inventarisasi/pembelian/${editId}`);
        const map: Record<number, { skuSupplier: string; hargaBeli: string; hargaJual: string; qty: string }> = {};
        for (const d of refreshed.details) {
          map[d.id] = {
            skuSupplier: d.skuSupplier ?? '',
            hargaBeli: String(d.hargaBeli ?? 0),
            hargaJual: String(d.hargaJual ?? 0),
            qty: String(d.qty),
          };
        }
        setEditRows(map);
      }
    },
  });

  const updateHeaderMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/inventarisasi/pembelian/${editId}/header`, {
        method: 'POST',
        body: JSON.stringify({
          metodePembayaran: editHeader.metodePembayaran ? Number(editHeader.metodePembayaran) : null,
          catatan: editHeader.catatan,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pembelian-edit', editId] });
      void queryClient.invalidateQueries({ queryKey: ['pembelian'] });
    },
  });

  const bulkUpdateDetailsMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/inventarisasi/pembelian/${editId}/bulk-detail`, {
        method: 'POST',
        body: JSON.stringify({
          items: Object.entries(editRows).map(([idStr, r]) => ({
            id: Number(idStr),
            skuSupplier: r.skuSupplier,
            qty: Math.max(1, Number(r.qty) || 1),
            ...(isAdminOrOwner ? { hargaBeli: Number(r.hargaBeli) || 0 } : {}),
            hargaJual: Number(r.hargaJual) || 0,
          })),
        }),
      }),
    onSuccess: () => {
      setEditId(null);
      void queryClient.invalidateQueries({ queryKey: ['pembelian'] });
      void queryClient.invalidateQueries({ queryKey: ['barang'] });
    },
  });

  const deleteDetailMutation = useMutation({
    mutationFn: (detailRowId: number) =>
      apiFetch(`/inventarisasi/pembelian/detail/${detailRowId}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['pembelian-detail', detailId] }),
        queryClient.invalidateQueries({ queryKey: ['pembelian-edit', editId] }),
        queryClient.invalidateQueries({ queryKey: ['pembelian'] }),
        queryClient.invalidateQueries({ queryKey: ['barang'] }),
      ]);
      if (editId) {
        const refreshed = await apiFetch<PembelianDetailFull>(`/inventarisasi/pembelian/${editId}`);
        const map: Record<number, { skuSupplier: string; hargaBeli: string; hargaJual: string; qty: string }> = {};
        for (const d of refreshed.details) {
          map[d.id] = {
            skuSupplier: d.skuSupplier ?? '',
            hargaBeli: String(d.hargaBeli ?? 0),
            hargaJual: String(d.hargaJual ?? 0),
            qty: String(d.qty),
          };
        }
        setEditRows(map);
      }
    },
  });

  const grandTotal = draftItems.reduce((acc, i) => acc + i.hargaBeli * i.qty, 0);

  const statusBadge = (s: PembelianRow['statusVerifikasi']) => {
    if (s === 'disetujui') {
      return (
        <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/70">
          Disetujui
        </span>
      );
    }
    if (s === 'ditolak') {
      return (
        <span className="rounded-lg bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200/70">
          Ditolak
        </span>
      );
    }
    return (
      <span className="rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200/70">
        Pending
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Filter Card */}
      <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md sm:flex-1">
            <Search className="absolute top-2.5 left-3.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari no. faktur atau catatan..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-10 text-sm focus:border-slate-900 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 md:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filter
            </button>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => bulkVerifikasiMutation.mutate()}
                disabled={bulkVerifikasiMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Verifikasi ({selectedIds.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => void openCreateModal()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-slate-800 sm:flex-none"
            >
              <Plus className="h-4 w-4 text-amber-300" />
              Tambah Pembelian
            </button>
          </div>
        </div>

        <div
          className={`${mobileFiltersOpen ? 'grid' : 'hidden'} grid-cols-1 gap-2 sm:grid-cols-2 md:grid md:grid-cols-4`}
        >
          <select
            value={supplierFilter}
            onChange={(e) => {
              setSupplierFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-700"
          >
            <option value="">Semua Supplier</option>
            {supplierList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nama}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as typeof status);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-700"
          >
            <option value="all">Status: Semua</option>
            <option value="pending">Status: Pending</option>
            <option value="disetujui">Status: Disetujui</option>
            <option value="ditolak">Status: Ditolak</option>
          </select>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-700"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-700"
          />
        </div>
      </div>

      {/* Mobile Cards (< md) */}
      <div className="space-y-2.5 md:hidden">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))
        ) : !data?.data.length ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Belum ada data pembelian.
          </div>
        ) : (
          data.data.map((row) => (
            <div key={row.id} className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-xs font-bold text-slate-900">{row.noFaktur}</div>
                  <div className="text-[11px] text-slate-500">
                    {formatDate(row.tanggal)} · {row._count?.details ?? 0} item ({row.totalQty} qty)
                  </div>
                </div>
                {statusBadge(row.statusVerifikasi)}
              </div>
              {row.catatan && (
                <p className="mt-1.5 line-clamp-2 text-xs text-slate-600">{row.catatan}</p>
              )}
              <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2.5">
                <div className="text-xs">
                  {isAdminOrOwner && (
                    <div className="font-bold text-slate-900">
                      Beli: {formatRupiah(row.totalBeli ?? row.total ?? 0)}
                    </div>
                  )}
                  <div className="font-semibold text-emerald-700">
                    Jual: {formatRupiah(row.totalJual)}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setDetailId(row.id)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => void openEditModal(row.id)}
                    className="rounded-lg border border-slate-200 p-1.5 text-amber-700"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  {row.statusVerifikasi === 'pending' && (
                    <>
                      <button
                        onClick={() => verifikasiMutation.mutate(row.id)}
                        className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => tolakMutation.mutate(row.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  {(row.statusVerifikasi !== 'disetujui' || isAdminOrOwner) && (
                    <button
                      onClick={() => {
                        const msg =
                          row.statusVerifikasi === 'disetujui'
                            ? `Hapus faktur ${row.noFaktur}? Stok barang dari pembelian ini akan dikembalikan ke semula.`
                            : `Hapus faktur ${row.noFaktur}?`;
                        if (confirm(msg)) deleteMutation.mutate(row.id);
                      }}
                      title="Hapus Pembelian"
                      className="rounded-lg border border-rose-200 p-1.5 text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="w-10 px-4 py-3.5" />
                <th className="px-4 py-3.5">No. Faktur</th>
                <th className="px-4 py-3.5">Tanggal</th>
                <th className="px-4 py-3.5 text-center">Item / Qty</th>
                {isAdminOrOwner && <th className="px-4 py-3.5 text-right">Total Beli</th>}
                <th className="px-4 py-3.5 text-right">Total Jual</th>
                <th className="px-4 py-3.5">Catatan</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Verifikator</th>
                <th className="px-4 py-3.5 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={isAdminOrOwner ? 10 : 9} className="px-4 py-3.5">
                      <div className="h-5 w-full animate-pulse rounded-lg bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : !data?.data.length ? (
                <tr>
                  <td colSpan={isAdminOrOwner ? 10 : 9} className="px-4 py-12 text-center text-sm text-slate-500">
                    Belum ada data pembelian.
                  </td>
                </tr>
              ) : (
                data.data.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/80">
                    <td className="px-4 py-3">
                      {row.statusVerifikasi === 'pending' && (
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(row.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, row.id] : prev.filter((x) => x !== row.id),
                            )
                          }
                        />
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {row.noFaktur}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{formatDate(row.tanggal)}</td>
                    <td className="px-4 py-3 text-center text-xs font-medium text-slate-700">
                      {row._count?.details ?? 0} <span className="text-slate-400">({row.totalQty})</span>
                    </td>
                    {isAdminOrOwner && (
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {formatRupiah(row.totalBeli ?? row.total ?? 0)}
                      </td>
                    )}
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                      {formatRupiah(row.totalJual)}
                    </td>
                    <td className="max-w-[180px] truncate px-4 py-3 text-xs text-slate-600" title={row.catatan ?? ''}>
                      {row.catatan || '-'}
                    </td>
                    <td className="px-4 py-3">{statusBadge(row.statusVerifikasi)}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{row.verifiedBy ?? '-'}</td>
                    <td className="px-4 py-3 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setDetailId(row.id)}
                          title="Detail"
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => void openEditModal(row.id)}
                          title="Edit Pembelian"
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-amber-700 hover:bg-amber-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {row.statusVerifikasi === 'pending' && (
                          <>
                            <button
                              onClick={() => verifikasiMutation.mutate(row.id)}
                              title="Verifikasi (Tambah Stok)"
                              className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => tolakMutation.mutate(row.id)}
                              title="Tolak"
                              className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        {(row.statusVerifikasi !== 'disetujui' || isAdminOrOwner) && (
                          <button
                            onClick={() => {
                              const msg =
                                row.statusVerifikasi === 'disetujui'
                                  ? `Hapus faktur ${row.noFaktur}? Stok barang dari pembelian ini akan dikembalikan ke semula.`
                                  : `Hapus faktur ${row.noFaktur}?`;
                              if (confirm(msg)) deleteMutation.mutate(row.id);
                            }}
                            title="Hapus"
                            className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {data && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3 text-xs text-slate-600">
            <span>
              Total <strong className="text-slate-900">{data.meta.total}</strong> faktur · Halaman{' '}
              <strong className="text-slate-900">{data.meta.page}</strong> dari {data.meta.totalPages}
            </span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium disabled:opacity-40"
              >
                Sebelumnya
              </button>
              <button
                disabled={page >= data.meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium disabled:opacity-40"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL TAMBAH PEMBELIAN */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 p-4 pt-6 backdrop-blur-xs sm:pt-10"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="flex h-[88vh] max-h-[820px] w-full max-w-4xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Buat Faktur Pembelian</h3>
                <p className="text-xs text-slate-500">
                  Faktur disimpan berstatus pending; stok bertambah setelah diverifikasi.
                </p>
              </div>
              <button onClick={() => setCreateOpen(false)} className="rounded-lg p-1.5 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (validDraftItems.length > 0) createPembelian.mutate();
              }}
              className="flex-1 space-y-4 overflow-y-auto p-6"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">No. Faktur</label>
                  <input
                    required
                    value={noFaktur}
                    onChange={(e) => setNoFaktur(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Metode Pembayaran
                  </label>
                  <select
                    value={metodePembayaran}
                    onChange={(e) => setMetodePembayaran(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="">- Tunai / Belum Dipilih -</option>
                    {banks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.namaBank} ({b.jenis})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Catatan</label>
                  <input
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder="Catatan pembelian (opsional)..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Cari & Tambah Barang */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Cari &amp; Tambah Barang (Nama / SKU / MSKU / SKU Supplier)
                </label>
                <div className="relative">
                  <input
                    value={barangQuery}
                    onChange={(e) => setBarangQuery(e.target.value)}
                    placeholder="Ketik nama barang, SKU, atau SKU supplier..."
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-9 pl-3.5 text-sm"
                  />
                  {barangQuery && (
                    <button
                      type="button"
                      onClick={() => setBarangQuery('')}
                      className="absolute top-2.5 right-2.5 rounded p-0.5 text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                  {barangQuery.trim().length >= 1 && cariBarangList.length > 0 && (
                    <div className="absolute right-0 left-0 z-30 mt-1.5 max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                      {cariBarangList.map((b) => (
                        <button
                          type="button"
                          key={b.id}
                          onClick={() => addDraftBarang(b)}
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-50"
                        >
                          <div>
                            <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                              <span>{b.nama}</span>
                              {b.jenisBarang && (
                                <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-sky-700">
                                  {b.jenisBarang}
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500">
                              {b.sku}
                              {b.skuSupplier ? ` · Sup: ${b.skuSupplier}` : ''}
                              {b.varian ? ` · ${b.varian}` : ''} · Stok: {b.stok}
                            </div>
                          </div>
                          <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                            + Pilih
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Draft Items (Clean Cards with Complete Fields) */}
              <div className="space-y-2.5">
                {draftItems.map((item) => (
                  <div
                    key={item.key}
                    className={`grid items-end gap-2.5 rounded-xl border border-slate-200 bg-white p-3 ${
                      isAdminOrOwner
                        ? 'sm:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1.1fr)_68px_minmax(0,1.2fr)_minmax(0,1.2fr)_36px]'
                        : 'sm:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1.1fr)_68px_minmax(0,1.4fr)_36px]'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-900">{item.nama}</div>
                      <div className="font-mono text-[11px] text-slate-400">
                        {item.sku}
                        {item.varian ? ` · ${item.varian}` : ''}
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold text-slate-400">
                        SKU Supplier
                      </label>
                      <input
                        type="text"
                        value={item.skuSupplier}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setDraftItems((prev) =>
                            prev.map((d) =>
                              d.key === item.key || (item.msku && d.msku === item.msku)
                                ? { ...d, skuSupplier: nextVal }
                                : d,
                            ),
                          );
                        }}
                        placeholder="SKU supplier..."
                        className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs outline-none focus:border-amber-400"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold text-slate-400">Jenis</label>
                      <select
                        value={item.jenisPembelian}
                        onChange={(e) =>
                          setDraftItems((prev) =>
                            prev.map((d) =>
                              d.key === item.key
                                ? { ...d, jenisPembelian: e.target.value as 'restok' | 'barang_baru' }
                                : d,
                            ),
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                      >
                        <option value="restok">Restok</option>
                        <option value="barang_baru">Barang Baru</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold text-slate-400">Qty</label>
                      <input
                        type="number"
                        min={1}
                        value={item.qty}
                        onChange={(e) =>
                          setDraftItems((prev) =>
                            prev.map((d) =>
                              d.key === item.key
                                ? { ...d, qty: Math.max(1, Number(e.target.value) || 1) }
                                : d,
                            ),
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                      />
                    </div>
                    {isAdminOrOwner && (
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold text-slate-400">Harga Beli</label>
                        <input
                          type="number"
                          min={0}
                          value={item.hargaBeli}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((d) =>
                                d.key === item.key ? { ...d, hargaBeli: Number(e.target.value) || 0 } : d,
                              ),
                            )
                          }
                          className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                        />
                      </div>
                    )}
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold text-slate-400">Harga Jual</label>
                      <input
                        type="number"
                        min={0}
                        value={item.hargaJual}
                        onChange={(e) =>
                          setDraftItems((prev) =>
                            prev.map((d) =>
                              d.key === item.key ? { ...d, hargaJual: Number(e.target.value) || 0 } : d,
                            ),
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 sm:justify-end">
                      <span className="text-xs font-bold text-slate-900 sm:hidden">
                        {formatRupiah((isAdminOrOwner ? item.hargaBeli : item.hargaJual) * item.qty)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftItems((prev) => prev.filter((d) => d.key !== item.key))
                        }
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                <div className="space-y-0.5 text-xs">
                  <div className="font-semibold text-slate-600">
                    Total Qty: <strong className="text-slate-900">{validDraftItems.reduce((a, b) => a + b.qty, 0)}</strong>
                    {' · '}
                    Total Jual:{' '}
                    <strong className="text-emerald-700">
                      {formatRupiah(validDraftItems.reduce((a, b) => a + b.hargaJual * b.qty, 0))}
                    </strong>
                  </div>
                  {isAdminOrOwner && (
                    <div className="text-sm font-bold text-slate-900">
                      Total Beli: {formatRupiah(grandTotal)}
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={validDraftItems.length === 0 || createPembelian.isPending}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-5 py-2 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    <Save className="h-3.5 w-3.5 text-amber-300" />
                    {createPembelian.isPending ? 'Menyimpan...' : 'Simpan Faktur (Pending)'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DETAIL PEMBELIAN */}
      {detailId && detailData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onClick={() => setDetailId(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-5xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Detail Pembelian: <span className="font-mono">{detailData.noFaktur}</span> (
                  {formatDate(detailData.tanggal)})
                </h3>
                <p className="text-xs text-slate-500">
                  {detailData.metodePembayaranNama ? `Pembayaran: ${detailData.metodePembayaranNama}` : 'Metode Pembayaran: -'}
                  {detailData.catatan ? ` · Catatan: ${detailData.catatan}` : ''}
                </p>
              </div>
              <button onClick={() => setDetailId(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-5">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">SKU</th>
                    <th className="px-3 py-2.5">SKU Supplier</th>
                    <th className="px-3 py-2.5">Nama</th>
                    <th className="px-3 py-2.5">Supplier</th>
                    <th className="px-3 py-2.5">Jenis</th>
                    {isAdminOrOwner && <th className="px-3 py-2.5 text-right">Harga Beli</th>}
                    <th className="px-3 py-2.5 text-right">Harga Jual</th>
                    <th className="px-3 py-2.5 text-right">Qty</th>
                    <th className="px-3 py-2.5 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detailData.details.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-mono text-slate-700">{d.sku ?? '-'}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-500">{d.skuSupplier ?? '-'}</td>
                      <td className="px-3 py-2.5 font-medium text-slate-900">{d.namaBarang ?? '-'}</td>
                      <td className="px-3 py-2.5 text-slate-600">{d.supplierNama ?? '-'}</td>
                      <td className="px-3 py-2.5">
                        <span className="rounded bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                          {d.jenisPembelian}
                        </span>
                      </td>
                      {isAdminOrOwner && (
                        <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                          {formatRupiah(d.hargaBeli ?? 0)}
                        </td>
                      )}
                      <td className="px-3 py-2.5 text-right font-mono text-slate-800">
                        {formatRupiah(d.hargaJual)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900">
                        {d.qty}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900">
                        {formatRupiah(isAdminOrOwner ? (d.subtotal ?? 0) : d.subtotalJual)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-slate-200 bg-slate-50/70 text-xs font-bold text-slate-900">
                  {isAdminOrOwner && (
                    <tr>
                      <td colSpan={8} className="px-3 py-2 text-right uppercase text-slate-600">
                        Total Harga Beli
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {formatRupiah(detailData.totalBeli ?? detailData.total ?? 0)}
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td colSpan={isAdminOrOwner ? 8 : 7} className="px-3 py-2 text-right uppercase text-slate-600">
                      Total Harga Jual
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-emerald-700">
                      {formatRupiah(detailData.totalJual)}
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={isAdminOrOwner ? 8 : 7} className="px-3 py-2 text-right uppercase text-slate-600">
                      Total Qty
                    </td>
                    <td className="px-3 py-2 text-right font-mono">{detailData.totalQty}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() =>
                  setBarcodeTarget({
                    title: detailData.noFaktur,
                    items: detailData.details
                      .filter((d) => d.sku)
                      .map((d) => ({
                        sku: d.sku!,
                        nama: d.namaBarang ?? d.sku!,
                        hargaJual: d.hargaJual,
                        qty: d.qty,
                      })),
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak Barcode
              </button>

              <div className="flex items-center gap-2">
                {detailData.statusVerifikasi === 'pending' && (
                  <>
                    <button
                      onClick={() => tolakMutation.mutate(detailData.id)}
                      className="rounded-xl border border-rose-200 px-4 py-2 text-xs font-semibold text-rose-600"
                    >
                      Tolak
                    </button>
                    <button
                      onClick={() => verifikasiMutation.mutate(detailData.id)}
                      className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
                    >
                      Verifikasi &amp; Tambah Stok
                    </button>
                  </>
                )}
                <button
                  onClick={() => setDetailId(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDIT PEMBELIAN */}
      {editId && editData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onClick={() => setEditId(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-6xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-amber-300/60 bg-amber-400 px-6 py-3.5 text-slate-950 rounded-t-2xl">
              <h3 className="text-base font-bold">
                Edit Pembelian: <span className="font-mono">{editData.noFaktur}</span> (
                {formatDate(editData.tanggal)})
              </h3>
              <button onClick={() => setEditId(null)} className="rounded-lg p-1 hover:bg-black/10">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                    <tr>
                      <th className="px-2.5 py-2.5">SKU</th>
                      <th className="px-2.5 py-2.5">Nama</th>
                      <th className="px-2.5 py-2.5">Supplier</th>
                      <th className="px-2.5 py-2.5">SKU Supplier</th>
                      <th className="px-2.5 py-2.5">Jenis</th>
                      {isAdminOrOwner && <th className="px-2.5 py-2.5 text-right">Harga Beli</th>}
                      <th className="px-2.5 py-2.5 text-right">Harga Jual</th>
                      <th className="px-2.5 py-2.5 text-right">Qty</th>
                      <th className="px-2.5 py-2.5 text-right">Subtotal</th>
                      <th className="px-2.5 py-2.5 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {editData.details.map((d) => {
                      const rowState = editRows[d.id] ?? {
                        skuSupplier: d.skuSupplier ?? '',
                        hargaBeli: String(d.hargaBeli ?? 0),
                        hargaJual: String(d.hargaJual ?? 0),
                        qty: String(d.qty),
                      };
                      const rowSubtotal =
                        (Number(rowState.hargaBeli) || 0) * (Number(rowState.qty) || 0);
                      return (
                        <tr key={d.id}>
                          <td className="px-2.5 py-2 font-mono text-slate-700">{d.sku ?? '-'}</td>
                          <td className="px-2.5 py-2 font-medium text-slate-900">{d.namaBarang ?? '-'}</td>
                          <td className="px-2.5 py-2 text-slate-600">{d.supplierNama ?? '-'}</td>
                          <td className="px-2.5 py-2">
                            <input
                              value={rowState.skuSupplier}
                              onChange={(e) =>
                                setEditRows((prev) => ({
                                  ...prev,
                                  [d.id]: { ...rowState, skuSupplier: e.target.value },
                                }))
                              }
                              className="w-24 rounded-lg border border-slate-200 px-2 py-1 font-mono text-xs"
                            />
                          </td>
                          <td className="px-2.5 py-2">
                            <span className="rounded bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                              {d.jenisPembelian}
                            </span>
                          </td>
                          {isAdminOrOwner && (
                            <td className="px-2.5 py-2 text-right">
                              <input
                                type="number"
                                min={0}
                                value={rowState.hargaBeli}
                                onChange={(e) =>
                                  setEditRows((prev) => ({
                                    ...prev,
                                    [d.id]: { ...rowState, hargaBeli: e.target.value },
                                  }))
                                }
                                className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-right font-mono text-xs"
                              />
                            </td>
                          )}
                          <td className="px-2.5 py-2 text-right">
                            <input
                              type="number"
                              min={0}
                              value={rowState.hargaJual}
                              onChange={(e) =>
                                setEditRows((prev) => ({
                                  ...prev,
                                  [d.id]: { ...rowState, hargaJual: e.target.value },
                                }))
                              }
                              className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-right font-mono text-xs"
                            />
                          </td>
                          <td className="px-2.5 py-2 text-right">
                            <input
                              type="number"
                              min={1}
                              value={rowState.qty}
                              onChange={(e) =>
                                setEditRows((prev) => ({
                                  ...prev,
                                  [d.id]: { ...rowState, qty: e.target.value },
                                }))
                              }
                              className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-right font-mono text-xs"
                            />
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono font-bold text-slate-900">
                            {formatRupiah(rowSubtotal)}
                          </td>
                          <td className="px-2.5 py-2 text-center">
                            <div className="inline-flex gap-1">
                              <button
                                type="button"
                                title="Simpan baris"
                                onClick={() =>
                                  updateDetailMutation.mutate({
                                    detailRowId: d.id,
                                    skuSupplier: rowState.skuSupplier,
                                    qty: Math.max(1, Number(rowState.qty) || 1),
                                    ...(isAdminOrOwner ? { hargaBeli: Number(rowState.hargaBeli) || 0 } : {}),
                                    hargaJual: Number(rowState.hargaJual) || 0,
                                  })
                                }
                                className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
                              >
                                <Save className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Hapus baris"
                                onClick={() => {
                                  if (confirm(`Hapus ${d.namaBarang} dari faktur?`)) {
                                    deleteDetailMutation.mutate(d.id);
                                  }
                                }}
                                className="rounded-lg bg-rose-600 p-1.5 text-white hover:bg-rose-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Header Info: Metode Pembayaran & Catatan */}
              <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Metode Pembayaran
                  </label>
                  <select
                    value={editHeader.metodePembayaran}
                    onChange={(e) => setEditHeader((h) => ({ ...h, metodePembayaran: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">- Tunai / Belum Dipilih -</option>
                    {banks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.namaBank} ({b.jenis})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Catatan</label>
                  <input
                    value={editHeader.catatan}
                    onChange={(e) => setEditHeader((h) => ({ ...h, catatan: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="button"
                    onClick={() => updateHeaderMutation.mutate()}
                    disabled={updateHeaderMutation.isPending}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {updateHeaderMutation.isPending
                      ? 'Menyimpan...'
                      : 'Simpan Metode Pembayaran & Catatan'}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-6 py-4">
              <div className="space-y-0.5 text-xs">
                <div className="font-semibold text-slate-600">
                  Total Qty: <strong className="text-slate-900">{editTotals.qty}</strong>
                  {' · '}
                  Total Jual:{' '}
                  <strong className="text-emerald-700">{formatRupiah(editTotals.jual)}</strong>
                </div>
                {isAdminOrOwner && (
                  <div className="text-sm font-bold text-slate-900">
                    Total Beli: {formatRupiah(editTotals.beli)}
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => bulkUpdateDetailsMutation.mutate()}
                  disabled={bulkUpdateDetailsMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {bulkUpdateDetailsMutation.isPending ? 'Menyimpan...' : 'Update Semua Item'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditId(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CETAK BARCODE */}
      {barcodeTarget && (
        <BarcodePrintModal
          title={barcodeTarget.title}
          items={barcodeTarget.items}
          onClose={() => setBarcodeTarget(null)}
        />
      )}
    </div>
  );
}
