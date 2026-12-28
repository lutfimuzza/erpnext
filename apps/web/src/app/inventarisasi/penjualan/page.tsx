'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Plus,
  CheckCircle2,
  RotateCcw,
  Eye,
  Trash2,
  ShoppingCart,
  Undo2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { formatDate, formatRupiah, type PaginatedResponse } from '@erp/shared';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';

interface KeranjangRow {
  id: number;
  tanggal: string;
  sumber: string;
  orderId: string | null;
  sku: string;
  namaBarang: string;
  hargaJual: number;
  qty: number;
  diskon: number;
  subtotal: number;
}

interface RiwayatRow {
  id: number;
  tanggal: string;
  sumber: string;
  orderId: string | null;
  total: number;
  verifikasi: number;
  verifiedBy: string | null;
  verifiedAt: string | null;
  _count?: { details: number };
}

interface DetailPenjualanRow {
  id: number;
  sku: string;
  namaBarang: string;
  hargaJual: number;
  qty: number;
  diskon: number;
  subtotal: number;
}

interface RiwayatDetailFull extends RiwayatRow {
  details: DetailPenjualanRow[];
}

interface BarangCariOption {
  id: number;
  sku: string;
  nama: string;
  stok: number;
  hargaJual: number;
  varian: string | null;
}

