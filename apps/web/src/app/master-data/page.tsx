'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2, Plus, Search, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';

type MasterTab = 'kategori' | 'jenis' | 'warna' | 'supplier';

interface MasterRow {
  id: number;
  nama: string;
  kodeHex?: string | null;
  telepon?: string | null;
}

export default function MasterDataPage() {
  const [tab, setTab] = useState<MasterTab>('kategori');
  const [nama, setNama] = useState('');
  const [extra, setExtra] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const queryClient = useQueryClient();

  const { data = [], isLoading } = useQuery({
    queryKey: ['master-data', tab],
    queryFn: () => apiFetch<MasterRow[]>(`/master-data/${tab}`),
  });

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data;
    return data.filter(
      (row) =>
        row.nama.toLowerCase().includes(q) ||
        String(row.id).includes(q) ||
        (row.kodeHex && row.kodeHex.toLowerCase().includes(q)) ||
        (row.telepon && row.telepon.toLowerCase().includes(q)),
    );
  }, [data, search]);

  const totalPages = Math.max(1, Math.ceil(filteredData.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedData = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredData.slice(start, start + pageSize);
  }, [filteredData, safePage]);

  const colCount = tab === 'warna' || tab === 'supplier' ? 4 : 3;

  const createMutation = useMutation({
    mutationFn: () => {
      const payload: Record<string, string> = { nama };
      if (tab === 'warna' && extra) payload.kodeHex = extra;
      if (tab === 'supplier' && extra) payload.telepon = extra;
      return apiFetch(`/master-data/${tab}`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      setNama('');
      setExtra('');
      void queryClient.invalidateQueries({ queryKey: ['master-data', tab] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/master-data/${tab}/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['master-data', tab] });
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200/80 bg-white p-1 shadow-2xs">
        {(['kategori', 'jenis', 'warna', 'supplier'] as MasterTab[]).map((t) => (
          <button
            key={t}
            onClick={() => {
              setTab(t);
              setSearch('');
              setPage(1);
            }}
            className={`rounded-lg px-4 py-2 text-xs font-semibold capitalize transition ${
              tab === t ? 'bg-slate-950 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (nama.trim()) createMutation.mutate();
        }}
        className="flex flex-wrap gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs"
      >
        <input
          type="text"
          required
          value={nama}
          onChange={(e) => setNama(e.target.value)}
          placeholder={`Tambah ${tab} baru...`}
          className="min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 transition focus:border-slate-900 focus:bg-white focus:outline-none"
        />
        {(tab === 'warna' || tab === 'supplier') && (
          <input
            type="text"
            value={extra}
            onChange={(e) => setExtra(e.target.value)}
            placeholder={tab === 'warna' ? 'Kode Hex (#000000)' : 'Telepon'}
            className="w-52 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 transition focus:border-slate-900 focus:bg-white focus:outline-none"
          />
        )}
        <button
          type="submit"
          disabled={createMutation.isPending}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800"
        >
          <Plus className="h-4 w-4 text-amber-300" />
          Simpan
        </button>
      </form>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/60 px-4 py-3">
          <div className="relative w-full sm:max-w-sm">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={`Cari ${tab}...`}
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-8 pl-9 text-xs text-slate-900 transition focus:border-slate-900 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPage(1);
                }}
                title="Hapus pencarian"
                className="absolute top-2.5 right-2.5 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <span className="text-xs text-slate-500">
            Total <strong className="text-slate-800">{filteredData.length}</strong> {tab}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-100/90 text-[11px] font-semibold tracking-wider text-slate-600 uppercase">
            <tr>
              <th className="border-r border-slate-200 px-5 py-3">ID</th>
              <th className="border-r border-slate-200 px-5 py-3">Nama</th>
              {tab === 'warna' && <th className="border-r border-slate-200 px-5 py-3">Kode Hex</th>}
              {tab === 'supplier' && <th className="border-r border-slate-200 px-5 py-3">Telepon</th>}
              <th className="px-5 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {isLoading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <tr key={idx}>
                  <td colSpan={colCount} className="px-5 py-3">
                    <div className="h-5 w-full animate-pulse rounded-lg bg-slate-100" />
                  </td>
                </tr>
              ))
            ) : paginatedData.length === 0 ? (
              <tr>
                <td colSpan={colCount} className="px-5 py-10 text-center text-sm text-slate-500">
                  {search.trim()
                    ? `Tidak ada ${tab} yang cocok dengan "${search}".`
                    : `Belum ada data ${tab}.`}
                </td>
              </tr>
            ) : (
              paginatedData.map((row) => (
                <tr key={row.id} className="transition hover:bg-amber-50/40">
                  <td className="border-r border-slate-200 px-5 py-2.5 font-mono text-xs text-slate-400">
                    #{row.id}
                  </td>
                  <td className="border-r border-slate-200 px-5 py-2.5 font-medium text-slate-900">
                    {row.nama}
                  </td>
                  {tab === 'warna' && (
                    <td className="border-r border-slate-200 px-5 py-2.5 font-mono text-xs text-slate-600">
                      {row.kodeHex ?? '-'}
                    </td>
                  )}
                  {tab === 'supplier' && (
                    <td className="border-r border-slate-200 px-5 py-2.5 text-xs text-slate-600">
                      {row.telepon ?? '-'}
                    </td>
                  )}
                  <td className="px-5 py-2.5 text-right">
                    <button
                      onClick={() => deleteMutation.mutate(row.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/50 px-2.5 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3 text-xs text-slate-600">
          <span>
            Menampilkan{' '}
            <strong className="text-slate-900">
              {filteredData.length === 0 ? 0 : (safePage - 1) * pageSize + 1}
            </strong>
            –
            <strong className="text-slate-900">
              {Math.min(safePage * pageSize, filteredData.length)}
            </strong>{' '}
            dari <strong className="text-slate-900">{filteredData.length}</strong> data · Halaman{' '}
            <strong className="text-slate-900">{safePage}</strong> dari {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
