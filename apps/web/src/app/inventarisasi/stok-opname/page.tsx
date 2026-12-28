'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import {
  Plus,
  Search,
  Play,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  ScanBarcode,
  ClipboardList,
  UserCheck,
  Trash2,
  Send,
  X,
  Upload,
  Download,
  Minus,
  Check,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { formatDate, type PaginatedResponse } from '@erp/shared';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';

type OpnameStatus = 'draft' | 'collecting' | 'pending_approval' | 'approved' | 'rejected';
type DiffFilter = 'all' | 'selisih' | 'plus' | 'minus';

interface OpnameRow {
  id: number;
  branchId: number;
  namaOpname: string;
  tanggal: string;
  status: OpnameStatus;
  notes: string | null;
  branch?: { id: number; name: string };
  creator?: { id: number; username: string };
  verifier?: { id: number; username: string } | null;
  _count?: { details: number; tempScans: number; userInputs: number };
}

interface OpnameDetailRow {
  id: number;
  barangId: number;
  stokSistem: number;
  stokFisik: number;
  selisih: number;
  hargaJual: number;
  keterangan: string | null;
  adjustedAt?: string | null;
  stokFisikAkhir?: number | null;
  analisis?: {
    pembelian: number;
    penjualan: number;
    returKonsumen: number;
    returSupplier: number;
    penyesuaianTerakhir: number | null;
    sisaSeharusnya: number;
  };
  barang: {
    id: number;
    sku: string;
    msku: string | null;
    nama: string;
    stok: number;
    warna?: { nama: string } | null;
    ukuran?: { nama: string } | null;
  };
}

interface TempScanRow {
  id: number;
  barangId: number;
  stokFisik: number;
  scanTimestamp: string;
  barang: {
    id: number;
    sku: string;
    nama: string;
    warna?: { nama: string } | null;
    ukuran?: { nama: string } | null;
  };
}

interface UserInputRow {
  id: number;
  barangId: number;
  stokFisik: number;
  catatan: string | null;
  user: { id: number; username: string };
  barang: { id: number; sku: string; nama: string };
}

interface OpnameWorkspaceData {
  opname: OpnameRow;
  summary: {
    totalDetails: number;
    totalSelisihItems: number;
    matchedCount: number;
    plusCount: number;
    minusCount: number;
    plusQty?: number;
    minusQty?: number;
    totalSelisihQty?: number;
    plusValue: number;
    minusValue: number;
    totalSelisihValue?: number;
    tempScansCount: number;
    totalTempScanQty: number;
    pendingInputsCount: number;
  };
  details: OpnameDetailRow[];
  detailsMeta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  tempScans: TempScanRow[];
  pendingInputs: UserInputRow[];
}

interface ScanCatalogItem {
  id: number;
  sku: string;
  msku: string | null;
  nama: string;
}

interface OfflineScanItem {
  localId: string;
  barangId?: number;
  sku: string;
  nama: string;
  stokFisik: number;
}

interface CariBarangItem {
  id: number;
  sku: string;
  nama: string;
  varian: string | null;
}

