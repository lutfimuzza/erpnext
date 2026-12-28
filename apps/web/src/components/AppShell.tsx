'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Package,
  History,
  Tags,
  ShoppingCart,
  PackagePlus,
  ArrowLeftRight,
  ClipboardCheck,
  RotateCcw,
  Undo2,
  Wallet,
  ShieldCheck,
  Landmark,
  LogOut,
  Building2,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Sparkles,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '@/providers/AppProviders';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  permissions?: string[];
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Utama',
    items: [{ href: '/', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    title: 'Inventarisasi & Master',
    items: [
      {
        href: '/inventarisasi/barang',
        label: 'Data Barang',
        icon: Package,
        permissions: ['view_barang', 'create_barang', 'edit_barang', 'delete_barang'],
      },
      {
        href: '/inventarisasi/histori-barang',
        label: 'Histori Barang',
        icon: History,
        permissions: ['view_barang'],
      },
      {
        href: '/master-data',
        label: 'Data Master',
        icon: Tags,
        permissions: [
          'manage_kategori',
          'manage_jenis',
          'manage_warna',
          'manage_ukuran',
          'view_supplier',
          'create_supplier',
          'edit_supplier',
          'delete_supplier',
        ],
      },
    ],
  },
  {
    title: 'Transaksi & Operasional',
    items: [
      {
        href: '/inventarisasi/pembelian',
        label: 'Pembelian',
        icon: PackagePlus,
        permissions: [
          'view_pembelian',
          'create_pembelian',
          'edit_pembelian',
          'approve_pembelian',
          'verify_pembelian',
        ],
      },
      {
        href: '/inventarisasi/penjualan',
        label: 'Penjualan',
        icon: ShoppingCart,
        permissions: [
          'view_penjualan',
          'create_penjualan',
          'approve_penjualan',
          'verify_penjualan',
        ],
      },
      {
        href: '/inventarisasi/transfer',
        label: 'Transfer Cabang',
        icon: ArrowLeftRight,
        permissions: ['view_transfer', 'create_transfer', 'approve_transfer'],
      },
      {
        href: '/inventarisasi/stok-opname',
        label: 'Stok Opname',
        icon: ClipboardCheck,
        permissions: [
          'view_opname',
          'view_stok_opname',
          'input_opname',
          'create_opname',
          'create_stok_opname',
          'approve_opname',
          'approve_stok_opname',
        ],
      },
      {
        href: '/inventarisasi/return',
        label: 'Retur Konsumen',
        icon: RotateCcw,
        permissions: ['view_retur', 'create_retur', 'approve_retur'],
      },
      {
        href: '/inventarisasi/return-supplier',
        label: 'Retur Supplier',
        icon: Undo2,
        permissions: ['view_retur_supplier', 'create_retur_supplier', 'approve_retur_supplier'],
      },
    ],
  },
  {
    title: 'Keuangan & Sistem',
    items: [
      {
        href: '/bank',
        label: 'Bank & Rekening',
        icon: Landmark,
        permissions: ['kelola_bank'],
      },
      {
        href: '/keuangan',
        label: 'Keuangan & Mutasi',
        icon: Wallet,
        permissions: ['view_keuangan', 'manage_keuangan', 'input_keuangan'],
      },
      {
        href: '/admin',
        label: 'User, Role & Cabang',
        icon: ShieldCheck,
        permissions: [
          'view_users',
          'manage_roles',
          'manage_permissions',
          'manage_cabang',
          'manage_branches',
          'view_activity_logs',
          'view_activity_log',
        ],
      },
    ],
  },
];

