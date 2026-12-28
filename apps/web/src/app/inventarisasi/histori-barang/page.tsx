'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Calendar,
  Download,
  Eye,
  Printer,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { apiFetch, getStoredToken } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

interface DailyHistoriRow {
  tanggal: string;
  stokAwal: number;
  stokAwalNilai: number;
  barangAwalQty: number;
  barangAwalNilai: number;
  pembelianQty: number;
  pembelianNilai: number;
  penjualanQty: number;
  penjualanNilai: number;
  barangMasukQty: number;
  barangMasukNilai: number;
  barangKeluarQty: number;
  barangKeluarNilai: number;
  penyesuaianQty: number;
  penyesuaianNilai: number;
  stokAkhir: number;
  stokAkhirNilai: number;
}

interface HistoriLedgerResponse {
  branchId: number;
  startDate: string;
  endDate: string;
  stokSekarangQty: number;
  stokSekarangNilai: number;
  totalDays: number;
  data: DailyHistoriRow[];
}

interface DetailBarangRow {
  barangId: number;
  barangNama: string;
  sku: string;
  stokSaatIni: number;
  hargaJual: number;
  pembelian: number;
  penjualan: number;
  barangMasuk: number;
  barangKeluar: number;
  penyesuaian: number;
  nilaiPembelian: number;
  nilaiPenjualan: number;
  nilaiBarangMasuk: number;
  nilaiBarangKeluar: number;
  nilaiPenyesuaian: number;
}

interface DetailBarangResponse {
  tanggal: string;
  total: number;
  data: DetailBarangRow[];
}

function formatNum(val: number): string {
  return new Intl.NumberFormat('id-ID').format(Math.round(val || 0));
}

function formatRp(val: number): string {
  return `Rp ${formatNum(val)}`;
}

