'use client';
import { BarChart3, Inbox, LayoutDashboard, LogOut, Menu, PackageX, Settings, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { cn } from '@/components/ui';
import { api, useApi } from '@/lib/api';
import { type Me, MeCtx } from '@/lib/me';

const NAV = [['/dashboard', 'Dashboard', LayoutDashboard], ['/ndr', 'NDR shipments', PackageX], ['/inbox', 'Inbox', Inbox], ['/analytics', 'Analytics', BarChart3], ['/settings', 'Settings', Settings]] as const;

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname(), { data: me, error, reload } = useApi<Me>('/auth/me'), [open, setOpen] = useState(false);
  const { data: waiting } = useApi(me ? '/conversations?status=NEEDS_HUMAN&perPage=1' : null, 15000);
  useEffect(() => setOpen(false), [path]);
  if (!me) return <div className="grid min-h-dvh place-items-center text-sm text-ink-soft">{error ? <button onClick={reload} className="underline">{error}</button> : 'Loading console…'}</div>;
  return (
    <MeCtx.Provider value={me}>
      <div className="lg:grid lg:grid-cols-[232px_1fr]">
        <header className="flex items-center justify-between bg-navy-950 px-4 py-3 text-white lg:hidden"><span className="font-semibold">Rescue AI</span><button aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)} className="rounded p-1.5">{open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button></header>
        <aside className={cn('flex-col bg-navy-950 text-slate-300 lg:sticky lg:top-0 lg:flex lg:h-dvh', open ? 'flex' : 'hidden')}>
          <p className="hidden px-5 pb-6 pt-6 text-[17px] font-semibold leading-tight text-white lg:block">Dellivery<br />Rescue AI</p>
          <nav className="flex-1 space-y-0.5 px-3 pb-3 lg:pb-0">
            {NAV.filter(([h]) => h !== '/settings' || me.role !== 'AGENT').map(([href, label, Icon]) => {
              const on = path.startsWith(href);
              return <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium', on ? 'bg-navy-800 text-white' : 'hover:bg-navy-900 hover:text-white')}><Icon className="h-4 w-4" />{label}{href === '/inbox' && waiting?.total > 0 && <span className="ml-auto rounded bg-amber-400 px-1.5 text-xs font-semibold text-navy-950" title="Waiting for a person">{waiting.total}</span>}</Link>;
            })}
          </nav>
          <div className="flex items-center gap-2 border-t border-white/10 px-5 py-4 text-sm"><div className="min-w-0 flex-1"><p className="truncate font-medium text-white">{me.name}</p><p className="text-xs text-slate-400">{{ ADMIN: 'Admin', SUPERVISOR: 'Supervisor', AGENT: 'Operations agent' }[me.role]}</p></div><button aria-label="Sign out" className="rounded p-1.5 hover:bg-navy-800 hover:text-white" onClick={async () => { await api('/auth/logout', { method: 'POST' }); location.href = '/login'; }}><LogOut className="h-4 w-4" /></button></div>
        </aside>
        <main className="min-w-0 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </MeCtx.Provider>
  );
}
