'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Wallet,
  CreditCard,
  Receipt,
  ArrowUpDown,
  CheckCircle2,
  BarChart3,
  XCircle,
  Plus,
  Trash2,
  Send,
  Check,
  X,
  Image as ImageIcon,
  Eye,
  ExternalLink,
  Search,
  Globe,
  ShoppingBag,
  Tag,
  RotateCcw,
  Pencil,
} from 'lucide-react';
import { formatDate, type PaginatedResponse } from '@erp/shared';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

type KeuanganTab =
  | 'toko'
  | 'edc'
  | 'pengeluaran'
  | 'cashflow'
  | 'verifikasi'
  | 'akumulasi';

interface BankItem {
  id: number;
  namaBank: string;
  jenis: string;
  noRekening: string;
  atasNama: string;
}

interface BankJenisItem {
  id: number;
  namaJenis: string;
}

interface KeuanganRow {
  id: number;
  branchId: number;
  tanggal: string;
  jenis: 'EDC' | 'Transfer' | 'Pengeluaran';
  sumber: string;
  namaPengirim: string | null;
  subtotal: number;
  keterangan: string | null;
  isChecked: boolean;
  mutasiBankId: number | null;
  creator?: { id: number; username: string } | null;
}

interface LaporanKeuanganRow {
  id: number;
  branchId: number;
  tanggal: string;
  penjualanWeb: number;
  marketplace: number;
  edcTransfer: number;
  diskon: number;
  returKonsumen: number;
  uangFisik: number;
  pengeluaran: number;
  setoran: number;
  bankId: number | null;
  linkBukti: string | null;
  fotoBukti: string | null;
  status: 'draft' | 'submitted' | 'approved' | 'revision';
  keteranganRevisi: string | null;
  branch?: { id: number; name: string };
  bank?: { id: number; namaBank: string; noRekening: string } | null;
  creator?: { id: number; username: string } | null;
  verifier?: { id: number; username: string } | null;
}

interface TokoResponse {
  summary: {
    tanggal: string;
    penjualanWeb: number;
    marketplace: number;
    edcTransfer: number;
    pengeluaran: number;
    diskon: number;
    returKonsumen: number;
    totalPenjualan: number;
    totalPengeluaran: number;
    uangFisik: number;
    setoran: number;
    saldoAkhir: number;
  };
  edcTransferList: KeuanganRow[];
  pengeluaranList: KeuanganRow[];
  pengeluaranJenis: { id: number; namaJenis: string }[];
  banks: BankItem[];
  laporan: LaporanKeuanganRow | null;
}

interface CashFlowRow {
  id: number;
  tanggal: string;
  bankId: number | null;
  bankNama: string;
  kategoriNama: string;
  jumlah: number;
  keterangan: string | null;
}

function formatRp(val: number): string {
  return `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(val || 0))}`;
}

function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function todayInput(): string {
  return formatLocalDate(new Date());
}

function startOfMonthInput(): string {
  const d = new Date();
  return formatLocalDate(new Date(d.getFullYear(), d.getMonth(), 1));
}

function daysAgoInput(days: number): string {
  return formatLocalDate(new Date(Date.now() - days * 24 * 60 * 60 * 1000));
}