export default function PenjualanPage() {
  const { user, activeBranchId } = useAuth();
  const queryClient = useQueryClient();
  const roleLower = user?.roleName?.toLowerCase() ?? '';
  const isAdminOrOwner = roleLower === 'admin' || roleLower === 'owner' || roleLower === 'superadmin';

  // Keranjang Input State
  const [skuInput, setSkuInput] = useState('');
  const [sumberInput, setSumberInput] = useState('Manual');
  const [orderIdInput, setOrderIdInput] = useState('');
  const [tanggalInput, setTanggalInput] = useState(() => new Date().toISOString().slice(0, 10));
  const [qtyInput, setQtyInput] = useState('1');
  const [diskonInput, setDiskonInput] = useState('0');
  const [keranjangError, setKeranjangError] = useState<string | null>(null);

  // Riwayat Filter State
  const [search, setSearch] = useState('');
  const [sumberFilter, setSumberFilter] = useState('');
  const [verifikasiFilter, setVerifikasiFilter] = useState<'all' | '0' | '1'>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [detailId, setDetailId] = useState<number | null>(null);

  const branchId = activeBranchId ?? 1;

  const { data: nextOrderData, refetch: refetchNextOrder } = useQuery({
    queryKey: ['penjualan-next-order-id', branchId, sumberInput],
    queryFn: () =>
      apiFetch<{ orderId: string }>(
        `/inventarisasi/penjualan/next-order-id?branchId=${branchId}&sumber=${encodeURIComponent(
          sumberInput,
        )}`,
      ),
  });

  useEffect(() => {
    if (nextOrderData?.orderId) {
      setOrderIdInput(nextOrderData.orderId);
    }
  }, [nextOrderData?.orderId]);

  const { data: keranjang = [] } = useQuery({
    queryKey: ['penjualan-keranjang', branchId],
    queryFn: () => apiFetch<KeranjangRow[]>(`/inventarisasi/penjualan/keranjang?branchId=${branchId}`),
  });

  const { data: cariBarangList = [] } = useQuery({
    queryKey: ['penjualan-cari-barang', branchId, skuInput],
    queryFn: () =>
      apiFetch<BarangCariOption[]>(
        `/inventarisasi/pembelian/cari-barang?branchId=${branchId}&q=${encodeURIComponent(skuInput)}`,
      ),
    enabled: skuInput.trim().length >= 2,
  });

  const { data: sumberOptions = [] } = useQuery({
    queryKey: ['penjualan-sumber-options', branchId],
    queryFn: () => apiFetch<string[]>(`/inventarisasi/penjualan/sumber-options?branchId=${branchId}`),
  });

  const { data: riwayatData, isLoading } = useQuery({
    queryKey: ['penjualan-riwayat', branchId, search, sumberFilter, verifikasiFilter, startDate, endDate, page],
    queryFn: () => {
      const params = new URLSearchParams({
        branchId: String(branchId),
        page: String(page),
        limit: '25',
        verifikasi: verifikasiFilter,
      });
      if (search.trim()) params.set('search', search.trim());
      if (sumberFilter) params.set('sumber', sumberFilter);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      return apiFetch<PaginatedResponse<RiwayatRow>>(`/inventarisasi/penjualan?${params.toString()}`);
    },
  });

  const { data: detailData } = useQuery({
    queryKey: ['penjualan-detail', detailId],
    queryFn: () => apiFetch<RiwayatDetailFull>(`/inventarisasi/penjualan/${detailId}`),
    enabled: Boolean(detailId),
  });

  const addKeranjang = useMutation({
    mutationFn: (overrideSku?: string) => {
      setKeranjangError(null);
      return apiFetch('/inventarisasi/penjualan/keranjang', {
        method: 'POST',
        body: JSON.stringify({
          branchId,
          sku: overrideSku ?? skuInput,
          tanggal: tanggalInput,
          sumber: sumberInput,
          orderId: orderIdInput || undefined,
          qty: Number(qtyInput) || 1,
          diskon: Number(diskonInput) || 0,
        }),
      });
    },
    onSuccess: () => {
      setSkuInput('');
      setQtyInput('1');
      setDiskonInput('0');
      void queryClient.invalidateQueries({ queryKey: ['penjualan-keranjang'] });
    },
    onError: (err) => {
      setKeranjangError(err instanceof Error ? err.message : 'Gagal menambah ke keranjang');
    },
  });

  const removeKeranjangItem = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/inventarisasi/penjualan/keranjang/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['penjualan-keranjang'] }),
  });

  const clearKeranjang = useMutation({
    mutationFn: () =>
      apiFetch(`/inventarisasi/penjualan/keranjang?branchId=${branchId}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['penjualan-keranjang'] }),
  });

  const simpanKeranjang = useMutation({
    mutationFn: () =>
      apiFetch('/inventarisasi/penjualan/simpan', {
        method: 'POST',
        body: JSON.stringify({ branchId }),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['penjualan-keranjang'] }),
        queryClient.invalidateQueries({ queryKey: ['penjualan-riwayat'] }),
      ]);
      void refetchNextOrder();
    },
  });

  const verifikasiMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/inventarisasi/penjualan/${id}/verifikasi`, { method: 'POST' }),
    onSuccess: () => {
      setDetailId(null);
      void queryClient.invalidateQueries({ queryKey: ['penjualan-riwayat'] });
      void queryClient.invalidateQueries({ queryKey: ['barang'] });
    },
  });

  const bulkVerifikasiMutation = useMutation({
    mutationFn: () =>
      apiFetch('/inventarisasi/penjualan/bulk-verifikasi', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedIds }),
      }),
    onSuccess: () => {
      setSelectedIds([]);
      void queryClient.invalidateQueries({ queryKey: ['penjualan-riwayat'] });
      void queryClient.invalidateQueries({ queryKey: ['barang'] });
    },
  });

  const batalVerifikasiMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/inventarisasi/penjualan/${id}/batal-verifikasi`, { method: 'POST' }),
    onSuccess: () => {
      setDetailId(null);
      void queryClient.invalidateQueries({ queryKey: ['penjualan-riwayat'] });
      void queryClient.invalidateQueries({ queryKey: ['barang'] });
    },
  });

  const deleteRiwayatMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/inventarisasi/penjualan/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['penjualan-riwayat'] }),
  });

  const updateKeranjangMutation = useMutation({
    mutationFn: ({ id, qty, hargaJual, diskon }: { id: number; qty?: number; hargaJual?: number; diskon?: number }) =>
      apiFetch(`/inventarisasi/penjualan/keranjang/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ qty, hargaJual, diskon }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['penjualan-keranjang'] }),
  });

  const verifikasiSemuaMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/inventarisasi/penjualan/verifikasi-semua-pending?branchId=${branchId}`, {
        method: 'POST',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['penjualan-riwayat'] });
      void queryClient.invalidateQueries({ queryKey: ['barang'] });
    },
  });

  const batalkanSemuaMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/inventarisasi/penjualan/batalkan-semua-verifikasi?branchId=${branchId}`, {
        method: 'POST',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['penjualan-riwayat'] });
      void queryClient.invalidateQueries({ queryKey: ['barang'] });
    },
  });

  const keranjangTotal = keranjang.reduce((acc, row) => acc + row.subtotal, 0);

  return (
    <div className="space-y-6">
      {/* SECTION 1: KERANJANG PENJUALAN */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-4 w-4 text-amber-600" />
            <h2 className="text-sm font-semibold text-slate-900">Keranjang Penjualan (Input Cepat)</h2>
          </div>
          {keranjang.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => clearKeranjang.mutate()}
                className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
              >
                Kosongkan
              </button>
              <button
                onClick={() => simpanKeranjang.mutate()}
                disabled={simpanKeranjang.isPending}
                className="rounded-xl bg-slate-950 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                {simpanKeranjang.isPending ? 'Menyimpan...' : `Simpan (${formatRupiah(keranjangTotal)})`}
              </button>
            </div>
          )}
        </div>

        {keranjangError && (
          <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {keranjangError}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (skuInput.trim()) addKeranjang.mutate(undefined);
          }}
          className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6"
        >
          <input
            type="date"
            value={tanggalInput}
            onChange={(e) => setTanggalInput(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <select
            value={sumberInput}
            onChange={(e) => setSumberInput(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="Manual">Manual / POS</option>
            <option value="Shopee">Shopee</option>
            <option value="TikTok">TikTok</option>
            <option value="Lazada">Lazada</option>
            <option value="Tokopedia">Tokopedia</option>
            <option value="WhatsApp">WhatsApp</option>
          </select>
          <input
            value={orderIdInput}
            onChange={(e) => setOrderIdInput(e.target.value)}
            placeholder="Order ID (opsional)"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <div className="relative">
            <input
              required
              value={skuInput}
              onChange={(e) => setSkuInput(e.target.value)}
              placeholder="Scan / Ketik SKU..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs"
            />
            {skuInput.trim().length >= 2 && cariBarangList.length > 0 && (
              <div className="absolute z-20 mt-1 max-h-48 w-full min-w-[240px] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                {cariBarangList.map((b) => (
                  <button
                    type="button"
                    key={b.id}
                    onClick={() => addKeranjang.mutate(b.sku)}
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900">{b.nama}</div>
                      <div className="font-mono text-[10px] text-slate-500">
                        {b.sku} · Stok {b.stok}
                      </div>
                    </div>
                    <span className="shrink-0 font-semibold text-slate-900">
                      {formatRupiah(b.hargaJual)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={1}
              value={qtyInput}
              onChange={(e) => setQtyInput(e.target.value)}
              placeholder="Qty"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="number"
              min={0}
              value={diskonInput}
              onChange={(e) => setDiskonInput(e.target.value)}
              placeholder="Diskon"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={addKeranjang.isPending}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5 text-amber-300" />
            Tambah
          </button>
        </form>

        {keranjang.length > 0 && (
          <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {keranjang.map((k) => (
              <div key={k.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-slate-900">{k.namaBarang}</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    {k.sku} · {k.sumber} {k.orderId ? `(${k.orderId})` : ''}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    defaultValue={k.qty}
                    title="Qty"
                    onBlur={(e) => {
                      const val = Number(e.target.value);
                      if (val >= 1 && val !== k.qty) {
                        updateKeranjangMutation.mutate({ id: k.id, qty: val });
                      }
                    }}
                    className="w-14 rounded-lg border border-slate-200 px-2 py-1 text-right font-mono text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    defaultValue={k.hargaJual}
                    title="Harga Jual"
                    onBlur={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isNaN(val) && val !== k.hargaJual) {
                        updateKeranjangMutation.mutate({ id: k.id, hargaJual: val });
                      }
                    }}
                    className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-right font-mono text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    defaultValue={k.diskon}
                    title="Diskon"
                    onBlur={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isNaN(val) && val !== k.diskon) {
                        updateKeranjangMutation.mutate({ id: k.id, diskon: val });
                      }
                    }}
                    className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-right font-mono text-xs"
                  />
                  <span className="w-24 text-right font-bold text-slate-900">{formatRupiah(k.subtotal)}</span>
                  <button
                    onClick={() => removeKeranjangItem.mutate(k.id)}
                    className="rounded p-1 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SECTION 2: RIWAYAT PENJUALAN */}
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
              placeholder="Cari Order ID, sumber, SKU, atau nama barang..."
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
              onClick={() => {
                setSearch('');
                setSumberFilter('');
                setVerifikasiFilter('all');
                setStartDate('');
                setEndDate('');
                setPage(1);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirm('Verifikasi semua transaksi penjualan yang masih pending?')) {
                  verifikasiSemuaMutation.mutate();
                }
              }}
              disabled={verifikasiSemuaMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              Verifikasi Semua
            </button>
            {isAdminOrOwner && (
              <button
                type="button"
                onClick={() => {
                  if (confirm('Batalkan verifikasi SEMUA transaksi terverifikasi di cabang ini? Stok akan dikembalikan.')) {
                    batalkanSemuaMutation.mutate();
                  }
                }}
                disabled={batalkanSemuaMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Batal Semua
              </button>
            )}
            <button
              type="button"
              disabled={selectedIds.length === 0 || bulkVerifikasiMutation.isPending}
              onClick={() => {
                if (
                  confirm(
                    `Verifikasi ${selectedIds.length} transaksi terpilih? Stok akan otomatis berkurang.`,
                  )
                ) {
                  bulkVerifikasiMutation.mutate();
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Verifikasi Terpilih ({selectedIds.length})
            </button>
          </div>
        </div>

        <div
          className={`${mobileFiltersOpen ? 'grid' : 'hidden'} grid-cols-1 gap-2 sm:grid-cols-2 md:grid md:grid-cols-4`}
        >
          <select
            value={sumberFilter}
            onChange={(e) => {
              setSumberFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-700"
          >
            <option value="">Sumber: Semua</option>
            {sumberOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={verifikasiFilter}
            onChange={(e) => {
              setVerifikasiFilter(e.target.value as typeof verifikasiFilter);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-700"
          >
            <option value="all">Verifikasi: Semua</option>
            <option value="0">Belum Verifikasi (Pending)</option>
            <option value="1">Sudah Verifikasi</option>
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
        {riwayatData?.data.map((row) => (
          <div key={row.id} className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono text-xs font-bold text-slate-900">
                  {row.orderId ?? `#${row.id}`}
                </div>
                <div className="text-[11px] text-slate-500">
                  {formatDate(row.tanggal)} · {row.sumber} · {row._count?.details ?? 0} item
                </div>
              </div>
              <span
                className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                  row.verifikasi === 1
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-700'
                }`}
              >
                {row.verifikasi === 1 ? 'Terverifikasi' : 'Pending'}
              </span>
            </div>
            <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2.5">
              <div className="text-sm font-bold text-slate-900">{formatRupiah(row.total)}</div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setDetailId(row.id)}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600"
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>
                {row.verifikasi === 0 ? (
                  <button
                    onClick={() => verifikasiMutation.mutate(row.id)}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <button
                    onClick={() => batalVerifikasiMutation.mutate(row.id)}
                    className="rounded-lg border border-amber-200 bg-amber-50 p-1.5 text-amber-700"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="w-10 px-4 py-3.5">
                  {(() => {
                    const pendingIds = (riwayatData?.data ?? [])
                      .filter((r) => r.verifikasi === 0)
                      .map((r) => r.id);
                    const allChecked =
                      pendingIds.length > 0 && pendingIds.every((id) => selectedIds.includes(id));
                    return (
                      <input
                        type="checkbox"
                        title="Pilih semua transaksi pending di halaman ini"
                        disabled={pendingIds.length === 0}
                        checked={allChecked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedIds((prev) => Array.from(new Set([...prev, ...pendingIds])));
                          } else {
                            setSelectedIds((prev) => prev.filter((id) => !pendingIds.includes(id)));
                          }
                        }}
                      />
                    );
                  })()}
                </th>
                <th className="px-4 py-3.5">Tanggal</th>
                <th className="px-4 py-3.5">Order ID</th>
                <th className="px-4 py-3.5">Sumber</th>
                <th className="px-4 py-3.5 text-center">Item</th>
                <th className="px-4 py-3.5 text-right">Total</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Verifikator</th>
                <th className="px-4 py-3.5 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={9} className="px-4 py-3.5">
                      <div className="h-5 w-full animate-pulse rounded-lg bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : !riwayatData?.data.length ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-sm text-slate-500">
                    Belum ada riwayat penjualan.
                  </td>
                </tr>
              ) : (
                riwayatData.data.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/80">
                    <td className="px-4 py-3">
                      {row.verifikasi === 0 && (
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
                    <td className="px-4 py-3 text-xs text-slate-600">{formatDate(row.tanggal)}</td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {row.orderId ?? `#${row.id}`}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{row.sumber}</td>
                    <td className="px-4 py-3 text-center text-xs font-medium">
                      {row._count?.details ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatRupiah(row.total)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                          row.verifikasi === 1
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70'
                            : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70'
                        }`}
                      >
                        {row.verifikasi === 1 ? 'Terverifikasi' : 'Pending'}
                      </span>
                    </td>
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
                        {row.verifikasi === 0 ? (
                          <>
                            <button
                              onClick={() => verifikasiMutation.mutate(row.id)}
                              title="Verifikasi (Kurangi Stok)"
                              className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => {
                                if (confirm('Hapus riwayat penjualan ini?')) {
                                  deleteRiwayatMutation.mutate(row.id);
                                }
                              }}
                              title="Hapus"
                              className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => batalVerifikasiMutation.mutate(row.id)}
                            title="Batal Verifikasi (Kembalikan Stok)"
                            className="rounded-lg border border-amber-200 bg-amber-50 p-1.5 text-amber-700 hover:bg-amber-100"
                          >
                            <Undo2 className="h-3.5 w-3.5" />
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

        {riwayatData && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3 text-xs text-slate-600">
            <span>
              Total <strong className="text-slate-900">{riwayatData.meta.total}</strong> transaksi ·
              Halaman <strong className="text-slate-900">{riwayatData.meta.page}</strong> dari{' '}
              {riwayatData.meta.totalPages}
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
                disabled={page >= riwayatData.meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium disabled:opacity-40"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL DETAIL PENJUALAN */}
      {detailId && detailData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onClick={() => setDetailId(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Detail Penjualan: <span className="font-mono">{detailData.orderId ?? `#${detailData.id}`}</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Tanggal: {formatDate(detailData.tanggal)} · Sumber: {detailData.sumber} · Status:{' '}
                  <strong>{detailData.verifikasi === 1 ? 'Terverifikasi' : 'Pending'}</strong>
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
                    <th className="px-3 py-2.5">Nama Barang</th>
                    <th className="px-3 py-2.5 text-right">Harga Jual</th>
                    <th className="px-3 py-2.5 text-right">Qty</th>
                    <th className="px-3 py-2.5 text-right">Diskon</th>
                    <th className="px-3 py-2.5 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detailData.details.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-mono text-slate-700">{d.sku}</td>
                      <td className="px-3 py-2.5 font-medium text-slate-900">{d.namaBarang}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                        {formatRupiah(d.hargaJual)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900">
                        {d.qty}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-rose-600">
                        {d.diskon > 0 ? formatRupiah(d.diskon) : '-'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900">
                        {formatRupiah(d.subtotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-slate-200 bg-slate-50/70 text-xs font-bold text-slate-900">
                  <tr>
                    <td colSpan={5} className="px-3 py-2.5 text-right uppercase text-slate-600">
                      Total Penjualan
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-emerald-700">
                      {formatRupiah(detailData.total)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4">
              {detailData.verifikasi === 0 ? (
                <button
                  onClick={() => verifikasiMutation.mutate(detailData.id)}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  Verifikasi &amp; Kurangi Stok
                </button>
              ) : (
                <button
                  onClick={() => batalVerifikasiMutation.mutate(detailData.id)}
                  className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950"
                >
                  Batal Verifikasi (Kembalikan Stok)
                </button>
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
      )}
    </div>
  );
}
