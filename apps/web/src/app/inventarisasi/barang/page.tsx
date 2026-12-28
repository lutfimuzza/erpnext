'use client';

import { Fragment, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import {
  Search,
  Plus,
  Eye,
  Pencil,
  Trash2,
  History,
  X,
  ArrowRight,
  CornerDownRight,
  RotateCcw,
  RefreshCw,
  SlidersHorizontal,
  Download,
  Upload,
} from 'lucide-react';
import { formatDate, formatDateTime, formatRupiah, type PaginatedResponse } from '@erp/shared';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';

interface MasterOption {
  id: number;
  nama: string;
  jenisId?: number;
}

interface MasterBarangOption {
  id: number;
  nama: string;
  sku: string;
  msku: string;
  jenisId: number;
  supplierId: number | null;
  hargaJual: number;
  hargaBeli: number | null;
}

function formatThousandId(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('id-ID');
}

function RupiahInput({
  value,
  onChange,
  placeholder = '0',
  required = false,
  compact = false,
}: {
  value: string;
  onChange: (digits: string) => void;
  placeholder?: string;
  required?: boolean;
  compact?: boolean;
}) {
  const formatted = formatThousandId(value);
  const formattedPlaceholder = formatThousandId(placeholder) || '0';

  return (
    <div className="relative flex items-center">
      <span
        className={`pointer-events-none absolute left-2.5 font-semibold text-slate-400 ${
          compact ? 'text-[11px]' : 'text-xs'
        }`}
      >
        Rp
      </span>
      <input
        type="text"
        inputMode="numeric"
        required={required}
        value={formatted}
        placeholder={formattedPlaceholder}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '');
          onChange(digits);
        }}
        className={`w-full border border-slate-200 font-medium text-slate-900 outline-none focus:border-amber-400 ${
          compact
            ? 'rounded-lg py-1.5 pr-2 pl-7 text-xs'
            : 'rounded-xl py-2 pr-3 pl-9 text-sm'
        }`}
      />
    </div>
  );
}

