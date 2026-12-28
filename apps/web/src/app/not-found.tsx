import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-8 shadow-sm">
        <div className="text-xs font-semibold tracking-wider text-amber-600 uppercase">404</div>
        <h2 className="mt-1 text-xl font-semibold text-slate-900">Halaman tidak ditemukan</h2>
        <p className="mt-1 text-sm text-slate-500">
          Modul yang Anda buka belum tersedia atau alamat URL salah.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
        >
          Kembali ke Dashboard
        </Link>
      </div>
    </div>
  );
}
