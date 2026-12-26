'use client';
import { SendHorizonal } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/components/ui';
import { api, useApi } from '@/lib/api';
import { clock } from '@/lib/format';

/** What the customer sees. Own look on purpose: a familiar chat, not the ops console. */
export default function CustomerChat() {
  const { token } = useParams<{ token: string }>(), { data: c, error, reload, setData } = useApi(`/chat/${token}`, 3000);
  const [text, setText] = useState(''), [sending, setSending] = useState<string | null>(null), [fail, setFail] = useState(''), end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [c?.messages.length, sending]);
  if (!c) return <main className="grid min-h-dvh place-items-center p-6 text-center text-ink-soft">{error ?? 'Opening chat…'}</main>;
  const send = async (e: React.FormEvent) => { e.preventDefault(); const t = text.trim(); if (!t || sending) return; setText(''); setSending(t); setFail(''); try { setData(await api(`/chat/${token}/messages`, { body: { text: t } })); } catch (x: any) { setFail(x.message); setText(t); void reload(); } finally { setSending(null); } };
  const mine = c.messages.at(-1)?.from === 'me' && c.messages.at(-1)?.text === sending;
  return (
    <main className="mx-auto flex h-dvh max-w-lg flex-col bg-[#eef2f6] sm:border-x sm:border-line">
      <header className="flex items-center gap-3 bg-navy-900 px-4 py-3 text-white"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/15 text-lg font-semibold">{c.brand[0]}</span><div className="min-w-0"><h1 className="truncate font-semibold leading-tight">{c.brand} delivery</h1><p className="truncate text-[13px] text-slate-300">{c.item}, parcel ending {c.awbEnding}{c.withHuman ? ' · team member' : ' · automated assistant'}</p></div></header>
      <div className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4" aria-live="polite">
        {c.messages.map((m: any) => <Bubble key={m.id} me={m.from === 'me'} text={m.text} time={clock(m.at)} />)}
        {sending && !mine && <Bubble me text={sending} time="sending" />}
        {sending && !c.withHuman && !c.optedOut && <p className="px-2 text-[13px] text-ink-soft">typing…</p>}
        <div ref={end} />
      </div>
      {fail && <p role="alert" className="bg-red-50 px-4 py-2 text-[13px] text-red-800">{fail}</p>}
      <form onSubmit={send} className="flex items-end gap-2 p-3"><input aria-label="Message" autoComplete="off" autoFocus maxLength={1000} placeholder="Message" value={text} onChange={(e) => setText(e.target.value)} className="h-11 min-w-0 flex-1 rounded-full border border-line bg-white px-4 text-[15px]" /><button aria-label="Send" disabled={!text.trim() || !!sending} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-600 text-white disabled:opacity-50"><SendHorizonal className="h-5 w-5" /></button></form>
    </main>
  );
}
const Bubble = ({ me, text, time }: { me: boolean; text: string; time: string }) => <div className={cn('flex', me && 'justify-end')}><div className={cn('max-w-[82%] rounded-2xl px-3.5 py-2 text-[15px] leading-snug', me ? 'rounded-br-md bg-brand-100' : 'rounded-bl-md bg-white')}><p className="whitespace-pre-wrap break-words">{text}</p><p className="mt-0.5 text-right text-[11px] text-ink-soft">{time}</p></div></div>;
