'use client';
import { RefreshCw, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { NewTest } from '@/components/new-test';
import { Badge, Button, Card, Empty, Failed, Input, Loading, PageHead, Pager, Select, SourceBadge, StatusBadge } from '@/components/ui';
import { api, useApi } from '@/lib/api';
import { inr, LANG, OUTCOME, REASON, since, when } from '@/lib/format';
import { useMe } from '@/lib/me';

const BLANK = { q: '', reason: '', status: '', brand: '', language: '', source: '', from: '', to: '' };
export default function Ndr() {
  const me = useMe(), router = useRouter(), [f, setF] = useState(BLANK), [q, setQ] = useState(''), [page, setPage] = useState(1);
  useEffect(() => { const t = setTimeout(() => { setF((x) => ({ ...x, q })); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  const qs = new URLSearchParams(Object.entries({ ...f, page: String(page) }).filter(([, v]) => v)).toString();
  const { data, error, loading, reload } = useApi(`/ndr?${qs}`, 20000), { data: meta, reload: reMeta } = useApi('/ndr/meta', 20000);
  const set = (k: string) => (e: any) => { setF({ ...f, [k]: e.target.value }); setPage(1); };
  const dirty = Object.values(f).some(Boolean);
  return (<>
    <PageHead title="NDR shipments" note={meta?.lastSync ? `Synced ${since(meta.lastSync.at)}` : 'Not synced yet'}>
      {me.role !== 'AGENT' && <Button variant="outline" onClick={async () => { try { await api('/ndr/sync', { method: 'POST' }); toast.success('Sync started. A full pass takes a few minutes at the TMS rate limit.'); setTimeout(reMeta, 5000); } catch (e: any) { toast.error(e.message); } }}><RefreshCw className="h-4 w-4" />Sync now</Button>}<NewTest />
    </PageHead>
    <Card>
      <div className="grid gap-2 border-b border-line p-3 sm:grid-cols-3 xl:grid-cols-[1.6fr_repeat(5,1fr)_auto_auto]">
        <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-ink-soft" /><Input aria-label="Search by AWB" placeholder="Search AWB" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select aria-label="Reason" value={f.reason} onChange={set('reason')}><option value="">All reasons</option>{Object.entries(REASON).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Select aria-label="Status" value={f.status} onChange={set('status')}><option value="">Open and closed</option><option value="open">Open</option><option value="closed">Closed</option></Select>
        <Select aria-label="Brand" value={f.brand} onChange={set('brand')}><option value="">All brands</option>{meta?.brands.map((b: string) => <option key={b}>{b}</option>)}</Select>
        <Select aria-label="Language" value={f.language} onChange={set('language')}><option value="">All languages</option>{['en', 'hi', 'ta', 'unknown'].map((l) => <option key={l} value={l}>{LANG[l]}</option>)}</Select>
        <Select aria-label="Source" value={f.source} onChange={set('source')}><option value="">All sources</option><option value="live">Live</option><option value="test">Test</option><option value="eval">Eval</option></Select>
        <Input aria-label="Failed from" title="Failed from" type="date" value={f.from} onChange={set('from')} /><Input aria-label="Failed until" title="Failed until" type="date" value={f.to} onChange={set('to')} />
      </div>
      {error && <div className="p-4"><Failed message={error} retry={reload} /></div>}
      {loading && !data ? <Loading rows={10} /> : data && (data.rows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left text-sm">
        <thead className="border-b border-line text-[13px] text-ink-soft"><tr>{['AWB', 'Customer', 'Brand', 'Reason', 'Language', 'Failed', 'Cash due', 'NDR', 'Conversation'].map((h) => <th key={h} className="px-4 py-2.5 font-medium first:pl-5">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">{data.rows.map((r: any) => <tr key={r.id} tabIndex={0} onClick={() => router.push(`/ndr/${r.id}`)} onKeyDown={(e) => e.key === 'Enter' && router.push(`/ndr/${r.id}`)} className="cursor-pointer hover:bg-brand-50/60">
          <td className="py-2.5 pl-5 pr-4 font-medium">{r.awb} <SourceBadge s={r.source} /></td><td className="px-4"><p>{r.customer}</p><p className="text-xs text-ink-soft">{r.phone} · {r.city}</p></td><td className="px-4">{r.brand}</td><td className="px-4">{REASON[r.reason] ?? r.reason}</td><td className="px-4">{LANG[r.language ?? 'unknown']}</td><td className="whitespace-nowrap px-4">{when(r.attemptedAt)}<span className="text-ink-soft"> · try {r.attemptNo}</span></td><td className="px-4">{inr(r.codAmount)}</td>
          <td className="px-4"><Badge tone={r.status === 'open' ? 'blue' : 'gray'}>{r.status === 'open' ? 'Open' : 'Closed'}</Badge></td><td className="px-4">{r.conversation ? <span className="flex flex-col items-start gap-1"><StatusBadge s={r.conversation.status} />{r.conversation.outcome && <span className="text-xs text-ink-soft">{OUTCOME[r.conversation.outcome]}</span>}</span> : <span className="text-ink-soft">Not started</span>}</td></tr>)}</tbody></table></div>
        : <Empty title={dirty ? 'No shipments match these filters' : 'No NDRs yet'}>{dirty ? <Button variant="outline" size="sm" className="mt-2" onClick={() => { setF(BLANK); setQ(''); }}>Clear filters</Button> : 'They appear after the first TMS sync, or create a test conversation.'}</Empty>)}
      {data && <Pager page={data.page} perPage={data.perPage} total={data.total} onPage={setPage} />}
    </Card>
  </>);
}
