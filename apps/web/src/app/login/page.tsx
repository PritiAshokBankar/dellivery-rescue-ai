'use client';
import { useState } from 'react';
import { Button, Field, Input } from '@/components/ui';
import { api } from '@/lib/api';

export default function Login() {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <section className="hidden flex-col justify-between bg-navy-950 p-12 text-white lg:flex">
        <p className="text-lg font-semibold">Dellivery Rescue AI</p>
        <div className="max-w-md">
          <h1 className="text-4xl font-semibold leading-[1.15]">A failed delivery is a conversation, not a return.</h1>
          <p className="mt-5 text-[15px] leading-relaxed text-slate-300">Customers reply in Hindi, Hinglish, Tamil or English. The agent agrees a fix, writes it to the TMS and hands the hard ones to your desk.</p>
        </div>
        <p className="text-sm text-slate-400">NDR operations console</p>
      </section>
      <section className="flex items-center justify-center p-6">
        <form className="w-full max-w-sm space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError(''); try { await api('/auth/login', { body: { email, password } }); location.href = '/dashboard'; } catch (x: any) { setError(x.message); setBusy(false); } }}>
          <div className="mb-6"><h2 className="text-2xl font-semibold">Sign in</h2><p className="mt-1 text-sm text-ink-soft">Use your operations account.</p></div>
          <Field label="Email"><Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Password"><Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <Button type="submit" busy={busy} className="w-full">Sign in</Button>
        </form>
      </section>
    </main>
  );
}
