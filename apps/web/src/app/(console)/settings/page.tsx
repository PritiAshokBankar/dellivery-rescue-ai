'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge, Button, Card, CardHead, Failed, Field, Input, Modal, PageHead, Select, Skeleton } from '@/components/ui';
import { api, useApi } from '@/lib/api';
import { ACTION, LANG, when } from '@/lib/format';
import { useMe } from '@/lib/me';

export default function SettingsPage() {
  const me = useMe(), admin = me.role === 'ADMIN', { data: d, error, reload } = useApi('/settings'), users = useApi('/users');
  if (error && !d) return <Failed message={error} retry={reload} />;
  if (!d) return <Skeleton className="h-96" />;
  const save = async (f: () => Promise<any>, ok: string) => { try { await f(); toast.success(ok); await reload(); return true; } catch (e: any) { toast.error(e.message); return false; } };
  return (<>
    <PageHead title="Settings" note={admin ? undefined : 'You can view these. Only an admin can change them.'} />
    <div className="grid items-start gap-5 [&>*]:min-w-0 xl:grid-cols-2">
      <Tms d={d} admin={admin} save={save} />
      <Outreach key={JSON.stringify(d.tunables)} t={d.tunables} admin={admin} save={save} />
      <Card className="xl:col-span-2"><CardHead title="Brands" note="Tone, languages and what the agent may do. Opt-out always works and cannot be switched off." />
        <ul className="divide-y divide-line">{d.brands.map((b: any) => <Brand key={b.id + b.updatedAt} b={b} o={d.options} admin={admin} save={save} />)}{!d.brands.length && <li className="px-5 py-8 text-center text-sm text-ink-soft">Brands appear after the first TMS sync.</li>}</ul></Card>
      <Users list={users.data} me={me.id} admin={admin} reload={users.reload} save={save} />
      <Card><CardHead title="AI and security" /><dl className="divide-y divide-line text-sm">{([['Understanding', d.ai.mode], ['Model', d.ai.model ?? 'None. Built-in rules handle every message.'], ['What the model may do', 'Label a masked message. It cannot write to customers or to the TMS.'], ['Evaluation endpoints', d.security.evalEnabled ? 'On' : 'Off'], ['Session length', `${d.security.sessionHours} hours`]] as const).map(([k, v]) => <div key={k} className="grid grid-cols-[160px_1fr] gap-3 px-5 py-2.5"><dt className="text-ink-soft">{k}</dt><dd>{v}</dd></div>)}</dl></Card>
    </div>
  </>);
}
type Save = (f: () => Promise<any>, ok: string) => Promise<boolean>;
function Tms({ d, admin, save }: { d: any; admin: boolean; save: Save }) {
  const [key, setKey] = useState(''), [busy, setBusy] = useState(false);
  return <Card><CardHead title="TMS connection" right={<Badge dot tone={d.tms.keySource ? 'green' : 'amber'}>{d.tms.keySource ? 'Key set' : 'No key'}</Badge>} /><div className="space-y-4 p-5 text-sm">
    <p className="break-all text-ink-soft">{d.tms.baseUrl}<br />{d.tms.keySource ? `Key ending ${d.tms.keyLast4}, from ${d.tms.keySource}` : 'Add a sandbox key to start'} · up to {d.tms.ratePerMin} calls a minute</p>
    {admin && <form className="flex items-end gap-2" onSubmit={async (e) => { e.preventDefault(); setBusy(true); if (await save(() => api('/settings/tms-key', { method: 'PUT', body: { apiKey: key } }), 'Key checked with the TMS and saved')) setKey(''); setBusy(false); }}><div className="flex-1"><Field label="New API key"><Input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} /></Field></div><Button type="submit" busy={busy} disabled={!key}>Save key</Button></form>}
    <div className="flex items-center justify-between gap-3 border-t border-line pt-4"><p>{d.tms.webhook ? `Webhook registered ${when(d.tms.webhook.registeredAt)}` : 'Webhook not registered. Polling still finds every NDR.'}</p>{admin && <Button size="sm" variant="outline" disabled={!d.tms.webhookReady || !d.tms.keySource} title={d.tms.webhookReady ? '' : 'Set PUBLIC_API_URL and WEBHOOK_SECRET on the server first'} onClick={() => save(() => api('/settings/webhook', { method: 'POST' }), 'Webhook registered')}>Register webhook</Button>}</div>
  </div></Card>;
}
function Outreach({ t, admin, save }: { t: any; admin: boolean; save: Save }) {
  const [f, setF] = useState(t), n = (k: string) => ({ type: 'number', min: 0, step: 'any', disabled: !admin, value: f[k], onChange: (e: any) => setF({ ...f, [k]: e.target.valueAsNumber }) });
  return <Card><CardHead title="Outreach and reminders" /><form className="space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); void save(() => api('/settings/tunables', { method: 'PUT', body: f }), 'Saved'); }}>
    <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" className="h-4 w-4" disabled={!admin} checked={f.autoStart} onChange={(e) => setF({ ...f, autoStart: e.target.checked })} />Start a conversation automatically for each new NDR</label>
    <div className="grid grid-cols-2 gap-4"><Field label="Reminder after (minutes)" hint="Sent once, never repeated"><Input {...n('reminderAfterMin')} /></Field><Field label="Then hand to desk after (minutes)"><Input {...n('handoffAfterMin')} /></Field><Field label="Channel cost per chat (₹)" hint="0 for web chat; set your WhatsApp rate"><Input {...n('channelCostInr')} /></Field><Field label="Freight per return (₹)" hint="Brief says ₹150 to ₹200"><Input {...n('freightPerRtoInr')} /></Field></div>
    {admin && <Button type="submit">Save</Button>}</form></Card>;
}
function Brand({ b, o, admin, save }: { b: any; o: any; admin: boolean; save: Save }) {
  const [f, setF] = useState({ tone: b.tone, allowedActions: b.allowedActions as string[], languages: b.languages as string[] });
  const flip = (k: 'allowedActions' | 'languages', v: string) => setF({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });
  const dirty = f.tone !== b.tone || [...f.allowedActions].sort().join() !== [...b.allowedActions].sort().join() || [...f.languages].sort().join() !== [...b.languages].sort().join();
  const Box = ({ k, v, l, lock }: any) => <label className="flex items-center gap-1.5 whitespace-nowrap"><input type="checkbox" className="h-3.5 w-3.5" disabled={!admin || lock} checked={f[k as 'languages'].includes(v)} onChange={() => flip(k, v)} />{l}</label>;
  return <li className="grid items-center gap-x-5 gap-y-2 px-5 py-3 text-[13px] lg:grid-cols-[150px_120px_1fr_auto]"><p className="text-sm font-medium">{b.name}</p><Select aria-label={`${b.name} tone`} className="h-8" disabled={!admin} value={f.tone} onChange={(e) => setF({ ...f, tone: e.target.value })}><option value="friendly">Friendly</option><option value="formal">Formal</option></Select>
    <div className="space-y-1.5"><div className="flex flex-wrap gap-x-4 gap-y-1.5">{o.actions.map((a: string) => <Box key={a} k="allowedActions" v={a} l={ACTION[a]} lock={a === 'opt_out'} />)}</div><div className="flex flex-wrap gap-x-4 gap-y-1.5">{o.languages.map((l: string) => <Box key={l} k="languages" v={l} l={LANG[l]} lock={l === 'en'} />)}</div></div>
    {admin && <Button size="sm" variant={dirty ? 'primary' : 'outline'} disabled={!dirty} onClick={() => save(() => api(`/brands/${b.id}`, { method: 'PUT', body: f }), `${b.name} saved`)}>Save</Button>}</li>;
}
function Users({ list, me, admin, reload, save }: { list: any[] | null; me: string; admin: boolean; reload: () => void; save: Save }) {
  const [open, setOpen] = useState(false), [f, setF] = useState({ name: '', email: '', role: 'AGENT', password: '' });
  return <Card><CardHead title="Team" right={admin && <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Add person</Button>} />
    <ul className="divide-y divide-line text-sm">{list?.map((u) => <li key={u.id} className="flex items-center justify-between gap-3 px-5 py-2.5"><div className="min-w-0 flex-1"><p className="truncate font-medium">{u.name}</p><p className="truncate text-[13px] text-ink-soft">{u.email} · {u.roleId.toLowerCase()}</p></div>{u.active ? <Badge tone="green">Active</Badge> : <Badge>Off</Badge>}{admin && u.id !== me && <Button size="sm" variant="ghost" onClick={async () => { if (await save(() => api(`/users/${u.id}`, { method: 'PATCH', body: { active: !u.active } }), u.active ? 'Access removed' : 'Access restored')) reload(); }}>{u.active ? 'Deactivate' : 'Activate'}</Button>}</li>)}</ul>
    <Modal open={open} onOpenChange={setOpen} title="Add person"><form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await save(() => api('/users', { body: f }), 'Person added')) { setOpen(false); reload(); } }}><Field label="Name"><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Email"><Input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field><Field label="Role"><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="AGENT">Operations agent</option><option value="SUPERVISOR">Supervisor</option><option value="ADMIN">Admin</option></Select></Field><Field label="Temporary password" hint="At least 10 characters"><Input type="password" autoComplete="new-password" minLength={10} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field><Button type="submit" className="w-full">Add person</Button></form></Modal></Card>;
}
