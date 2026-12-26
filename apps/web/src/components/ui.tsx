'use client';
/* shadcn/ui-style primitives: Radix for behaviour, cva for variants, plain Tailwind for looks. */
import * as Dialog from '@radix-ui/react-dialog';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx, type ClassValue } from 'clsx';
import { AlertTriangle, ChevronLeft, ChevronRight, Loader2, RefreshCw, X } from 'lucide-react';
import * as React from 'react';
import { twMerge } from 'tailwind-merge';
import { STATUS, type Tone } from '@/lib/format';

export const cn = (...i: ClassValue[]) => twMerge(clsx(i));
const button = cva('inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50', {
  variants: {
    variant: { primary: 'bg-brand-600 text-white hover:bg-brand-700', outline: 'border border-line bg-white text-ink hover:bg-canvas', ghost: 'text-ink-soft hover:bg-canvas hover:text-ink', danger: 'bg-red-700 text-white hover:bg-red-800' },
    size: { md: 'h-9 px-3.5', sm: 'h-8 px-2.5 text-[13px]', icon: 'h-9 w-9' },
  }, defaultVariants: { variant: 'primary', size: 'md' },
});
export function Button({ className, variant, size, asChild, busy, children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof button> & { asChild?: boolean; busy?: boolean }) {
  const C = asChild ? Slot : 'button';
  return <C type={asChild ? undefined : 'button'} {...p} disabled={busy || p.disabled} className={cn(button({ variant, size }), className)}>{asChild ? children : <>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{children}</>}</C>;
}
export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => <div {...p} className={cn('rounded-lg border border-line bg-white', className)} />;
export const CardHead = ({ title, note, right }: { title: string; note?: React.ReactNode; right?: React.ReactNode }) => (
  <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5"><div><h2 className="text-[15px] font-semibold">{title}</h2>{note && <p className="mt-0.5 text-[13px] text-ink-soft">{note}</p>}</div>{right}</div>
);
const field = 'h-9 w-full rounded-md border border-line bg-white px-3 text-sm text-ink placeholder:text-ink-soft/70 disabled:bg-canvas';
export const Input = ({ className, ...p }: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cn(field, className)} />;
export const Select = ({ className, ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cn(field, 'pr-8', className)} />;
export const Field = ({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) => <label className="block"><span className="mb-1.5 block text-[13px] font-medium">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-ink-soft">{hint}</span>}</label>;

const TONE: Record<Tone, string> = { blue: 'bg-brand-50 text-brand-700', amber: 'bg-amber-100 text-amber-900', violet: 'bg-violet-100 text-violet-800', green: 'bg-emerald-50 text-emerald-800', gray: 'bg-slate-100 text-slate-700', red: 'bg-red-50 text-red-800' };
const DOT: Record<Tone, string> = { blue: 'bg-brand-500', amber: 'bg-amber-600', violet: 'bg-violet-600', green: 'bg-emerald-600', gray: 'bg-slate-400', red: 'bg-red-600' };
export const Badge = ({ tone = 'gray', dot, children }: { tone?: Tone; dot?: boolean; children: React.ReactNode }) => <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium', TONE[tone])}>{dot && <span className={cn('h-1.5 w-1.5 rounded-full', DOT[tone])} />}{children}</span>;
export const StatusBadge = ({ s }: { s: string }) => <Badge dot tone={STATUS[s]?.tone}>{STATUS[s]?.label ?? s}</Badge>;
export const SourceBadge = ({ s }: { s: string }) => (s === 'live' ? null : <Badge>{s === 'eval' ? 'Eval' : 'Test'}</Badge>);

export function Modal({ open, onOpenChange, title, description, children }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children: React.ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}><Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-40 bg-navy-950/50" />
      <Dialog.Content aria-describedby={undefined} className="fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg bg-white p-6 shadow-xl">
        <Dialog.Title className="pr-8 text-lg font-semibold">{title}</Dialog.Title>{description && <p className="mt-1 text-sm text-ink-soft">{description}</p>}
        <div className="mt-5">{children}</div>
        <Dialog.Close className="absolute right-4 top-4 rounded p-1 text-ink-soft hover:bg-canvas" aria-label="Close"><X className="h-4 w-4" /></Dialog.Close>
      </Dialog.Content></Dialog.Portal></Dialog.Root>
  );
}
export const Skeleton = ({ className }: { className?: string }) => <div className={cn('animate-pulse rounded bg-slate-200/70', className)} />;
export const Loading = ({ rows = 6 }: { rows?: number }) => <div className="space-y-3 p-5" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-8" />)}</div>;
export const Empty = ({ title, children }: { title: string; children?: React.ReactNode }) => <div className="px-6 py-14 text-center"><p className="font-medium">{title}</p>{children && <div className="mx-auto mt-1.5 max-w-md text-sm text-ink-soft">{children}</div>}</div>;
export const Failed = ({ message, retry }: { message: string; retry: () => void }) => <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"><AlertTriangle className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1">{message}</span><Button size="sm" variant="outline" onClick={retry}><RefreshCw className="h-3.5 w-3.5" />Try again</Button></div>;
export const PageHead = ({ title, note, children }: { title: string; note?: React.ReactNode; children?: React.ReactNode }) => <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-[22px] font-semibold leading-tight">{title}</h1>{note && <p className="mt-1 text-sm text-ink-soft">{note}</p>}</div><div className="flex flex-wrap items-center gap-2">{children}</div></div>;
export function Pager({ page, perPage, total, onPage }: { page: number; perPage: number; total: number; onPage: (p: number) => void }) {
  const last = Math.max(1, Math.ceil(total / perPage));
  return <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-[13px] text-ink-soft"><span>{total ? `${((page - 1) * perPage + 1).toLocaleString('en-IN')}–${Math.min(page * perPage, total).toLocaleString('en-IN')} of ${total.toLocaleString('en-IN')}` : '0 results'}</span><span className="flex items-center gap-1"><Button size="icon" variant="ghost" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft className="h-4 w-4" /></Button><span>Page {page} of {last}</span><Button size="icon" variant="ghost" aria-label="Next page" disabled={page >= last} onClick={() => onPage(page + 1)}><ChevronRight className="h-4 w-4" /></Button></span></div>;
}
export const SourceTabs = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <div role="group" aria-label="Data source" className="flex rounded-md border border-line bg-white p-0.5">{[['live', 'Live'], ['test', 'Test'], ['eval', 'Eval'], ['all', 'All']].map(([v, l]) => <button key={v} aria-pressed={value === v} onClick={() => onChange(v)} className={cn('rounded px-3 py-1 text-[13px] font-medium', value === v ? 'bg-navy-900 text-white' : 'text-ink-soft hover:text-ink')}>{l}</button>)}</div>
);
