'use client';
import { FlaskConical } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { REASON } from '@/lib/format';
import { Button, Field, Input, Modal, Select } from './ui';

/** Creates a real NDR in the TMS sandbox so anyone can play the customer. Labelled "Test" everywhere. */
export function NewTest() {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [f, setF] = useState({ reason_code: 'CUSTOMER_NOT_REACHABLE', language: 'hi', customer_name: 'Asha Verma' }), router = useRouter();
  return (<>
    <Button onClick={() => setOpen(true)}><FlaskConical className="h-4 w-4" />Try a conversation</Button>
    <Modal open={open} onOpenChange={setOpen} title="Try a conversation" description="Creates a test shipment in the TMS sandbox and opens the customer's chat in a new tab. It is kept out of live metrics.">
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const tab = window.open('about:blank'); try { const r = await api('/ndr/test', { body: f }); if (tab) tab.location.href = `/chat/${r.chatToken}`; setOpen(false); router.push(`/inbox?c=${r.conversationId}`); } catch (x: any) { tab?.close(); toast.error(x.message); } finally { setBusy(false); } }}>
        <Field label="Why did the delivery fail?"><Select value={f.reason_code} onChange={(e) => setF({ ...f, reason_code: e.target.value })}>{Object.entries(REASON).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Customer language" hint="Reply in any language; the agent follows."><Select value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })}><option value="hi">Hindi</option><option value="en">English</option><option value="ta">Tamil</option></Select></Field>
        <Field label="Customer name"><Input required minLength={2} value={f.customer_name} onChange={(e) => setF({ ...f, customer_name: e.target.value })} /></Field>
        <Button type="submit" busy={busy} className="w-full">Create and open chat</Button>
      </form>
    </Modal>
  </>);
}
