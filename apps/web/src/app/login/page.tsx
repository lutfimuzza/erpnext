'use client';

import { useState } from 'react';
import { Eye, EyeOff, Lock, User, ArrowRight } from 'lucide-react';
import { useAuth } from '@/providers/AppProviders';

export default function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal login');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Left Luxury Brand Panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[#0b1120] p-12 text-white lg:flex">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(251,191,36,0.14),transparent_45%),radial-gradient(circle_at_bottom_right,rgba(56,189,248,0.1),transparent_45%)]" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 via-amber-400 to-amber-600 text-base font-bold text-slate-950 shadow-lg shadow-amber-500/20">
            C
          </div>
          <div>
            <div className="text-base font-semibold tracking-tight">Casandra ERP</div>
            <div className="text-xs text-slate-400">Enterprise Resource Planning</div>
          </div>
        </div>

        <div className="relative max-w-md space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/25 bg-amber-400/10 px-3 py-1 text-xs font-medium text-amber-300">
            Next-Gen Architecture
          </div>
          <h2 className="text-3xl leading-tight font-semibold tracking-tight text-white">
            Kontrol penuh inventarisasi, POS, dan keuangan dalam satu platform cepat.
          </h2>
          <p className="text-sm leading-relaxed text-slate-400">
            Terintegrasi multi-cabang dengan kontrol akses granular (RBAC) dan audit aktivitas real-time.
          </p>
        </div>

        <div className="relative text-xs text-slate-500">
          &copy; {new Date().getFullYear()} Casandra ERP. All rights reserved.
        </div>
      </div>

      {/* Right Login Card */}
      <div className="flex items-center justify-center bg-[#f6f7fb] p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200/90 bg-white p-8 shadow-xl shadow-slate-200/50">
          <div className="mb-7">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 via-amber-400 to-amber-600 text-lg font-bold text-slate-950 shadow-md lg:hidden">
              C
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Selamat Datang</h1>
            <p className="mt-1 text-sm text-slate-500">Masuk ke akun Casandra ERP Anda</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {error}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600 uppercase">
                Username
              </label>
              <div className="relative">
                <User className="absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pr-4 pl-10 text-sm text-slate-900 transition focus:border-slate-900 focus:bg-white focus:outline-none"
                  placeholder="Masukkan username"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600 uppercase">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pr-10 pl-10 text-sm text-slate-900 transition focus:border-slate-900 focus:bg-white focus:outline-none"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute top-2.5 right-3 rounded p-1 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white shadow-md shadow-slate-950/15 transition hover:bg-slate-800 disabled:opacity-60"
            >
              {submitting ? 'Memproses...' : 'Masuk ke Dashboard'}
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
