'use client';

import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import {
  Package,
  AlertTriangle,
  TrendingUp,
  ShoppingBag,
  Clock,
  ArrowUpRight,
  Layers,
  Activity,
  Award,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';

interface DashboardResponse {
  summary: {
    totalBarang: number;
    totalStok: number;
    nilaiInventoriBeli?: number;
    nilaiInventoriJual: number;
    pembelianBulanIni: number;
    penjualanBulanIni: number;
    prevPembelianBulanLalu: number;
    prevPenjualanBulanLalu: number;
    barangStokRendah: number;
    pembelianPending: number;
    penjualanPending: number;
  };
  alerts: {
    type: 'warning' | 'info' | 'danger';
    title: string;
    message: string;
    href: string;
  }[];
  chartDaily: {
    tanggal: string;
    label: string;
    penjualan: number;
    pembelian: number;
  }[];
  stokPerKategori: {
    kategori: string;
    totalStok: number;
  }[];
  lowStockItems: {
    id: number;
    sku: string;
    nama: string;
    stok: number;
  }[];
  topProducts: {
    namaBarang: string;
    totalTerjual: number;
    totalRevenue: number;
  }[];
  recentActivities: {
    id: number;
    aksi: string;
    keterangan: string | null;
    stokAwal: number;
    stokAkhir: number;
    createdAt: string;
    barangNama: string;
    username: string;
  }[];
}

function formatNum(val: number): string {
  return new Intl.NumberFormat('id-ID').format(Math.round(val || 0));
}

function formatRp(val: number): string {
  return `Rp ${formatNum(val)}`;
}

export default function DashboardPage() {
  const { user, activeBranchId, branches, hasAnyPermission } = useAuth();
  const activeBranch = branches.find((b) => b.id === activeBranchId);
  const [period, setPeriod] = useState<7 | 30>(7);
  const chartWrapRef = useRef<HTMLDivElement | null>(null);
  const [hoveredChart, setHoveredChart] = useState<{
    pt: DashboardResponse['chartDaily'][number];
    x: number;
    y: number;
    width: number;
  } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['inventarisasi-dashboard', activeBranchId, period],
    enabled: Boolean(activeBranchId),
    queryFn: () =>
      apiFetch<DashboardResponse>(
        `/inventarisasi/dashboard?branchId=${activeBranchId ?? 1}&period=${period}`,
      ),
  });

  const s = data?.summary;
  const maxChartVal = Math.max(
    1,
    ...(data?.chartDaily ?? []).flatMap((d) => [d.penjualan, d.pembelian]),
  );
  const maxKatStok = Math.max(1, ...(data?.stokPerKategori ?? []).map((k) => k.totalStok));

  return (
    <div className="space-y-5">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-gradient-to-r from-[#0b1120] via-slate-900 to-slate-800 p-5 text-white shadow-sm sm:p-6">
        <div className="pointer-events-none absolute -top-12 -right-12 h-48 w-48 rounded-full bg-amber-400/15 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium tracking-wider text-amber-300 uppercase">
              {activeBranch?.name ?? 'Semua Cabang'}
            </div>
            <h1 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">
              Selamat datang kembali, <span className="capitalize">{user?.username}</span>
            </h1>
            <p className="mt-1 text-xs text-slate-300 sm:text-sm">
              Ringkasan inventarisasi, tren penjualan &amp; pembelian, serta aktivitas cabang
              real-time.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasAnyPermission(['view_barang', 'create_barang']) && (
              <Link
                href="/inventarisasi/barang"
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-amber-300"
              >
                Data Barang
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            )}
            {hasAnyPermission(['view_keuangan', 'manage_keuangan', 'input_keuangan']) && (
              <Link
                href="/keuangan"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-semibold text-white ring-1 ring-white/15 transition hover:bg-white/15"
              >
                <Wallet className="h-3.5 w-3.5 text-amber-300" />
                Keuangan
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Alerts Strip */}
      {(data?.alerts.length ?? 0) > 0 && (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {data?.alerts.map((al) => (
            <Link
              key={al.title}
              href={al.href}
              className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-xs transition hover:shadow-sm ${
                al.type === 'warning'
                  ? 'border-amber-200 bg-amber-50/70 text-amber-900'
                  : 'border-sky-200 bg-sky-50/70 text-sky-900'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle
                  className={`h-4 w-4 shrink-0 ${
                    al.type === 'warning' ? 'text-amber-600' : 'text-sky-600'
                  }`}
                />
                <div>
                  <div className="font-bold">{al.title}</div>
                  <div className="text-[11px] opacity-80">{al.message}</div>
                </div>
              </div>
              <ArrowUpRight className="h-4 w-4 shrink-0 opacity-60" />
            </Link>
          ))}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Barang &amp; Stok</span>
            <Package className="h-4 w-4 text-slate-700" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-slate-900">
            {isLoading ? '—' : formatNum(s?.totalBarang ?? 0)}
          </div>
          <div className="text-[11px] text-slate-500">
            Total Stok: <strong>{formatNum(s?.totalStok ?? 0)}</strong>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Nilai Inventori (Jual)</span>
            <Layers className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-1.5 truncate text-base font-bold text-indigo-900">
            {isLoading ? '—' : formatRp(s?.nilaiInventoriJual ?? 0)}
          </div>
          {s?.nilaiInventoriBeli !== undefined && (
            <div className="truncate text-[11px] text-slate-500">
              Modal: {formatRp(s.nilaiInventoriBeli)}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/40 p-4 shadow-sm">
          <div className="flex items-center justify-between text-[11px] text-emerald-700">
            <span>Penjualan Bulan Ini</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 truncate text-base font-bold text-emerald-900">
            {isLoading ? '—' : formatRp(s?.penjualanBulanIni ?? 0)}
          </div>
          <div className="truncate text-[11px] text-emerald-700/80">
            Bulan lalu: {formatRp(s?.prevPenjualanBulanLalu ?? 0)}
          </div>
        </div>

        <div className="rounded-2xl border border-sky-200/70 bg-sky-50/40 p-4 shadow-sm">
          <div className="flex items-center justify-between text-[11px] text-sky-700">
            <span>Pembelian Bulan Ini</span>
            <ShoppingBag className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-1.5 truncate text-base font-bold text-sky-900">
            {isLoading ? '—' : formatRp(s?.pembelianBulanIni ?? 0)}
          </div>
          <div className="truncate text-[11px] text-sky-700/80">
            Bulan lalu: {formatRp(s?.prevPembelianBulanLalu ?? 0)}
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200/70 bg-rose-50/40 p-4 shadow-sm">
          <div className="flex items-center justify-between text-[11px] text-rose-700">
            <span>Stok Rendah (&lt;10)</span>
            <AlertTriangle className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-rose-900">
            {isLoading ? '—' : formatNum(s?.barangStokRendah ?? 0)}
          </div>
          <div className="text-[11px] text-rose-700/80">Item perlu restock</div>
        </div>

        <div className="rounded-2xl border border-amber-200/70 bg-amber-50/40 p-4 shadow-sm">
          <div className="flex items-center justify-between text-[11px] text-amber-800">
            <span>Pending Verifikasi</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-1.5 text-lg font-bold text-amber-950">
            {isLoading ? '—' : (s?.pembelianPending ?? 0) + (s?.penjualanPending ?? 0)}
          </div>
          <div className="text-[11px] text-amber-800/80">
            Beli: {s?.pembelianPending ?? 0} · Jual: {s?.penjualanPending ?? 0}
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Tren Penjualan vs Pembelian */}
        <div className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Tren Penjualan vs Pembelian</h2>
              <p className="text-[11px] text-slate-500">
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 mr-1" />
                Penjualan Verified{' '}
                <span className="ml-2 inline-block h-2 w-2 rounded-full bg-sky-500 mr-1" />
                Pembelian
              </p>
            </div>
            <div className="flex gap-1.5">
              {([7, 30] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    period === p
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 text-slate-600'
                  }`}
                >
                  {p} Hari
                </button>
              ))}
            </div>
          </div>

          <div
            ref={chartWrapRef}
            onMouseLeave={() => setHoveredChart(null)}
            className="relative mt-4 flex flex-1 flex-col justify-end"
          >
            <div className="flex h-60 items-end gap-1.5 overflow-x-auto pb-1">
              {(data?.chartDaily ?? []).map((pt) => {
                const hJual = Math.max(3, Math.round((pt.penjualan / maxChartVal) * 200));
                const hBeli = Math.max(3, Math.round((pt.pembelian / maxChartVal) * 200));
                const isHovered = hoveredChart?.pt.tanggal === pt.tanggal;
                const handleHover = (e: React.MouseEvent<HTMLDivElement>) => {
                  const rect = chartWrapRef.current?.getBoundingClientRect();
                  if (!rect) return;
                  setHoveredChart({
                    pt,
                    x: e.clientX - rect.left,
                    y: e.clientY - rect.top,
                    width: rect.width,
                  });
                };
                return (
                  <div
                    key={pt.tanggal}
                    onMouseEnter={handleHover}
                    onMouseMove={handleHover}
                    className={`flex min-w-[26px] flex-1 cursor-pointer flex-col items-center gap-1 rounded-lg px-0.5 py-1 transition-colors ${
                      isHovered ? 'bg-slate-100/90' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex h-52 w-full items-end justify-center gap-0.5">
                      <div
                        style={{ height: `${pt.penjualan > 0 ? hJual : 2}px` }}
                        className={`w-2.5 rounded-t transition-all ${
                          isHovered ? 'bg-emerald-600' : 'bg-emerald-500/90'
                        }`}
                      />
                      <div
                        style={{ height: `${pt.pembelian > 0 ? hBeli : 2}px` }}
                        className={`w-2.5 rounded-t transition-all ${
                          isHovered ? 'bg-sky-600' : 'bg-sky-500/80'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[10px] ${
                        isHovered ? 'font-bold text-slate-900' : 'text-slate-400'
                      }`}
                    >
                      {pt.label}
                    </span>
                  </div>
                );
              })}
            </div>

            {hoveredChart && (
              <div
                style={{
                  left: Math.min(
                    Math.max(8, hoveredChart.x + 12),
                    Math.max(8, hoveredChart.width - 185),
                  ),
                  top: Math.max(4, hoveredChart.y - 78),
                }}
                className="pointer-events-none absolute z-20 w-44 rounded-xl border border-slate-800 bg-slate-950/95 px-3 py-2 text-[11px] text-white shadow-xl backdrop-blur-xs"
              >
                <div className="border-b border-white/10 pb-1 font-semibold text-amber-300">
                  {hoveredChart.pt.label} ({hoveredChart.pt.tanggal})
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    Jual
                  </span>
                  <span className="font-bold text-emerald-300">
                    {formatRp(hoveredChart.pt.penjualan)}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <span className="h-2 w-2 rounded-full bg-sky-400" />
                    Beli
                  </span>
                  <span className="font-bold text-sky-300">
                    {formatRp(hoveredChart.pt.pembelian)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Stok per Kategori */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <h2 className="border-b border-slate-100 pb-3 text-sm font-bold text-slate-900">
            Top Stok per Kategori
          </h2>
          <div className="mt-3 space-y-2.5 text-xs">
            {(data?.stokPerKategori ?? []).length === 0 ? (
              <div className="py-8 text-center text-slate-400">Belum ada data kategori.</div>
            ) : (
              (data?.stokPerKategori ?? []).map((k) => {
                const pct = Math.max(6, Math.round((k.totalStok / maxKatStok) * 100));
                return (
                  <div key={k.kategori}>
                    <div className="flex justify-between text-[11px]">
                      <span className="truncate font-medium text-slate-700">{k.kategori}</span>
                      <span className="font-bold text-slate-900">{formatNum(k.totalStok)}</span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full rounded-full bg-amber-500"
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Bottom 3 Panels */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Produk Terlaris */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Award className="h-4 w-4 text-amber-600" />
            <h2 className="text-sm font-bold text-slate-900">Produk Terlaris Bulan Ini</h2>
          </div>
          <div className="mt-2 divide-y divide-slate-100 text-xs">
            {(data?.topProducts ?? []).length === 0 ? (
              <div className="py-8 text-center text-slate-400">Belum ada penjualan bulan ini.</div>
            ) : (
              (data?.topProducts ?? []).map((p, idx) => (
                <div key={p.namaBarang} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-900">
                      {idx + 1}. {p.namaBarang}
                    </div>
                    <div className="text-[11px] text-slate-500">{formatRp(p.totalRevenue)}</div>
                  </div>
                  <span className="shrink-0 rounded-lg bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700">
                    {formatNum(p.totalTerjual)} pcs
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Stok Menipis */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            <h2 className="text-sm font-bold text-slate-900">Stok Menipis (&lt; 10)</h2>
          </div>
          <div className="mt-2 divide-y divide-slate-100 text-xs">
            {(data?.lowStockItems ?? []).length === 0 ? (
              <div className="py-8 text-center text-slate-400">Semua stok aman.</div>
            ) : (
              (data?.lowStockItems ?? []).map((b) => (
                <div key={b.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-900">{b.nama}</div>
                    <div className="text-[11px] text-slate-500">SKU: {b.sku}</div>
                  </div>
                  <span
                    className={`shrink-0 rounded-lg px-2 py-0.5 font-bold ${
                      b.stok <= 0
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {b.stok}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Aktivitas Barang Terbaru */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Activity className="h-4 w-4 text-sky-600" />
            <h2 className="text-sm font-bold text-slate-900">Aktivitas Stok Terbaru</h2>
          </div>
          <div className="mt-2 divide-y divide-slate-100 text-xs">
            {(data?.recentActivities ?? []).length === 0 ? (
              <div className="py-8 text-center text-slate-400">Belum ada aktivitas stok.</div>
            ) : (
              (data?.recentActivities ?? []).map((a) => (
                <div key={a.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold text-slate-900">{a.barangNama}</span>
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                      {a.stokAwal} → {a.stokAkhir}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-500">
                    {a.aksi} · {a.username}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
