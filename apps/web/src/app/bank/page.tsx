'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Landmark, Tags, Plus, Pencil, Trash2, Power, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/providers/AppProviders';

type BankTab = 'banks' | 'jenis';

interface BankRow {
  id: number;
  namaBank: string;
  jenis: string;
  noRekening: string;
  atasNama: string;
  status: boolean;
  branchId: number | null;
  branch?: { id: number; name: string } | null;
}

interface BankJenisRow {
  id: number;
  namaJenis: string;
  kategori: 'bank' | 'non_bank' | null;
  deskripsi: string | null;
  warnaBadge: string | null;
  status: boolean | null;
}

export default function BankPage() {
  const { activeBranchId, branches } = useAuth();
  const [tab, setTab] = useState<BankTab>('banks');
  const queryClient = useQueryClient();

  const { data: banks = [], isLoading: loadingBanks } = useQuery({
    queryKey: ['banks', activeBranchId],
    queryFn: () => apiFetch<BankRow[]>(`/banks${activeBranchId ? `?branchId=${activeBranchId}` : ''}`),
  });

  const { data: jenisList = [], isLoading: loadingJenis } = useQuery({
    queryKey: ['bank-jenis'],
    queryFn: () => apiFetch<BankJenisRow[]>('/banks/jenis'),
  });

  // Bank Modal
  const [bankModal, setBankModal] = useState<null | { mode: 'create' | 'edit'; item?: BankRow }>(null);
  const [bForm, setBForm] = useState({
    namaBank: '',
    jenis: '',
    noRekening: '',
    atasNama: '',
    branchId: '',
    status: true,
  });

  const openBankModal = (mode: 'create' | 'edit', item?: BankRow) => {
    setBForm({
      namaBank: item?.namaBank ?? '',
      jenis: item?.jenis ?? jenisList[0]?.namaJenis ?? 'Transfer',
      noRekening: item?.noRekening ?? '',
      atasNama: item?.atasNama ?? '',
      branchId: item?.branchId ? String(item.branchId) : activeBranchId ? String(activeBranchId) : '',
      status: item?.status ?? true,
    });
    setBankModal({ mode, item });
  };

  const saveBank = useMutation({
    mutationFn: () => {
      const payload = {
        namaBank: bForm.namaBank,
        jenis: bForm.jenis,
        noRekening: bForm.noRekening,
        atasNama: bForm.atasNama,
        branchId: bForm.branchId ? Number(bForm.branchId) : null,
        status: bForm.status,
      };
      if (bankModal?.mode === 'edit' && bankModal.item) {
        return apiFetch(`/banks/${bankModal.item.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      }
      return apiFetch('/banks', { method: 'POST', body: JSON.stringify(payload) });
    },
    onSuccess: () => {
      setBankModal(null);
      void queryClient.invalidateQueries({ queryKey: ['banks'] });
    },
  });

  const toggleBankStatus = useMutation({
    mutationFn: (id: number) => apiFetch(`/banks/${id}/toggle-status`, { method: 'PATCH' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['banks'] }),
  });

  const deleteBank = useMutation({
    mutationFn: (id: number) => apiFetch(`/banks/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['banks'] }),
  });

  // Jenis Bank Modal
  const [jenisModal, setJenisModal] = useState<null | { mode: 'create' | 'edit'; item?: BankJenisRow }>(null);
  const [jForm, setJForm] = useState({
    namaJenis: '',
    kategori: 'bank' as 'bank' | 'non_bank',
    deskripsi: '',
    warnaBadge: 'primary',
    status: true,
  });

  const saveJenis = useMutation({
    mutationFn: () => {
      if (jenisModal?.mode === 'edit' && jenisModal.item) {
        return apiFetch(`/banks/jenis/${jenisModal.item.id}`, {
          method: 'PATCH',
          body: JSON.stringify(jForm),
        });
      }
      return apiFetch('/banks/jenis', { method: 'POST', body: JSON.stringify(jForm) });
    },
    onSuccess: () => {
      setJenisModal(null);
      void queryClient.invalidateQueries({ queryKey: ['bank-jenis'] });
    },
  });

  const deleteJenis = useMutation({
    mutationFn: (id: number) => apiFetch(`/banks/jenis/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['bank-jenis'] }),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-2xs">
        <button
          onClick={() => setTab('banks')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === 'banks' ? 'bg-slate-950 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Landmark className={`h-3.5 w-3.5 ${tab === 'banks' ? 'text-amber-300' : ''}`} />
          Daftar Rekening / Bank
        </button>
        <button
          onClick={() => setTab('jenis')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === 'jenis' ? 'bg-slate-950 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Tags className={`h-3.5 w-3.5 ${tab === 'jenis' ? 'text-amber-300' : ''}`} />
          Jenis Bank
        </button>
      </div>

      {tab === 'banks' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/60 px-5 py-3.5">
            <span className="text-sm font-semibold text-slate-900">Rekening &amp; Metode Bank ({banks.length})</span>
            <button
              onClick={() => openBankModal('create')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5 text-amber-300" />
              Tambah Bank
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/40 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Nama Bank</th>
                <th className="px-5 py-3">Jenis</th>
                <th className="px-5 py-3">No. Rekening</th>
                <th className="px-5 py-3">Atas Nama</th>
                <th className="px-5 py-3">Cabang</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingBanks ? (
                <tr>
                  <td colSpan={7} className="px-5 py-6 text-center text-slate-400">
                    Memuat data bank...
                  </td>
                </tr>
              ) : (
                banks.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3 font-semibold text-slate-900">{b.namaBank}</td>
                    <td className="px-5 py-3">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                        {b.jenis}
                      </span>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-700">{b.noRekening}</td>
                    <td className="px-5 py-3 text-slate-700">{b.atasNama}</td>
                    <td className="px-5 py-3 text-xs text-slate-500">{b.branch?.name ?? 'Semua Cabang'}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          b.status
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {b.status ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          onClick={() => toggleBankStatus.mutate(b.id)}
                          title="Ubah status"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => openBankModal('edit', b)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Hapus bank "${b.namaBank}"?`)) deleteBank.mutate(b.id);
                          }}
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {tab === 'jenis' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/60 px-5 py-3.5">
            <span className="text-sm font-semibold text-slate-900">Jenis Bank ({jenisList.length})</span>
            <button
              onClick={() => {
                setJForm({ namaJenis: '', kategori: 'bank', deskripsi: '', warnaBadge: 'primary', status: true });
                setJenisModal({ mode: 'create' });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5 text-amber-300" />
              Tambah Jenis
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/40 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Nama Jenis</th>
                <th className="px-5 py-3">Kategori</th>
                <th className="px-5 py-3">Deskripsi</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingJenis ? (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-center text-slate-400">
                    Memuat jenis bank...
                  </td>
                </tr>
              ) : (
                jenisList.map((j) => (
                  <tr key={j.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-3 font-semibold text-slate-900">{j.namaJenis}</td>
                    <td className="px-5 py-3 text-xs uppercase text-slate-600">
                      {j.kategori === 'non_bank' ? 'Non-Bank' : 'Bank'}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500">{j.deskripsi || '-'}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          j.status ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {j.status ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          onClick={() => {
                            setJForm({
                              namaJenis: j.namaJenis,
                              kategori: j.kategori ?? 'bank',
                              deskripsi: j.deskripsi ?? '',
                              warnaBadge: j.warnaBadge ?? 'primary',
                              status: j.status ?? true,
                            });
                            setJenisModal({ mode: 'edit', item: j });
                          }}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Hapus jenis "${j.namaJenis}"?`)) deleteJenis.mutate(j.id);
                          }}
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* MODAL BANK */}
      {bankModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {bankModal.mode === 'create' ? 'Tambah Rekening Bank' : 'Edit Rekening Bank'}
              </h3>
              <button onClick={() => setBankModal(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveBank.mutate();
              }}
              className="space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Nama Bank</label>
                <input
                  required
                  value={bForm.namaBank}
                  onChange={(e) => setBForm({ ...bForm, namaBank: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  placeholder="BCA / Mandiri / QRIS"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Jenis</label>
                <select
                  value={bForm.jenis}
                  onChange={(e) => setBForm({ ...bForm, jenis: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {jenisList.map((j) => (
                    <option key={j.id} value={j.namaJenis}>
                      {j.namaJenis}
                    </option>
                  ))}
                  {!jenisList.some((j) => j.namaJenis === bForm.jenis) && bForm.jenis && (
                    <option value={bForm.jenis}>{bForm.jenis}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">No. Rekening</label>
                <input
                  required
                  value={bForm.noRekening}
                  onChange={(e) => setBForm({ ...bForm, noRekening: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Atas Nama</label>
                <input
                  required
                  value={bForm.atasNama}
                  onChange={(e) => setBForm({ ...bForm, atasNama: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Cabang</label>
                <select
                  value={bForm.branchId}
                  onChange={(e) => setBForm({ ...bForm, branchId: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">Semua Cabang</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBankModal(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saveBank.isPending}
                  className="rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white"
                >
                  {saveBank.isPending ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL JENIS BANK */}
      {jenisModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {jenisModal.mode === 'create' ? 'Tambah Jenis Bank' : 'Edit Jenis Bank'}
              </h3>
              <button onClick={() => setJenisModal(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveJenis.mutate();
              }}
              className="space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Nama Jenis</label>
                <input
                  required
                  value={jForm.namaJenis}
                  onChange={(e) => setJForm({ ...jForm, namaJenis: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  placeholder="Transfer / EDC / QRIS"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Kategori</label>
                <select
                  value={jForm.kategori}
                  onChange={(e) => setJForm({ ...jForm, kategori: e.target.value as 'bank' | 'non_bank' })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="bank">Bank</option>
                  <option value="non_bank">Non-Bank</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Deskripsi</label>
                <input
                  value={jForm.deskripsi}
                  onChange={(e) => setJForm({ ...jForm, deskripsi: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setJenisModal(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saveJenis.isPending}
                  className="rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white"
                >
                  {saveJenis.isPending ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