const PAGE_TITLES: Record<string, { title: string; subtitle: string }> = {
  '/': { title: 'Dashboard', subtitle: 'Ringkasan operasional & inventarisasi cabang' },
  '/inventarisasi/barang': { title: 'Data Barang', subtitle: 'Katalog master, variasi, SKU, harga & stok' },
  '/inventarisasi/histori-barang': { title: 'Histori Barang', subtitle: 'Riwayat mutasi stok & perubahan data barang' },
  '/inventarisasi/pembelian': { title: 'Pembelian', subtitle: 'Faktur pembelian, verifikasi stok masuk & harga beli' },
  '/inventarisasi/penjualan': { title: 'Penjualan', subtitle: 'Keranjang penjualan, riwayat transaksi & verifikasi stok keluar' },
  '/inventarisasi/transfer': { title: 'Transfer Cabang', subtitle: 'Pemindahan stok barang antar cabang & sinkronisasi master' },
  '/inventarisasi/stok-opname': { title: 'Stok Opname', subtitle: 'Sesi opname, scan fisik, review input & penyesuaian stok' },
  '/inventarisasi/return': { title: 'Retur Konsumen', subtitle: 'Pengajuan retur pelanggan, tukar barang & verifikasi stok' },
  '/inventarisasi/return-supplier': { title: 'Retur Supplier', subtitle: 'Pengembalian barang ke supplier & pemotongan stok' },
  '/master-data': { title: 'Data Master', subtitle: 'Kategori, jenis, warna, ukuran & supplier' },
  '/bank': { title: 'Bank & Rekening', subtitle: 'Kelola rekening bank, EDC, dan jenis pembayaran' },
  '/keuangan': { title: 'Keuangan & Mutasi', subtitle: 'Keuangan toko harian, verifikasi laporan, mutasi bank, cash flow & tracking' },
  '/admin': { title: 'User, Role & Cabang', subtitle: 'Manajemen pengguna, RBAC permission, cabang & log aktivitas' },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, branches, activeBranchId, setActiveBranchId, logout, loading, hasAnyPermission } =
    useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  if (pathname === '/login') {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f7fb]">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-3.5 shadow-sm">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-900 border-t-transparent" />
          <span className="text-sm font-medium text-slate-700">Memuat workspace Casandra ERP...</span>
        </div>
      </div>
    );
  }

  if (!user) return null;

  const pageMeta =
    Object.entries(PAGE_TITLES).find(([key]) =>
      key === '/' ? pathname === '/' : pathname === key || pathname.startsWith(`${key}/`),
    )?.[1] ?? { title: 'Casandra ERP', subtitle: 'Sistem Inventarisasi, POS & Keuangan' };

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => hasAnyPermission(item.permissions ?? [])),
  })).filter((group) => group.items.length > 0);

  const matchedNavItem = NAV_GROUPS.flatMap((g) => g.items).find((item) =>
    item.href === '/'
      ? pathname === '/'
      : pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  const routeAllowed =
    !matchedNavItem?.permissions || hasAnyPermission(matchedNavItem.permissions);

  const initials = user.username.slice(0, 2).toUpperCase();

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[#0b1120] text-slate-300 select-none">
      {/* Brand Header */}
      <div
        className={`flex h-16 items-center border-b border-white/10 ${
          collapsed && !isMobile ? 'justify-center gap-1 px-2' : 'justify-between px-4'
        }`}
      >
        <Link href="/" className="flex items-center gap-3 overflow-hidden">
          <div
            className={`flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 via-amber-400 to-amber-600 font-bold text-slate-950 shadow-md shadow-amber-500/20 ${
              collapsed && !isMobile ? 'h-8 w-8 text-xs' : 'h-9 w-9 text-sm'
            }`}
          >
            C
          </div>
          {(!collapsed || isMobile) && (
            <div className="truncate">
              <div className="flex items-center gap-1.5 text-sm font-semibold tracking-tight text-white">
                Casandra
                <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 ring-1 ring-amber-400/30">
                  ERP
                </span>
              </div>
              <div className="text-[11px] text-slate-400">Enterprise Suite</div>
            </div>
          )}
        </Link>

        {isMobile ? (
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'Perluas sidebar' : 'Perkecil sidebar'}
            className="hidden rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white lg:inline-flex"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <nav
        className={`flex-1 overflow-y-auto py-4 ${
          collapsed && !isMobile ? 'space-y-3 px-2' : 'space-y-5 px-3'
        }`}
      >
        {visibleGroups.map((group, groupIdx) => (
          <div key={group.title}>
            {(!collapsed || isMobile) ? (
              <div className="mb-1.5 px-3 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                {group.title}
              </div>
            ) : (
              groupIdx > 0 && <div className="mx-2 mb-3 border-t border-white/10" />
            )}
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href !== '/' && pathname.startsWith(`${item.href}/`));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => isMobile && setMobileOpen(false)}
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={`group relative flex items-center rounded-xl text-[13px] font-medium transition-all duration-150 ${
                      collapsed && !isMobile
                        ? 'mx-auto h-10 w-10 justify-center px-0'
                        : 'justify-between px-3 py-2.5'
                    } ${
                      active
                        ? 'bg-gradient-to-r from-white/15 to-white/5 text-white shadow-sm ring-1 ring-white/15'
                        : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-3 overflow-hidden">
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-colors ${
                          active ? 'text-amber-300' : 'text-slate-400 group-hover:text-slate-200'
                        }`}
                      />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </span>
                    {(!collapsed || isMobile) && item.badge && (
                      <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* User Footer */}
      <div className={`border-t border-white/10 ${collapsed && !isMobile ? 'p-2' : 'p-3'}`}>
        <div
          className={`flex items-center gap-3 rounded-xl bg-white/[0.05] ring-1 ring-white/10 ${
            collapsed && !isMobile ? 'mx-auto h-10 w-10 justify-center p-0' : 'p-2.5'
          }`}
          title={collapsed && !isMobile ? `${user.username} (${user.roleName})` : undefined}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-slate-700 to-slate-800 text-xs font-bold text-amber-300 ring-1 ring-white/10">
            {initials}
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-white">{user.username}</div>
              <div className="truncate text-[11px] capitalize text-slate-400">{user.roleName}</div>
            </div>
          )}
          {(!collapsed || isMobile) && (
            <button
              onClick={logout}
              title="Keluar"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-300"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
        {collapsed && !isMobile && (
          <button
            onClick={logout}
            title="Keluar"
            className="mx-auto mt-2 flex h-9 w-10 items-center justify-center rounded-xl text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-300"
          >
            <LogOut className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f6f7fb]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-slate-900/10 transition-all duration-200 lg:block ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 shadow-2xl">{renderSidebarContent(true)}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-slate-200/80 bg-white/85 px-3 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="shrink-0 rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 truncate text-sm font-semibold text-slate-900">
                <span className="hidden sm:inline">Casandra</span>
                <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-400 sm:inline" />
                <span className="truncate">{pageMeta.title}</span>
              </div>
              <div className="hidden truncate text-xs text-slate-500 sm:block">{pageMeta.subtitle}</div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200/80 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Sistem Aktif
            </div>

            <div className="flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-2.5 py-1.5 shadow-2xs transition focus-within:border-slate-400 sm:gap-2 sm:px-3">
              <Building2 className="h-3.5 w-3.5 shrink-0 text-amber-600 sm:h-4 sm:w-4" />
              <select
                value={activeBranchId ?? ''}
                onChange={(e) => setActiveBranchId(e.target.value ? Number(e.target.value) : null)}
                className="max-w-[115px] truncate bg-transparent text-xs font-semibold text-slate-800 focus:outline-none sm:max-w-none sm:text-sm"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="hidden items-center gap-2 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-2xs md:flex">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span className="capitalize">{user.roleName}</span>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          {routeAllowed ? (
            children
          ) : (
            <div className="mx-auto mt-8 max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
              <ShieldCheck className="mx-auto h-10 w-10 text-rose-500" />
              <h2 className="mt-3 text-base font-bold text-slate-900">Akses Ditolak</h2>
              <p className="mt-1 text-xs text-slate-500">
                Role <strong>{user.roleName}</strong> tidak memiliki izin untuk membuka halaman ini.
                Hubungi Admin jika memerlukan akses.
              </p>
              <Link
                href="/"
                className="mt-4 inline-flex rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Kembali ke Dashboard
              </Link>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
