'use client';
import Link from 'next/link';
import { useState } from 'react';
import { NewTest } from '@/components/new-test';
import { Button, Card, CardHead, cn, Empty, Failed, PageHead, Skeleton, SourceTabs } from '@/components/ui';
import { useApi } from '@/lib/api';
import { EVENT, inr, mins, num, pct, since, when } from '@/lib/format';

const Tile = ({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: 'warn' }) => (
  <div className="bg-white px-5 py-4"><dt className="text-[13px] text-ink-soft">{label}</dt><dd className={cn('mt-1 text-[26px] font-semibold leading-tight', tone === 'warn' && 'text-amber-800')}>{value}</dd>{note && <p className="mt-1 text-xs text-ink-soft">{note}</p>}</div>
);
export default function Dashboard() {
  const [source, setSource] = useState('live'), { data: d, error, reload } = useApi(`/dashboard?source=${source}`, 15000);
  return (<>
    <PageHead title="Dashboard" note={d && (d.lastSync ? <>TMS synced {since(d.lastSync.at)}{!d.lastSync.ok && <span className="text-red-700"> (last attempt failed, retrying)</span>}</> : 'No TMS sync yet')}><SourceTabs value={source} onChange={setSource} /><NewTest /></PageHead>
    {error && <div className="mb-4"><Failed message={error} retry={reload} /></div>}
    {d && !d.tmsConfigured && <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">No TMS key is configured, so no live NDRs can be fetched. An admin can add one in <Link className="underline" href="/settings">Settings</Link>.</div>}
    {!d ? !error && <Skeleton className="h-72" /> : <>
      <section className="mb-5 grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <Card className="overflow-hidden"><div className="bg-navy-900 px-6 py-5 text-white">
          <p className="text-sm text-slate-300">Shipments rescued</p>
          <p className="mt-1 text-5xl font-semibold leading-none">{num(d.rescued)}<span className="ml-3 text-xl font-medium text-slate-300">{d.contacted ? `${pct(d.rescueRate)} of contacted` : 'nobody contacted yet'}</span></p></div>
          <div className="px-6 py-4"><Funnel steps={[['Contacted', d.contacted], ['Replied', d.replied], ['Resolved', d.resolved], ['Rescued', d.rescued]]} /></div></Card>
        <Card><dl className="grid h-full grid-cols-2 gap-px overflow-hidden rounded-lg bg-line">
          <Tile label="Waiting for a person" value={num(d.pendingHuman)} note={`${num(d.withHuman)} with an agent now`} tone={d.pendingHuman ? 'warn' : undefined} />
          <Tile label="Cost per rescued shipment" value={inr(d.cost.perRescueInr, 2)} note={d.cost.llmCalls || d.cost.channelInr ? `AI ${inr(d.cost.llmInr, 2)} + channel ${inr(d.cost.channelInr, 2)}` : 'No paid AI calls or channel fee so far'} />
          <Tile label="Median time to resolve" value={mins(d.medianResolutionMin)} note={`Average ${mins(d.avgResolutionMin)}`} />
          <Tile label="Re-attempt success" value={pct(d.reattempts.successRate)} note={d.reattempts.successRate == null ? `${num(d.reattempts.scheduled)} booked, no delivery result from the TMS yet` : `${num(d.reattempts.delivered)} of ${num(d.reattempts.final)} completed`} />
        </dl></Card>
      </section>
      <Card className="mb-5"><dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg bg-line sm:grid-cols-3 xl:grid-cols-6">
        <Tile label="Total NDRs" value={num(d.totalNdr)} /><Tile label="Open" value={num(d.openNdr)} /><Tile label="Closed" value={num(d.closedNdr)} /><Tile label="Response rate" value={pct(d.responseRate)} /><Tile label="Returns confirmed" value={num(d.rto)} /><Tile label="Freight saved (estimate)" value={inr(d.estimatedSavingInr)} note={`${inr(d.freightPerRtoInr)} per avoided return`} />
      </dl></Card>
      <Card><CardHead title="Latest activity" right={<Button asChild size="sm" variant="outline"><Link href="/inbox">Open inbox</Link></Button>} />
        {d.recent.length ? <ul className="divide-y divide-line">{d.recent.map((e: any) => <li key={e.id}><Link href={`/ndr/${e.ndrEventId}`} className="flex items-center gap-4 px-5 py-2.5 text-sm hover:bg-canvas"><span className={cn('min-w-0 flex-1 truncate', e.type === 'TMS_API_FAILURE' && 'text-red-800')}>{EVENT[e.type] ?? e.type}</span><span className="hidden text-ink-soft sm:block">{e.awb}</span><span className="w-32 text-right text-ink-soft">{when(e.at)}</span></Link></li>)}</ul>
          : <Empty title="Nothing has happened yet">Conversations, TMS updates and hand-overs appear here as they happen.</Empty>}</Card>
    </>}
  </>);
}
function Funnel({ steps }: { steps: [string, number][] }) {
  const max = Math.max(1, steps[0][1]);
  return <ul className="space-y-2">{steps.map(([l, v]) => <li key={l} className="grid grid-cols-[84px_1fr_auto] items-center gap-3 text-[13px]"><span className="text-ink-soft">{l}</span><span className="h-3 rounded-r bg-brand-50"><span className="block h-3 rounded-r bg-brand-500" style={{ width: `${(v / max) * 100}%` }} /></span><span className="min-w-10 text-right font-medium">{num(v)}</span></li>)}</ul>;
}
