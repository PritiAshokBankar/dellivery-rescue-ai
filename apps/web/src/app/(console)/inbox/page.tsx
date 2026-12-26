'use client';
import { ArrowLeft, Bot, ExternalLink, Search, SendHorizonal, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge, Button, Card, cn, Empty, Failed, Field, Input, Loading, Modal, Select, SourceBadge, StatusBadge } from '@/components/ui';
import { api, useApi } from '@/lib/api';
import { ACTION, ago, clock, day, inr, LANG, OUTCOME, REASON, STATUS } from '@/lib/format';
import { useMe } from '@/lib/me';

export default function Page() { return <Suspense><Inbox /></Suspense>; }
function Inbox() {
  const router = useRouter(), id = useSearchParams().get('c'), me = useMe();
  const [q, setQ] = useState(''), [dq, setDq] = useState(''), [f, setF] = useState({ status: '', language: '', reason: '', brand: '', source: '', mine: '' }), [n, setN] = useState(30);
  useEffect(() => { const t = setTimeout(() => setDq(q), 300); return () => clearTimeout(t); }, [q]);
  const { data: meta } = useApi('/ndr/meta');
  const qs = new URLSearchParams(Object.entries({ q: dq, status: f.status, language: f.language, reason: f.reason, brand: f.brand, source: f.source, assignee: f.mine ? me.id : '', perPage: String(n) }).filter(([, v]) => v)).toString();
  const { data, error, loading, reload } = useApi(`/conversations?${qs}`, 5000);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  return (
    <Card className="grid h-[calc(100dvh-7rem)] min-h-[520px] grid-cols-[minmax(0,1fr)] overflow-hidden lg:h-[calc(100dvh-4rem)] lg:grid-cols-[340px_minmax(0,1fr)]">
      <section aria-label="Conversations" className={cn('min-h-0 flex-col border-r border-line lg:flex', id ? 'hidden' : 'flex')}>
        <div className="space-y-2 border-b border-line p-3">
          <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-ink-soft" /><Input aria-label="Search" placeholder="Search AWB or name" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-2">
            <Select aria-label="Status" value={f.status} onChange={set('status')}><option value="">Any status</option><option value="open">All open</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
            <Select aria-label="Language" value={f.language} onChange={set('language')}><option value="">Any language</option>{['en', 'hi', 'hinglish', 'ta'].map((l) => <option key={l} value={l}>{LANG[l]}</option>)}</Select>
            <Select aria-label="Reason" value={f.reason} onChange={set('reason')}><option value="">Any reason</option>{Object.entries(REASON).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
            <Select aria-label="Brand" value={f.brand} onChange={set('brand')}><option value="">Any brand</option>{meta?.brands.map((b: string) => <option key={b}>{b}</option>)}</Select>
            <Select aria-label="Source" value={f.source} onChange={set('source')}><option value="">Any source</option><option value="live">Live</option><option value="test">Test</option><option value="eval">Eval</option></Select>
            <Select aria-label="Assigned" value={f.mine} onChange={set('mine')}><option value="">Anyone</option><option value="1">Assigned to me</option></Select>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {error && <div className="p-3"><Failed message={error} retry={reload} /></div>}
          {loading && !data ? <Loading /> : data?.rows.length ? <ul className="divide-y divide-line">{data.rows.map((r: any) => (
            <li key={r.id}><button onClick={() => router.push(`/inbox?c=${r.id}`)} aria-current={r.id === id} className={cn('w-full px-4 py-3 text-left hover:bg-canvas', r.id === id && 'bg-brand-50 hover:bg-brand-50')}>
              <span className="flex items-baseline justify-between gap-2"><span className={cn('truncate text-sm', r.unread ? 'font-semibold' : 'font-medium')}>{r.customer}</span><span className="shrink-0 text-xs text-ink-soft">{ago(r.lastMessageAt)}</span></span>
              <span className="mt-0.5 flex items-center justify-between gap-2"><span className="truncate text-[13px] text-ink-soft">{r.last ? `${r.last.from === 'customer' ? '' : r.last.from === 'ai' ? 'AI: ' : 'Agent: '}${r.last.text}` : 'No messages'}</span>{r.unread > 0 && <span className="shrink-0 rounded-full bg-brand-600 px-1.5 text-xs font-medium text-white" aria-label={`${r.unread} unread`}>{r.unread}</span>}</span>
              <span className="mt-1.5 flex flex-wrap items-center gap-1.5"><StatusBadge s={r.status} /><Badge>{r.brand}</Badge><Badge>{LANG[r.language]}</Badge><SourceBadge s={r.source} /></span></button></li>))}
            {data.total > data.rows.length && n < 100 && <li className="p-3 text-center"><Button size="sm" variant="outline" onClick={() => setN(100)}>Show more</Button></li>}</ul> : data && <Empty title="No conversations here">Change the filters, or start one from an NDR.</Empty>}
        </div>
      </section>
      <section className={cn('min-h-0 min-w-0', id ? 'flex' : 'hidden lg:flex')}>{id ? <Chat key={id} id={id} back={() => router.push('/inbox')} refresh={reload} /> : <div className="m-auto"><Empty title="Select a conversation">Chats marked “Needs a person” are waiting for your team.</Empty></div>}</section>
    </Card>
  );
}

function Chat({ id, back, refresh }: { id: string; back: () => void; refresh: () => void }) {
  const me = useMe(), { data: c, error, reload } = useApi(`/conversations/${id}`, 3000), { data: users } = useApi(me.role !== 'AGENT' ? '/users' : null);
  const [text, setText] = useState(''), [busy, setBusy] = useState(''), [dialog, setDialog] = useState<'' | 'close' | 'reattempt' | 'prepaid' | 'rto'>(''), [slot, setSlot] = useState('morning'), [date, setDate] = useState(''), [note, setNote] = useState('');
  const end = useRef<HTMLDivElement>(null), count = c?.messages.length ?? 0;
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); if (count) void api(`/conversations/${id}/read`, { method: 'POST' }).catch(() => undefined); }, [count, id]);
  if (error && !c) return <div className="m-auto p-6"><Failed message={error} retry={reload} /></div>;
  if (!c) return <div className="flex-1"><Loading /></div>;
  const mine = c.status === 'HUMAN' && (c.assignedTo?.id === me.id || me.role !== 'AGENT'), s = c.shipment;
  const run = async (name: string, f: () => Promise<any>, ok?: string) => { setBusy(name); try { const r = await f(); if (ok) toast.success(ok); await reload(); refresh(); return r; } catch (e: any) { toast.error(e.message); } finally { setBusy(''); } };
  const act = async (body: any) => { const r = await run('act', () => api(`/conversations/${id}/actions`, { body })); setDialog(''); if (!r) return; if (r.outcome === 'done') toast.success('Saved in the TMS'); else toast.error({ rejected: `The TMS rules do not allow this${r.error ? `: ${String(r.error).replaceAll('_', ' ')}` : ''}`, conflict: 'This is already booked for this NDR', uncertain: 'The TMS has not confirmed. We will keep checking.', duplicate: 'Already done' }[r.outcome as string] ?? 'Not saved'); };
  return (
    <div className="grid min-h-0 min-w-0 flex-1 xl:grid-cols-[1fr_280px]">
      <div className="flex min-h-0 min-w-0 flex-col">
        <header className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <button className="rounded p-1 lg:hidden" aria-label="Back to list" onClick={back}><ArrowLeft className="h-5 w-5" /></button>
          <div className="mr-auto min-w-0"><p className="truncate font-semibold">{s.customer}</p><p className="truncate text-[13px] text-ink-soft">{s.awb} · {REASON[s.reason]}</p></div>
          <StatusBadge s={c.status} />
          {c.status !== 'OPTED_OUT' && (c.status === 'HUMAN' ? mine && <Button size="sm" variant="outline" busy={busy === 'rel'} onClick={() => run('rel', () => api(`/conversations/${id}/release`, { method: 'POST' }), 'Released. The AI is replying again.')}><Bot className="h-4 w-4" />Release to AI</Button> : <Button size="sm" busy={busy === 'take'} onClick={() => run('take', () => api(`/conversations/${id}/takeover`, { method: 'POST' }), 'You have this chat. The AI is paused.')}><UserRound className="h-4 w-4" />Take over</Button>)}
          {!['OPTED_OUT', 'CLOSED'].includes(c.status) && <Button size="sm" variant="ghost" onClick={() => setDialog('close')}>Close</Button>}
        </header>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-canvas px-4 py-4">
          {c.messages.map((m: any) => <div key={m.id} className={cn('flex', m.from === 'customer' ? 'justify-start' : 'justify-end')}><div className={cn('max-w-[80%] rounded-lg px-3.5 py-2 text-sm', m.from === 'customer' ? 'border border-line bg-white' : m.from === 'ai' ? 'bg-brand-100' : 'bg-navy-900 text-white')}><p className="whitespace-pre-wrap break-words">{m.text}</p><p className={cn('mt-1 text-[11px]', m.from === 'agent' ? 'text-slate-300' : 'text-ink-soft')}>{m.from === 'customer' ? 'Customer' : m.from === 'ai' ? (m.kind === 'reminder' ? 'AI, reminder' : 'AI') : 'Agent'} · {clock(m.at)}</p></div></div>)}
          {!count && <Empty title="No messages were sent">{c.status === 'OPTED_OUT' ? 'This customer opted out earlier, so nothing was sent.' : ''}</Empty>}
          <div ref={end} />
        </div>
        {c.closeReason && c.status === 'NEEDS_HUMAN' && <p className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-[13px] text-amber-900">Why it needs you: {c.closeReason}</p>}
        {mine ? <form className="flex gap-2 border-t border-line p-3" onSubmit={async (e) => { e.preventDefault(); if (!text.trim()) return; const r = await run('send', () => api(`/conversations/${id}/messages`, { body: { text } })); if (r) setText(''); }}><Input aria-label="Message" placeholder="Write to the customer" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} /><Button type="submit" busy={busy === 'send'} disabled={!text.trim()}><SendHorizonal className="h-4 w-4" />Send</Button></form>
          : <p className="border-t border-line px-4 py-3 text-[13px] text-ink-soft">{c.status === 'OPTED_OUT' ? 'The customer said STOP. Nobody can message them from here.' : c.status === 'HUMAN' ? `${c.assignedTo?.name} is handling this chat.` : 'Take over to write to the customer. The AI pauses until you release it.'}</p>}
      </div>
      <aside className="hidden min-h-0 overflow-y-auto border-l border-line text-sm xl:block">
        <dl className="space-y-3 p-4">{([['Brand', s.brand], ['Phone', s.phone], ['Deliver to', `${s.city} ${s.pincode}`], ['Payment', `${s.paymentMode}, ${inr(s.codAmount)}`], ['Courier remark', s.remark || 'None'], ['Language', LANG[c.language]], ['Outcome', c.outcome ? OUTCOME[c.outcome] : 'None yet'], ['Reminder', c.remindersSent ? 'Sent' : 'Not sent'], ['Assigned to', c.assignedTo?.name ?? 'Nobody']] as [string, string][]).map(([k, v]) => <div key={k}><dt className="text-xs text-ink-soft">{k}</dt><dd>{v}</dd></div>)}</dl>
        {c.actions.length > 0 && <div className="border-t border-line p-4"><p className="mb-2 text-xs text-ink-soft">TMS updates</p><ul className="space-y-1.5">{c.actions.map((a: any, i: number) => <li key={i} className="flex justify-between gap-2"><span>{ACTION[a.type]}</span><span className="text-ink-soft">{a.status === 'SUCCEEDED' ? (a.verified ? 'Verified' : 'Accepted') : a.status === 'REJECTED' ? 'Rejected' : 'Unconfirmed'}</span></li>)}</ul></div>}
        <div className="space-y-2 border-t border-line p-4">
          {mine && <><Button size="sm" variant="outline" className="w-full" onClick={() => { setDate(c.allowedDates[0]); setDialog('reattempt'); }}>Schedule re-attempt</Button>{!/prepaid/i.test(s.paymentMode) && <Button size="sm" variant="outline" className="w-full" onClick={() => setDialog('prepaid')}>Switch to prepaid</Button>}<Button size="sm" variant="outline" className="w-full" onClick={() => setDialog('rto')}>Confirm return</Button></>}
          {me.role !== 'AGENT' && c.status !== 'OPTED_OUT' && users && <Select aria-label="Assign to" value={c.assignedTo?.id ?? ''} onChange={(e) => e.target.value && run('assign', () => api(`/conversations/${id}/assign`, { body: { userId: e.target.value } }), 'Assigned')}><option value="">Assign to…</option>{users.filter((u: any) => u.active).map((u: any) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>}
          <Button asChild size="sm" variant="ghost" className="w-full"><Link href={`/ndr/${s.ndrEventId}`}>Shipment timeline</Link></Button><Button asChild size="sm" variant="ghost" className="w-full"><a href={`/chat/${c.chatToken}`} target="_blank" rel="noreferrer">Customer view<ExternalLink className="h-3.5 w-3.5" /></a></Button>
        </div>
      </aside>
      <Modal open={!!dialog} onOpenChange={(o) => !o && setDialog('')} title={{ close: 'Close this conversation?', reattempt: 'Schedule a re-attempt', prepaid: 'Switch to prepaid?', rto: 'Return this parcel?', '': '' }[dialog]} description={{ close: 'The AI will not send anything else unless the customer writes again.', reattempt: 'Confirm the day and time with the customer first. An NDR can be booked only once.', prepaid: 'The TMS will send the customer a payment link.', rto: 'The parcel goes back to the seller. This cannot be undone from here.', '': '' }[dialog]}>
        {dialog === 'reattempt' && <div className="mb-4 grid grid-cols-2 gap-3"><Field label="Day"><Select value={date} onChange={(e) => setDate(e.target.value)}>{c.allowedDates.map((d: string) => <option key={d} value={d}>{day(d)}</option>)}</Select></Field><Field label="Time"><Select value={slot} onChange={(e) => setSlot(e.target.value)}><option value="morning">Morning</option><option value="afternoon">Afternoon</option><option value="evening">Evening</option></Select></Field></div>}
        {dialog === 'close' && <div className="mb-4"><Field label="Note (optional)"><Input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></Field></div>}
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setDialog('')}>Cancel</Button>
          <Button busy={busy === 'act' || busy === 'close'} variant={dialog === 'rto' ? 'danger' : 'primary'} onClick={() => dialog === 'close' ? run('close', () => api(`/conversations/${id}/close`, { body: { note } }), 'Conversation closed').then(() => setDialog('')) : act(dialog === 'reattempt' ? { type: 'reattempt', date, slot } : { type: dialog })}>{{ close: 'Close conversation', reattempt: 'Schedule', prepaid: 'Switch to prepaid', rto: 'Return parcel', '': '' }[dialog]}</Button></div>
      </Modal>
    </div>
  );
}
