'use client';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Timeline } from '@/components/timeline';
import { Badge, Button, Card, CardHead, Empty, Failed, PageHead, Skeleton, SourceBadge, StatusBadge } from '@/components/ui';
import { api, useApi } from '@/lib/api';
import { ACTION, day, inr, LANG, OUTCOME, REASON, when } from '@/lib/format';

export default function Detail() {
  const { id } = useParams<{ id: string }>(), router = useRouter(), { data: n, error, reload } = useApi(`/ndr/${id}`, 8000), [busy, setBusy] = useState(false);
  if (error && !n) return <Failed message={error} retry={reload} />;
  if (!n) return <Skeleton className="h-96" />;
  const s = n.shipment, c = n.conversations[0];
  const rows: [string, React.ReactNode][] = [['Customer', s.customer], ['Phone', s.phone], ['Address', `${s.address}, ${s.city} ${s.pincode}`], ['Language', LANG[s.language ?? 'unknown']], ['Item', s.items?.map((i: any) => `${i.name} × ${i.qty}`).join(', ')], ['Payment', `${s.paymentMode}, ${inr(s.codAmount)}`], ['TMS status', s.tmsStatus ?? 'Not read yet'], ['Courier remark', n.remark || 'None'], ['Failed', `${when(n.attemptedAt)}, attempt ${n.attemptNo}`]];
  return (<>
    <Link href="/ndr" className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink"><ArrowLeft className="h-4 w-4" />NDR shipments</Link>
    <PageHead title={s.awb} note={<span className="flex flex-wrap items-center gap-2">{s.brand} · {REASON[n.reason]} <Badge tone={n.status === 'open' ? 'blue' : 'gray'}>{n.status === 'open' ? 'Open' : 'Closed'}</Badge><SourceBadge s={n.source} /></span>}>
      {c ? <Button asChild><Link href={`/inbox?c=${c.id}`}>Open conversation</Link></Button> : <Button busy={busy} onClick={async () => { setBusy(true); try { const r = await api(`/ndr/${id}/start`, { method: 'POST' }); router.push(`/inbox?c=${r.conversationId}`); } catch (e: any) { toast.error(e.message); setBusy(false); } }}>Start conversation</Button>}
    </PageHead>
    <div className="grid items-start gap-5 xl:grid-cols-[1fr_400px]">
      <Card><CardHead title="Timeline" note="Every message, TMS call and hand-over, in order. Times are IST." /><Timeline events={n.timeline} /></Card>
      <div className="space-y-5">
        <Card><CardHead title="Shipment" /><dl className="divide-y divide-line text-sm">{rows.map(([k, v]) => <div key={k} className="grid grid-cols-[120px_1fr] gap-3 px-5 py-2"><dt className="text-ink-soft">{k}</dt><dd className="break-words">{v}</dd></div>)}</dl></Card>
        <Card><CardHead title="TMS updates" />{n.actions.length ? <ul className="divide-y divide-line">{n.actions.map((a: any) => <li key={a.id} className="px-5 py-3 text-sm"><div className="flex items-center justify-between gap-2"><span className="font-medium">{ACTION[a.type]}</span><Badge dot tone={{ SUCCEEDED: 'green', REJECTED: 'red', UNCERTAIN: 'amber', PENDING: 'blue' }[a.status as string] as any}>{{ SUCCEEDED: a.verified ? 'Verified' : 'Accepted', REJECTED: 'Rejected', UNCERTAIN: 'Unconfirmed', PENDING: 'In progress' }[a.status as string]}</Badge></div><p className="mt-0.5 text-[13px] text-ink-soft">{a.detail?.date ? `${day(a.detail.date)}, ${a.detail.slot} · ` : a.detail?.pincode ? `Pincode ${a.detail.pincode} · ` : ''}{a.attempts} {a.attempts === 1 ? 'attempt' : 'attempts'}{a.recovered ? ', recovered after a lost response' : ''}{a.error ? ` · ${a.error}` : ''}</p></li>)}</ul> : <Empty title="No updates sent">Nothing has been written to the TMS for this shipment.</Empty>}</Card>
        {n.conversations.length > 0 && <Card><CardHead title="Conversations" /><ul className="divide-y divide-line">{n.conversations.map((x: any) => <li key={x.id}><Link href={`/inbox?c=${x.id}`} className="flex items-center justify-between gap-2 px-5 py-2.5 text-sm hover:bg-canvas"><span>{when(x.createdAt)}{x.outcome && <span className="block text-xs text-ink-soft">{OUTCOME[x.outcome]}</span>}</span><StatusBadge s={x.status} /></Link></li>)}</ul></Card>}
      </div>
    </div>
  </>);
}