function formatTanggalLong(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function defaultStart(): string {
  return new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function defaultEnd(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function HistoriBarangPage() {
  const { activeBranchId } = useAuth();
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [appliedRange, setAppliedRange] = useState(() => ({
    start: defaultStart(),
    end: defaultEnd(),
  }));

  const [detailDate, setDetailDate] = useState<string | null>(null);
  const [detailSearch, setDetailSearch] = useState('');

  const ledgerQuery = useQuery({
    queryKey: ['histori-barang-ledger', activeBranchId, appliedRange.start, appliedRange.end],
    enabled: Boolean(activeBranchId),
    queryFn: () => {
      const params = new URLSearchParams({
        branchId: String(activeBranchId ?? 1),
        startDate: appliedRange.start,
        endDate: appliedRange.end,
      });
      return apiFetch<HistoriLedgerResponse>(`/inventarisasi/histori-barang?${params.toString()}`);
    },
  });

  const detailQuery = useQuery({
    queryKey: ['histori-barang-detail-barang', activeBranchId, detailDate],
    enabled: Boolean(activeBranchId && detailDate),
    queryFn: () => {
      const params = new URLSearchParams({
        branchId: String(activeBranchId ?? 1),
        tanggal: detailDate!,
      });
      return apiFetch<DetailBarangResponse>(
        `/inventarisasi/histori-barang/detail-barang?${params.toString()}`,
      );
    },
  });

  async function handleExportCsv() {
    const token = getStoredToken();
    const params = new URLSearchParams({
      branchId: String(activeBranchId ?? 1),
      startDate: appliedRange.start,
      endDate: appliedRange.end,
    });
    const res = await fetch(`${API_URL}/inventarisasi/histori-barang/export?${params.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `histori-barang-${appliedRange.start}-${appliedRange.end}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const rows = ledgerQuery.data?.data ?? [];
  const filteredDetailItems = (detailQuery.data?.data ?? []).filter((item) => {
    if (!detailSearch.trim()) return true;
    const q = detailSearch.trim().toLowerCase();
    return item.barangNama.toLowerCase().includes(q) || item.sku.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:items-end">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Dari Tanggal
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Sampai Tanggal
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-amber-400"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAppliedRange({ start: startDate, end: endDate })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Search className="h-3.5 w-3.5" />
                Tampilkan
              </button>
              <button
                type="button"
                onClick={() => {
                  const s = defaultStart();
                  const e = defaultEnd();
                  setStartDate(s);
                  setEndDate(e);
                  setAppliedRange({ start: s, end: e });
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
          </div>
        </div>
      </div>

      {/* Period & Current Stock Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-200/80 bg-sky-50/70 px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-sky-900">
          <Calendar className="h-4 w-4 text-sky-600" />
          <span>
            Periode: <strong>{appliedRange.start}</strong> s/d <strong>{appliedRange.end}</strong>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {ledgerQuery.data && (
            <span className="rounded-lg bg-white px-2.5 py-1 font-semibold text-slate-700 ring-1 ring-slate-200">
              Stok Kini: {formatNum(ledgerQuery.data.stokSekarangQty)} pcs (
              {formatRp(ledgerQuery.data.stokSekarangNilai)})
            </span>
          )}
          <span className="rounded-lg bg-sky-600 px-2.5 py-1 font-semibold text-white">
            Jumlah Hari: {ledgerQuery.data?.totalDays ?? 0}
          </span>
        </div>
      </div>

      {/* Desktop Ledger Table */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 text-[11px] font-semibold text-white">
              <tr>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-3 py-3 text-right">
                  Stok Awal
                  <div className="text-[10px] font-normal text-slate-300">Qty / Nilai</div>
                </th>
                <th className="bg-emerald-700/90 px-3 py-3 text-right">
                  Pembelian
                  <div className="text-[10px] font-normal text-emerald-100">Qty / Nilai</div>
                </th>
                <th className="bg-rose-700/90 px-3 py-3 text-right">
                  Penjualan
                  <div className="text-[10px] font-normal text-rose-100">Qty / Nilai</div>
                </th>
                <th className="bg-sky-700/90 px-3 py-3 text-right">
                  Barang Masuk
                  <div className="text-[10px] font-normal text-sky-100">Qty / Nilai</div>
                </th>
                <th className="bg-amber-600/90 px-3 py-3 text-right">
                  Barang Keluar
                  <div className="text-[10px] font-normal text-amber-100">Qty / Nilai</div>
                </th>
                <th className="bg-indigo-700/90 px-3 py-3 text-right">
                  Penyesuaian
                  <div className="text-[10px] font-normal text-indigo-100">Qty / Nilai</div>
                </th>
                <th className="px-3 py-3 text-right">
                  Stok Akhir
                  <div className="text-[10px] font-normal text-slate-300">Qty / Nilai</div>
                </th>
                <th className="px-3 py-3 text-center print:hidden">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ledgerQuery.isLoading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                    Memuat ringkasan pergerakan stok...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                    Tidak ada transaksi terverifikasi pada periode ini.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.tanggal} className="hover:bg-slate-50/80">
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-800">
                      {formatTanggalLong(r.tanggal)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <div className="font-bold text-slate-900">{formatNum(r.stokAwal)}</div>
                      <div className="text-[11px] text-slate-500">{formatRp(r.stokAwalNilai)}</div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <div
                        className={`font-bold ${
                          r.pembelianQty > 0 ? 'text-emerald-600' : 'text-slate-400'
                        }`}
                      >
                        {r.pembelianQty > 0 ? `+${formatNum(r.pembelianQty)}` : '0'}
                      </div>
                      <div className="text-[11px] text-emerald-700/80">
                        {formatRp(r.pembelianNilai)}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <div
                        className={`font-bold ${
                          r.penjualanQty > 0 ? 'text-rose-600' : 'text-slate-400'
                        }`}
                      >
                        {r.penjualanQty > 0 ? `-${formatNum(r.penjualanQty)}` : '0'}
                      </div>
                      <div className="text-[11px] text-rose-700/80">
                        {formatRp(r.penjualanNilai)}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <div
                        className={`font-bold ${
                          r.barangMasukQty > 0 ? 'text-sky-600' : 'text-slate-400'
                        }`}
                      >
                        {r.barangMasukQty > 0 ? `+${formatNum(r.barangMasukQty)}` : '0'}
                      </div>
                      <div className="text-[11px] text-sky-700/80">
                        {formatRp(r.barangMasukNilai)}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <div
                        className={`font-bold ${
                          r.barangKeluarQty > 0 ? 'text-amber-600' : 'text-slate-400'
                        }`}
                      >
                        {r.barangKeluarQty > 0 ? `-${formatNum(r.barangKeluarQty)}` : '0'}
                      </div>
                      <div className="text-[11px] text-amber-700/80">
                        {formatRp(r.barangKeluarNilai)}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <div
                        className={`font-bold ${
                          r.penyesuaianQty !== 0 ? 'text-indigo-600' : 'text-slate-400'
                        }`}
                      >
                        {r.penyesuaianQty > 0
                          ? `+${formatNum(r.penyesuaianQty)}`
                          : formatNum(r.penyesuaianQty)}
                      </div>
                      <div className="text-[11px] text-indigo-700/80">
                        {formatRp(r.penyesuaianNilai)}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <div className="font-bold text-slate-900">{formatNum(r.stokAkhir)}</div>
                      <div className="text-[11px] font-medium text-sky-700">
                        {formatRp(r.stokAkhirNilai)}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-center print:hidden">
                      <button
                        type="button"
                        onClick={() => {
                          setDetailSearch('');
                          setDetailDate(r.tanggal);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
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
        {ledgerQuery.isLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
            Memuat data histori...
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
            Tidak ada transaksi terverifikasi pada periode ini.
          </div>
        ) : (
          rows.map((r) => (
            <div
              key={r.tanggal}
              className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <span className="text-xs font-bold text-slate-900">
                  {formatTanggalLong(r.tanggal)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDetailSearch('');
                    setDetailDate(r.tanggal);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700"
                >
                  <Eye className="h-3.5 w-3.5" /> Detail
                </button>
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-xl bg-slate-50 p-2">
                  <div className="text-slate-400">Stok Awal</div>
                  <div className="font-bold text-slate-900">{formatNum(r.stokAwal)} pcs</div>
                  <div className="text-[10px] text-slate-500">{formatRp(r.stokAwalNilai)}</div>
                </div>
                <div className="rounded-xl bg-sky-50/70 p-2 text-right">
                  <div className="text-sky-700">Stok Akhir</div>
                  <div className="font-bold text-sky-950">{formatNum(r.stokAkhir)} pcs</div>
                  <div className="text-[10px] text-sky-700">{formatRp(r.stokAkhirNilai)}</div>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                {r.pembelianQty > 0 && (
                  <span className="rounded-lg bg-emerald-50 px-2 py-1 font-semibold text-emerald-700">
                    Beli: +{formatNum(r.pembelianQty)}
                  </span>
                )}
                {r.penjualanQty > 0 && (
                  <span className="rounded-lg bg-rose-50 px-2 py-1 font-semibold text-rose-700">
                    Jual: -{formatNum(r.penjualanQty)}
                  </span>
                )}
                {r.barangMasukQty > 0 && (
                  <span className="rounded-lg bg-sky-50 px-2 py-1 font-semibold text-sky-700">
                    Masuk: +{formatNum(r.barangMasukQty)}
                  </span>
                )}
                {r.barangKeluarQty > 0 && (
                  <span className="rounded-lg bg-amber-50 px-2 py-1 font-semibold text-amber-700">
                    Keluar: -{formatNum(r.barangKeluarQty)}
                  </span>
                )}
                {r.penyesuaianQty !== 0 && (
                  <span className="rounded-lg bg-indigo-50 px-2 py-1 font-semibold text-indigo-700">
                    Opname: {r.penyesuaianQty > 0 ? `+${r.penyesuaianQty}` : r.penyesuaianQty}
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal Detail Barang Per Tanggal */}
      {detailDate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-sm">
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Detail Pergerakan Barang
                </h2>
                <p className="text-xs text-slate-500">{formatTanggalLong(detailDate)}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailDate(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={detailSearch}
                  onChange={(e) => setDetailSearch(e.target.value)}
                  placeholder="Cari nama barang atau SKU..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-amber-400 focus:bg-white"
                />
              </div>
              <span className="text-xs text-slate-500">
                {filteredDetailItems.length} barang bergerak
              </span>
            </div>

            <div className="mt-3 flex-1 overflow-y-auto">
              {detailQuery.isLoading ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Memuat detail pergerakan barang...
                </div>
              ) : filteredDetailItems.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Tidak ada barang yang bergerak pada tanggal ini.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5">Barang / SKU</th>
                        <th className="px-3 py-2.5 text-right">Beli</th>
                        <th className="px-3 py-2.5 text-right">Jual</th>
                        <th className="px-3 py-2.5 text-right">Masuk</th>
                        <th className="px-3 py-2.5 text-right">Keluar</th>
                        <th className="px-3 py-2.5 text-right">Opname</th>
                        <th className="px-3 py-2.5 text-right">Stok Kini</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredDetailItems.map((item) => (
                        <tr key={item.barangId} className="hover:bg-slate-50">
                          <td className="px-3 py-2">
                            <div className="font-medium text-slate-900">{item.barangNama}</div>
                            <div className="text-[11px] text-slate-500">SKU: {item.sku}</div>
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-emerald-600">
                            {item.pembelian > 0 ? `+${item.pembelian}` : '-'}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-rose-600">
                            {item.penjualan > 0 ? `-${item.penjualan}` : '-'}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-sky-600">
                            {item.barangMasuk > 0 ? `+${item.barangMasuk}` : '-'}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-amber-600">
                            {item.barangKeluar > 0 ? `-${item.barangKeluar}` : '-'}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-indigo-600">
                            {item.penyesuaian !== 0
                              ? item.penyesuaian > 0
                                ? `+${item.penyesuaian}`
                                : item.penyesuaian
                              : '-'}
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-slate-800">
                            {item.stokSaatIni}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