const LAPORAN_BADGE: Record<string, { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  submitted: { label: 'Menunggu Verifikasi', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  approved: { label: 'Sudah Disetujui', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  revision: { label: 'Di Revisi', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export default function KeuanganPage() {
  const queryClient = useQueryClient();
  const { activeBranchId, hasPermission } = useAuth();
  const canVerify =
    hasPermission('verify_keuangan') || hasPermission('approve_keuangan');
  const canInput =
    hasPermission('input_keuangan') || hasPermission('manage_keuangan');

  const [tab, setTab] = useState<KeuanganTab>('toko');

  // ==================== TAB 1: KEUANGAN (DASHBOARD KEUANGAN) ====================
  const [tokoTanggal, setTokoTanggal] = useState(todayInput);
  const [submitBankId, setSubmitBankId] = useState('');
  const [submitLinkBukti, setSubmitLinkBukti] = useState('');
  const [submitFotoFile, setSubmitFotoFile] = useState<File | null>(null);
  const [submitPreviewUrl, setSubmitPreviewUrl] = useState<string | null>(null);

  // ==================== TAB 2: EDC & TRANSFER ====================
  const [edcTanggal, setEdcTanggal] = useState(todayInput);
  const [edcJenis, setEdcJenis] = useState<'EDC' | 'Transfer'>('Transfer');
  const [edcSumber, setEdcSumber] = useState('');
  const [edcPengirim, setEdcPengirim] = useState('');
  const [edcSubtotal, setEdcSubtotal] = useState('');
  const [edcKet, setEdcKet] = useState('');
  const [edcHistStart, setEdcHistStart] = useState(() => daysAgoInput(30));
  const [edcHistEnd, setEdcHistEnd] = useState(todayInput);
  const [edcHistJenis, setEdcHistJenis] = useState<'all' | 'EDC' | 'Transfer'>('all');
  const [edcHistBank, setEdcHistBank] = useState('');
  const [edcHistSearch, setEdcHistSearch] = useState('');
  const [edcHistPage, setEdcHistPage] = useState(1);

  // ==================== TAB 3: PENGELUARAN ====================
  const [expTanggal, setExpTanggal] = useState(todayInput);
  const [expSumber, setExpSumber] = useState('');
  const [expSubtotal, setExpSubtotal] = useState('');
  const [expKet, setExpKet] = useState('');
  const [expStart, setExpStart] = useState(() => daysAgoInput(30));
  const [expEnd, setExpEnd] = useState(todayInput);
  const [expChecked, setExpChecked] = useState<'all' | '0' | '1'>('all');
  const [expSumberFilter, setExpSumberFilter] = useState('');

  // ==================== TAB 4: CASH FLOW ====================
  const [cfStart, setCfStart] = useState(() => daysAgoInput(30));
  const [cfEnd, setCfEnd] = useState(todayInput);
  const [cfApplied, setCfApplied] = useState(() => ({
    start: daysAgoInput(30),
    end: todayInput(),
  }));
  const [cfSubTab, setCfSubTab] = useState<'cash-in' | 'cash-out'>('cash-in');
  const [cfTanggal, setCfTanggal] = useState(todayInput);
  const [cfBankId, setCfBankId] = useState('');
  const [cfKategoriId, setCfKategoriId] = useState('');
  const [cfJumlah, setCfJumlah] = useState('');
  const [cfKet, setCfKet] = useState('');

  // ==================== TAB 5: VERIFIKASI ====================
  const [verifStatus, setVerifStatus] = useState<'all' | 'submitted' | 'approved' | 'revision'>('submitted');
  const [approveTarget, setApproveTarget] = useState<LaporanKeuanganRow | null>(null);
  const [rejectTarget, setRejectTarget] = useState<LaporanKeuanganRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [verifToast, setVerifToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [buktiPreview, setBuktiPreview] = useState<{
    title: string;
    fotoBukti: string | null;
    linkBukti: string | null;
  } | null>(null);

  // ==================== TAB 6: AKUMULASI & TRACKING ====================
  const [akStart, setAkStart] = useState(startOfMonthInput);
  const [akEnd, setAkEnd] = useState(todayInput);
  const [uangAwalOpen, setUangAwalOpen] = useState(false);
  const [uangAwalTgl, setUangAwalTgl] = useState(todayInput);
  const [uangAwalVal, setUangAwalVal] = useState('0');
  const [trackingDetailTarget, setTrackingDetailTarget] = useState<{
    title: string;
    category: 'penjualan' | 'keuangan' | 'tunai';
    jenis?: string;
    sumber?: string;
  } | null>(null);

  function refreshAll() {
    queryClient.invalidateQueries({ queryKey: ['keuangan-toko'] });
    queryClient.invalidateQueries({ queryKey: ['keuangan-edc-history'] });
    queryClient.invalidateQueries({ queryKey: ['keuangan-laporan'] });
    queryClient.invalidateQueries({ queryKey: ['keuangan-cashflow'] });
    queryClient.invalidateQueries({ queryKey: ['keuangan-pengeluaran'] });
    queryClient.invalidateQueries({ queryKey: ['keuangan-akumulasi'] });
    queryClient.invalidateQueries({ queryKey: ['keuangan-tracking'] });
  }

  // ==================== QUERIES ====================
  const tokoQuery = useQuery({
    queryKey: ['keuangan-toko', activeBranchId, tokoTanggal],
    enabled: Boolean(activeBranchId),
    queryFn: () =>
      apiFetch<TokoResponse>(
        `/keuangan/toko?branchId=${activeBranchId ?? 1}&tanggal=${tokoTanggal}`,
      ),
  });

  const edcHistoryQuery = useQuery({
    queryKey: [
      'keuangan-edc-history',
      activeBranchId,
      edcHistStart,
      edcHistEnd,
      edcHistJenis,
      edcHistBank,
      edcHistSearch,
      edcHistPage,
    ],
    enabled: tab === 'edc' && Boolean(activeBranchId),
    queryFn: () => {
      const p = new URLSearchParams({
        branchId: String(activeBranchId ?? 1),
        jenis: edcHistJenis,
        page: String(edcHistPage),
        limit: '15',
      });
      if (edcHistStart) p.set('startDate', edcHistStart);
      if (edcHistEnd) p.set('endDate', edcHistEnd);
      if (edcHistBank) p.set('bank', edcHistBank);
      if (edcHistSearch.trim()) p.set('search', edcHistSearch.trim());
      return apiFetch<PaginatedResponse<KeuanganRow> & { totalNominal: number }>(
        `/keuangan/toko/edc-transfer-history?${p.toString()}`,
      );
    },
  });

  const pengeluaranQuery = useQuery({
    queryKey: ['keuangan-pengeluaran', activeBranchId, expStart, expEnd, expChecked, expSumberFilter],
    enabled: tab === 'pengeluaran',
    queryFn: () => {
      const p = new URLSearchParams({
        startDate: expStart,
        endDate: expEnd,
        checked: expChecked,
      });
      if (activeBranchId) p.set('branchId', String(activeBranchId));
      if (expSumberFilter) p.set('sumber', expSumberFilter);
      return apiFetch<{
        total: number;
        data: KeuanganRow[];
        jenisList: { id: number; namaJenis: string }[];
      }>(`/keuangan/pengeluaran?${p.toString()}`);
    },
  });

  const cashFlowQuery = useQuery({
    queryKey: ['keuangan-cashflow', activeBranchId, cfApplied.start, cfApplied.end],
    enabled: tab === 'cashflow' && Boolean(activeBranchId),
    queryFn: () =>
      apiFetch<{
        summary: {
          totalCashIn: number;
          totalCashOut: number;
          netCashFlow: number;
        };
        cashIn: CashFlowRow[];
        cashOut: CashFlowRow[];
        banks: BankItem[];
        bankJenis: BankJenisItem[];
      }>(
        `/keuangan/cash-flow?branchId=${activeBranchId ?? 1}&startDate=${cfApplied.start}&endDate=${cfApplied.end}`,
      ),
  });

  const laporanQuery = useQuery({
    queryKey: ['keuangan-laporan', activeBranchId, verifStatus],
    enabled: tab === 'verifikasi',
    queryFn: () => {
      const p = new URLSearchParams();
      if (activeBranchId) p.set('branchId', String(activeBranchId));
      if (verifStatus !== 'all') p.set('status', verifStatus);
      return apiFetch<PaginatedResponse<LaporanKeuanganRow>>(`/keuangan/laporan?${p.toString()}`);
    },
  });

  const akumulasiQuery = useQuery({
    queryKey: ['keuangan-akumulasi', activeBranchId, akStart, akEnd],
    enabled: tab === 'akumulasi' && Boolean(activeBranchId),
    queryFn: () =>
      apiFetch<{
        data: {
          tanggal: string;
          uangAwal: number;
          pembelian: number;
          penjualanWeb: number;
          penjualanMarketplace: number;
          penjualanEdcTransfer: number;
          cashIn: number;
          cashOut: number;
          pengeluaran: number;
          returKonsumen: number;
          pemasukan: number;
          uangAkhir: number;
        }[];
      }>(`/keuangan/akumulasi?branchId=${activeBranchId ?? 1}&startDate=${akStart}&endDate=${akEnd}`),
  });

  const trackingQuery = useQuery({
    queryKey: ['keuangan-tracking', activeBranchId, akStart, akEnd],
    enabled: tab === 'akumulasi' && Boolean(activeBranchId),
    queryFn: () =>
      apiFetch<{
        penjualanBySumber: { sumber: string; jumlahTransaksi: number; nilaiTransaksi: number }[];
        keuanganBySumber: {
          jenis: string;
          sumber: string;
          label: string;
          jumlahTransaksi: number;
          nilaiTransaksi: number;
        }[];
        tunaiSummary: {
          penjualanTunai: number;
          cashIn: number;
          cashInCount: number;
          cashOut: number;
          cashOutCount: number;
          pemasukan: number;
          pemasukanCount: number;
        };
      }>(`/keuangan/tracking?branchId=${activeBranchId ?? 1}&startDate=${akStart}&endDate=${akEnd}`),
  });

  const trackingDetailQuery = useQuery({
    queryKey: ['keuangan-tracking-detail', activeBranchId, akStart, akEnd, trackingDetailTarget],
    enabled: trackingDetailTarget !== null && Boolean(activeBranchId),
    queryFn: () => {
      const p = new URLSearchParams({
        branchId: String(activeBranchId ?? 1),
        startDate: akStart,
        endDate: akEnd,
        category: trackingDetailTarget!.category,
      });
      if (trackingDetailTarget?.jenis) p.set('jenis', trackingDetailTarget.jenis);
      if (trackingDetailTarget?.sumber) p.set('sumber', trackingDetailTarget.sumber);
      return apiFetch<{
        totalNilai: number;
        data: {
          id: number;
          tanggal: string;
          jenisTransaksi: string;
          sumber: string;
          keterangan: string;
          namaPengirim: string | null;
          jumlah: number;
        }[];
      }>(`/keuangan/tracking/detail?${p.toString()}`);
    },
  });

  // ==================== MUTATIONS ====================
  const submitLaporanMutation = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.append('branchId', String(activeBranchId ?? 1));
      fd.append('tanggal', tokoTanggal);
      if (submitBankId) fd.append('bankId', submitBankId);
      if (submitLinkBukti.trim()) fd.append('linkBukti', submitLinkBukti.trim());
      if (submitFotoFile) fd.append('fotoBukti', submitFotoFile);
      return apiFetch('/keuangan/toko/submit-laporan', {
        method: 'POST',
        body: fd,
      });
    },
    onSuccess: () => {
      refreshAll();
      setSubmitFotoFile(null);
      setSubmitPreviewUrl(null);
    },
  });

  const addEdcMutation = useMutation({
    mutationFn: () =>
      apiFetch('/keuangan/toko/edc-transfer', {
        method: 'POST',
        body: JSON.stringify({
          branchId: activeBranchId,
          tanggal: edcTanggal,
          jenis: edcJenis,
          sumber: edcSumber || 'BCA',
          namaPengirim: edcPengirim,
          subtotal: Number(edcSubtotal) || 0,
          keterangan: edcKet,
        }),
      }),
    onSuccess: () => {
      refreshAll();
      setEdcPengirim('');
      setEdcSubtotal('');
      setEdcKet('');
    },
  });

  const addExpMutation = useMutation({
    mutationFn: () =>
      apiFetch('/keuangan/toko/pengeluaran', {
        method: 'POST',
        body: JSON.stringify({
          branchId: activeBranchId,
          tanggal: expTanggal,
          sumber: expSumber || 'Operasional',
          subtotal: Number(expSubtotal) || 0,
          keterangan: expKet,
        }),
      }),
    onSuccess: () => {
      refreshAll();
      setExpSubtotal('');
      setExpKet('');
    },
  });

  const deleteTokoTxMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/keuangan/toko/transaksi/${id}`, { method: 'DELETE' }),
    onSuccess: refreshAll,
  });

  const toggleCheckExpMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/keuangan/pengeluaran/${id}/toggle-check`, { method: 'POST' }),
    onSuccess: refreshAll,
  });

  const addCashFlowMutation = useMutation({
    mutationFn: () => {
      const endpoint =
        cfSubTab === 'cash-in' ? '/keuangan/cash-flow/cash-in' : '/keuangan/cash-flow/cash-out';
      const jenisObj = (cashFlowQuery.data?.bankJenis ?? []).find(
        (j) => String(j.id) === cfKategoriId,
      );
      return apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          branchId: activeBranchId,
          tanggal: cfTanggal,
          bankId: Number(cfBankId) || cashFlowQuery.data?.banks[0]?.id || 1,
          bankJenisId: Number(cfKategoriId) || cashFlowQuery.data?.bankJenis[0]?.id || 1,
          kategori: jenisObj?.namaJenis ?? 'Operasional',
          jumlah: Number(cfJumlah) || 0,
          keterangan: cfKet.trim() || (cfSubTab === 'cash-in' ? 'Penambahan Dana' : 'Penarikan Dana'),
        }),
      });
    },
    onSuccess: () => {
      refreshAll();
      setCfJumlah('');
      setCfKet('');
    },
  });

  const deleteCashFlowMutation = useMutation({
    mutationFn: ({ id, type }: { id: number; type: 'cash-in' | 'cash-out' }) =>
      apiFetch(`/keuangan/cash-flow/${type}/${id}`, { method: 'DELETE' }),
    onSuccess: refreshAll,
  });

  const approveLaporanMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/keuangan/laporan/${id}/approve`, { method: 'POST' }),
    onSuccess: () => {
      refreshAll();
      setVerifToast({
        type: 'ok',
        text: `Laporan ${approveTarget ? formatDate(approveTarget.tanggal) : ''} berhasil disetujui.`,
      });
      setApproveTarget(null);
    },
    onError: (err: Error) => {
      setVerifToast({ type: 'err', text: err.message || 'Gagal menyetujui laporan' });
      setApproveTarget(null);
    },
  });

  const rejectLaporanMutation = useMutation({
    mutationFn: ({ id, keteranganRevisi }: { id: number; keteranganRevisi: string }) =>
      apiFetch(`/keuangan/laporan/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ keteranganRevisi }),
      }),
    onSuccess: () => {
      refreshAll();
      setVerifToast({
        type: 'ok',
        text: `Laporan ${rejectTarget ? formatDate(rejectTarget.tanggal) : ''} dikembalikan untuk revisi.`,
      });
      setRejectTarget(null);
      setRejectReason('');
    },
  });

  const setUangAwalMutation = useMutation({
    mutationFn: () =>
      apiFetch('/keuangan/akumulasi/uang-awal', {
        method: 'POST',
        body: JSON.stringify({
          branchId: activeBranchId,
          tanggal: uangAwalTgl,
          uangAwal: Number(uangAwalVal) || 0,
        }),
      }),
    onSuccess: () => {
      refreshAll();
      setUangAwalOpen(false);
    },
  });

  const TABS: {
    key: KeuanganTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { key: 'toko', label: 'Keuangan', icon: Wallet },
    { key: 'edc', label: 'EDC & Transfer', icon: CreditCard },
    { key: 'pengeluaran', label: 'Pengeluaran', icon: Receipt },
    { key: 'cashflow', label: 'Cash Flow', icon: ArrowUpDown },
    { key: 'verifikasi', label: 'Verifikasi', icon: CheckCircle2 },
    { key: 'akumulasi', label: 'Akumulasi Keuangan', icon: BarChart3 },
  ];

  const toko = tokoQuery.data;
  const banksList = toko?.banks ?? cashFlowQuery.data?.banks ?? [];

  return (
    <div className="space-y-4">
      {/* Navigation Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                tab === t.key
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: KEUANGAN (DASHBOARD KEUANGAN) ==================== */}
      {tab === 'toko' && (
        <div className="space-y-4">
          {/* Date Selector Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-semibold text-slate-700">Pilih Tanggal:</label>
              <input
                type="date"
                value={tokoTanggal}
                onChange={(e) => setTokoTanggal(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-amber-400"
              />
            </div>
            <div className="flex items-center gap-2">
              {toko?.laporan && (
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    LAPORAN_BADGE[toko.laporan.status]?.cls ?? ''
                  }`}
                >
                  Status: {LAPORAN_BADGE[toko.laporan.status]?.label ?? toko.laporan.status}
                </span>
              )}
              <span className="rounded-xl bg-slate-900 px-3 py-1 text-xs font-semibold text-white">
                {new Date(`${tokoTanggal}T00:00:00`).toLocaleDateString('id-ID', {
                  weekday: 'long',
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                })}
              </span>
            </div>
          </div>

          {toko?.laporan?.status === 'revision' && toko.laporan.keteranganRevisi && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              <strong>Catatan Revisi:</strong> {toko.laporan.keteranganRevisi}
            </div>
          )}

          {/* 6 Summary Cards (Exact match to ERP) */}
          {toko && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="flex items-center justify-between rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 p-4 text-white shadow-sm">
                <div>
                  <div className="text-[11px] font-semibold tracking-wider uppercase opacity-85">
                    Penjualan Web
                  </div>
                  <div className="mt-1 text-xl font-bold">{formatRp(toko.summary.penjualanWeb)}</div>
                  <div className="mt-1 text-[11px] opacity-80">WooCommerce verified</div>
                </div>
                <Globe className="h-8 w-8 opacity-75" />
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 p-4 text-white shadow-sm">
                <div>
                  <div className="text-[11px] font-semibold tracking-wider uppercase opacity-85">
                    Marketplace
                  </div>
                  <div className="mt-1 text-xl font-bold">{formatRp(toko.summary.marketplace)}</div>
                  <div className="mt-1 text-[11px] opacity-80">Tokopedia, Shopee, dll</div>
                </div>
                <ShoppingBag className="h-8 w-8 opacity-75" />
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-gradient-to-br from-sky-500 to-cyan-500 p-4 text-white shadow-sm">
                <div>
                  <div className="text-[11px] font-semibold tracking-wider uppercase opacity-85">
                    EDC &amp; Transfer
                  </div>
                  <div className="mt-1 text-xl font-bold">{formatRp(toko.summary.edcTransfer)}</div>
                  <div className="mt-1 text-[11px] opacity-80">Pembayaran non-tunai</div>
                </div>
                <CreditCard className="h-8 w-8 opacity-75" />
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 p-4 text-white shadow-sm">
                <div>
                  <div className="text-[11px] font-semibold tracking-wider uppercase opacity-85">
                    Pengeluaran Operasional
                  </div>
                  <div className="mt-1 text-xl font-bold">{formatRp(toko.summary.pengeluaran)}</div>
                  <div className="mt-1 text-[11px] opacity-80">Biaya operasional</div>
                </div>
                <Receipt className="h-8 w-8 opacity-75" />
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-gradient-to-br from-slate-500 to-slate-600 p-4 text-white shadow-sm">
                <div>
                  <div className="text-[11px] font-semibold tracking-wider uppercase opacity-85">
                    Diskon (Informasi)
                  </div>
                  <div className="mt-1 text-xl font-bold">{formatRp(toko.summary.diskon)}</div>
                  <div className="mt-1 text-[11px] opacity-80">Sudah terpotong otomatis</div>
                </div>
                <Tag className="h-8 w-8 opacity-75" />
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-gradient-to-br from-rose-500 to-red-500 p-4 text-white shadow-sm">
                <div>
                  <div className="text-[11px] font-semibold tracking-wider uppercase opacity-85">
                    Retur Konsumen
                  </div>
                  <div className="mt-1 text-xl font-bold">
                    {formatRp(toko.summary.returKonsumen)}
                  </div>
                  <div className="mt-1 text-[11px] opacity-80">Retur disetujui</div>
                </div>
                <RotateCcw className="h-8 w-8 opacity-75" />
              </div>
            </div>
          )}

          {/* Ringkasan Perhitungan Keuangan */}
          {toko && (
            <div className="rounded-2xl bg-gradient-to-br from-indigo-600 via-purple-600 to-indigo-700 p-5 text-white shadow-md">
              <h3 className="text-sm font-bold tracking-wide">Ringkasan Perhitungan Keuangan</h3>
              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Pemasukan */}
                <div className="space-y-2 rounded-xl bg-white/10 p-4 text-xs backdrop-blur-xs">
                  <div className="font-bold tracking-wider text-indigo-100 uppercase">Pemasukan</div>
                  <div className="flex justify-between">
                    <span className="opacity-85">Penjualan Web</span>
                    <span className="font-semibold">{formatRp(toko.summary.penjualanWeb)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-85">Marketplace</span>
                    <span className="font-semibold">{formatRp(toko.summary.marketplace)}</span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-emerald-400/25 px-2.5 py-1.5 font-bold">
                    <span>Total Penjualan</span>
                    <span>{formatRp(toko.summary.totalPenjualan)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-85">EDC &amp; Transfer</span>
                    <span className="font-semibold">{formatRp(toko.summary.edcTransfer)}</span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-sky-400/25 px-2.5 py-1.5 font-bold">
                    <span>Uang Fisik</span>
                    <span>{formatRp(toko.summary.uangFisik)}</span>
                  </div>
                </div>

                {/* Pengeluaran */}
                <div className="space-y-2 rounded-xl bg-white/10 p-4 text-xs backdrop-blur-xs">
                  <div className="font-bold tracking-wider text-indigo-100 uppercase">
                    Pengeluaran
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-85">Pengeluaran Ops</span>
                    <span className="font-semibold text-amber-200">
                      {formatRp(toko.summary.pengeluaran)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-85">Retur Konsumen</span>
                    <span className="font-semibold text-amber-200">
                      {formatRp(toko.summary.returKonsumen)}
                    </span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-rose-400/30 px-2.5 py-1.5 font-bold">
                    <span>Total Pengeluaran</span>
                    <span>{formatRp(toko.summary.totalPengeluaran)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-85">Diskon (Info)</span>
                    <span className="font-semibold">{formatRp(toko.summary.diskon)}</span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-emerald-400/25 px-2.5 py-1.5 font-bold">
                    <span>Setoran (Setelah Pengeluaran)</span>
                    <span>{formatRp(toko.summary.setoran)}</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-xl bg-white/15 py-3 text-center backdrop-blur-xs">
                <div className="text-[11px] font-semibold tracking-wider uppercase opacity-80">
                  Saldo Akhir
                </div>
                <div className="mt-0.5 text-2xl font-extrabold">
                  {formatRp(toko.summary.saldoAkhir)}
                </div>
              </div>
            </div>
          )}

          {/* Submit Laporan Harian */}
          {canInput && toko && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/70 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Submit Laporan Harian</h4>
                  <p className="text-[11px] text-slate-600">
                    Pastikan angka Total Penjualan, Uang Fisik, Setoran, dan Saldo Akhir sudah
                    sesuai serta lampirkan bukti foto mutasi/transfer.
                  </p>
                </div>
                {toko.laporan?.fotoBukti && (
                  <button
                    type="button"
                    onClick={() =>
                      setBuktiPreview({
                        title: `Bukti Setoran (${formatDate(tokoTanggal)})`,
                        fotoBukti: toko.laporan?.fotoBukti ?? null,
                        linkBukti: toko.laporan?.linkBukti ?? null,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 font-semibold text-amber-800 ring-1 ring-amber-300 hover:bg-amber-100"
                  >
                    <ImageIcon className="h-3.5 w-3.5" /> Lihat Bukti Tersimpan
                  </button>
                )}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-white p-3 sm:grid-cols-4">
                <div>
                  <div className="text-[10px] text-slate-400">Total Penjualan</div>
                  <div className="font-bold text-slate-900">
                    {formatRp(toko.summary.totalPenjualan)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Uang Fisik</div>
                  <div className="font-bold text-sky-700">{formatRp(toko.summary.uangFisik)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Setoran (Setelah Pengeluaran)</div>
                  <div className="font-bold text-emerald-700">
                    {formatRp(toko.summary.setoran)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Saldo Akhir</div>
                  <div className="font-bold text-indigo-700">
                    {formatRp(toko.summary.saldoAkhir)}
                  </div>
                </div>
              </div>

              {toko.laporan?.status !== 'approved' && (
                <>
                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">
                        Bank Setoran
                      </label>
                      <select
                        value={submitBankId}
                        onChange={(e) => setSubmitBankId(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                      >
                        <option value="">-- Pilih Bank Setoran --</option>
                        {toko.banks.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.namaBank} - {b.noRekening}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">
                        Upload Foto Bukti Mutasi / Transfer
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const f = e.target.files?.[0] ?? null;
                          setSubmitFotoFile(f);
                          setSubmitPreviewUrl(f ? URL.createObjectURL(f) : null);
                        }}
                        className="block w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 file:mr-2.5 file:rounded-lg file:border-0 file:bg-slate-900 file:px-2.5 file:py-1 file:text-[11px] file:font-semibold file:text-white"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">
                        Link / Catatan Bukti (Opsional)
                      </label>
                      <input
                        type="text"
                        value={submitLinkBukti}
                        onChange={(e) => setSubmitLinkBukti(e.target.value)}
                        placeholder="Link atau catatan tambahan..."
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                      />
                    </div>
                  </div>

                  {submitPreviewUrl && (
                    <div className="mt-3 flex items-center gap-3 rounded-xl border border-amber-200 bg-white p-2.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={submitPreviewUrl}
                        alt="Preview bukti"
                        className="h-16 w-16 rounded-lg object-cover ring-1 ring-slate-200"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold text-slate-800">
                          {submitFotoFile?.name}
                        </div>
                        <div className="text-[11px] text-slate-500">Siap diupload saat submit</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSubmitFotoFile(null);
                          setSubmitPreviewUrl(null);
                        }}
                        className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}

                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      disabled={submitLaporanMutation.isPending}
                      onClick={() => submitLaporanMutation.mutate()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {submitLaporanMutation.isPending ? 'Mengirim...' : 'Submit Laporan Harian'}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: EDC & TRANSFER (INPUT + RIWAYAT) ==================== */}
      {tab === 'edc' && (
        <div className="space-y-4">
          {canInput && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900">Input EDC / Transfer</h3>
              <div className="mt-3 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2 lg:grid-cols-5">
                <input
                  type="date"
                  value={edcTanggal}
                  onChange={(e) => setEdcTanggal(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2"
                />
                <select
                  value={edcJenis}
                  onChange={(e) => setEdcJenis(e.target.value as 'EDC' | 'Transfer')}
                  className="rounded-xl border border-slate-200 px-3 py-2"
                >
                  <option value="Transfer">Transfer</option>
                  <option value="EDC">EDC</option>
                </select>
                <select
                  value={edcSumber}
                  onChange={(e) => setEdcSumber(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2"
                >
                  <option value="">-- Pilih Bank --</option>
                  {banksList.map((b) => (
                    <option key={b.id} value={b.namaBank}>
                      {b.namaBank} ({b.jenis})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={edcPengirim}
                  onChange={(e) => setEdcPengirim(e.target.value)}
                  placeholder="Nama Pengirim (opsional)"
                  className="rounded-xl border border-slate-200 px-3 py-2"
                />
                <input
                  type="number"
                  min={0}
                  value={edcSubtotal}
                  onChange={(e) => setEdcSubtotal(e.target.value)}
                  placeholder="Nominal (Rp)"
                  className="rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="mt-2.5 flex gap-2 text-xs">
                <input
                  type="text"
                  value={edcKet}
                  onChange={(e) => setEdcKet(e.target.value)}
                  placeholder="Keterangan..."
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2"
                />
                <button
                  type="button"
                  disabled={!edcSubtotal || addEdcMutation.isPending}
                  onClick={() => addEdcMutation.mutate()}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" /> Simpan
                </button>
              </div>
            </div>
          )}

          {/* Riwayat EDC & Transfer */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Riwayat EDC &amp; Transfer</h3>
              <div className="text-xs font-bold text-sky-700">
                Total: {formatRp(edcHistoryQuery.data?.totalNominal ?? 0)}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 lg:grid-cols-5">
              <input
                type="date"
                value={edcHistStart}
                onChange={(e) => {
                  setEdcHistStart(e.target.value);
                  setEdcHistPage(1);
                }}
                className="rounded-xl border border-slate-200 px-3 py-1.5"
              />
              <input
                type="date"
                value={edcHistEnd}
                onChange={(e) => {
                  setEdcHistEnd(e.target.value);
                  setEdcHistPage(1);
                }}
                className="rounded-xl border border-slate-200 px-3 py-1.5"
              />
              <select
                value={edcHistJenis}
                onChange={(e) => {
                  setEdcHistJenis(e.target.value as 'all' | 'EDC' | 'Transfer');
                  setEdcHistPage(1);
                }}
                className="rounded-xl border border-slate-200 px-3 py-1.5"
              >
                <option value="all">Semua Jenis</option>
                <option value="Transfer">Transfer</option>
                <option value="EDC">EDC</option>
              </select>
              <select
                value={edcHistBank}
                onChange={(e) => {
                  setEdcHistBank(e.target.value);
                  setEdcHistPage(1);
                }}
                className="rounded-xl border border-slate-200 px-3 py-1.5"
              >
                <option value="">Semua Bank</option>
                {banksList.map((b) => (
                  <option key={b.id} value={b.namaBank}>
                    {b.namaBank}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={edcHistSearch}
                onChange={(e) => {
                  setEdcHistSearch(e.target.value);
                  setEdcHistPage(1);
                }}
                placeholder="Cari pengirim / keterangan..."
                className="rounded-xl border border-slate-200 px-3 py-1.5"
              />
            </div>

            <div className="mt-3 hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Tanggal</th>
                    <th className="px-3 py-2.5">Jenis</th>
                    <th className="px-3 py-2.5">Bank / Sumber</th>
                    <th className="px-3 py-2.5">Pengirim / Keterangan</th>
                    <th className="px-3 py-2.5 text-right">Nominal</th>
                    <th className="px-3 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(edcHistoryQuery.data?.data ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                        Belum ada riwayat EDC/Transfer pada filter ini.
                      </td>
                    </tr>
                  ) : (
                    (edcHistoryQuery.data?.data ?? []).map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-700">
                          {formatDate(r.tanggal)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              r.jenis === 'EDC'
                                ? 'bg-indigo-50 text-indigo-700'
                                : 'bg-sky-50 text-sky-700'
                            }`}
                          >
                            {r.jenis}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-900">{r.sumber}</td>
                        <td className="px-3 py-2.5 text-slate-600">
                          {r.namaPengirim ? `${r.namaPengirim}` : ''}
                          {r.namaPengirim && r.keterangan ? ' · ' : ''}
                          {r.keterangan ?? (!r.namaPengirim ? '-' : '')}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-bold text-slate-900">
                          {formatRp(r.subtotal)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {canInput && (
                            <button
                              type="button"
                              onClick={() => deleteTokoTxMutation.mutate(r.id)}
                              className="rounded p-1 text-rose-500 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-3 space-y-2 md:hidden">
              {(edcHistoryQuery.data?.data ?? []).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900">
                      {r.jenis} · {r.sumber}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {formatDate(r.tanggal)} · {r.namaPengirim ?? r.keterangan ?? '-'}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-bold text-slate-900">{formatRp(r.subtotal)}</span>
                    {canInput && (
                      <button
                        type="button"
                        onClick={() => deleteTokoTxMutation.mutate(r.id)}
                        className="text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {edcHistoryQuery.data?.meta && edcHistoryQuery.data.meta.totalPages > 1 && (
              <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Hal {edcHistoryQuery.data.meta.page} / {edcHistoryQuery.data.meta.totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={edcHistPage <= 1}
                    onClick={() => setEdcHistPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={edcHistPage >= edcHistoryQuery.data.meta.totalPages}
                    onClick={() => setEdcHistPage((p) => p + 1)}
                    className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 3: PENGELUARAN (INPUT + RIWAYAT) ==================== */}
      {tab === 'pengeluaran' && (() => {
        const expRows = pengeluaranQuery.data?.data ?? [];
        const checkedCount = expRows.filter((r) => r.isChecked).length;
        const uncheckedCount = expRows.length - checkedCount;
        return (
          <div className="space-y-4">
            {canInput && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
                <h3 className="text-sm font-bold text-slate-900">Input Pengeluaran Toko</h3>
                <div className="mt-3 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-3">
                  <input
                    type="date"
                    value={expTanggal}
                    onChange={(e) => setExpTanggal(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2"
                  />
                  <select
                    value={expSumber}
                    onChange={(e) => setExpSumber(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option value="">-- Jenis Pengeluaran --</option>
                    {(toko?.pengeluaranJenis ?? pengeluaranQuery.data?.jenisList ?? []).map((j) => (
                      <option key={j.id} value={j.namaJenis}>
                        {j.namaJenis}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={expSubtotal}
                    onChange={(e) => setExpSubtotal(e.target.value)}
                    placeholder="Nominal (Rp)"
                    className="rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div className="mt-2.5 flex gap-2 text-xs">
                  <input
                    type="text"
                    value={expKet}
                    onChange={(e) => setExpKet(e.target.value)}
                    placeholder="Keterangan pengeluaran..."
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2"
                  />
                  <button
                    type="button"
                    disabled={!expSubtotal || addExpMutation.isPending}
                    onClick={() => addExpMutation.mutate()}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-4 py-2 font-semibold text-white hover:bg-rose-700 disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" /> Simpan
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-3.5 shadow-sm">
                <div className="text-[11px] text-rose-700">Total Pengeluaran</div>
                <div className="mt-1 text-base font-bold text-rose-900">
                  {formatRp(pengeluaranQuery.data?.total ?? 0)}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <div className="text-[11px] text-slate-500">Jumlah Transaksi</div>
                <div className="mt-1 text-base font-bold text-slate-900">
                  {expRows.length} transaksi
                </div>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5 shadow-sm">
                <div className="text-[11px] text-emerald-700">Sudah Dicek (Audit)</div>
                <div className="mt-1 text-base font-bold text-emerald-900">
                  {checkedCount} transaksi
                </div>
              </div>
              <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5 shadow-sm">
                <div className="text-[11px] text-amber-700">Belum Dicek</div>
                <div className="mt-1 text-base font-bold text-amber-900">
                  {uncheckedCount} transaksi
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-4 text-xs shadow-sm">
              <input
                type="date"
                value={expStart}
                onChange={(e) => setExpStart(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5"
              />
              <input
                type="date"
                value={expEnd}
                onChange={(e) => setExpEnd(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5"
              />
              <select
                value={expSumberFilter}
                onChange={(e) => setExpSumberFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5"
              >
                <option value="">Semua Jenis</option>
                {(pengeluaranQuery.data?.jenisList ?? []).map((j) => (
                  <option key={j.id} value={j.namaJenis}>
                    {j.namaJenis}
                  </option>
                ))}
              </select>
              <select
                value={expChecked}
                onChange={(e) => setExpChecked(e.target.value as 'all' | '0' | '1')}
                className="rounded-xl border border-slate-200 px-3 py-1.5"
              >
                <option value="all">Semua Status Audit</option>
                <option value="0">Belum Dicek</option>
                <option value="1">Sudah Dicek</option>
              </select>
            </div>

            <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm md:block">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Tanggal</th>
                      <th className="px-4 py-3">Jenis Pengeluaran</th>
                      <th className="px-4 py-3">Keterangan</th>
                      <th className="px-4 py-3 text-right">Nominal</th>
                      <th className="px-4 py-3">Input Oleh</th>
                      <th className="px-4 py-3">Status Audit</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {expRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                          Tidak ada data pengeluaran pada periode ini.
                        </td>
                      </tr>
                    ) : (
                      expRows.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-700">
                            {formatDate(p.tanggal)}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-800">
                              {p.sumber}
                            </span>
                          </td>
                          <td className="max-w-[260px] px-4 py-3 text-slate-600">
                            {p.keterangan ?? '-'}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-rose-700">
                            {formatRp(p.subtotal)}
                          </td>
                          <td className="px-4 py-3 text-slate-500">
                            {p.creator?.username ?? '-'}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                p.isChecked
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {p.isChecked ? 'Sudah Dicek' : 'Belum Dicek'}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => toggleCheckExpMutation.mutate(p.id)}
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${
                                  p.isChecked
                                    ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                    : 'border border-slate-200 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <Check className="h-3.5 w-3.5" />
                                {p.isChecked ? 'Batalkan' : 'Dicek'}
                              </button>
                              {canInput && (
                                <button
                                  type="button"
                                  onClick={() => deleteTokoTxMutation.mutate(p.id)}
                                  className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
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
            </div>

            <div className="space-y-2 md:hidden">
              {expRows.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs shadow-sm"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900">
                      {p.sumber} · {formatDate(p.tanggal)}
                    </div>
                    <div className="truncate text-slate-500">{p.keterangan ?? '-'}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-bold text-rose-700">{formatRp(p.subtotal)}</span>
                    <button
                      type="button"
                      onClick={() => toggleCheckExpMutation.mutate(p.id)}
                      className={`rounded-lg px-2 py-1.5 ${
                        p.isChecked
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'border border-slate-200 text-slate-600'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* ==================== TAB 4: CASH FLOW (SESUAI ERP) ==================== */}
      {tab === 'cashflow' && (
        <div className="space-y-4">
          {/* Date Filter Bar */}
          <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 text-xs shadow-sm">
            <div>
              <label className="mb-1 block font-semibold text-slate-600">Tanggal Awal</label>
              <input
                type="date"
                value={cfStart}
                onChange={(e) => setCfStart(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-600">Tanggal Akhir</label>
              <input
                type="date"
                value={cfEnd}
                onChange={(e) => setCfEnd(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5"
              />
            </div>
            <button
              type="button"
              onClick={() => setCfApplied({ start: cfStart, end: cfEnd })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-700"
            >
              <Search className="h-3.5 w-3.5" /> Tampilkan
            </button>
          </div>

          {/* 3 Gradient KPI Cards */}
          {cashFlowQuery.data && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 p-4 text-white shadow-sm">
                <div className="text-[11px] font-semibold tracking-wider uppercase opacity-85">
                  Total Cash In
                </div>
                <div className="mt-1 text-xl font-bold">
                  {formatRp(cashFlowQuery.data.summary.totalCashIn)}
                </div>
              </div>
              <div className="rounded-2xl bg-gradient-to-br from-rose-500 to-orange-500 p-4 text-white shadow-sm">
                <div className="text-[11px] font-semibold tracking-wider uppercase opacity-85">
                  Total Cash Out
                </div>
                <div className="mt-1 text-xl font-bold">
                  {formatRp(cashFlowQuery.data.summary.totalCashOut)}
                </div>
              </div>
              <div className="rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 p-4 text-white shadow-sm">
                <div className="text-[11px] font-semibold tracking-wider uppercase opacity-85">
                  Net Cash Flow
                </div>
                <div className="mt-1 text-xl font-bold">
                  {formatRp(cashFlowQuery.data.summary.netCashFlow)}
                </div>
              </div>
            </div>
          )}

          {/* Sub-Tabs: Cash In vs Cash Out */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCfSubTab('cash-in')}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                cfSubTab === 'cash-in'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Penambahan Dana (Cash In)
            </button>
            <button
              type="button"
              onClick={() => setCfSubTab('cash-out')}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                cfSubTab === 'cash-out'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Penarikan Dana (Cash Out)
            </button>
          </div>

          {/* Form Penambahan / Penarikan Dana */}
          {canInput && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 text-xs shadow-sm">
              <h3 className="text-sm font-bold text-slate-900">
                {cfSubTab === 'cash-in' ? 'Form Penambahan Dana' : 'Form Penarikan Dana'}
              </h3>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Tanggal *</label>
                  <input
                    type="date"
                    value={cfTanggal}
                    onChange={(e) => setCfTanggal(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Bank *</label>
                  <select
                    value={cfBankId}
                    onChange={(e) => setCfBankId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option value="">-- Pilih Bank --</option>
                    {(cashFlowQuery.data?.banks ?? []).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.namaBank} ({b.jenis})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Kategori *</label>
                  <select
                    value={cfKategoriId}
                    onChange={(e) => setCfKategoriId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option value="">-- Pilih Kategori --</option>
                    {(cashFlowQuery.data?.bankJenis ?? []).map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.namaJenis}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">Jumlah (Rp) *</label>
                  <input
                    type="number"
                    min={1}
                    value={cfJumlah}
                    onChange={(e) => setCfJumlah(e.target.value)}
                    placeholder="Nominal..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={cfKet}
                  onChange={(e) => setCfKet(e.target.value)}
                  placeholder={
                    cfSubTab === 'cash-in'
                      ? 'Keterangan penambahan dana...'
                      : 'Keterangan penarikan dana...'
                  }
                  className="min-w-[220px] flex-1 rounded-xl border border-slate-200 px-3 py-2"
                />
                <button
                  type="button"
                  disabled={!cfJumlah || addCashFlowMutation.isPending}
                  onClick={() => addCashFlowMutation.mutate()}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-semibold text-white disabled:opacity-40 ${
                    cfSubTab === 'cash-in'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  <Plus className="h-4 w-4" />
                  {cfSubTab === 'cash-in' ? 'Simpan Cash In' : 'Simpan Cash Out'}
                </button>
              </div>
            </div>
          )}

          {/* Riwayat Cash In / Cash Out Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-4 py-3 text-sm font-bold text-slate-900">
              {cfSubTab === 'cash-in' ? 'Riwayat Penambahan Dana' : 'Riwayat Penarikan Dana'}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Bank</th>
                    <th className="px-4 py-3">Kategori</th>
                    <th className="px-4 py-3">Keterangan</th>
                    <th className="px-4 py-3 text-right">Jumlah</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(cfSubTab === 'cash-in'
                    ? (cashFlowQuery.data?.cashIn ?? [])
                    : (cashFlowQuery.data?.cashOut ?? [])
                  ).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        Belum ada data pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    (cfSubTab === 'cash-in'
                      ? (cashFlowQuery.data?.cashIn ?? [])
                      : (cashFlowQuery.data?.cashOut ?? [])
                    ).map((r, idx) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 text-slate-500">{idx + 1}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 font-medium">
                          {formatDate(r.tanggal)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{r.bankNama}</td>
                        <td className="px-4 py-2.5">{r.kategoriNama}</td>
                        <td className="px-4 py-2.5 text-slate-600">{r.keterangan ?? '-'}</td>
                        <td
                          className={`whitespace-nowrap px-4 py-2.5 text-right font-bold ${
                            cfSubTab === 'cash-in' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {formatRp(r.jumlah)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {canInput && (
                            <button
                              type="button"
                              onClick={() =>
                                deleteCashFlowMutation.mutate({ id: r.id, type: cfSubTab })
                              }
                              className="rounded p-1 text-rose-500 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 5: VERIFIKASI ==================== */}
      {tab === 'verifikasi' && (
        <div className="space-y-3">
          {verifToast && (
            <div
              className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
                verifToast.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              <span>{verifToast.text}</span>
              <button
                type="button"
                onClick={() => setVerifToast(null)}
                className="ml-3 rounded p-0.5 hover:bg-black/5"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            {(['submitted', 'approved', 'revision', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setVerifStatus(st)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                  verifStatus === st
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {st === 'all' ? 'Semua' : LAPORAN_BADGE[st].label}
              </button>
            ))}
          </div>

          <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Tanggal / Cabang</th>
                    <th className="px-3 py-3 text-right">Web + Mkt</th>
                    <th className="px-3 py-3 text-right">EDC / Transfer</th>
                    <th className="px-3 py-3 text-right">Keluar + Retur</th>
                    <th className="px-3 py-3 text-right">Setoran</th>
                    <th className="px-3 py-3">Bank &amp; Bukti</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(laporanQuery.data?.data ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                        Tidak ada laporan pada filter ini.
                      </td>
                    </tr>
                  ) : (
                    (laporanQuery.data?.data ?? []).map((lap) => {
                      const b = LAPORAN_BADGE[lap.status];
                      const hasBukti = Boolean(lap.fotoBukti || lap.linkBukti);
                      return (
                        <tr key={lap.id} className="hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-4 py-3">
                            <div className="font-semibold text-slate-900">
                              {formatDate(lap.tanggal)} · {lap.branch?.name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Oleh: {lap.creator?.username ?? '-'}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-slate-800">
                            {formatRp(lap.penjualanWeb + lap.marketplace)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-sky-700">
                            {formatRp(lap.edcTransfer)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-rose-700">
                            {formatRp(lap.pengeluaran + lap.returKonsumen)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right font-bold text-emerald-700">
                            {formatRp(lap.setoran)}
                          </td>
                          <td className="px-3 py-3">
                            <div className="text-[11px] font-medium text-slate-700">
                              {lap.bank?.namaBank ?? '-'}
                            </div>
                            {hasBukti ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setBuktiPreview({
                                    title: `Bukti Laporan ${formatDate(lap.tanggal)} · ${lap.branch?.name ?? ''}`,
                                    fotoBukti: lap.fotoBukti,
                                    linkBukti: lap.linkBukti,
                                  })
                                }
                                className="mt-1 inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
                              >
                                <Eye className="h-3 w-3" /> Lihat Bukti
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">Tanpa foto bukti</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${b.cls}`}
                            >
                              {b.label}
                            </span>
                            {lap.keteranganRevisi && (
                              <div className="mt-1 max-w-[140px] truncate text-[10px] text-rose-600">
                                {lap.keteranganRevisi}
                              </div>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            {canVerify && lap.status === 'submitted' ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setApproveTarget(lap)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Setujui
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectTarget(lap);
                                    setRejectReason('');
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                                >
                                  <XCircle className="h-3.5 w-3.5" /> Revisi
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                {lap.verifier ? `Verif: ${lap.verifier.username}` : '-'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-2.5 md:hidden">
            {(laporanQuery.data?.data ?? []).map((lap) => {
              const b = LAPORAN_BADGE[lap.status];
              const hasBukti = Boolean(lap.fotoBukti || lap.linkBukti);
              return (
                <div
                  key={lap.id}
                  className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {formatDate(lap.tanggal)} · {lap.branch?.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Oleh: {lap.creator?.username ?? '-'} · Bank: {lap.bank?.namaBank ?? '-'}
                      </div>
                    </div>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${b.cls}`}>
                      {b.label}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2.5 text-xs">
                    <div>
                      <div className="text-[10px] text-slate-400">Web + Mkt</div>
                      <div className="font-bold">{formatRp(lap.penjualanWeb + lap.marketplace)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">EDC/Transfer</div>
                      <div className="font-bold text-sky-700">{formatRp(lap.edcTransfer)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Keluar + Retur</div>
                      <div className="font-bold text-rose-700">
                        {formatRp(lap.pengeluaran + lap.returKonsumen)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Setoran</div>
                      <div className="font-bold text-emerald-700">{formatRp(lap.setoran)}</div>
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    {hasBukti ? (
                      <button
                        type="button"
                        onClick={() =>
                          setBuktiPreview({
                            title: `Bukti ${formatDate(lap.tanggal)}`,
                            fotoBukti: lap.fotoBukti,
                            linkBukti: lap.linkBukti,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-700"
                      >
                        <ImageIcon className="h-3.5 w-3.5" /> Lihat Bukti
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">Tanpa bukti</span>
                    )}
                    {canVerify && lap.status === 'submitted' && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setApproveTarget(lap)}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white"
                        >
                          Setujui
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectTarget(lap);
                            setRejectReason('');
                          }}
                          className="rounded-lg bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-700"
                        >
                          Revisi
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== TAB 6: AKUMULASI KEUANGAN & TRACKING ==================== */}
      {tab === 'akumulasi' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={akStart}
                onChange={(e) => setAkStart(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5"
              />
              <input
                type="date"
                value={akEnd}
                onChange={(e) => setAkEnd(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5"
              />
            </div>
            <button
              type="button"
              onClick={() => setUangAwalOpen(true)}
              className="rounded-xl bg-slate-900 px-3.5 py-2 font-semibold text-white"
            >
              Set Uang Awal Manual
            </button>
          </div>

          {/* Tracking Summary Cards */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase text-slate-600">
                  Tracking EDC &amp; Transfer (Klik untuk Detail)
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setTrackingDetailTarget({
                      title: 'Detail Semua EDC & Transfer',
                      category: 'keuangan',
                    })
                  }
                  className="text-[11px] font-semibold text-sky-700 hover:underline"
                >
                  Lihat Semua
                </button>
              </div>
              <div className="mt-2 divide-y divide-slate-100 text-xs">
                {(trackingQuery.data?.keuanganBySumber ?? [])
                  .filter((t) => t.jenis === 'EDC' || t.jenis === 'Transfer')
                  .map((t) => (
                    <button
                      key={t.label}
                      type="button"
                      onClick={() =>
                        setTrackingDetailTarget({
                          title: `Detail ${t.label}`,
                          category: 'keuangan',
                          jenis: t.jenis,
                          sumber: t.sumber,
                        })
                      }
                      className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left hover:bg-slate-50"
                    >
                      <span className="font-medium text-slate-900">
                        {t.label} ({t.jumlahTransaksi}x)
                      </span>
                      <span className="font-bold text-sky-700">{formatRp(t.nilaiTransaksi)}</span>
                    </button>
                  ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase text-slate-600">
                  Tracking Tunai / Kas (Klik untuk Detail)
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setTrackingDetailTarget({
                      title: 'Detail Pergerakan Kas Tunai',
                      category: 'tunai',
                    })
                  }
                  className="text-[11px] font-semibold text-sky-700 hover:underline"
                >
                  Lihat Rincian Kas
                </button>
              </div>
              {trackingQuery.data?.tunaiSummary && (
                <div className="mt-2 divide-y divide-slate-100 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setTrackingDetailTarget({
                        title: 'Detail Pergerakan Kas Tunai',
                        category: 'tunai',
                      })
                    }
                    className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left hover:bg-slate-50"
                  >
                    <span className="font-medium text-slate-700">
                      Penjualan Tunai (Web/Manual - EDC/Transfer)
                    </span>
                    <span className="font-bold text-emerald-700">
                      {formatRp(trackingQuery.data.tunaiSummary.penjualanTunai)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTrackingDetailTarget({
                        title: 'Detail Cash In & Pemasukan',
                        category: 'tunai',
                      })
                    }
                    className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left hover:bg-slate-50"
                  >
                    <span className="font-medium text-slate-700">
                      Cash In ({trackingQuery.data.tunaiSummary.cashInCount}x) + Pemasukan (
                      {trackingQuery.data.tunaiSummary.pemasukanCount}x)
                    </span>
                    <span className="font-bold text-sky-700">
                      {formatRp(
                        trackingQuery.data.tunaiSummary.cashIn +
                          trackingQuery.data.tunaiSummary.pemasukan,
                      )}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTrackingDetailTarget({
                        title: 'Detail Cash Out',
                        category: 'tunai',
                      })
                    }
                    className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left hover:bg-slate-50"
                  >
                    <span className="font-medium text-slate-700">
                      Cash Out ({trackingQuery.data.tunaiSummary.cashOutCount}x)
                    </span>
                    <span className="font-bold text-rose-700">
                      -{formatRp(trackingQuery.data.tunaiSummary.cashOut)}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase text-slate-600">
                  Tracking Pengeluaran (Klik untuk Detail)
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setTrackingDetailTarget({
                      title: 'Detail Semua Pengeluaran',
                      category: 'keuangan',
                      jenis: 'Pengeluaran',
                    })
                  }
                  className="text-[11px] font-semibold text-sky-700 hover:underline"
                >
                  Lihat Semua
                </button>
              </div>
              <div className="mt-2 divide-y divide-slate-100 text-xs">
                {(trackingQuery.data?.keuanganBySumber ?? [])
                  .filter((t) => t.jenis === 'Pengeluaran')
                  .map((t) => (
                    <button
                      key={t.label}
                      type="button"
                      onClick={() =>
                        setTrackingDetailTarget({
                          title: `Detail Pengeluaran: ${t.sumber}`,
                          category: 'keuangan',
                          jenis: 'Pengeluaran',
                          sumber: t.sumber,
                        })
                      }
                      className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left hover:bg-slate-50"
                    >
                      <span className="font-medium text-slate-900">
                        {t.sumber} ({t.jumlahTransaksi}x)
                      </span>
                      <span className="font-bold text-rose-700">{formatRp(t.nilaiTransaksi)}</span>
                    </button>
                  ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="text-xs font-bold uppercase text-slate-600">
                Tracking Penjualan per Sumber (Klik untuk Detail)
              </h3>
              <div className="mt-2 divide-y divide-slate-100 text-xs">
                {(trackingQuery.data?.penjualanBySumber ?? []).map((t) => (
                  <button
                    key={t.sumber}
                    type="button"
                    onClick={() =>
                      setTrackingDetailTarget({
                        title: `Detail Penjualan: ${t.sumber}`,
                        category: 'penjualan',
                        sumber: t.sumber,
                      })
                    }
                    className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left hover:bg-slate-50"
                  >
                    <span className="font-medium text-slate-900">
                      {t.sumber} ({t.jumlahTransaksi}x)
                    </span>
                    <span className="font-bold text-emerald-700">
                      {formatRp(t.nilaiTransaksi)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {(() => {
            const akRows = akumulasiQuery.data?.data ?? [];
            const sumUangAwal = akRows.length > 0 ? akRows[akRows.length - 1].uangAwal : 0;
            const sumUangAkhir = akRows.length > 0 ? akRows[0].uangAkhir : 0;
            const sumPembelian = akRows.reduce((s, r) => s + r.pembelian, 0);
            const sumPenjualan = akRows.reduce(
              (s, r) => s + r.penjualanWeb + r.penjualanMarketplace,
              0,
            );
            const sumRetur = akRows.reduce((s, r) => s + r.returKonsumen, 0);
            const sumPemasukan = akRows.reduce((s, r) => s + r.pemasukan, 0);
            const sumPengeluaran = akRows.reduce((s, r) => s + r.pengeluaran, 0);

            return (
              <div className="space-y-4">
                {/* 7 Summary Cards (ERP Style) */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                  <div className="rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 p-3.5 text-white shadow-sm">
                    <div className="text-[10px] font-bold tracking-wider uppercase opacity-85">
                      Uang Awal
                    </div>
                    <div className="mt-1 text-sm font-extrabold">{formatRp(sumUangAwal)}</div>
                  </div>
                  <div className="rounded-2xl bg-gradient-to-br from-rose-500 to-red-600 p-3.5 text-white shadow-sm">
                    <div className="text-[10px] font-bold tracking-wider uppercase opacity-85">
                      Pembelian
                    </div>
                    <div className="mt-1 text-sm font-extrabold">{formatRp(sumPembelian)}</div>
                  </div>
                  <div className="rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 p-3.5 text-white shadow-sm">
                    <div className="text-[10px] font-bold tracking-wider uppercase opacity-85">
                      Penjualan
                    </div>
                    <div className="mt-1 text-sm font-extrabold">{formatRp(sumPenjualan)}</div>
                  </div>
                  <div className="rounded-2xl bg-gradient-to-br from-pink-500 to-rose-500 p-3.5 text-white shadow-sm">
                    <div className="text-[10px] font-bold tracking-wider uppercase opacity-85">
                      Retur Konsumen
                    </div>
                    <div className="mt-1 text-sm font-extrabold">{formatRp(sumRetur)}</div>
                  </div>
                  <div className="rounded-2xl bg-gradient-to-br from-sky-500 to-cyan-500 p-3.5 text-white shadow-sm">
                    <div className="text-[10px] font-bold tracking-wider uppercase opacity-85">
                      Pemasukan
                    </div>
                    <div className="mt-1 text-sm font-extrabold">{formatRp(sumPemasukan)}</div>
                  </div>
                  <div className="rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 p-3.5 text-white shadow-sm">
                    <div className="text-[10px] font-bold tracking-wider uppercase opacity-85">
                      Pengeluaran
                    </div>
                    <div className="mt-1 text-sm font-extrabold">{formatRp(sumPengeluaran)}</div>
                  </div>
                  <div className="rounded-2xl bg-gradient-to-br from-teal-500 to-cyan-600 p-3.5 text-white shadow-sm">
                    <div className="text-[10px] font-bold tracking-wider uppercase opacity-85">
                      Uang Akhir
                    </div>
                    <div className="mt-1 text-sm font-extrabold">{formatRp(sumUangAkhir)}</div>
                  </div>
                </div>

                {/* Separated Akumulasi Table */}
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="bg-emerald-600 text-[11px] font-bold tracking-wider text-white uppercase">
                        <tr>
                          <th className="border-r border-emerald-500/50 px-3 py-3">Tanggal</th>
                          <th className="border-r border-emerald-500/50 px-3 py-3 text-right">
                            Uang Awal
                          </th>
                          <th className="border-r border-emerald-500/50 px-3 py-3 text-right">
                            Pembelian
                          </th>
                          <th className="border-r border-emerald-500/50 px-3 py-3 text-right">
                            Penjualan
                          </th>
                          <th className="border-r border-emerald-500/50 px-3 py-3 text-right">
                            Retur
                          </th>
                          <th className="border-r border-emerald-500/50 px-3 py-3 text-right">
                            Pemasukan
                          </th>
                          <th className="border-r border-emerald-500/50 px-3 py-3 text-right">
                            Pengeluaran
                          </th>
                          <th className="border-r border-emerald-500/50 px-3 py-3 text-right">
                            Cash In
                          </th>
                          <th className="border-r border-emerald-500/50 px-3 py-3 text-right">
                            Cash Out
                          </th>
                          <th className="border-r border-emerald-500/50 px-3 py-3 text-right">
                            Uang Akhir
                          </th>
                          <th className="px-3 py-3 text-center">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {akRows.length === 0 ? (
                          <tr>
                            <td colSpan={11} className="px-4 py-10 text-center text-slate-400">
                              Tidak ada data akumulasi pada periode ini.
                            </td>
                          </tr>
                        ) : (
                          akRows.map((a) => {
                            const totalPenjualan = a.penjualanWeb + a.penjualanMarketplace;
                            return (
                              <tr key={a.tanggal} className="hover:bg-slate-50/80">
                                <td className="border-r border-slate-200 px-3 py-2.5 whitespace-nowrap">
                                  <span className="inline-block rounded-lg bg-sky-500 px-2.5 py-1 text-[11px] font-bold text-white">
                                    {formatDate(a.tanggal)}
                                  </span>
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2.5 text-right font-semibold text-slate-800 whitespace-nowrap">
                                  {formatRp(a.uangAwal)}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2.5 text-right font-semibold text-rose-600 whitespace-nowrap">
                                  - {formatRp(a.pembelian)}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2.5 text-right font-semibold text-emerald-600 whitespace-nowrap">
                                  + {formatRp(totalPenjualan)}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2.5 text-right font-semibold text-rose-600 whitespace-nowrap">
                                  - {formatRp(a.returKonsumen)}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2.5 text-right font-semibold text-sky-600 whitespace-nowrap">
                                  + {formatRp(a.pemasukan)}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2.5 text-right font-semibold text-rose-600 whitespace-nowrap">
                                  - {formatRp(a.pengeluaran)}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2.5 text-right font-semibold text-emerald-600 whitespace-nowrap">
                                  + {formatRp(a.cashIn)}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2.5 text-right font-semibold text-rose-600 whitespace-nowrap">
                                  - {formatRp(a.cashOut)}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2.5 text-right font-bold text-sky-700 whitespace-nowrap">
                                  {formatRp(a.uangAkhir)}
                                </td>
                                <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                  <button
                                    type="button"
                                    title="Edit Uang Awal Manual"
                                    onClick={() => {
                                      setUangAwalTgl(a.tanggal.slice(0, 10));
                                      setUangAwalVal(String(a.uangAwal));
                                      setUangAwalOpen(true);
                                    }}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-slate-900 hover:bg-amber-500"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Formula Info Box */}
                <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-2xs">
                  <div className="font-bold text-slate-800">Informasi Perhitungan</div>
                  <div className="mt-1">
                    <strong>Formula:</strong> Uang Awal - Pembelian + Penjualan - Retur Konsumen +
                    Pemasukan - Pengeluaran + Cash In - Cash Out = Uang Akhir
                  </div>
                  <div className="mt-0.5 text-slate-500">
                    <strong>Catatan:</strong> Uang akhir hari ini akan menjadi uang awal untuk hari
                    berikutnya secara otomatis
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Modal Konfirmasi Approve */}
      {approveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Konfirmasi Setujui Laporan</h3>
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-3">
              <p className="text-slate-600">
                Pastikan nominal dan bukti mutasi sudah sesuai sebelum menyetujui laporan{' '}
                <strong>
                  {formatDate(approveTarget.tanggal)} · {approveTarget.branch?.name}
                </strong>
                .
              </p>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3">
                <div>
                  <div className="text-[10px] text-slate-400">Web + Marketplace</div>
                  <div className="font-bold text-slate-900">
                    {formatRp(approveTarget.penjualanWeb + approveTarget.marketplace)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">EDC / Transfer</div>
                  <div className="font-bold text-sky-700">
                    {formatRp(approveTarget.edcTransfer)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Keluar + Retur</div>
                  <div className="font-bold text-rose-700">
                    {formatRp(approveTarget.pengeluaran + approveTarget.returKonsumen)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Setoran Bersih</div>
                  <div className="font-bold text-emerald-700">
                    {formatRp(approveTarget.setoran)}
                  </div>
                </div>
              </div>
              {!approveTarget.fotoBukti && !approveTarget.linkBukti && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800">
                  <strong>Perhatian:</strong> Laporan ini belum melampirkan foto atau link bukti
                  setoran.
                </div>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setApproveTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-medium text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={approveLaporanMutation.isPending}
                  onClick={() => approveLaporanMutation.mutate(approveTarget.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {approveLaporanMutation.isPending ? 'Menyetujui...' : 'Ya, Setujui Laporan'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Reject Laporan */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl text-xs">
            <h3 className="text-base font-bold text-slate-900">Revisi Laporan Harian</h3>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Alasan revisi..."
              className="mt-3 w-full rounded-xl border border-slate-200 p-3 outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!rejectReason.trim()}
                onClick={() =>
                  rejectLaporanMutation.mutate({
                    id: rejectTarget.id,
                    keteranganRevisi: rejectReason,
                  })
                }
                className="rounded-xl bg-rose-600 px-4 py-2 font-semibold text-white"
              >
                Kirim Revisi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Set Uang Awal */}
      {uangAwalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl text-xs">
            <h3 className="text-base font-bold text-slate-900">Set Uang Awal Manual</h3>
            <div className="mt-3 space-y-2.5">
              <input
                type="date"
                value={uangAwalTgl}
                onChange={(e) => setUangAwalTgl(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
              <input
                type="number"
                value={uangAwalVal}
                onChange={(e) => setUangAwalVal(e.target.value)}
                placeholder="Nominal Uang Awal (Rp)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUangAwalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => setUangAwalMutation.mutate()}
                className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Preview Bukti */}
      {buktiPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">{buktiPreview.title}</h3>
              <button
                type="button"
                onClick={() => setBuktiPreview(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {buktiPreview.fotoBukti ? (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`${API_URL}/keuangan/bukti/${encodeURIComponent(buktiPreview.fotoBukti)}`}
                    alt="Foto bukti mutasi"
                    className="max-h-[60vh] w-full object-contain"
                  />
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-slate-400">
                  Tidak ada file foto yang diupload.
                </div>
              )}
              {buktiPreview.linkBukti && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] font-semibold text-slate-500">
                    Link / Catatan Bukti
                  </div>
                  {buktiPreview.linkBukti.startsWith('http') ? (
                    <a
                      href={buktiPreview.linkBukti}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline"
                    >
                      {buktiPreview.linkBukti} <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    <div className="mt-1 text-slate-800">{buktiPreview.linkBukti}</div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Detail Tracking Transaksi */}
      {trackingDetailTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-sm">
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-2xl bg-white p-5 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{trackingDetailTarget.title}</h3>
                <p className="text-slate-500">
                  Periode {akStart} s/d {akEnd} · Total:{' '}
                  <strong className="text-slate-900">
                    {formatRp(trackingDetailQuery.data?.totalNilai ?? 0)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTrackingDetailTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex-1 overflow-y-auto">
              {trackingDetailQuery.isLoading ? (
                <div className="py-10 text-center text-slate-400">Memuat detail transaksi...</div>
              ) : (trackingDetailQuery.data?.data ?? []).length === 0 ? (
                <div className="py-10 text-center text-slate-400">
                  Tidak ada rincian transaksi pada periode ini.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5">Tanggal</th>
                        <th className="px-3 py-2.5">Jenis</th>
                        <th className="px-3 py-2.5">Sumber / Bank</th>
                        <th className="px-3 py-2.5">Pengirim / Keterangan</th>
                        <th className="px-3 py-2.5 text-right">Nominal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(trackingDetailQuery.data?.data ?? []).map((row, idx) => (
                        <tr key={`${row.id}-${idx}`} className="hover:bg-slate-50">
                          <td className="whitespace-nowrap px-3 py-2 font-medium">
                            {formatDate(row.tanggal)}
                          </td>
                          <td className="px-3 py-2">{row.jenisTransaksi}</td>
                          <td className="px-3 py-2 font-semibold text-slate-900">{row.sumber}</td>
                          <td className="px-3 py-2 text-slate-600">
                            {row.namaPengirim ? `${row.namaPengirim} · ` : ''}
                            {row.keterangan}
                          </td>
                          <td
                            className={`whitespace-nowrap px-3 py-2 text-right font-bold ${
                              row.jumlah < 0 ? 'text-rose-700' : 'text-slate-900'
                            }`}
                          >
                            {formatRp(row.jumlah)}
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