const STATUS_BADGE: Record<OpnameStatus, { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  collecting: { label: 'Collecting / Scan', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  pending_approval: { label: 'Menunggu Approval', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  approved: { label: 'Disetujui', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { label: 'Ditolak', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

function formatRp(val: number): string {
  return `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(val || 0))}`;
}

function todayInput(): string {
  return new Date().toISOString().slice(0, 10);
}

function parseImportText(raw: string): { sku: string; qty: number }[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const items: { sku: string; qty: number }[] = [];
  for (const line of lines) {
    const parts = line.split(/[,;\t]+/).map((p) => p.trim().replace(/^"|"$/g, ''));
    if (!parts[0]) continue;
    if (parts[0].toLowerCase() === 'sku') continue; // skip header
    const qty = Math.max(1, Number(parts[1]) || 1);
    items.push({ sku: parts[0], qty });
  }
  return items;
}

export default function StokOpnamePage() {
  const queryClient = useQueryClient();
  const { user, activeBranchId } = useAuth();
  const isAdminOrOwner = ['admin', 'owner', 'superadmin'].includes(
    (user?.roleName ?? '').toLowerCase(),
  );
  const scannerRef = useRef<HTMLInputElement>(null);

  // List states
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OpnameStatus>('all');
  const [listPage, setListPage] = useState(1);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [namaOpname, setNamaOpname] = useState('');
  const [tanggal, setTanggal] = useState(todayInput());
  const [notes, setNotes] = useState('');
  const [createError, setCreateError] = useState('');

  // Workspace states
  const [activeId, setActiveId] = useState<number | null>(null);
  const [wsTab, setWsTab] = useState<'scan' | 'details' | 'review'>('scan');
  const [detailSearch, setDetailSearch] = useState('');
  const [diffFilter, setDiffFilter] = useState<DiffFilter>('all');
  const [detailPage, setDetailPage] = useState(1);

  // Scanner states & Offline Queue
  const [scanInput, setScanInput] = useState('');
  const [scanFeedback, setScanFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [offlineQueue, setOfflineQueue] = useState<OfflineScanItem[]>([]);
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);

  // Inline detail edit & selective adjustment
  const [editingDetailId, setEditingDetailId] = useState<number | null>(null);
  const [editFisikVal, setEditFisikVal] = useState('0');
  const [selectedAdjustments, setSelectedAdjustments] = useState<Record<number, number>>({});
  const [adjustFeedback, setAdjustFeedback] = useState<string | null>(null);
  const [excelBusy, setExcelBusy] = useState(false);
  const reviewExcelInputRef = useRef<HTMLInputElement | null>(null);
  const [historyModal, setHistoryModal] = useState<{
    barangId: number;
    nama: string;
    sku: string;
    type:
      | 'log'
      | 'pembelian'
      | 'penjualan'
      | 'retur_konsumen'
      | 'retur_supplier'
      | 'opname_terakhir';
    title: string;
  } | null>(null);

  // Import modal
  const [importOpen, setImportOpen] = useState(false);
  const [importRaw, setImportRaw] = useState('');
  const [importResult, setImportResult] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: ['stok-opname-list', activeBranchId, statusFilter, search, listPage],
    queryFn: () => {
      const params = new URLSearchParams();
      if (activeBranchId) params.set('branchId', String(activeBranchId));
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      params.set('page', String(listPage));
      params.set('limit', '20');
      return apiFetch<PaginatedResponse<OpnameRow>>(
        `/inventarisasi/stok-opname?${params.toString()}`,
      );
    },
  });

  const wsQuery = useQuery({
    queryKey: ['stok-opname-ws', activeId, wsTab, detailSearch, diffFilter, detailPage],
    enabled: activeId !== null,
    queryFn: () => {
      const includeDetails = isAdminOrOwner && wsTab === 'details';
      const params = new URLSearchParams({
        includeDetails: includeDetails ? 'true' : 'false',
      });
      if (includeDetails) {
        if (detailSearch.trim()) params.set('search', detailSearch.trim());
        params.set('diffFilter', diffFilter);
        params.set('page', String(detailPage));
        params.set('limit', '50');
      }
      return apiFetch<OpnameWorkspaceData>(
        `/inventarisasi/stok-opname/${activeId}?${params.toString()}`,
      );
    },
  });

  const itemHistoryQuery = useQuery({
    queryKey: ['opname-item-history', activeId, historyModal?.barangId, historyModal?.type],
    enabled: activeId !== null && historyModal !== null,
    queryFn: () =>
      apiFetch<{
        barang: { id: number; sku: string; nama: string };
        rows: {
          id: number;
          tanggal: string | null;
          ref: string;
          keterangan: string;
          qtyLabel: string;
          extra: string;
        }[];
      }>(
        `/inventarisasi/stok-opname/${activeId}/item-history?barangId=${historyModal!.barangId}&type=${historyModal!.type}`,
      ),
  });

  const scanCatalogQuery = useQuery({
    queryKey: ['opname-scan-catalog', activeId],
    enabled: activeId !== null,
    staleTime: 30 * 60 * 1000,
    initialData: () => {
      if (typeof window === 'undefined') return undefined;
      try {
        const cached = localStorage.getItem(`opname-catalog-branch-${activeBranchId ?? 1}`);
        return cached ? (JSON.parse(cached) as ScanCatalogItem[]) : undefined;
      } catch {
        return undefined;
      }
    },
    queryFn: async () => {
      try {
        const items = await apiFetch<ScanCatalogItem[]>(
          `/inventarisasi/stok-opname/${activeId}/scan-catalog`,
        );
        try {
          localStorage.setItem(
            `opname-catalog-branch-${activeBranchId ?? 1}`,
            JSON.stringify(items),
          );
        } catch {
          // ignore storage quota errors
        }
        return items;
      } catch (err) {
        try {
          const cached = localStorage.getItem(`opname-catalog-branch-${activeBranchId ?? 1}`);
          if (cached) return JSON.parse(cached) as ScanCatalogItem[];
        } catch {
          // ignore parse errors
        }
        throw err;
      }
    },
  });

  const catalogItems = scanCatalogQuery.data ?? [];

  const catalogByCode = useMemo(() => {
    const map = new Map<string, ScanCatalogItem>();
    for (const item of catalogItems) {
      if (item.sku) map.set(item.sku.trim().toLowerCase(), item);
      if (item.msku && !map.has(item.msku.trim().toLowerCase())) {
        map.set(item.msku.trim().toLowerCase(), item);
      }
    }
    return map;
  }, [catalogItems]);

  const localSearchResults = useMemo(() => {
    const q = scanInput.trim().toLowerCase();
    if (!q || catalogItems.length === 0) return [];
    const results: ScanCatalogItem[] = [];
    for (const item of catalogItems) {
      if (
        item.sku.toLowerCase().includes(q) ||
        (item.msku && item.msku.toLowerCase().includes(q)) ||
        item.nama.toLowerCase().includes(q)
      ) {
        results.push(item);
        if (results.length >= 30) break;
      }
    }
    return results;
  }, [catalogItems, scanInput]);

  // Fallback remote search only if local catalog has not loaded yet
  const searchBarangQuery = useQuery({
    queryKey: ['cari-barang-opname', activeBranchId, scanInput],
    enabled:
      activeId !== null &&
      wsTab === 'scan' &&
      catalogItems.length === 0 &&
      scanInput.trim().length >= 1,
    queryFn: () => {
      const params = new URLSearchParams();
      if (activeBranchId) params.set('branchId', String(activeBranchId));
      params.set('q', scanInput.trim());
      return apiFetch<CariBarangItem[]>(
        `/inventarisasi/pembelian/cari-barang?${params.toString()}`,
      );
    },
  });

  const visibleSearchResults: ScanCatalogItem[] =
    catalogItems.length > 0
      ? localSearchResults
      : (searchBarangQuery.data ?? []).map((b) => ({
          id: b.id,
          sku: b.sku,
          msku: null,
          nama: b.nama,
        }));

  // Load & persist offline scan queue per session
  useEffect(() => {
    if (activeId === null) {
      setOfflineQueue([]);
      return;
    }
    try {
      const raw = localStorage.getItem(`opname-offline-queue-${activeId}`);
      setOfflineQueue(raw ? (JSON.parse(raw) as OfflineScanItem[]) : []);
    } catch {
      setOfflineQueue([]);
    }
  }, [activeId]);

  const persistOfflineQueue = (next: OfflineScanItem[]) => {
    setOfflineQueue(next);
    if (activeId !== null) {
      try {
        localStorage.setItem(`opname-offline-queue-${activeId}`, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
    }
  };

  function refreshAll() {
    queryClient.invalidateQueries({ queryKey: ['stok-opname-list'] });
    queryClient.invalidateQueries({ queryKey: ['stok-opname-ws'] });
  }

  const createMutation = useMutation({
    mutationFn: (payload: {
      branchId: number;
      namaOpname: string;
      tanggal: string;
      notes?: string;
    }) =>
      apiFetch<OpnameRow>('/inventarisasi/stok-opname', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (created) => {
      refreshAll();
      setCreateOpen(false);
      setActiveId(created.id);
      setWsTab('details');
    },
    onError: (err: Error) => setCreateError(err.message || 'Gagal membuat sesi opname'),
  });

  const startCollectingMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/inventarisasi/stok-opname/${id}/start-collecting`, { method: 'POST' }),
    onSuccess: () => {
      refreshAll();
      setWsTab('scan');
      setTimeout(() => scannerRef.current?.focus(), 100);
    },
  });

  const syncOfflineQueue = async (queueToSync = offlineQueue) => {
    if (activeId === null || queueToSync.length === 0 || isSyncingQueue) return;
    setIsSyncingQueue(true);
    let remaining = [...queueToSync];
    let syncedCount = 0;
    try {
      for (const item of queueToSync) {
        await apiFetch(`/inventarisasi/stok-opname/${activeId}/temp-scans`, {
          method: 'POST',
          body: JSON.stringify({
            ...(item.barangId ? { barangId: item.barangId } : { sku: item.sku }),
            stokFisik: item.stokFisik,
          }),
        });
        syncedCount += 1;
        remaining = remaining.filter((q) => q.localId !== item.localId);
        persistOfflineQueue(remaining);
      }
      if (syncedCount > 0) {
        refreshAll();
        setScanFeedback({
          type: 'ok',
          text: `${syncedCount} antrean scan offline berhasil disinkronkan ke server.`,
        });
      }
    } catch {
      // Stop on network failure; remaining items stay safely in localStorage
    } finally {
      setIsSyncingQueue(false);
    }
  };

  useEffect(() => {
    const handleOnline = () => {
      void syncOfflineQueue();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  });

  const recordScan = async (payload: {
    sku?: string;
    barangId?: number;
    nama?: string;
    stokFisik?: number;
  }) => {
    if (activeId === null) return;
    const matched =
      payload.barangId && payload.nama
        ? { id: payload.barangId, sku: payload.sku ?? '', nama: payload.nama }
        : payload.sku
          ? catalogByCode.get(payload.sku.trim().toLowerCase())
          : undefined;

    // Clear input immediately so rapid scanning never waits for network
    setScanInput('');
    setTimeout(() => scannerRef.current?.focus(), 30);

    try {
      const res = await apiFetch<{ barang?: { sku: string; nama: string } }>(
        `/inventarisasi/stok-opname/${activeId}/temp-scans`,
        {
          method: 'POST',
          body: JSON.stringify({
            ...(matched ? { barangId: matched.id } : { sku: payload.sku }),
            stokFisik: payload.stokFisik ?? 1,
          }),
        },
      );
      refreshAll();
      setScanFeedback({
        type: 'ok',
        text: `Ditambahkan: ${res.barang?.nama ?? matched?.nama ?? 'Barang'} (+1)`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan scan';
      const isNotFound = msg.toLowerCase().includes('tidak ditemukan');
      if (!isNotFound && (matched || payload.sku)) {
        const queued: OfflineScanItem = {
          localId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          barangId: matched?.id ?? payload.barangId,
          sku: matched?.sku ?? payload.sku ?? '',
          nama: matched?.nama ?? payload.nama ?? payload.sku ?? 'Barang',
          stokFisik: payload.stokFisik ?? 1,
        };
        const nextQueue = [queued, ...offlineQueue];
        persistOfflineQueue(nextQueue);
        setScanFeedback({
          type: 'ok',
          text: `Sinyal lemah — "${queued.nama}" masuk antrean lokal (${nextQueue.length})`,
        });
      } else {
        setScanFeedback({ type: 'err', text: msg });
        scannerRef.current?.select();
      }
    }
  };

  const addTempScanMutation = { isPending: false };

  const tempQtyTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const updateTempScanMutation = useMutation({
    mutationFn: ({ scanId, stokFisik }: { scanId: number; stokFisik: number }) =>
      apiFetch(`/inventarisasi/stok-opname/temp-scans/${scanId}`, {
        method: 'PATCH',
        body: JSON.stringify({ stokFisik }),
      }),
    onError: refreshAll,
  });

  const handleTempQtyChange = (scanId: number, nextQty: number) => {
    const qty = Math.max(1, nextQty);
    queryClient.setQueriesData<OpnameWorkspaceData>(
      { queryKey: ['stok-opname-ws', activeId] },
      (old) => {
        if (!old) return old;
        const nextScans = old.tempScans.map((s) =>
          s.id === scanId ? { ...s, stokFisik: qty } : s,
        );
        const totalTempScanQty = nextScans.reduce((acc, s) => acc + s.stokFisik, 0);
        return {
          ...old,
          tempScans: nextScans,
          summary: {
            ...old.summary,
            totalTempScanQty,
          },
        };
      },
    );
    if (tempQtyTimersRef.current[scanId]) {
      clearTimeout(tempQtyTimersRef.current[scanId]);
    }
    tempQtyTimersRef.current[scanId] = setTimeout(() => {
      updateTempScanMutation.mutate({ scanId, stokFisik: qty });
    }, 300);
  };

  const deleteTempScanMutation = useMutation({
    mutationFn: (scanId: number) =>
      apiFetch(`/inventarisasi/stok-opname/temp-scans/${scanId}`, { method: 'DELETE' }),
    onSuccess: refreshAll,
  });

  const importScansMutation = useMutation({
    mutationFn: (items: { sku: string; qty: number }[]) =>
      apiFetch<{ importedCount: number; skippedSkus: string[] }>(
        `/inventarisasi/stok-opname/${activeId}/import-scans`,
        { method: 'POST', body: JSON.stringify({ items }) },
      ),
    onSuccess: (res) => {
      refreshAll();
      setImportResult(
        `Berhasil import ${res.importedCount} baris.${
          res.skippedSkus.length > 0
            ? ` Tidak ditemukan: ${res.skippedSkus.slice(0, 5).join(', ')}`
            : ''
        }`,
      );
      setImportRaw('');
    },
  });

  const submitInputMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/inventarisasi/stok-opname/${activeId}/submit-input`, { method: 'POST' }),
    onSuccess: () => {
      refreshAll();
      setWsTab('review');
    },
  });

  const approveAllInputsMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/inventarisasi/stok-opname/${activeId}/approve-all-inputs`, { method: 'POST' }),
    onSuccess: refreshAll,
  });

  const approveAndFinalizeMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/inventarisasi/stok-opname/${activeId}/approve-and-finalize`, { method: 'POST' }),
    onSuccess: () => {
      refreshAll();
      setWsTab('details');
    },
  });

  const rejectInputMutation = useMutation({
    mutationFn: (inputId: number) =>
      apiFetch(`/inventarisasi/stok-opname/user-input/${inputId}/reject`, { method: 'POST' }),
    onSuccess: refreshAll,
  });

  const updateDetailMutation = useMutation({
    mutationFn: ({ detailId, stokFisik }: { detailId: number; stokFisik: number }) =>
      apiFetch(`/inventarisasi/stok-opname/detail/${detailId}`, {
        method: 'PATCH',
        body: JSON.stringify({ stokFisik }),
      }),
    onSuccess: () => {
      refreshAll();
      setEditingDetailId(null);
    },
  });

  const finalizeMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/inventarisasi/stok-opname/${activeId}/finalize`, { method: 'POST' }),
    onSuccess: () => {
      refreshAll();
      setWsTab('details');
    },
  });

  const approveSessionMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/inventarisasi/stok-opname/${activeId}/approve`, { method: 'POST' }),
    onSuccess: refreshAll,
  });

  const applyAdjustmentsMutation = useMutation({
    mutationFn: (items: { detailId: number; delta: number }[]) =>
      apiFetch<{ adjustedCount: number }>(
        `/inventarisasi/stok-opname/${activeId}/apply-adjustments`,
        { method: 'POST', body: JSON.stringify({ items }) },
      ),
    onSuccess: (res) => {
      refreshAll();
      setSelectedAdjustments({});
      setAdjustFeedback(`Berhasil menyesuaikan stok ${res.adjustedCount} barang terpilih.`);
    },
  });

  const rejectSessionMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/inventarisasi/stok-opname/${activeId}/reject`, { method: 'POST' }),
    onSuccess: refreshAll,
  });

  const deleteSessionMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/inventarisasi/stok-opname/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      refreshAll();
      if (activeId) setActiveId(null);
    },
  });

  function handleDownloadTemplate() {
    const wsSheet = XLSX.utils.json_to_sheet([
      { SKU: 'CONTOH-SKU-001', Qty: 5 },
      { SKU: 'CONTOH-SKU-002', Qty: 12 },
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsSheet, 'Template Opname');
    XLSX.writeFile(wb, 'template-stok-opname.xlsx');
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.xlsx') || file.name.toLowerCase().endsWith('.xls')) {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      if (!firstSheet) return;
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });
      const lines: string[] = [];
      for (const row of rows) {
        const skuKey = Object.keys(row).find((k) => k.toLowerCase().includes('sku'));
        const qtyKey = Object.keys(row).find(
          (k) => k.toLowerCase().includes('qty') || k.toLowerCase().includes('jumlah'),
        );
        const sku = skuKey ? String(row[skuKey] ?? '').trim() : '';
        const qty = qtyKey ? Number(row[qtyKey]) : NaN;
        if (sku && Number.isFinite(qty) && qty > 0) {
          lines.push(`${sku},${Math.trunc(qty)}`);
        }
      }
      setImportRaw(lines.join('\n'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImportRaw(String(reader.result ?? ''));
    reader.readAsText(file);
  }

  function handleQuickScanSubmit(e: React.FormEvent) {
    e.preventDefault();
    const code = scanInput.trim();
    if (!code) return;
    void recordScan({ sku: code, stokFisik: 1 });
  }

  // ==================== WORKSPACE VIEW ====================
  if (activeId !== null) {
    const ws = wsQuery.data;
    const op = ws?.opname;
    const summary = ws?.summary;
    const isCollecting = op?.status === 'collecting';
    const isEditable = isAdminOrOwner && (op?.status === 'collecting' || op?.status === 'pending_approval');
    const activeTab = isAdminOrOwner
      ? isCollecting && wsTab === 'details'
        ? 'scan'
        : wsTab
      : 'scan';

    const stepIndex =
      op?.status === 'draft'
        ? 0
        : op?.status === 'collecting'
          ? (summary?.pendingInputsCount ?? 0) > 0
            ? 2
            : 1
          : op?.status === 'pending_approval'
            ? 2
            : 3;

    return (
      <div className="space-y-4">
        {/* Top Bar + Stepper */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => setActiveId(null)}
                className="mt-0.5 rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900">
                    {op?.namaOpname ?? 'Memuat sesi...'}
                  </h2>
                  {op && (
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                        STATUS_BADGE[op.status].cls
                      }`}
                    >
                      {STATUS_BADGE[op.status].label}
                    </span>
                  )}
                </div>
                {op && (
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatDate(op.tanggal)} · Cabang: {op.branch?.name ?? '-'} · Dibuat oleh:{' '}
                    {op.creator?.username ?? '-'}
                  </p>
                )}
              </div>
            </div>

            {/* Primary Stage Actions */}
            {op && (
              <div className="flex flex-wrap items-center gap-2">
                {isAdminOrOwner && op.status === 'draft' && (
                  <button
                    type="button"
                    disabled={startCollectingMutation.isPending}
                    onClick={() => startCollectingMutation.mutate(op.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-700"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Mulai Scan & Input
                  </button>
                )}

                {isCollecting && (summary?.tempScansCount ?? 0) > 0 && (
                  <button
                    type="button"
                    disabled={submitInputMutation.isPending}
                    onClick={() => {
                      if (
                        confirm(
                          `Kirim ${summary?.tempScansCount ?? 0} hasil scan (${summary?.totalTempScanQty ?? 0} pcs) ke Review Input Staf?`,
                        )
                      ) {
                        submitInputMutation.mutate();
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Kirim Hasil Scan ({summary?.tempScansCount})
                  </button>
                )}

                {isCollecting && isAdminOrOwner && (summary?.pendingInputsCount ?? 0) > 0 && (
                  <button
                    type="button"
                    disabled={approveAndFinalizeMutation.isPending}
                    onClick={() => {
                      if (
                        confirm(
                          'Setujui semua input staf, selesaikan tahap scan, dan lanjut ke Review Analisis & Selisih?',
                        )
                      ) {
                        approveAndFinalizeMutation.mutate();
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Selesai Scan → Review Analisis & Selisih
                  </button>
                )}

                {isCollecting && isAdminOrOwner && (summary?.pendingInputsCount ?? 0) === 0 && (
                  <button
                    type="button"
                    disabled={finalizeMutation.isPending}
                    onClick={() => {
                      if (
                        confirm(
                          'Selesaikan tahap scan dan lanjut ke Review Analisis & Selisih?',
                        )
                      ) {
                        finalizeMutation.mutate();
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    Selesai Scan → Review Analisis & Selisih
                  </button>
                )}

                {op.status === 'pending_approval' && isAdminOrOwner && (
                  <>
                    <button
                      type="button"
                      disabled={approveSessionMutation.isPending}
                      onClick={() => {
                        if (
                          confirm(
                            'Setujui sesi stok opname ini? Stok barang TIDAK diubah otomatis — pilih barang yang ingin disesuaikan di tab Analisis & Selisih.',
                          )
                        ) {
                          approveSessionMutation.mutate();
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Setujui Sesi
                    </button>
                    <button
                      type="button"
                      disabled={rejectSessionMutation.isPending}
                      onClick={() => {
                        if (confirm('Tolak sesi stok opname ini?')) {
                          rejectSessionMutation.mutate();
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <XCircle className="h-4 w-4" />
                      Tolak
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* 4-Step Progress Stepper (Admin/Owner) */}
          {isAdminOrOwner && (
            <div className="mt-4 grid grid-cols-4 gap-2 border-t border-slate-100 pt-3">
              {['1. Draft', '2. Scan & Input', '3. Review Selisih', '4. Selesai'].map(
                (label, idx) => {
                  const done = idx < stepIndex || op?.status === 'approved';
                  const current = idx === stepIndex && op?.status !== 'approved';
                  return (
                    <div
                      key={label}
                      className={`rounded-xl px-2.5 py-2 text-center text-[11px] font-semibold ${
                        done
                          ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                          : current
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-50 text-slate-400'
                      }`}
                    >
                      {label}
                    </div>
                  );
                },
              )}
            </div>
          )}
        </div>

        {/* Summary Cards: Jumlah Item Di-scan & Total Qty */}
        {summary && (
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-sky-200/70 bg-sky-50/40 p-3.5 shadow-sm">
              <div className="text-[11px] text-sky-700">Item Di-scan</div>
              <div className="mt-1 text-lg font-bold text-sky-900">
                {summary.tempScansCount} item
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm">
              <div className="text-[11px] text-slate-500">Total Qty</div>
              <div className="mt-1 text-lg font-bold text-slate-900">
                {summary.totalTempScanQty} pcs
              </div>
            </div>
          </div>
        )}

        {/* Workspace Tabs (Admin/Owner only; non-admin stays focused on Scan) */}
        {isAdminOrOwner && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setWsTab('scan')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                activeTab === 'scan'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <ScanBarcode className="h-4 w-4" />
              Scanner & Input ({summary?.tempScansCount ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setWsTab('review')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                activeTab === 'review'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <UserCheck className="h-4 w-4" />
              Review Input Staf ({summary?.pendingInputsCount ?? 0})
            </button>
            {!isCollecting && (
              <button
                type="button"
                onClick={() => setWsTab('details')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                  activeTab === 'details'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <ClipboardList className="h-4 w-4" />
                Analisis & Selisih ({summary?.totalSelisihItems ?? 0})
              </button>
            )}
          </div>
        )}

        {/* TAB 1: SCANNER & INPUT */}
        {activeTab === 'scan' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Mode Scanner Cepat (Enter = +1)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Scan barcode / ketik SKU lalu tekan Enter untuk langsung menambah, atau klik
                    dari hasil pencarian.
                  </p>
                </div>
                {isCollecting && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void scanCatalogQuery.refetch()}
                      title="Muat ulang katalog lokal barang"
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${scanCatalogQuery.isFetching ? 'animate-spin' : ''}`}
                      />
                      Katalog ({catalogItems.length.toLocaleString('id-ID')})
                    </button>
                    {offlineQueue.length > 0 && (
                      <button
                        type="button"
                        disabled={isSyncingQueue}
                        onClick={() => void syncOfflineQueue()}
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        <RefreshCw className={`h-3 w-3 ${isSyncingQueue ? 'animate-spin' : ''}`} />
                        Sync Antrean ({offlineQueue.length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleDownloadTemplate}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Template Excel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setImportResult(null);
                        setImportOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Import Excel
                    </button>
                  </div>
                )}
              </div>

              {!isCollecting ? (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                  Sesi harus berstatus <strong>Collecting / Scan</strong> untuk mulai melakukan scan
                  barang.
                </div>
              ) : (
                <>
                  <form onSubmit={handleQuickScanSubmit} className="mt-3 flex gap-2">
                    <div className="relative flex-1">
                      <ScanBarcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        ref={scannerRef}
                        type="text"
                        value={scanInput}
                        onChange={(e) => setScanInput(e.target.value)}
                        placeholder="Scan barcode atau ketik SKU / nama barang..."
                        className="w-full rounded-xl border border-slate-300 bg-slate-50/70 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-amber-500 focus:bg-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={!scanInput.trim() || addTempScanMutation.isPending}
                      className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                    >
                      + Scan
                    </button>
                  </form>

                  {scanFeedback && (
                    <div
                      className={`mt-2.5 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                        scanFeedback.type === 'ok'
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border border-rose-200 bg-rose-50 text-rose-700'
                      }`}
                    >
                      {scanFeedback.type === 'ok' ? (
                        <Check className="h-4 w-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                      )}
                      <span>{scanFeedback.text}</span>
                    </div>
                  )}

                  {scanInput.trim().length >= 1 && visibleSearchResults.length > 0 && (
                    <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-md">
                      {visibleSearchResults.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() =>
                            void recordScan({
                              barangId: b.id,
                              sku: b.sku,
                              nama: b.nama,
                              stokFisik: 1,
                            })
                          }
                          className="flex w-full items-center justify-between border-b border-slate-100 px-3 py-2 text-left text-xs last:border-0 hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium text-slate-900">{b.nama}</div>
                            <div className="text-[11px] text-slate-500">SKU: {b.sku}</div>
                          </div>
                          <span className="ml-2 shrink-0 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                            + Pilih
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Scanned Items List - Mobile Cards & Desktop Table */}
            <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Daftar Hasil Scan Sementara
                </h4>
                {(ws?.tempScans.length ?? 0) > 0 && isCollecting && (
                  <button
                    type="button"
                    disabled={submitInputMutation.isPending}
                    onClick={() => {
                      if (
                        confirm(
                          `Kirim ${ws?.tempScans.length ?? 0} hasil scan ke Review Input Staf?`,
                        )
                      ) {
                        submitInputMutation.mutate();
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Kirim ke Review
                  </button>
                )}
              </div>

              {(ws?.tempScans.length ?? 0) === 0 && offlineQueue.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  Belum ada barang yang di-scan pada sesi ini.
                </div>
              ) : (
                <>
                  {/* Desktop */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                        <tr>
                          <th className="px-4 py-2.5">SKU</th>
                          <th className="px-4 py-2.5">Nama Barang</th>
                          <th className="px-4 py-2.5 text-center">Qty Fisik</th>
                          <th className="px-4 py-2.5 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {offlineQueue.map((q) => (
                          <tr key={q.localId} className="bg-amber-50/40">
                            <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                              {q.sku}
                            </td>
                            <td className="px-4 py-2.5 font-medium text-slate-900">
                              <div className="flex items-center gap-2">
                                <span>{q.nama}</span>
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                  Antrean Offline
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-2.5 text-center font-bold text-slate-900">
                              {q.stokFisik}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  persistOfflineQueue(
                                    offlineQueue.filter((item) => item.localId !== q.localId),
                                  )
                                }
                                className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                        {ws?.tempScans.map((s) => (
                          <tr key={s.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                              {s.barang.sku}
                            </td>
                            <td className="px-4 py-2.5 font-medium text-slate-900">
                              {s.barang.nama}
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={!isCollecting || s.stokFisik <= 1}
                                  onClick={() =>
                                    handleTempQtyChange(s.id, Math.max(1, s.stokFisik - 1))
                                  }
                                  className="rounded-lg border border-slate-200 p-1 hover:bg-slate-100 disabled:opacity-40"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <input
                                  type="number"
                                  min={1}
                                  disabled={!isCollecting}
                                  value={s.stokFisik}
                                  onChange={(e) => {
                                    const val = Math.max(1, Number(e.target.value) || 1);
                                    handleTempQtyChange(s.id, val);
                                  }}
                                  className="w-16 rounded-lg border border-slate-200 px-1.5 py-1 text-center font-bold text-slate-900 outline-none focus:border-amber-400 disabled:bg-slate-50"
                                />
                                <button
                                  type="button"
                                  disabled={!isCollecting}
                                  onClick={() => handleTempQtyChange(s.id, s.stokFisik + 1)}
                                  className="rounded-lg border border-slate-200 p-1 hover:bg-slate-100 disabled:opacity-40"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              {isCollecting && (
                                <button
                                  type="button"
                                  onClick={() => deleteTempScanMutation.mutate(s.id)}
                                  className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards */}
                  <div className="divide-y divide-slate-100 md:hidden">
                    {ws?.tempScans.map((s) => (
                      <div key={s.id} className="flex items-center justify-between gap-3 p-3.5">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-slate-900">
                            {s.barang.nama}
                          </div>
                          <div className="text-[11px] text-slate-500">SKU: {s.barang.sku}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            disabled={!isCollecting || s.stokFisik <= 1}
                            onClick={() =>
                              updateTempScanMutation.mutate({
                                scanId: s.id,
                                stokFisik: Math.max(1, s.stokFisik - 1),
                              })
                            }
                            className="rounded-xl border border-slate-200 p-2 disabled:opacity-40"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[28px] text-center text-sm font-bold">
                            {s.stokFisik}
                          </span>
                          <button
                            type="button"
                            disabled={!isCollecting}
                            onClick={() =>
                              updateTempScanMutation.mutate({
                                scanId: s.id,
                                stokFisik: s.stokFisik + 1,
                              })
                            }
                            className="rounded-xl border border-slate-200 p-2 disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                          {isCollecting && (
                            <button
                              type="button"
                              onClick={() => deleteTempScanMutation.mutate(s.id)}
                              className="ml-1 rounded-xl p-2 text-rose-500"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: DETAILS & ANALYSIS */}
        {isAdminOrOwner && activeTab === 'details' && (() => {
          const canAdjust =
            op?.status === 'pending_approval' || op?.status === 'approved';
          const selectedEntries = Object.entries(selectedAdjustments);
          const pageDetails = ws?.details ?? [];

          function toggleSelectDetail(d: OpnameDetailRow) {
            setSelectedAdjustments((prev) => {
              const next = { ...prev };
              if (next[d.id] !== undefined) {
                delete next[d.id];
              } else {
                next[d.id] = d.selisih;
              }
              return next;
            });
          }

          function selectAllUnadjustedOnPage() {
            setSelectedAdjustments((prev) => {
              const next = { ...prev };
              for (const d of pageDetails) {
                // Hanya pilih item yang belum disesuaikan dan masih berbeda dari stok live saat ini
                if (!d.adjustedAt && d.stokFisik !== d.barang.stok) {
                  next[d.id] = d.selisih;
                }
              }
              return next;
            });
          }

          async function handleDownloadReviewExcel() {
            if (!activeId) return;
            setExcelBusy(true);
            try {
              const params = new URLSearchParams({ diffFilter });
              if (detailSearch.trim()) params.set('search', detailSearch.trim());
              const res = await apiFetch<{
                opname: { namaOpname: string };
                rows: {
                  detailId: number;
                  sku: string;
                  nama: string;
                  stokSistem: number;
                  stokKini: number;
                  stokFisik: number;
                  selisih: number;
                  pembelian: number;
                  penjualan: number;
                  returKonsumen: number;
                  returSupplier: number;
                  penyesuaianTerakhir: number | null;
                  sisaSeharusnya: number;
                }[];
              }>(`/inventarisasi/stok-opname/${activeId}/export-review?${params.toString()}`);

              const sheetRows = res.rows.map((r) => ({
                'ID Detail': r.detailId,
                SKU: r.sku,
                'Nama Barang': r.nama,
                Sistem: r.stokSistem,
                'Stok Kini': r.stokKini,
                Fisik: r.stokFisik,
                Selisih: r.selisih,
                Pembelian: r.pembelian,
                Penjualan: r.penjualan,
                'Retur Konsumen': r.returKonsumen,
                'Retur Supplier': r.returSupplier,
                'Penyesuaian Terakhir': r.penyesuaianTerakhir ?? '',
                'Sisa Seharusnya': r.sisaSeharusnya,
                'Sesuaikan (+/-)': '',
              }));

              const wsSheet = XLSX.utils.json_to_sheet(sheetRows);
              const wb = XLSX.utils.book_new();
              XLSX.utils.book_append_sheet(wb, wsSheet, 'Review Selisih');
              const safeName =
                (res.opname.namaOpname || 'opname').replace(/[^a-zA-Z0-9_-]+/g, '_');
              XLSX.writeFile(wb, `review-opname-${safeName}.xlsx`);
            } finally {
              setExcelBusy(false);
            }
          }

          async function handleUploadReviewExcel(e: React.ChangeEvent<HTMLInputElement>) {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file || !activeId) return;
            setExcelBusy(true);
            try {
              const buffer = await file.arrayBuffer();
              const wb = XLSX.read(buffer, { type: 'array' });
              const firstSheet = wb.Sheets[wb.SheetNames[0]];
              if (!firstSheet) return;
              const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
                defval: '',
              });

              // Fetch full detail map so SKU fallback works across all pages
              const exportRes = await apiFetch<{
                rows: { detailId: number; sku: string }[];
              }>(`/inventarisasi/stok-opname/${activeId}/export-review?diffFilter=all`);
              const detailIdBySku = new Map(
                exportRes.rows.map((r) => [String(r.sku).trim().toLowerCase(), r.detailId]),
              );
              const validDetailIds = new Set(exportRes.rows.map((r) => r.detailId));

              const nextSelected: Record<number, number> = { ...selectedAdjustments };
              let appliedRows = 0;

              for (const row of rawRows) {
                // Find Sesuaikan column flexibly
                const adjustKey = Object.keys(row).find((k) =>
                  k.toLowerCase().includes('sesuaikan'),
                );
                if (!adjustKey) continue;
                const rawVal = String(row[adjustKey] ?? '').trim();
                if (rawVal === '') continue;
                const parsedDelta = Number(rawVal);
                if (!Number.isFinite(parsedDelta)) continue;

                const idKey = Object.keys(row).find((k) => k.toLowerCase().includes('id detail'));
                const skuKey = Object.keys(row).find((k) => k.toLowerCase() === 'sku');
                const rawDetailId = idKey ? Number(row[idKey]) : NaN;
                const skuStr = skuKey ? String(row[skuKey] ?? '').trim().toLowerCase() : '';

                const resolvedId =
                  Number.isFinite(rawDetailId) && validDetailIds.has(rawDetailId)
                    ? rawDetailId
                    : skuStr
                      ? detailIdBySku.get(skuStr)
                      : undefined;

                if (resolvedId) {
                  nextSelected[resolvedId] = Math.trunc(parsedDelta);
                  appliedRows += 1;
                }
              }

              setSelectedAdjustments(nextSelected);
              setAdjustFeedback(
                appliedRows > 0
                  ? `Berhasil memuat ${appliedRows} penyesuaian dari Excel. Centang sudah aktif — klik "Terapkan Penyesuaian (${Object.keys(nextSelected).length})".`
                  : 'Tidak ada baris dengan kolom "Sesuaikan (+/-)" yang terisi pada file Excel.',
              );
            } finally {
              setExcelBusy(false);
            }
          }

          return (
          <div className="space-y-3">
            {summary && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm">
                  <div className="text-[11px] font-medium text-slate-500">Barang Berselisih</div>
                  <div className="mt-1 text-lg font-bold text-slate-900">
                    {summary.totalSelisihItems.toLocaleString('id-ID')} item
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    <span className="text-emerald-700 font-medium">
                      Lebih: {summary.plusCount}
                    </span>{' '}
                    ·{' '}
                    <span className="text-rose-700 font-medium">
                      Kurang: {summary.minusCount}
                    </span>
                  </div>
                </div>
                <div className="rounded-2xl border border-amber-200/70 bg-amber-50/40 p-3.5 shadow-sm">
                  <div className="text-[11px] font-medium text-amber-800">Jumlah Qty Selisih</div>
                  <div className="mt-1 text-lg font-bold text-amber-950">
                    {(summary.totalSelisihQty ?? 0).toLocaleString('id-ID')} pcs
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600">
                    <span className="text-emerald-700 font-medium">
                      +{summary.plusQty ?? 0}
                    </span>{' '}
                    ·{' '}
                    <span className="text-rose-700 font-medium">
                      -{summary.minusQty ?? 0}
                    </span>
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm">
                  <div className="text-[11px] font-medium text-slate-500">
                    Nilai Selisih (Harga Jual)
                  </div>
                  <div className="mt-1 space-y-0.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Selisih Lebih (+)</span>
                      <span className="font-semibold text-emerald-700">
                        +{formatRp(summary.plusValue)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Selisih Kurang (-)</span>
                      <span className="font-semibold text-rose-700">
                        -{formatRp(summary.minusValue)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-1">
                      <span className="font-semibold text-slate-700">Total Nilai Selisih</span>
                      {(() => {
                        const net = summary.plusValue - summary.minusValue;
                        return (
                          <span
                            className={`text-sm font-bold ${
                              net > 0
                                ? 'text-emerald-700'
                                : net < 0
                                  ? 'text-rose-700'
                                  : 'text-slate-900'
                            }`}
                          >
                            {net > 0 ? `+${formatRp(net)}` : net < 0 ? `-${formatRp(Math.abs(net))}` : formatRp(0)}
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={detailSearch}
                  onChange={(e) => {
                    setDetailSearch(e.target.value);
                    setDetailPage(1);
                  }}
                  placeholder="Cari nama barang atau SKU..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-amber-400 focus:bg-white"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['all', 'Semua'],
                    ['selisih', 'Hanya Selisih'],
                    ['plus', 'Lebih (+)'],
                    ['minus', 'Kurang (-)'],
                  ] as [DiffFilter, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setDiffFilter(key);
                      setDetailPage(1);
                    }}
                    className={`rounded-xl px-3 py-1.5 text-xs font-medium ${
                      diffFilter === key
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {canAdjust && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200/80 bg-amber-50/60 px-4 py-3 text-xs">
                <div>
                  <span className="font-semibold text-amber-950">Penyesuaian Stok Selektif:</span>{' '}
                  <span className="text-amber-800">
                    Centang barang yang ingin disesuaikan dan tentukan target stoknya.
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={excelBusy}
                    onClick={() => void handleDownloadReviewExcel()}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Excel
                  </button>
                  <button
                    type="button"
                    disabled={excelBusy}
                    onClick={() => reviewExcelInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-xl border border-sky-300 bg-sky-50 px-3 py-1.5 font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Upload Excel
                  </button>
                  <input
                    ref={reviewExcelInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={(e) => void handleUploadReviewExcel(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={selectAllUnadjustedOnPage}
                    className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 font-medium text-amber-900 hover:bg-amber-100"
                  >
                    Pilih Selisih (Halaman Ini)
                  </button>
                  {selectedEntries.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedAdjustments({})}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-600"
                    >
                      Batal Pilih
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={selectedEntries.length === 0 || applyAdjustmentsMutation.isPending}
                    onClick={() => {
                      const items = selectedEntries.map(([detailId, delta]) => ({
                        detailId: Number(detailId),
                        delta,
                      }));
                      if (
                        confirm(
                          `Terapkan penyesuaian stok (+/-) untuk ${items.length} barang terpilih?`,
                        )
                      ) {
                        applyAdjustmentsMutation.mutate(items);
                      }
                    }}
                    className="rounded-xl bg-emerald-600 px-3.5 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                  >
                    {applyAdjustmentsMutation.isPending
                      ? 'Menyimpan...'
                      : `Terapkan Penyesuaian (${selectedEntries.length})`}
                  </button>
                </div>
              </div>
            )}

            {adjustFeedback && (
              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                <span>{adjustFeedback}</span>
                <button
                  type="button"
                  onClick={() => setAdjustFeedback(null)}
                  className="text-emerald-700 hover:underline"
                >
                  Tutup
                </button>
              </div>
            )}

            {/* Desktop Table */}
            <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-100/90 text-[11px] font-semibold uppercase text-slate-600">
                    <tr>
                      {canAdjust && (
                        <th rowSpan={2} className="w-10 border-r border-slate-200 px-3 py-2.5 text-center">
                          Pilih
                        </th>
                      )}
                      <th rowSpan={2} className="border-r border-slate-200 px-3 py-2.5">
                        SKU
                      </th>
                      <th rowSpan={2} className="border-r border-slate-200 px-3 py-2.5">
                        Nama Barang
                      </th>
                      <th rowSpan={2} className="border-r border-slate-200 px-3 py-2.5 text-right">
                        Sistem
                      </th>
                      <th rowSpan={2} className="border-r border-slate-200 px-3 py-2.5 text-right">
                        Fisik
                      </th>
                      <th rowSpan={2} className="border-r border-slate-200 px-3 py-2.5 text-right">
                        Selisih
                      </th>
                      <th
                        colSpan={6}
                        className="border-b border-r border-slate-200 bg-indigo-50/70 px-3 py-1.5 text-center text-indigo-800"
                      >
                        Analisis Pergerakan Sejak Opname Terakhir
                      </th>
                      {canAdjust && (
                        <th rowSpan={2} className="px-3 py-2.5 text-right">
                          Sesuaikan (+/-)
                        </th>
                      )}
                    </tr>
                    <tr className="bg-indigo-50/40 text-[10px] text-indigo-700">
                      <th className="border-r border-slate-200 px-2.5 py-2 text-right">Pembelian</th>
                      <th className="border-r border-slate-200 px-2.5 py-2 text-right">Penjualan</th>
                      <th className="border-r border-slate-200 px-2.5 py-2 text-right">Ret. Kons</th>
                      <th className="border-r border-slate-200 px-2.5 py-2 text-right">Ret. Sup</th>
                      <th className="border-r border-slate-200 px-2.5 py-2 text-right">
                        Penyesuaian Terakhir
                      </th>
                      <th className="border-r border-slate-200 px-2.5 py-2 text-right">
                        Sisa Seharusnya
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {pageDetails.map((d) => {
                      const isChecked = selectedAdjustments[d.id] !== undefined;
                      const mutasiDelta = d.barang.stok - d.stokSistem;
                      const hasMutasiDuringOpname = !d.adjustedAt && mutasiDelta !== 0;
                      const liveMatch = !d.adjustedAt && d.stokFisik === d.barang.stok && d.selisih !== 0;
                      const an = d.analisis;
                      return (
                        <tr
                          key={d.id}
                          className={`${
                            d.adjustedAt
                              ? 'bg-emerald-50/30'
                              : isChecked
                                ? 'bg-amber-50/50'
                                : hasMutasiDuringOpname
                                  ? 'bg-amber-50/25 hover:bg-amber-50/50'
                                  : 'hover:bg-slate-50/70'
                          }`}
                        >
                          {canAdjust && (
                            <td className="border-r border-slate-200 px-3 py-2.5 text-center">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleSelectDetail(d)}
                                className="h-4 w-4 rounded border-slate-300"
                              />
                            </td>
                          )}
                          <td className="border-r border-slate-200 px-3 py-2.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                            {d.barang.sku}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-medium text-slate-900">{d.barang.nama}</span>
                              {d.adjustedAt && (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                  Disesuaikan → {d.stokFisikAkhir}
                                </span>
                              )}
                              {hasMutasiDuringOpname && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                  Mutasi: {d.stokSistem} → {d.barang.stok} (
                                  {mutasiDelta > 0 ? `+${mutasiDelta}` : mutasiDelta})
                                </span>
                              )}
                              {liveMatch && (
                                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                                  Cocok dgn Stok Kini
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2.5 text-right text-slate-700">
                            <button
                              type="button"
                              onClick={() =>
                                setHistoryModal({
                                  barangId: d.barangId,
                                  nama: d.barang.nama,
                                  sku: d.barang.sku,
                                  type: 'log',
                                  title: 'Log Stok Barang',
                                })
                              }
                              title="Klik untuk lihat log barang"
                              className="font-semibold text-slate-800 underline decoration-slate-300 underline-offset-2 hover:text-amber-700"
                            >
                              {d.stokSistem}
                            </button>
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2.5 text-right font-semibold text-slate-900 whitespace-nowrap">
                            {editingDetailId === d.id ? (
                              <div className="inline-flex items-center gap-1">
                                <input
                                  type="number"
                                  min={0}
                                  value={editFisikVal}
                                  onChange={(e) => setEditFisikVal(e.target.value)}
                                  className="w-16 rounded-lg border border-amber-400 px-2 py-1 text-right"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDetailMutation.mutate({
                                      detailId: d.id,
                                      stokFisik: Math.max(0, Number(editFisikVal) || 0),
                                    })
                                  }
                                  className="rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-semibold text-white"
                                >
                                  Simpan
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingDetailId(null)}
                                  className="rounded-lg border border-slate-200 px-1.5 py-1 text-[10px]"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <span>{d.stokFisik}</span>
                                {isEditable && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingDetailId(d.id);
                                      setEditFisikVal(String(d.stokFisik));
                                    }}
                                    className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-amber-700 hover:bg-amber-50"
                                  >
                                    Ubah
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                          <td
                            className={`border-r border-slate-200 px-3 py-2.5 text-right font-bold ${
                              d.selisih > 0
                                ? 'text-emerald-600'
                                : d.selisih < 0
                                  ? 'text-rose-600'
                                  : 'text-slate-400'
                            }`}
                          >
                            {d.selisih > 0 ? `+${d.selisih}` : d.selisih}
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2.5 text-right text-emerald-700">
                            {an ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setHistoryModal({
                                    barangId: d.barangId,
                                    nama: d.barang.nama,
                                    sku: d.barang.sku,
                                    type: 'pembelian',
                                    title: 'Riwayat Pembelian Sejak Opname Terakhir',
                                  })
                                }
                                className="font-semibold underline decoration-emerald-300 underline-offset-2 hover:text-emerald-900"
                              >
                                +{an.pembelian}
                              </button>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2.5 text-right text-rose-700">
                            {an ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setHistoryModal({
                                    barangId: d.barangId,
                                    nama: d.barang.nama,
                                    sku: d.barang.sku,
                                    type: 'penjualan',
                                    title: 'Riwayat Penjualan Sejak Opname Terakhir',
                                  })
                                }
                                className="font-semibold underline decoration-rose-300 underline-offset-2 hover:text-rose-900"
                              >
                                -{an.penjualan}
                              </button>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2.5 text-right text-sky-700">
                            {an ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setHistoryModal({
                                    barangId: d.barangId,
                                    nama: d.barang.nama,
                                    sku: d.barang.sku,
                                    type: 'retur_konsumen',
                                    title: 'Riwayat Retur Konsumen Sejak Opname Terakhir',
                                  })
                                }
                                className="font-semibold underline decoration-sky-300 underline-offset-2 hover:text-sky-900"
                              >
                                +{an.returKonsumen}
                              </button>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2.5 text-right text-amber-700">
                            {an ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setHistoryModal({
                                    barangId: d.barangId,
                                    nama: d.barang.nama,
                                    sku: d.barang.sku,
                                    type: 'retur_supplier',
                                    title: 'Riwayat Retur Supplier Sejak Opname Terakhir',
                                  })
                                }
                                className="font-semibold underline decoration-amber-300 underline-offset-2 hover:text-amber-900"
                              >
                                -{an.returSupplier}
                              </button>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2.5 text-right text-slate-600">
                            {an && an.penyesuaianTerakhir !== null ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setHistoryModal({
                                    barangId: d.barangId,
                                    nama: d.barang.nama,
                                    sku: d.barang.sku,
                                    type: 'opname_terakhir',
                                    title: 'Detail Penyesuaian Opname Terakhir',
                                  })
                                }
                                className="font-semibold underline decoration-slate-300 underline-offset-2 hover:text-slate-900"
                              >
                                {an.penyesuaianTerakhir}
                              </button>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2.5 text-right font-bold text-indigo-700">
                            {an ? an.sisaSeharusnya : '-'}
                          </td>
                          {canAdjust && (
                            <td className="px-3 py-2.5 text-right whitespace-nowrap">
                              {(() => {
                                const deltaVal = isChecked
                                  ? selectedAdjustments[d.id]
                                  : d.selisih;
                                return (
                                  <div className="inline-flex flex-col items-end gap-0.5">
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSelectedAdjustments((prev) => ({
                                            ...prev,
                                            [d.id]: deltaVal - 1,
                                          }))
                                        }
                                        className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                                      >
                                        -
                                      </button>
                                      <input
                                        type="number"
                                        value={deltaVal}
                                        onChange={(e) => {
                                          const raw = e.target.value;
                                          const val = raw === '' || raw === '-' ? 0 : Number(raw) || 0;
                                          setSelectedAdjustments((prev) => ({
                                            ...prev,
                                            [d.id]: val,
                                          }));
                                        }}
                                        className={`w-16 rounded-lg border px-2 py-1 text-right font-semibold outline-none ${
                                          isChecked
                                            ? 'border-amber-500 bg-white text-slate-900'
                                            : 'border-slate-200 bg-slate-50 text-slate-500'
                                        } ${
                                          deltaVal > 0
                                            ? 'text-emerald-700'
                                            : deltaVal < 0
                                              ? 'text-rose-700'
                                              : ''
                                        }`}
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSelectedAdjustments((prev) => ({
                                            ...prev,
                                            [d.id]: deltaVal + 1,
                                          }))
                                        }
                                        className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                                      >
                                        +
                                      </button>
                                    </div>
                                    <span className="text-[10px] text-slate-400">
                                      Stok akhir: {d.barang.stok + deltaVal}
                                    </span>
                                  </div>
                                );
                              })()}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Cards */}
            <div className="space-y-2 md:hidden">
              {pageDetails.map((d) => {
                const isChecked = selectedAdjustments[d.id] !== undefined;
                const mutasiDelta = d.barang.stok - d.stokSistem;
                const hasMutasiDuringOpname = !d.adjustedAt && mutasiDelta !== 0;
                return (
                  <div
                    key={d.id}
                    className={`rounded-2xl border p-3.5 shadow-sm ${
                      isChecked
                        ? 'border-amber-300 bg-amber-50/40'
                        : hasMutasiDuringOpname
                          ? 'border-amber-200 bg-amber-50/20'
                          : 'border-slate-200/80 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        {canAdjust && (
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectDetail(d)}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-slate-900">
                            {d.barang.nama}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            SKU: {d.barang.sku} · Stok Kini: {d.barang.stok}
                          </div>
                          {hasMutasiDuringOpname && (
                            <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              Mutasi saat opname: {d.stokSistem} → {d.barang.stok} (
                              {mutasiDelta > 0 ? `+${mutasiDelta}` : mutasiDelta})
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          d.selisih > 0
                            ? 'bg-emerald-50 text-emerald-700'
                            : d.selisih < 0
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {d.selisih > 0 ? `+${d.selisih}` : d.selisih}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs">
                      <span>Sistem: {d.stokSistem}</span>
                      <span className="font-bold">Fisik: {d.stokFisik}</span>
                    </div>
                    {canAdjust && (
                      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-600">Sesuaikan (+/-):</span>
                        {(() => {
                          const deltaVal = isChecked ? selectedAdjustments[d.id] : d.selisih;
                          return (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                value={deltaVal}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  setSelectedAdjustments((prev) => ({ ...prev, [d.id]: val }));
                                }}
                                className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-right font-semibold"
                              />
                              <span className="text-[11px] text-slate-500">
                                → {d.barang.stok + deltaVal}
                              </span>
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {ws?.detailsMeta && ws.detailsMeta.totalPages > 1 && (
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs">
                <span>
                  Hal {ws.detailsMeta.page} / {ws.detailsMeta.totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={detailPage <= 1}
                    onClick={() => setDetailPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={detailPage >= ws.detailsMeta.totalPages}
                    onClick={() => setDetailPage((p) => p + 1)}
                    className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
          );
        })()}

        {/* TAB 3: REVIEW INPUT STAF */}
        {isAdminOrOwner && activeTab === 'review' && (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Input Menunggu Persetujuan</h3>
                <p className="text-xs text-slate-500">
                  Hasil scan yang sudah dikirim staf masuk ke sini sebelum digabung ke stok fisik.
                </p>
              </div>
              {isAdminOrOwner && (ws?.pendingInputs.length ?? 0) > 0 && (
                <button
                  type="button"
                  disabled={approveAllInputsMutation.isPending}
                  onClick={() => {
                    if (
                      confirm(
                        `Setujui semua ${ws?.pendingInputs.length ?? 0} input staf dan gabungkan ke stok fisik opname?`,
                      )
                    ) {
                      approveAllInputsMutation.mutate();
                    }
                  }}
                  className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Setujui Semua Input ({ws?.pendingInputs.length})
                </button>
              )}
            </div>

            {(ws?.pendingInputs.length ?? 0) === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Tidak ada input staf yang menunggu review.
              </div>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {ws?.pendingInputs.map((inp) => (
                  <div
                    key={inp.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900">
                        {inp.barang.nama}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        SKU: {inp.barang.sku} · Oleh: {inp.user.username}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-bold">
                        +{inp.stokFisik}
                      </span>
                      {isAdminOrOwner && (
                        <button
                          type="button"
                          onClick={() => rejectInputMutation.mutate(inp.id)}
                          className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                        >
                          <XCircle className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Modal Detail Log / Pergerakan Barang */}
        {historyModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
            onClick={() => setHistoryModal(null)}
          >
            <div
              className="flex max-h-[85vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">{historyModal.title}</h2>
                  <p className="text-xs text-slate-500">
                    {historyModal.nama} · <span className="font-mono">{historyModal.sku}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryModal(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-5">
                {itemHistoryQuery.isLoading ? (
                  <div className="py-10 text-center text-xs text-slate-400">Memuat data...</div>
                ) : !(itemHistoryQuery.data?.rows ?? []).length ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Tidak ada riwayat untuk barang ini.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-100/90 text-[11px] font-semibold text-slate-600 uppercase">
                        <tr>
                          <th className="border-r border-slate-200 px-3 py-2.5 whitespace-nowrap">
                            Tanggal
                          </th>
                          <th className="border-r border-slate-200 px-3 py-2.5 whitespace-nowrap">
                            Referensi / Aksi
                          </th>
                          <th className="border-r border-slate-200 px-3 py-2.5">Keterangan</th>
                          <th className="border-r border-slate-200 px-3 py-2.5 text-right whitespace-nowrap">
                            Qty / Stok
                          </th>
                          <th className="px-3 py-2.5 text-right whitespace-nowrap">Info</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {(itemHistoryQuery.data?.rows ?? []).map((r) => (
                          <tr key={r.id} className="hover:bg-slate-50/70">
                            <td className="border-r border-slate-200 px-3 py-2.5 whitespace-nowrap text-slate-600">
                              {r.tanggal ? formatDate(r.tanggal) : '-'}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 whitespace-nowrap">
                              <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                                {r.ref}
                              </span>
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 text-slate-700">
                              {r.keterangan}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 text-right font-bold whitespace-nowrap text-slate-900">
                              {r.qtyLabel}
                            </td>
                            <td className="px-3 py-2.5 text-right whitespace-nowrap text-slate-500">
                              {r.extra || '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
              <div className="flex justify-end border-t border-slate-100 px-5 py-3">
                <button
                  type="button"
                  onClick={() => setHistoryModal(null)}
                  className="rounded-xl border border-slate-200 px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Import CSV / Excel */}
        {importOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">Import Stok Fisik (Excel .xlsx)</h2>
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3 space-y-3 text-xs">
                <p className="text-slate-600">
                  Upload file Excel (<code>.xlsx</code> / <code>.xls</code>) sesuai template, atau
                  copy-paste kolom <strong>SKU</strong> dan <strong>Qty</strong>.
                </p>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,.txt"
                  onChange={(e) => void handleImportFile(e)}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:font-semibold"
                />
                <textarea
                  rows={6}
                  value={importRaw}
                  onChange={(e) => setImportRaw(e.target.value)}
                  placeholder={'SKU-001,10\nSKU-002,4'}
                  className="w-full rounded-xl border border-slate-200 p-3 font-mono text-xs outline-none focus:border-amber-400"
                />
                {importResult && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-800">
                    {importResult}
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setImportOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 font-medium text-slate-600"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    disabled={importScansMutation.isPending}
                    onClick={() => {
                      const items = parseImportText(importRaw);
                      if (items.length === 0) {
                        setImportResult('Format kosong / tidak valid.');
                        return;
                      }
                      importScansMutation.mutate(items);
                    }}
                    className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {importScansMutation.isPending ? 'Mengimport...' : 'Proses Import'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== SESSION LIST VIEW ====================
  const rows = listQuery.data?.data ?? [];
  const meta = listQuery.data?.meta;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setListPage(1);
              }}
              placeholder="Cari nama sesi opname..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-sm outline-none focus:border-amber-400 focus:bg-white"
            />
          </div>
          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | OpnameStatus);
                setListPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none"
            >
              <option value="all">Semua Status</option>
              <option value="draft">Draft</option>
              <option value="collecting">Collecting / Scan</option>
              <option value="pending_approval">Menunggu Approval</option>
              <option value="approved">Disetujui</option>
              <option value="rejected">Ditolak</option>
            </select>
            {isAdminOrOwner && (
              <button
                type="button"
                onClick={() => {
                  setNamaOpname('');
                  setTanggal(todayInput());
                  setNotes('');
                  setCreateError('');
                  setCreateOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
                Buat Sesi Opname
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm md:block">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Tanggal</th>
              <th className="px-4 py-3">Nama Sesi</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Total Item</th>
              <th className="px-4 py-3">Dibuat Oleh</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {listQuery.isLoading ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                  Memuat sesi stok opname...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                  Belum ada sesi stok opname.
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const st = STATUS_BADGE[row.status];
                return (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatDate(row.tanggal)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{row.namaOpname}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${st.cls}`}
                      >
                        {st.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">
                      {row._count?.details ?? 0} item
                    </td>
                    <td className="px-4 py-3 text-slate-600">{row.creator?.username ?? '-'}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveId(row.id);
                            setWsTab(!isAdminOrOwner || row.status === 'collecting' ? 'scan' : 'details');
                          }}
                          className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                        >
                          {!isAdminOrOwner && row.status === 'collecting' ? 'Mulai Scan' : 'Buka'}
                        </button>
                        {isAdminOrOwner && (
                          <button
                            type="button"
                            onClick={() => {
                              const msg =
                                row.status === 'approved'
                                  ? `Hapus sesi "${row.namaOpname}" yang sudah disetujui?`
                                  : `Hapus sesi "${row.namaOpname}"?`;
                              if (confirm(msg)) {
                                deleteSessionMutation.mutate(row.id);
                              }
                            }}
                            title="Hapus Sesi"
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

      {/* Mobile Cards */}
      <div className="space-y-2.5 md:hidden">
        {rows.map((row) => {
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
                    {row.namaOpname}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {row._count?.details ?? 0} item · Oleh {row.creator?.username ?? '-'}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${st.cls}`}
                >
                  {st.label}
                </span>
              </div>
              <div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-2.5">
                {isAdminOrOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      const msg =
                        row.status === 'approved'
                          ? `Hapus sesi "${row.namaOpname}" yang sudah disetujui?`
                          : `Hapus sesi "${row.namaOpname}"?`;
                      if (confirm(msg)) {
                        deleteSessionMutation.mutate(row.id);
                      }
                    }}
                    className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600"
                  >
                    Hapus
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActiveId(row.id);
                    setWsTab(!isAdminOrOwner || row.status === 'collecting' ? 'scan' : 'details');
                  }}
                  className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white"
                >
                  {!isAdminOrOwner && row.status === 'collecting' ? 'Mulai Scan' : 'Buka Sesi'}
                </button>
              </div>
            </div>
          );
        })}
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
              disabled={listPage <= 1}
              onClick={() => setListPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={listPage >= meta.totalPages}
              onClick={() => setListPage((p) => p + 1)}
              className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Modal Create */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">Buat Sesi Stok Opname</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!activeBranchId) {
                  setCreateError('Pilih cabang aktif terlebih dahulu.');
                  return;
                }
                createMutation.mutate({
                  branchId: activeBranchId,
                  namaOpname: namaOpname.trim(),
                  tanggal,
                  notes: notes.trim() || undefined,
                });
              }}
              className="mt-4 space-y-3 text-xs"
            >
              {createError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                  {createError}
                </div>
              )}
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Nama Sesi</label>
                <input
                  type="text"
                  value={namaOpname}
                  onChange={(e) => setNamaOpname(e.target.value)}
                  placeholder="Contoh: Opname Bulanan Desember"
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-amber-400"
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
                <label className="mb-1 block font-semibold text-slate-700">Catatan</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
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
                  {createMutation.isPending ? 'Membuat...' : 'Buat Sesi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