function SearchableOptionSelect({
  options,
  value,
  onChange,
  emptyLabel = '- Pilih -',
  placeholder = 'Cari...',
  inputClassName = 'w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-amber-400',
}: {
  options: MasterOption[];
  value: string;
  onChange: (id: string) => void;
  emptyLabel?: string;
  placeholder?: string;
  inputClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find((o) => String(o.id) === String(value));
  const filtered = options.filter((o) =>
    o.nama.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div className="relative">
      <div className="relative flex items-center">
        <input
          type="text"
          value={open ? query : selected?.nama ?? ''}
          placeholder={selected ? selected.nama : placeholder}
          onFocus={() => {
            setOpen(true);
            setQuery('');
          }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          className={`${inputClassName} ${value && !open ? 'pr-7' : ''}`}
        />
        {value && !open && (
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onChange('');
              setQuery('');
            }}
            title="Hapus pilihan"
            className="absolute right-2 text-slate-400 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {open && (
        <div className="absolute z-30 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
          <button
            type="button"
            onMouseDown={() => {
              onChange('');
              setOpen(false);
              setQuery('');
            }}
            className={`block w-full px-3 py-1.5 text-left text-xs text-slate-500 hover:bg-amber-50 ${
              !value ? 'bg-amber-50 font-semibold text-amber-900' : ''
            }`}
          >
            {emptyLabel}
          </button>
          {filtered.length === 0 ? (
            <div className="px-3 py-2 text-xs text-slate-400">Tidak ditemukan</div>
          ) : (
            filtered.map((o) => (
              <button
                key={o.id}
                type="button"
                onMouseDown={() => {
                  onChange(String(o.id));
                  setOpen(false);
                  setQuery('');
                }}
                className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-amber-50 ${
                  String(o.id) === String(value)
                    ? 'bg-amber-50 font-semibold text-amber-900'
                    : 'text-slate-700'
                }`}
              >
                {o.nama}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

interface BarangItem {
  id: number;
  branchId: number;
  sku: string;
  msku: string;
  nama: string;
  jenisBarang: 'master' | 'variasi' | 'single';
  jenisId: number;
  warnaId: number | null;
  ukuranId: number | null;
  supplierId: number | null;
  skuSupplier: string | null;
  deskripsi: string | null;
  hargaJual: number;
  hargaBeli?: number | null;
  stok: number;
  hidden: boolean;
  createdAt: string | null;
  jenis?: { id: number; nama: string };
  warna?: { id: number; nama: string } | null;
  ukuran?: { id: number; nama: string } | null;
  supplier?: { id: number; nama: string } | null;
  barangKategori?: { kategori: { id: number; nama: string } }[];
  variasi?: BarangItem[];
}

interface BarangLogItem {
  id: number;
  aksi: string;
  keterangan: string | null;
  stokAwal: number;
  stokAkhir: number;
  createdAt: string | null;
  user?: { id: number; username: string } | null;
}

interface VariasiDraftRow {
  key: string;
  sku: string;
  warnaId: string;
  ukuranId: string;
  namaOverride: string;
  stok: string;
  hargaBeli: string;
  hargaJual: string;
}

type CreateMode = 'master' | 'variasi' | 'single';

export default function BarangPage() {
  const { user, activeBranchId } = useAuth();
  const queryClient = useQueryClient();

  const roleLower = user?.roleName?.toLowerCase() ?? '';
  const isAdminOrOwner = roleLower === 'admin' || roleLower === 'owner' || roleLower === 'superadmin';

  // Filters
  const [search, setSearch] = useState('');
  const [jenisFilter, setJenisFilter] = useState('');
  const [warnaFilter, setWarnaFilter] = useState('');
  const [ukuranFilter, setUkuranFilter] = useState('');
  const [stokFilter, setStokFilter] = useState<'all' | 'gt0' | 'eq0'>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'hidden' | 'all'>('active');
  const [hargaBeliFilter, setHargaBeliFilter] = useState<'all' | 'empty' | 'has'>('all');
  const [jenisBarangFilter, setJenisBarangFilter] = useState<'all' | 'master' | 'single'>('all');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [page, setPage] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const activeFilterCount = [
    jenisFilter,
    warnaFilter,
    ukuranFilter,
    stokFilter !== 'all' ? stokFilter : '',
    statusFilter !== 'active' ? statusFilter : '',
    hargaBeliFilter !== 'all' ? hargaBeliFilter : '',
    jenisBarangFilter !== 'all' ? jenisBarangFilter : '',
    sort !== 'newest' ? sort : '',
  ].filter(Boolean).length;

  const resetFilters = () => {
    setSearch('');
    setJenisFilter('');
    setWarnaFilter('');
    setUkuranFilter('');
    setStokFilter('all');
    setStatusFilter('active');
    setHargaBeliFilter('all');
    setJenisBarangFilter('all');
    setSort('newest');
    setPage(1);
  };

  // Modals
  const [detailItem, setDetailItem] = useState<BarangItem | null>(null);
  const [logTarget, setLogTarget] = useState<BarangItem | null>(null);
  const [editItem, setEditItem] = useState<BarangItem | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Bulk Update Stok (Excel) state
  const [bulkStockOpen, setBulkStockOpen] = useState(false);
  const [bulkStockRows, setBulkStockRows] = useState<
    { barangId: number; sku: string; nama: string; stokSaatIni: number; stokBaru: number }[]
  >([]);
  const [bulkNotFoundSkus, setBulkNotFoundSkus] = useState<string[]>([]);
  const [bulkStockError, setBulkStockError] = useState<string | null>(null);
  const [bulkStockBusy, setBulkStockBusy] = useState(false);
  const bulkStockFileRef = useRef<HTMLInputElement | null>(null);

  // Create 3-mode state
  const [createMode, setCreateMode] = useState<CreateMode>('master');
  const [createError, setCreateError] = useState<string | null>(null);
  const [cForm, setCForm] = useState({
    sku: '',
    msku: '',
    nama: '',
    jenisId: '',
    supplierId: '',
    skuSupplier: '',
    warnaId: '',
    ukuranId: '',
    hargaBeli: '',
    hargaJual: '',
    stok: '0',
    deskripsi: '',
    parentId: '',
    kategoriIds: [] as number[],
  });
  const [variasiRows, setVariasiRows] = useState<VariasiDraftRow[]>([]);
  const [jenisSearch, setJenisSearch] = useState('');
  const [jenisDropdownOpen, setJenisDropdownOpen] = useState(false);
  const [supplierSearch, setSupplierSearch] = useState('');
  const [supplierDropdownOpen, setSupplierDropdownOpen] = useState(false);
  const [kategoriSearch, setKategoriSearch] = useState('');

  // Edit state
  const [eForm, setEForm] = useState({
    sku: '',
    msku: '',
    nama: '',
    jenisBarang: 'single' as 'master' | 'variasi' | 'single',
    jenisId: 0,
    warnaId: '',
    ukuranId: '',
    supplierId: '',
    skuSupplier: '',
    hargaBeli: '',
    hargaJual: '',
    stok: '0',
    hidden: false,
    deskripsi: '',
  });

  // Queries
  const { data, isLoading } = useQuery({
    queryKey: [
      'barang',
      activeBranchId,
      search,
      jenisFilter,
      warnaFilter,
      ukuranFilter,
      stokFilter,
      statusFilter,
      hargaBeliFilter,
      jenisBarangFilter,
      sort,
      page,
    ],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '25',
        stokFilter,
        statusFilter,
        jenisBarangFilter,
        sort,
      });
      if (activeBranchId) params.set('branchId', String(activeBranchId));
      if (search.trim()) params.set('search', search.trim());
      if (jenisFilter) params.set('jenisId', jenisFilter);
      if (warnaFilter) params.set('warnaId', warnaFilter);
      if (ukuranFilter) params.set('ukuranId', ukuranFilter);
      if (isAdminOrOwner && hargaBeliFilter !== 'all') {
        params.set('hargaBeliFilter', hargaBeliFilter);
      }
      return apiFetch<PaginatedResponse<BarangItem>>(`/inventarisasi/barang?${params.toString()}`);
    },
  });

  const { data: jenisList = [] } = useQuery({
    queryKey: ['master-data', 'jenis'],
    queryFn: () => apiFetch<MasterOption[]>('/master-data/jenis'),
  });
  const { data: warnaList = [] } = useQuery({
    queryKey: ['master-data', 'warna'],
    queryFn: () => apiFetch<MasterOption[]>('/master-data/warna'),
  });
  const { data: ukuranList = [] } = useQuery({
    queryKey: ['master-data', 'ukuran'],
    queryFn: () => apiFetch<MasterOption[]>('/master-data/ukuran'),
  });
  const { data: supplierList = [] } = useQuery({
    queryKey: ['master-data', 'supplier'],
    queryFn: () => apiFetch<MasterOption[]>('/master-data/supplier'),
  });
  const { data: kategoriList = [] } = useQuery({
    queryKey: ['master-data', 'kategori'],
    queryFn: () => apiFetch<MasterOption[]>('/master-data/kategori'),
  });

  const { data: masterList = [] } = useQuery({
    queryKey: ['barang-masters', activeBranchId],
    queryFn: () =>
      apiFetch<MasterBarangOption[]>(
        `/inventarisasi/barang/masters${activeBranchId ? `?branchId=${activeBranchId}` : ''}`,
      ),
    enabled: createOpen && createMode === 'variasi',
  });

  const { data: logs = [], isLoading: loadingLogs } = useQuery({
    queryKey: ['barang-logs', logTarget?.id],
    queryFn: () => apiFetch<BarangLogItem[]>(`/inventarisasi/barang/${logTarget!.id}/logs`),
    enabled: Boolean(logTarget),
  });

  // Helper: build auto-prefixed variation name
  const buildVariasiNama = (masterNama: string, warnaId: string, ukuranId: string) => {
    const warnaNama = warnaList.find((w) => String(w.id) === warnaId)?.nama;
    const ukuranNama = ukuranList.find((u) => String(u.id) === ukuranId)?.nama;
    const parts = [masterNama.trim() || 'Barang', warnaNama, ukuranNama].filter(Boolean);
    return parts.join(' - ');
  };

  const fetchGeneratedCode = async (mode: CreateMode, msku?: string) => {
    const bId = activeBranchId ?? 1;
    if (mode === 'variasi' && msku) {
      const res = await apiFetch<{ msku: string; skus: string[] }>(
        `/inventarisasi/barang/generate-codes?branchId=${bId}&mode=variasi&msku=${encodeURIComponent(msku)}&count=1`,
      );
      return res.skus[0] ?? '';
    }
    const res = await apiFetch<{ msku: string; sku: string }>(
      `/inventarisasi/barang/generate-codes?branchId=${bId}&mode=${mode}`,
    );
    return res.sku;
  };

  const addVariasiRow = async (baseMsku: string, defaultHargaJual: string, defaultHargaBeli: string) => {
    const sku = baseMsku ? await fetchGeneratedCode('variasi', baseMsku) : '';
    setVariasiRows((prev) => [
      ...prev,
      {
        key: `${Date.now()}-${Math.random()}`,
        sku,
        warnaId: '',
        ukuranId: '',
        namaOverride: '',
        stok: '0',
        hargaBeli: defaultHargaBeli,
        hargaJual: defaultHargaJual,
      },
    ]);
  };

  const openCreateModal = async (mode: CreateMode = 'master') => {
    setCreateError(null);
    setCreateMode(mode);
    setCreateOpen(true);
    const defaultJenisId = jenisList[0]?.id ? String(jenisList[0].id) : '1';
    if (mode === 'master' || mode === 'single') {
      const code = await fetchGeneratedCode(mode);
      setCForm({
        sku: code,
        msku: code,
        nama: '',
        jenisId: defaultJenisId,
        supplierId: '',
        skuSupplier: '',
        warnaId: '',
        ukuranId: '',
        hargaBeli: '',
        hargaJual: '',
        stok: '0',
        deskripsi: '',
        parentId: '',
        kategoriIds: [],
      });
      setJenisSearch('');
      setSupplierSearch('');
      setKategoriSearch('');
      setJenisDropdownOpen(false);
      setSupplierDropdownOpen(false);
      if (mode === 'master') {
        const varSku = await fetchGeneratedCode('variasi', code);
        setVariasiRows([
          {
            key: `${Date.now()}`,
            sku: varSku,
            warnaId: '',
            ukuranId: '',
            namaOverride: '',
            stok: '0',
            hargaBeli: '',
            hargaJual: '',
          },
        ]);
      } else {
        setVariasiRows([]);
      }
    } else {
      setCForm({
        sku: '',
        msku: '',
        nama: '',
        jenisId: defaultJenisId,
        supplierId: '',
        skuSupplier: '',
        warnaId: '',
        ukuranId: '',
        hargaBeli: '',
        hargaJual: '',
        stok: '0',
        deskripsi: '',
        parentId: '',
        kategoriIds: [],
      });
      setJenisSearch('');
      setSupplierSearch('');
      setKategoriSearch('');
      setJenisDropdownOpen(false);
      setSupplierDropdownOpen(false);
      setVariasiRows([]);
    }
  };

  const handleModeSwitch = async (mode: CreateMode) => {
    await openCreateModal(mode);
  };

  const handleSelectParentMaster = async (parentIdStr: string) => {
    const master = masterList.find((m) => String(m.id) === parentIdStr);
    if (!master) {
      setCForm((f) => ({ ...f, parentId: '', msku: '', nama: '' }));
      setVariasiRows([]);
      return;
    }
    const varSku = await fetchGeneratedCode('variasi', master.msku);
    setCForm((f) => ({
      ...f,
      parentId: String(master.id),
      msku: master.msku,
      nama: master.nama,
      jenisId: String(master.jenisId),
      supplierId: master.supplierId ? String(master.supplierId) : '',
      hargaJual: String(master.hargaJual),
      hargaBeli: master.hargaBeli !== null ? String(master.hargaBeli) : '',
    }));
    setVariasiRows([
      {
        key: `${Date.now()}`,
        sku: varSku,
        warnaId: '',
        ukuranId: '',
        namaOverride: '',
        stok: '0',
        hargaBeli: master.hargaBeli !== null ? String(master.hargaBeli) : '',
        hargaJual: String(master.hargaJual),
      },
    ]);
  };

  const createBarangMutation = useMutation({
    mutationFn: async () => {
      setCreateError(null);
      const branchId = activeBranchId ?? 1;

      if (createMode === 'single') {
        if (!cForm.skuSupplier.trim()) {
          throw new Error('SKU Supplier wajib diisi.');
        }
        const singleNama = buildVariasiNama(cForm.nama, cForm.warnaId, cForm.ukuranId);
        return apiFetch('/inventarisasi/barang', {
          method: 'POST',
          body: JSON.stringify({
            branchId,
            jenisBarang: 'single',
            sku: cForm.sku,
            msku: cForm.sku,
            nama: singleNama,
            jenisId: Number(cForm.jenisId),
            supplierId: cForm.supplierId ? Number(cForm.supplierId) : null,
            skuSupplier: cForm.skuSupplier.trim() || null,
            warnaId: cForm.warnaId ? Number(cForm.warnaId) : null,
            ukuranId: cForm.ukuranId ? Number(cForm.ukuranId) : null,
            hargaJual: Number(cForm.hargaJual) || 0,
            ...(isAdminOrOwner && cForm.hargaBeli !== '' ? { hargaBeli: Number(cForm.hargaBeli) } : {}),
            stok: Number(cForm.stok) || 0,
            deskripsi: cForm.deskripsi || null,
            kategoriIds: cForm.kategoriIds,
          }),
        });
      }

      if (variasiRows.length === 0) {
        throw new Error('Tambahkan minimal 1 variasi.');
      }

      const masterNama =
        createMode === 'variasi'
          ? masterList.find((m) => String(m.id) === cForm.parentId)?.nama ?? cForm.nama
          : cForm.nama;

      const variasiPayload = variasiRows.map((v) => ({
        nama: v.namaOverride.trim() || buildVariasiNama(masterNama, v.warnaId, v.ukuranId),
        sku: v.sku || undefined,
        warnaId: v.warnaId ? Number(v.warnaId) : null,
        ukuranId: v.ukuranId ? Number(v.ukuranId) : null,
        stok: Number(v.stok) || 0,
        hargaJual: Number(v.hargaJual || cForm.hargaJual) || 0,
        ...(isAdminOrOwner && (v.hargaBeli || cForm.hargaBeli)
          ? { hargaBeli: Number(v.hargaBeli || cForm.hargaBeli) }
          : {}),
      }));

      if (createMode === 'master') {
        if (!cForm.skuSupplier.trim()) {
          throw new Error('SKU Supplier wajib diisi.');
        }
        return apiFetch('/inventarisasi/barang/bulk-variasi', {
          method: 'POST',
          body: JSON.stringify({
            branchId,
            nama: cForm.nama,
            msku: cForm.msku || cForm.sku,
            jenisId: Number(cForm.jenisId),
            supplierId: cForm.supplierId ? Number(cForm.supplierId) : null,
            skuSupplier: cForm.skuSupplier.trim() || null,
            hargaJual: 0,
            hargaBeli: 0,
            deskripsi: cForm.deskripsi || null,
            kategoriIds: cForm.kategoriIds,
            variasi: variasiPayload,
          }),
        });
      }

      // createMode === 'variasi'
      if (!cForm.parentId) {
        throw new Error('Pilih Barang Master terlebih dahulu.');
      }
      return apiFetch('/inventarisasi/barang/bulk-variasi', {
        method: 'POST',
        body: JSON.stringify({
          branchId,
          parentId: Number(cForm.parentId),
          variasi: variasiPayload,
        }),
      });
    },
    onSuccess: () => {
      setCreateOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['barang'] });
      void queryClient.invalidateQueries({ queryKey: ['barang-masters'] });
    },
    onError: (err) => {
      setCreateError(err instanceof Error ? err.message : 'Gagal menyimpan barang');
    },
  });

  const openEditModal = (item: BarangItem) => {
    setEForm({
      sku: item.sku,
      msku: item.msku,
      nama: item.nama,
      jenisBarang: item.jenisBarang,
      jenisId: item.jenisId,
      warnaId: item.warnaId ? String(item.warnaId) : '',
      ukuranId: item.ukuranId ? String(item.ukuranId) : '',
      supplierId: item.supplierId ? String(item.supplierId) : '',
      skuSupplier: item.skuSupplier ?? '',
      hargaBeli: item.hargaBeli !== undefined && item.hargaBeli !== null ? String(item.hargaBeli) : '',
      hargaJual: String(item.hargaJual),
      stok: String(item.stok),
      hidden: item.hidden,
      deskripsi: item.deskripsi ?? '',
    });
    setEditItem(item);
  };

  const updateBarangMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/inventarisasi/barang/${editItem!.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          sku: eForm.sku,
          msku: eForm.msku || eForm.sku,
          nama: eForm.nama,
          jenisBarang: eForm.jenisBarang,
          jenisId: Number(eForm.jenisId),
          warnaId: eForm.warnaId ? Number(eForm.warnaId) : null,
          ukuranId: eForm.ukuranId ? Number(eForm.ukuranId) : null,
          supplierId: eForm.supplierId ? Number(eForm.supplierId) : null,
          skuSupplier: eForm.skuSupplier || null,
          hargaJual: Number(eForm.hargaJual) || 0,
          ...(isAdminOrOwner && eForm.hargaBeli !== '' ? { hargaBeli: Number(eForm.hargaBeli) } : {}),
          stok: Number(eForm.stok) || 0,
          hidden: eForm.hidden,
          deskripsi: eForm.deskripsi || null,
        }),
      }),
    onSuccess: () => {
      setEditItem(null);
      void queryClient.invalidateQueries({ queryKey: ['barang'] });
    },
  });

  const deleteBarang = useMutation({
    mutationFn: (id: number) => apiFetch(`/inventarisasi/barang/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['barang'] });
    },
  });

  const applyBulkStockMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ updatedCount: number }>('/inventarisasi/barang/bulk-stock/apply', {
        method: 'POST',
        body: JSON.stringify({
          branchId: activeBranchId ?? 1,
          items: bulkStockRows.map((r) => ({ barangId: r.barangId, stokBaru: r.stokBaru })),
        }),
      }),
    onSuccess: () => {
      setBulkStockOpen(false);
      setBulkStockRows([]);
      setBulkNotFoundSkus([]);
      setBulkStockError(null);
      void queryClient.invalidateQueries({ queryKey: ['barang'] });
      void queryClient.invalidateQueries({ queryKey: ['barang-logs'] });
    },
    onError: (err) => {
      setBulkStockError(err instanceof Error ? err.message : 'Gagal mengupdate stok');
    },
  });

  const handleDownloadStockTemplate = () => {
    const ws = XLSX.utils.json_to_sheet([
      { SKU: '11223344', 'Stok Baru': 6 },
      { SKU: '50538570943', 'Stok Baru': 10 },
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Update Stok');
    XLSX.writeFile(wb, 'template-update-stok.xlsx');
  };

  const handleUploadStockExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBulkStockError(null);
    setBulkStockBusy(true);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      if (!firstSheet) {
        setBulkStockError('Sheet Excel kosong.');
        return;
      }
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });
      const items: { sku: string; stokBaru: number }[] = [];

      for (const row of rawRows) {
        const skuKey = Object.keys(row).find((k) => k.toLowerCase().includes('sku'));
        const stokKey = Object.keys(row).find(
          (k) => k.toLowerCase().includes('stok') || k.toLowerCase().includes('qty'),
        );
        const sku = skuKey ? String(row[skuKey] ?? '').trim() : '';
        const rawStok = stokKey ? String(row[stokKey] ?? '').trim() : '';
        if (!sku || rawStok === '') continue;
        const stokBaru = Number(rawStok);
        if (!Number.isFinite(stokBaru)) continue;
        items.push({ sku, stokBaru: Math.trunc(stokBaru) });
      }

      if (items.length === 0) {
        setBulkStockError('Tidak ada baris valid dengan kolom SKU dan Stok Baru.');
        return;
      }

      const preview = await apiFetch<{
        matched: {
          barangId: number;
          sku: string;
          nama: string;
          stokSaatIni: number;
          stokBaru: number;
        }[];
        notFoundSkus: string[];
      }>('/inventarisasi/barang/bulk-stock/preview', {
        method: 'POST',
        body: JSON.stringify({ branchId: activeBranchId ?? 1, items }),
      });

      setBulkStockRows(preview.matched);
      setBulkNotFoundSkus(preview.notFoundSkus);
    } catch (err) {
      setBulkStockError(err instanceof Error ? err.message : 'Gagal membaca file Excel');
    } finally {
      setBulkStockBusy(false);
    }
  };

  const colCount = isAdminOrOwner ? 11 : 10;

  return (
    <div className="space-y-4">
      {/* Filter & Actions Card */}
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
              placeholder="Cari nama barang, SKU, atau MSKU..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-10 text-sm text-slate-900 transition focus:border-slate-900 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 md:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filter
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                  {activeFilterCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setBulkStockRows([]);
                setBulkNotFoundSkus([]);
                setBulkStockError(null);
                setBulkStockOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 shadow-2xs transition hover:bg-amber-100"
            >
              <Upload className="h-4 w-4 text-amber-700" />
              Update Stok
            </button>
            <button
              type="button"
              onClick={() => void openCreateModal('master')}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800 sm:flex-none sm:px-4"
            >
              <Plus className="h-4 w-4 text-amber-300" />
              Tambah Barang
            </button>
          </div>
        </div>

        {/* Multi-Filter Row */}
        <div
          className={`${mobileFiltersOpen ? 'grid' : 'hidden'} grid-cols-2 gap-2 sm:grid-cols-4 md:grid lg:grid-cols-4 xl:grid-cols-8`}
        >
          <select
            value={jenisBarangFilter}
            onChange={(e) => {
              setJenisBarangFilter(e.target.value as 'all' | 'master' | 'single');
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="all">Tipe: Semua</option>
            <option value="master">Tipe: Master + Variasi</option>
            <option value="single">Tipe: Single</option>
          </select>
          <select
            value={jenisFilter}
            onChange={(e) => {
              setJenisFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="">Semua Jenis</option>
            {jenisList.map((j) => (
              <option key={j.id} value={j.id}>
                {j.nama}
              </option>
            ))}
          </select>

          <select
            value={warnaFilter}
            onChange={(e) => {
              setWarnaFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="">Semua Warna</option>
            {warnaList.map((w) => (
              <option key={w.id} value={w.id}>
                {w.nama}
              </option>
            ))}
          </select>

          <select
            value={ukuranFilter}
            onChange={(e) => {
              setUkuranFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="">Semua Ukuran</option>
            {ukuranList.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nama}
              </option>
            ))}
          </select>

          <select
            value={stokFilter}
            onChange={(e) => {
              setStokFilter(e.target.value as 'all' | 'gt0' | 'eq0');
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="all">Stok: Semua</option>
            <option value="gt0">Stok: &gt; 0</option>
            <option value="eq0">Stok: Habis (0)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'active' | 'hidden' | 'all');
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="active">Status: Aktif</option>
            <option value="hidden">Status: Tersembunyi</option>
            <option value="all">Status: Semua</option>
          </select>

          {isAdminOrOwner && (
            <select
              value={hargaBeliFilter}
              onChange={(e) => {
                setHargaBeliFilter(e.target.value as 'all' | 'empty' | 'has');
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-700 focus:border-slate-900 focus:outline-none"
            >
              <option value="all">Harga Beli: Semua</option>
              <option value="empty">Harga Beli: Belum Ada (0)</option>
              <option value="has">Harga Beli: Sudah Ada</option>
            </select>
          )}

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as 'newest' | 'oldest');
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="newest">Dibuat: Terbaru</option>
            <option value="oldest">Dibuat: Terlama</option>
          </select>
        </div>
      </div>

      {/* Mobile Compact Grouped List (< md) */}
      <div className="space-y-2.5 md:hidden">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-24 animate-pulse rounded-2xl border border-slate-200/80 bg-white" />
          ))
        ) : !data?.data.length ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center text-sm text-slate-500">
            Tidak ada data barang yang sesuai filter.
          </div>
        ) : (
          data.data.map((item) => {
            const variations = item.variasi ?? [];
            const isMaster = item.jenisBarang === 'master';

            const renderActionIcons = (row: BarangItem) => (
              <div className="flex shrink-0 items-center gap-1">
                <button
                  onClick={() => setDetailItem(row)}
                  title="Detail"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 active:bg-slate-100"
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => openEditModal(row)}
                  title="Edit"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-amber-700 active:bg-amber-50"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                {isAdminOrOwner && (
                  <button
                    onClick={() => {
                      if (confirm(`Hapus barang "${row.nama}" (${row.sku})?`)) {
                        deleteBarang.mutate(row.id);
                      }
                    }}
                    title="Hapus"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 active:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  onClick={() => setLogTarget(row)}
                  title="Riwayat"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 active:bg-slate-100"
                >
                  <History className="h-3.5 w-3.5" />
                </button>
              </div>
            );

            return (
              <div
                key={item.id}
                className={`overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs ${
                  item.hidden ? 'opacity-70' : ''
                }`}
              >
                {/* Parent / Single Row */}
                <div className={`p-3.5 ${isMaster ? 'bg-slate-50/70' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold capitalize ${
                            isMaster
                              ? 'bg-amber-100/80 text-amber-800'
                              : item.jenisBarang === 'variasi'
                                ? 'bg-sky-50 text-sky-700'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {item.jenisBarang}
                        </span>
                        <span className="truncate font-medium text-slate-500">{item.jenis?.nama ?? '-'}</span>
                        {item.hidden && (
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            Hidden
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 truncate text-sm font-semibold text-slate-900">{item.nama}</h3>
                      {item.barangKategori && item.barangKategori.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {item.barangKategori.map((bk) => (
                            <span
                              key={bk.kategori.id}
                              className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                            >
                              {bk.kategori.nama}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                        <span className="font-mono">{item.sku}</span>
                        <span>·</span>
                        <span>{formatDate(item.createdAt)}</span>
                      </div>
                    </div>

                    {!isMaster && (
                      <span
                        className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                          item.stok <= 0 ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        Stok {item.stok}
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="text-xs">
                      <span className="font-bold text-slate-900">{formatRupiah(item.hargaJual)}</span>
                      {isAdminOrOwner && item.hargaBeli !== null && item.hargaBeli !== undefined && (
                        <span className="ml-2 text-[11px] text-slate-400">
                          Beli {formatRupiah(item.hargaBeli)}
                        </span>
                      )}
                    </div>
                    {renderActionIcons(item)}
                  </div>
                </div>

                {/* Compact Variasi List Inside Same Card */}
                {isMaster && variations.length > 0 && (
                  <div className="divide-y divide-slate-100 border-t border-slate-200/80">
                    {variations.map((v) => (
                      <div
                        key={v.id}
                        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 ${
                          v.hidden ? 'opacity-60' : ''
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-slate-800">
                              {[v.warna?.nama, v.ukuran?.nama].filter(Boolean).join(' · ') || v.nama}
                            </span>
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                v.stok <= 0 ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              {v.stok}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                            <span className="font-mono">{v.sku}</span>
                            <span>·</span>
                            <span className="font-semibold text-slate-800">{formatRupiah(v.hargaJual)}</span>
                            {isAdminOrOwner && v.hargaBeli !== null && v.hargaBeli !== undefined && (
                              <span className="text-[10px] text-slate-400">
                                (Beli {formatRupiah(v.hargaBeli)})
                              </span>
                            )}
                          </div>
                        </div>
                        {renderActionIcons(v)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Main Desktop Table (>= md) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-100/90 text-[11px] font-semibold tracking-wider text-slate-600 uppercase">
              <tr>
                <th className="border-r border-slate-200 px-3.5 py-3">SKU / MSKU</th>
                <th className="border-r border-slate-200 px-3.5 py-3">Jenis / Tipe</th>
                <th className="border-r border-slate-200 px-3.5 py-3">Nama Barang</th>
                <th className="border-r border-slate-200 px-3.5 py-3">Kategori</th>
                <th className="border-r border-slate-200 px-3.5 py-3">Varian</th>
                {isAdminOrOwner && <th className="border-r border-slate-200 px-3.5 py-3 text-right">Harga Beli</th>}
                <th className="border-r border-slate-200 px-3.5 py-3 text-right">Harga Jual</th>
                <th className="border-r border-slate-200 px-3.5 py-3 text-right">Stok</th>
                <th className="border-r border-slate-200 px-3.5 py-3">Status</th>
                <th className="border-r border-slate-200 px-3.5 py-3">Dibuat Pada</th>
                <th className="px-3.5 py-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {isLoading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={colCount} className="px-4 py-3.5">
                      <div className="h-5 w-full animate-pulse rounded-lg bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : !data?.data.length ? (
                <tr>
                  <td colSpan={colCount} className="px-4 py-12 text-center text-sm text-slate-500">
                    Tidak ada data barang yang sesuai filter.
                  </td>
                </tr>
              ) : (
                data.data.map((item) => {
                  const variations = item.variasi ?? [];
                  const hasVariations = item.jenisBarang === 'master' && variations.length > 0;

                  const renderRow = (row: BarangItem, isChild = false) => (
                    <tr
                      key={row.id}
                      className={`transition hover:bg-amber-50/40 ${
                        isChild ? 'bg-slate-50/70' : 'bg-white'
                      } ${row.hidden ? 'opacity-65' : ''}`}
                    >
                      <td className={`border-r border-slate-200 px-3.5 py-2.5 font-mono text-xs text-slate-700 ${isChild ? 'pl-7' : ''}`}>
                        <div className="flex items-center gap-1.5">
                          {isChild && (
                            <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}
                          <div>
                            <div className="font-semibold text-slate-900">{row.sku}</div>
                            <div className="text-[11px] text-slate-400">{row.msku}</div>
                          </div>
                        </div>
                      </td>
                      <td className="border-r border-slate-200 px-3.5 py-2.5">
                        <div className="text-xs font-semibold text-slate-800">{row.jenis?.nama ?? '-'}</div>
                        <div className="mt-0.5 flex items-center gap-1">
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold capitalize ${
                              row.jenisBarang === 'master'
                                ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70'
                                : row.jenisBarang === 'variasi'
                                  ? 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/70'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {row.jenisBarang}
                          </span>
                          {!isChild && hasVariations && (
                            <span className="text-[10px] font-medium text-slate-400">
                              ({variations.length})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className={`border-r border-slate-200 px-3.5 py-2.5 ${isChild ? 'text-xs text-slate-700' : 'font-medium text-slate-900'}`}>
                        {row.nama}
                      </td>
                      <td className="border-r border-slate-200 px-3.5 py-2.5">
                        {row.barangKategori && row.barangKategori.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {row.barangKategori.map((bk) => (
                              <span
                                key={bk.kategori.id}
                                className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 ring-1 ring-slate-200/70"
                              >
                                {bk.kategori.nama}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </td>
                      <td className="border-r border-slate-200 px-3.5 py-2.5 text-xs text-slate-600">
                        {[row.warna?.nama, row.ukuran?.nama].filter(Boolean).join(' · ') || '-'}
                      </td>
                      {isAdminOrOwner && (
                        <td className="border-r border-slate-200 px-3.5 py-2.5 text-right text-xs font-medium text-slate-600">
                          {row.hargaBeli !== null && row.hargaBeli !== undefined
                            ? formatRupiah(row.hargaBeli)
                            : '-'}
                        </td>
                      )}
                      <td className="border-r border-slate-200 px-3.5 py-2.5 text-right font-semibold text-slate-900">
                        {formatRupiah(row.hargaJual)}
                      </td>
                      <td className="border-r border-slate-200 px-3.5 py-2.5 text-right">
                        <span
                          className={`inline-flex rounded-lg px-2 py-0.5 text-xs font-semibold ${
                            row.stok <= 0
                              ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/70'
                              : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70'
                          }`}
                        >
                          {row.stok}
                        </span>
                      </td>
                      <td className="border-r border-slate-200 px-3.5 py-2.5">
                        <span
                          className={`inline-flex rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                            row.hidden
                              ? 'bg-slate-100 text-slate-500'
                              : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70'
                          }`}
                        >
                          {row.hidden ? 'Tersembunyi' : 'Aktif'}
                        </span>
                      </td>
                      <td className="border-r border-slate-200 px-3.5 py-2.5 text-xs whitespace-nowrap text-slate-500">
                        {formatDate(row.createdAt)}
                      </td>
                      <td className="px-3.5 py-2.5 text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => setDetailItem(row)}
                            title="Detail"
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => openEditModal(row)}
                            title="Edit"
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-amber-700 hover:bg-amber-50"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {isAdminOrOwner && (
                            <button
                              onClick={() => {
                                if (confirm(`Hapus barang "${row.nama}" (${row.sku})?`)) {
                                  deleteBarang.mutate(row.id);
                                }
                              }}
                              title="Hapus"
                              className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => setLogTarget(row)}
                            title="Riwayat"
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <History className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );

                  return (
                    <Fragment key={item.id}>
                      {renderRow(item, false)}
                      {hasVariations && variations.map((v) => renderRow(v, true))}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {data && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3 text-xs text-slate-600">
            <span>
              Total <strong className="text-slate-900">{data.meta.total.toLocaleString('id-ID')}</strong> barang · Halaman{' '}
              <strong className="text-slate-900">{data.meta.page}</strong> dari {data.meta.totalPages}
            </span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
              >
                Sebelumnya
              </button>
              <button
                disabled={page >= data.meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL TAMBAH BARANG (3 MODE: MASTER, VARIASI, SINGLE) */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Tambah Barang Baru</h3>
                <p className="text-xs text-slate-500">
                  Pilih tipe: Barang Master (+ variasi), Barang Variasi, atau Barang Single.
                </p>
              </div>
              <button
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 3-Mode Tabs */}
            <div className="border-b border-slate-200 bg-slate-50/70 px-6 py-2.5">
              <div className="inline-flex gap-1.5 rounded-xl bg-white p-1 ring-1 ring-slate-200/80">
                {(
                  [
                    { id: 'master', label: 'Barang Master + Variasi' },
                    { id: 'variasi', label: 'Barang Variasi' },
                    { id: 'single', label: 'Barang Single' },
                  ] as { id: CreateMode; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => void handleModeSwitch(m.id)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                      createMode === m.id
                        ? 'bg-slate-950 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                createBarangMutation.mutate();
              }}
              className="flex-1 space-y-4 overflow-y-auto p-6"
            >
              {createError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  {createError}
                </div>
              )}

              {/* MODE: VARIASI -> PILIH MASTER */}
              {createMode === 'variasi' && (
                <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Pilih Barang Master
                    </label>
                    <select
                      required
                      value={cForm.parentId}
                      onChange={(e) => void handleSelectParentMaster(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">-- Pilih Barang Master --</option>
                      {masterList.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nama} (MSKU: {m.msku})
                        </option>
                      ))}
                    </select>
                  </div>
                  {cForm.parentId && (
                    <div className="text-xs text-slate-600 sm:col-span-2">
                      MSKU Master: <strong className="font-mono text-slate-900">{cForm.msku}</strong>
                    </div>
                  )}
                </div>
              )}

              {/* MODE: MASTER OR SINGLE -> DATA INDUK */}
              {createMode !== 'variasi' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      SKU / MSKU (Auto: MSKU = SKU)
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        required
                        value={cForm.sku}
                        onChange={(e) => setCForm({ ...cForm, sku: e.target.value, msku: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const code = await fetchGeneratedCode(createMode);
                          setCForm((f) => ({ ...f, sku: code, msku: code }));
                        }}
                        title="Generate ulang SKU/MSKU"
                        className="rounded-xl border border-slate-200 px-2.5 text-slate-600 hover:bg-slate-50"
                      >
                        <RefreshCw className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Jenis (Cari &amp; Pilih)
                    </label>
                    <input
                      type="text"
                      value={
                        jenisDropdownOpen
                          ? jenisSearch
                          : (jenisList.find((j) => String(j.id) === String(cForm.jenisId))?.nama ??
                            jenisSearch)
                      }
                      onFocus={() => {
                        setJenisSearch('');
                        setJenisDropdownOpen(true);
                      }}
                      onChange={(e) => {
                        setJenisSearch(e.target.value);
                        setJenisDropdownOpen(true);
                      }}
                      placeholder="Ketik untuk mencari jenis..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-amber-400"
                    />
                    {jenisDropdownOpen && (
                      <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                        {jenisList
                          .filter((j) =>
                            j.nama.toLowerCase().includes(jenisSearch.trim().toLowerCase()),
                          )
                          .map((j) => (
                            <button
                              key={j.id}
                              type="button"
                              onClick={() => {
                                setCForm({ ...cForm, jenisId: String(j.id) });
                                setJenisSearch(j.nama);
                                setJenisDropdownOpen(false);
                              }}
                              className={`block w-full px-3 py-2 text-left text-xs hover:bg-slate-50 ${
                                String(cForm.jenisId) === String(j.id)
                                  ? 'bg-amber-50 font-semibold text-amber-800'
                                  : 'text-slate-700'
                              }`}
                            >
                              {j.nama}
                            </button>
                          ))}
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      {createMode === 'master' ? 'Nama Barang Master' : 'Nama Barang Single'}
                    </label>
                    <input
                      required
                      value={cForm.nama}
                      onChange={(e) => setCForm({ ...cForm, nama: e.target.value })}
                      placeholder="Contoh: Gamis Silk Premium"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="relative">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Supplier (Cari &amp; Pilih)
                    </label>
                    <input
                      type="text"
                      value={
                        supplierDropdownOpen
                          ? supplierSearch
                          : (supplierList.find((s) => String(s.id) === String(cForm.supplierId))
                              ?.nama ?? supplierSearch)
                      }
                      onFocus={() => {
                        setSupplierSearch('');
                        setSupplierDropdownOpen(true);
                      }}
                      onChange={(e) => {
                        setSupplierSearch(e.target.value);
                        setSupplierDropdownOpen(true);
                      }}
                      placeholder="Ketik untuk mencari supplier..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-amber-400"
                    />
                    {supplierDropdownOpen && (
                      <div className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                        <button
                          type="button"
                          onClick={() => {
                            setCForm({ ...cForm, supplierId: '' });
                            setSupplierSearch('');
                            setSupplierDropdownOpen(false);
                          }}
                          className="block w-full border-b border-slate-100 px-3 py-2 text-left text-xs text-slate-400 hover:bg-slate-50"
                        >
                          - Tanpa Supplier -
                        </button>
                        {supplierList
                          .filter((s) =>
                            s.nama.toLowerCase().includes(supplierSearch.trim().toLowerCase()),
                          )
                          .map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                setCForm({ ...cForm, supplierId: String(s.id) });
                                setSupplierSearch(s.nama);
                                setSupplierDropdownOpen(false);
                              }}
                              className={`block w-full px-3 py-2 text-left text-xs hover:bg-slate-50 ${
                                String(cForm.supplierId) === String(s.id)
                                  ? 'bg-amber-50 font-semibold text-amber-800'
                                  : 'text-slate-700'
                              }`}
                            >
                              {s.nama}
                            </button>
                          ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      SKU Supplier <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={cForm.skuSupplier}
                      onChange={(e) => setCForm({ ...cForm, skuSupplier: e.target.value })}
                      placeholder={
                        createMode === 'master'
                          ? 'Wajib diisi, otomatis diikuti semua variasi...'
                          : 'Wajib diisi, kode SKU dari supplier...'
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-amber-400"
                    />
                  </div>

                  {/* Multi Kategori */}
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Kategori (Bisa Pilih Beberapa)
                    </label>
                    {cForm.kategoriIds.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        {cForm.kategoriIds.map((katId) => {
                          const kat = kategoriList.find((k) => k.id === katId);
                          if (!kat) return null;
                          return (
                            <span
                              key={katId}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white"
                            >
                              {kat.nama}
                              <button
                                type="button"
                                onClick={() =>
                                  setCForm((f) => ({
                                    ...f,
                                    kategoriIds: f.kategoriIds.filter((id) => id !== katId),
                                  }))
                                }
                                className="text-amber-300 hover:text-white"
                              >
                                ×
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}
                    <input
                      type="text"
                      value={kategoriSearch}
                      onChange={(e) => setKategoriSearch(e.target.value)}
                      placeholder="Cari kategori..."
                      className="mb-1.5 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-amber-400"
                    />
                    <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-2">
                      {kategoriList
                        .filter((k) =>
                          k.nama.toLowerCase().includes(kategoriSearch.trim().toLowerCase()),
                        )
                        .map((k) => {
                          const checked = cForm.kategoriIds.includes(k.id);
                          return (
                            <button
                              key={k.id}
                              type="button"
                              onClick={() =>
                                setCForm((f) => ({
                                  ...f,
                                  kategoriIds: checked
                                    ? f.kategoriIds.filter((id) => id !== k.id)
                                    : [...f.kategoriIds, k.id],
                                }))
                              }
                              className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                                checked
                                  ? 'border-amber-500 bg-amber-100 text-amber-900'
                                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              {checked ? '✓ ' : '+ '}
                              {k.nama}
                            </button>
                          );
                        })}
                    </div>
                  </div>

                  {createMode === 'single' && (
                    <>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Harga Jual
                        </label>
                        <RupiahInput
                          required
                          value={cForm.hargaJual}
                          onChange={(digits) => setCForm({ ...cForm, hargaJual: digits })}
                        />
                      </div>

                      {isAdminOrOwner && (
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Harga Beli (Admin/Owner)
                          </label>
                          <RupiahInput
                            value={cForm.hargaBeli}
                            onChange={(digits) => setCForm({ ...cForm, hargaBeli: digits })}
                          />
                        </div>
                      )}
                    </>
                  )}

                  {createMode === 'single' && (
                    <>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">Warna</label>
                        <SearchableOptionSelect
                          options={warnaList}
                          value={cForm.warnaId}
                          onChange={(id) => setCForm({ ...cForm, warnaId: id })}
                          emptyLabel="- Tanpa Warna -"
                          placeholder="Cari warna..."
                          inputClassName="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-amber-400"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">Ukuran</label>
                        <SearchableOptionSelect
                          options={ukuranList}
                          value={cForm.ukuranId}
                          onChange={(id) => setCForm({ ...cForm, ukuranId: id })}
                          emptyLabel="- Tanpa Ukuran -"
                          placeholder="Cari ukuran..."
                          inputClassName="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-amber-400"
                        />
                      </div>
                      <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-600">
                        Auto nama tersimpan:{' '}
                        <strong className="text-slate-900">
                          {buildVariasiNama(cForm.nama, cForm.warnaId, cForm.ukuranId)}
                        </strong>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* MULTI-VARIASI SECTION (FOR MASTER & VARIASI MODES) */}
              {(createMode === 'master' || (createMode === 'variasi' && cForm.parentId)) && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        Daftar Variasi ({variasiRows.length})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Nama variasi otomatis ber-prefix sesuai nama master + warna/ukuran.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void addVariasiRow(
                          createMode === 'master' ? cForm.msku || cForm.sku : cForm.msku,
                          cForm.hargaJual,
                          cForm.hargaBeli,
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Plus className="h-3.5 w-3.5 text-amber-300" />
                      Tambah Variasi
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {variasiRows.map((v, idx) => {
                      const previewNama =
                        v.namaOverride.trim() || buildVariasiNama(cForm.nama, v.warnaId, v.ukuranId);
                      return (
                        <div
                          key={v.key}
                          className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-12"
                        >
                          <div className="sm:col-span-3">
                            <label className="mb-1 block text-[10px] font-semibold text-slate-500">
                              SKU Variasi #{idx + 1}
                            </label>
                            <input
                              required
                              value={v.sku}
                              onChange={(e) =>
                                setVariasiRows((rows) =>
                                  rows.map((r) => (r.key === v.key ? { ...r, sku: e.target.value } : r)),
                                )
                              }
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="mb-1 block text-[10px] font-semibold text-slate-500">Warna</label>
                            <SearchableOptionSelect
                              options={warnaList}
                              value={v.warnaId}
                              onChange={(id) =>
                                setVariasiRows((rows) =>
                                  rows.map((r) => (r.key === v.key ? { ...r, warnaId: id } : r)),
                                )
                              }
                              emptyLabel="- Tanpa Warna -"
                              placeholder="Cari warna..."
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="mb-1 block text-[10px] font-semibold text-slate-500">Ukuran</label>
                            <SearchableOptionSelect
                              options={ukuranList}
                              value={v.ukuranId}
                              onChange={(id) =>
                                setVariasiRows((rows) =>
                                  rows.map((r) => (r.key === v.key ? { ...r, ukuranId: id } : r)),
                                )
                              }
                              emptyLabel="- Tanpa Ukuran -"
                              placeholder="Cari ukuran..."
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="mb-1 block text-[10px] font-semibold text-slate-500">Harga Jual</label>
                            <RupiahInput
                              compact
                              value={v.hargaJual}
                              placeholder={cForm.hargaJual || '0'}
                              onChange={(digits) =>
                                setVariasiRows((rows) =>
                                  rows.map((r) => (r.key === v.key ? { ...r, hargaJual: digits } : r)),
                                )
                              }
                            />
                          </div>
                          <div className="flex items-end justify-end sm:col-span-1">
                            <button
                              type="button"
                              disabled={variasiRows.length <= 1}
                              onClick={() =>
                                setVariasiRows((rows) => rows.filter((r) => r.key !== v.key))
                              }
                              className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="sm:col-span-12">
                            <input
                              value={v.namaOverride}
                              onChange={(e) =>
                                setVariasiRows((rows) =>
                                  rows.map((r) =>
                                    r.key === v.key ? { ...r, namaOverride: e.target.value } : r,
                                  ),
                                )
                              }
                              placeholder={`Auto nama: ${previewNama}`}
                              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-700"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={createBarangMutation.isPending}
                  className="rounded-xl bg-slate-950 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {createBarangMutation.isPending ? 'Menyimpan...' : 'Simpan Barang'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DETAIL BARANG */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onClick={() => setDetailItem(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">{detailItem.nama}</h3>
                <p className="font-mono text-xs text-slate-500">
                  SKU: {detailItem.sku} · MSKU: {detailItem.msku}
                </p>
              </div>
              <button
                onClick={() => setDetailItem(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs">
              <DetailRow label="Jenis / Tipe" value={`${detailItem.jenis?.nama ?? '-'} (${detailItem.jenisBarang})`} />
              <DetailRow
                label="Varian"
                value={[detailItem.warna?.nama, detailItem.ukuran?.nama].filter(Boolean).join(' · ') || '-'}
              />
              <DetailRow label="Supplier" value={detailItem.supplier?.nama ?? '-'} />
              <DetailRow label="SKU Supplier" value={detailItem.skuSupplier ?? '-'} />
              {isAdminOrOwner && (
                <DetailRow
                  label="Harga Beli"
                  value={
                    detailItem.hargaBeli !== null && detailItem.hargaBeli !== undefined
                      ? formatRupiah(detailItem.hargaBeli)
                      : '-'
                  }
                />
              )}
              <DetailRow label="Harga Jual" value={formatRupiah(detailItem.hargaJual)} />
              <DetailRow label="Stok Saat Ini" value={String(detailItem.stok)} />
              <DetailRow label="Status" value={detailItem.hidden ? 'Tersembunyi' : 'Aktif'} />
              <DetailRow label="Dibuat Pada" value={formatDateTime(detailItem.createdAt)} />
              <DetailRow
                label="Kategori"
                value={
                  detailItem.barangKategori?.map((bk) => bk.kategori.nama).join(', ') || '-'
                }
              />
            </div>
            {detailItem.deskripsi && (
              <div className="mt-3 rounded-xl border border-slate-200 p-3 text-xs text-slate-600">
                <div className="mb-1 font-semibold text-slate-700">Deskripsi</div>
                {detailItem.deskripsi}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL EDIT BARANG */}
      {editItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onClick={() => setEditItem(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Edit Barang: {editItem.nama}</h3>
              <button
                onClick={() => setEditItem(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateBarangMutation.mutate();
              }}
              className="grid gap-3 sm:grid-cols-2"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">SKU</label>
                <input
                  required
                  value={eForm.sku}
                  onChange={(e) => setEForm({ ...eForm, sku: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">MSKU</label>
                <input
                  required
                  value={eForm.msku}
                  onChange={(e) => setEForm({ ...eForm, msku: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-600">Nama Barang</label>
                <input
                  required
                  value={eForm.nama}
                  onChange={(e) => setEForm({ ...eForm, nama: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Jenis</label>
                <select
                  value={eForm.jenisId}
                  onChange={(e) => setEForm({ ...eForm, jenisId: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {jenisList.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Warna</label>
                <select
                  value={eForm.warnaId}
                  onChange={(e) => setEForm({ ...eForm, warnaId: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">- Tanpa Warna -</option>
                  {warnaList.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Ukuran</label>
                <select
                  value={eForm.ukuranId}
                  onChange={(e) => setEForm({ ...eForm, ukuranId: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">- Tanpa Ukuran -</option>
                  {ukuranList.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nama}
                    </option>
                  ))}
                </select>
              </div>
              {isAdminOrOwner && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Harga Beli (Admin/Owner)
                  </label>
                  <RupiahInput
                    value={eForm.hargaBeli}
                    onChange={(digits) => setEForm({ ...eForm, hargaBeli: digits })}
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Harga Jual</label>
                <RupiahInput
                  required
                  value={eForm.hargaJual}
                  onChange={(digits) => setEForm({ ...eForm, hargaJual: digits })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={eForm.hidden}
                    onChange={(e) => setEForm({ ...eForm, hidden: e.target.checked })}
                  />
                  Sembunyikan barang (Hidden)
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setEditItem(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={updateBarangMutation.isPending}
                  className="rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white"
                >
                  {updateBarangMutation.isPending ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL RIWAYAT (barang_log) */}
      {logTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onClick={() => setLogTarget(null)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Riwayat Barang</h3>
                <p className="text-xs text-slate-500">
                  {logTarget.nama} (<span className="font-mono">{logTarget.sku}</span>)
                </p>
              </div>
              <button
                onClick={() => setLogTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-6">
              {loadingLogs ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Memuat riwayat barang_log...
                </div>
              ) : !logs.length ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  Belum ada catatan riwayat pada barang ini.
                </div>
              ) : (
                logs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-300">
                        {log.aksi}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </div>
                    {log.keterangan && (
                      <p className="mt-2 text-slate-700">{log.keterangan}</p>
                    )}
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-700">
                        Stok: {log.stokAwal} <ArrowRight className="h-3 w-3" /> {log.stokAkhir}
                      </span>
                      <span>Oleh: {log.user?.username ?? 'Sistem'}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
      {/* MODAL UPDATE STOK MASSAL (EXCEL) */}
      {bulkStockOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          onClick={() => setBulkStockOpen(false)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Update Stok Barang (Excel)
                </h3>
                <p className="text-xs text-slate-500">
                  Download template Excel, isi kolom SKU dan Stok Baru, lalu import untuk review sebelum disimpan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkStockOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-6">
              <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <button
                  type="button"
                  onClick={handleDownloadStockTemplate}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Template (.xlsx)
                </button>
                <button
                  type="button"
                  disabled={bulkStockBusy}
                  onClick={() => bulkStockFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5 text-amber-300" />
                  {bulkStockBusy ? 'Memproses Excel...' : 'Import Excel (.xlsx)'}
                </button>
                <input
                  ref={bulkStockFileRef}
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={(e) => void handleUploadStockExcel(e)}
                  className="hidden"
                />
              </div>

              {bulkStockError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  {bulkStockError}
                </div>
              )}

              {bulkNotFoundSkus.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                  <strong>{bulkNotFoundSkus.length} SKU tidak ditemukan</strong> di cabang ini:{' '}
                  <span className="font-mono">
                    {bulkNotFoundSkus.slice(0, 10).join(', ')}
                    {bulkNotFoundSkus.length > 10 ? '...' : ''}
                  </span>
                </div>
              )}

              {bulkStockRows.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400">
                  Silakan upload file Excel (.xlsx) untuk melihat preview perubahan stok.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-100/90 text-[11px] font-semibold uppercase text-slate-600">
                      <tr>
                        <th className="border-r border-slate-200 px-3.5 py-2.5">SKU</th>
                        <th className="border-r border-slate-200 px-3.5 py-2.5">Nama Barang</th>
                        <th className="border-r border-slate-200 px-3.5 py-2.5 text-right">
                          Stok Saat Ini (Sistem)
                        </th>
                        <th className="border-r border-slate-200 px-3.5 py-2.5 text-right">
                          Update Stok
                        </th>
                        <th className="px-3.5 py-2.5 text-right">Selisih</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {bulkStockRows.map((r) => {
                        const diff = r.stokBaru - r.stokSaatIni;
                        return (
                          <tr key={r.barangId} className="hover:bg-slate-50/70">
                            <td className="border-r border-slate-200 px-3.5 py-2 font-mono text-slate-700">
                              {r.sku}
                            </td>
                            <td className="border-r border-slate-200 px-3.5 py-2 font-medium text-slate-900">
                              {r.nama}
                            </td>
                            <td className="border-r border-slate-200 px-3.5 py-2 text-right text-slate-600">
                              {r.stokSaatIni}
                            </td>
                            <td className="border-r border-slate-200 px-3.5 py-2 text-right font-bold text-slate-900">
                              {r.stokBaru}
                            </td>
                            <td
                              className={`px-3.5 py-2 text-right font-bold ${
                                diff > 0
                                  ? 'text-emerald-600'
                                  : diff < 0
                                    ? 'text-rose-600'
                                    : 'text-slate-400'
                              }`}
                            >
                              {diff > 0 ? `+${diff}` : diff}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4">
              <span className="text-xs text-slate-500">
                Total <strong className="text-slate-900">{bulkStockRows.length}</strong> barang siap diupdate
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setBulkStockOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={bulkStockRows.length === 0 || applyBulkStockMutation.isPending}
                  onClick={() => {
                    if (
                      confirm(
                        `Update stok ${bulkStockRows.length} barang sesuai review? Perubahan akan dicatat ke log barang.`,
                      )
                    ) {
                      applyBulkStockMutation.mutate();
                    }
                  }}
                  className="rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  {applyBulkStockMutation.isPending
                    ? 'Mengupdate...'
                    : `Update Stok (${bulkStockRows.length})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] font-medium text-slate-400">{label}</div>
      <div className="mt-0.5 font-semibold text-slate-800">{value}</div>
    </div>
  );
}
