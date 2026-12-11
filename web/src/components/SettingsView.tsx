'use client';
import { useEffect, useState, useSyncExternalStore, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { App, Button, Input, InputNumber, Segmented, Select, Switch, Tooltip } from 'antd';
import {
  WhatsAppOutlined, AudioOutlined, CopyOutlined, CheckCircleFilled, ExclamationCircleFilled, SafetyCertificateOutlined,
  ThunderboltOutlined, ApiOutlined, QrcodeOutlined, SendOutlined, PhoneOutlined, WalletOutlined, ReloadOutlined, PlayCircleOutlined,
  InfoCircleOutlined, DisconnectOutlined, RocketOutlined,
} from '@ant-design/icons';
import { updateSettingsAction } from '@/app/actions/leads';
import {
  bolnaCallLogAction, clearSecretAction, openwaConnectAction, openwaDisconnectAction, openwaStatusAction, runLiveTestAction,
  saveIntegrationsAction, sendTestWhatsAppAction, testBolnaAction, testWhatsAppAction,
} from '@/app/actions/integrations';
import type { AutomationSettings, SimPlan } from '@/lib/types';
import type { IntegrationView } from '@/lib/integrationsView';
import { cn } from '@/lib/cn';
import { PageHeader } from './AppShell';
import { LiveDot } from './fx';

type Ok<R> = Extract<R, { ok: true }>;
type BolnaInfo = Ok<Awaited<ReturnType<typeof testBolnaAction>>>;
type MetaInfo = Ok<Awaited<ReturnType<typeof testWhatsAppAction>>>;
type OwaState = NonNullable<Ok<Awaited<ReturnType<typeof openwaStatusAction>>>['openwa']>;
type LogRow = Ok<Awaited<ReturnType<typeof bolnaCallLogAction>>>['calls'][number];

function Copy({ text, label }: { text: string; label?: string }) {
  const { message } = App.useApp();
  return (
    <div>
      {label && <div className="mb-1 text-[12px] font-medium text-muted">{label}</div>}
      <button type="button" onClick={() => { navigator.clipboard.writeText(text); message.success('Copied'); }}
        className="group flex w-full items-center gap-2 rounded-[12px] bg-soft px-3 py-2 text-left font-mono text-[12px] text-ink-2 hover:bg-line/60">
        <span className="min-w-0 flex-1 truncate">{text}</span><CopyOutlined className="text-muted group-hover:text-ink" />
      </button>
    </div>
  );
}

function Pill({ tone, children }: { tone: 'ok' | 'warn' | 'off'; children: ReactNode }) {
  const cls = { ok: 'bg-lime text-lime-deep', warn: 'bg-sun-soft text-[#7a5200]', off: 'bg-soft text-muted' }[tone];
  return <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', cls)}>{tone === 'ok' ? <CheckCircleFilled /> : tone === 'warn' ? <ExclamationCircleFilled /> : null}{children}</span>;
}

function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11.5px] leading-snug text-faint">{hint}</span>}
    </label>
  );
}

const CARD = 'rounded-[24px] border border-line/70 bg-white p-6 shadow-card';
const STEP = 'flex size-6 shrink-0 items-center justify-center rounded-full bg-ink text-[11px] font-bold text-lime';
const OWA_LABEL: Record<string, string> = {
  qr_ready: 'Scan with WhatsApp → Settings → Linked devices', initializing: 'Starting WhatsApp… (up to a minute)',
  authenticating: 'Linking… almost done', none: 'Not connected yet', error: 'Can’t reach OpenWA',
};

export default function SettingsView({ view: initialView, settings: initial, properties }: { view: IntegrationView; settings: AutomationSettings; properties: string[] }) {
  const router = useRouter();
  const { message } = App.useApp();
  const origin = useSyncExternalStore(() => () => {}, () => window.location.origin, () => 'https://your-app.vercel.app');
  const isLocal = /localhost|127\.0\.0\.1/.test(origin);
  const [view, setView] = useState(initialView);
  const [busy, setBusy] = useState<string | null>(null);

  const [waProvider, setWaProvider] = useState(view.whatsapp.provider);
  const [meta, setMeta] = useState({ token: '', phoneNumberId: view.whatsapp.meta.phoneNumberId, wabaId: view.whatsapp.meta.wabaId, ackTemplate: view.whatsapp.meta.ackTemplate, ackLang: view.whatsapp.meta.ackLang, ackParams: view.whatsapp.meta.ackParams });
  const [owaForm, setOwaForm] = useState({ url: view.whatsapp.openwa.url, apiKey: '', sessionName: view.whatsapp.openwa.sessionName, publicUrl: view.whatsapp.openwa.publicUrl });
  const [metaInfo, setMetaInfo] = useState<MetaInfo | null>(null);
  const [owa, setOwa] = useState<OwaState | null>(null);
  const [testPhone, setTestPhone] = useState(view.demoPhones[0]?.replace(/^\+91/, '') ?? '');

  const [bol, setBol] = useState({ apiKey: '', agentId: view.bolna.agentId, fromNumber: view.bolna.fromNumber });
  const [bolInfo, setBolInfo] = useState<BolnaInfo | null>(null);
  const [log, setLog] = useState<LogRow[] | null>(null);

  const [liveFor, setLiveFor] = useState(view.liveFor);
  const [phones, setPhones] = useState(view.demoPhones);
  const [liveTest, setLiveTest] = useState({ name: '', phone: view.demoPhones[0]?.replace(/^\+91/, '') ?? '', property: properties[0] ?? '' });

  async function run<T>(key: string, fn: () => Promise<({ ok: true } & T) | { ok: false; error: string }>, ok?: (r: T) => void, success?: string) {
    setBusy(key);
    try {
      const r = await fn();
      if (!r.ok) { message.error({ content: r.error, duration: 7 }); return false; }
      ok?.(r as T);
      if (success) message.success(success);
      return true;
    } finally { setBusy(null); }
  }
  const save = (patch: Parameters<typeof saveIntegrationsAction>[0], success = 'Saved') =>
    run('save', () => saveIntegrationsAction(patch), r => { setView(r.view); router.refresh(); }, success);

  const testBolna = () => run('bolna-test', testBolnaAction, r => setBolInfo(r));
  const testWa = () => run('wa-test', testWhatsAppAction, r => { if (r.openwa) setOwa(r.openwa); else setMetaInfo(r); }, 'WhatsApp connection works');

  // Poll OpenWA while the QR is on screen or it is starting up
  const owaWaiting = !!owa && ['qr_ready', 'initializing', 'authenticating', 'created', 'starting'].includes(owa.status);
  useEffect(() => {
    if (!owaWaiting) return;
    const t = setInterval(async () => { const r = await openwaStatusAction(); if (r.ok) setOwa(r.openwa); }, 3000);
    return () => clearInterval(t);
  }, [owaWaiting]);

  // Saved keys: load account details once
  useEffect(() => {
    let live = true;
    if (initialView.bolna.apiKeySet) testBolnaAction().then(r => { if (live && r.ok) setBolInfo(r); });
    if (initialView.whatsapp.provider === 'openwa' && initialView.whatsapp.openwa.apiKeySet) openwaStatusAction().then(r => { if (live && r.ok) setOwa(r.openwa); });
    return () => { live = false; };
  }, [initialView]);

  const [s, setS] = useState(initial);
  const [pending, start] = useTransition();
  const set = <K extends keyof AutomationSettings>(k: K, v: AutomationSettings[K]) => setS(x => ({ ...x, [k]: v }));
  const saveRules = () => start(async () => {
    const r = await updateSettingsAction(s);
    if (!r.ok) message.error(r.error); else message.success('Automation updated. New leads use these settings.');
  });

  const waLive = view.whatsapp.active !== 'off';
  const bolnaLive = view.bolna.configured;

  return (
    <>
      <PageHeader eyebrow="Workspace" title="Integrations & automation"
        subtitle="Paste your keys here and the CRM sends real WhatsApp messages and places real AI calls. Without keys, everything runs as a simulation." />

      <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {[
          { icon: <WhatsAppOutlined />, label: 'WhatsApp', live: waLive, text: waLive ? `Live via ${view.whatsapp.active === 'meta' ? 'Meta Cloud API' : 'OpenWA'}` : 'Simulated' },
          { icon: <AudioOutlined />, label: 'AI voice calls', live: bolnaLive, text: bolnaLive ? 'Live via Bolna' : 'Simulated' },
          { icon: <SafetyCertificateOutlined />, label: 'Who gets real messages and calls', live: liveFor === 'all', text: view.liveFor === 'all' ? 'Every new lead' : `Only ${view.demoPhones.length} test number${view.demoPhones.length === 1 ? '' : 's'}` },
        ].map(x => (
          <div key={x.label} className={cn('flex items-center gap-3 rounded-[20px] px-4 py-3.5', x.live ? 'bg-ink text-white' : 'border border-line/70 bg-white')}>
            <span className={cn('flex size-10 items-center justify-center rounded-[12px] text-[18px]', x.live ? 'bg-lime text-ink' : 'bg-soft text-muted')}>{x.icon}</span>
            <div className="min-w-0 flex-1">
              <div className={cn('text-[12px]', x.live ? 'text-white/60' : 'text-muted')}>{x.label}</div>
              <div className="flex items-center gap-2 text-[14.5px] font-semibold">{x.live && <LiveDot />}{x.text}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* ---------------- WhatsApp ---------------- */}
        <section className={CARD}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-[14px] bg-wa text-[22px] text-white"><WhatsAppOutlined /></span>
              <div><h3 className="text-[16px] font-semibold">WhatsApp</h3><p className="text-[13px] text-muted">Acknowledgements, AI answers and staff replies</p></div>
            </div>
            {waLive ? <Pill tone="ok">Live</Pill> : <Pill tone="off">Simulated</Pill>}
          </div>

          <div className="mt-5">
            <Segmented block value={waProvider} onChange={v => setWaProvider(v as typeof waProvider)}
              options={[{ value: 'meta', label: 'Meta Cloud API' }, { value: 'openwa', label: 'OpenWA (scan QR)' }, { value: 'off', label: 'Simulated' }]} />
          </div>

          {waProvider === 'meta' && (
            <div className="mt-4 space-y-3">
              <p className="text-[12.5px] text-muted">From <b>developers.facebook.com</b> → your app → WhatsApp → API Setup. The free test number can message up to 5 numbers you add there. The first message to a lead is an approved template; replies within 24 hours are free text.</p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <Field label="Access token" hint={view.whatsapp.meta.tokenSet ? `Saved (${view.whatsapp.meta.token}). Leave blank to keep it.` : 'Temporary 24-hour token, or a System User token'}>
                  <Input.Password autoComplete="off" placeholder={view.whatsapp.meta.tokenSet ? 'Saved' : 'EAAG…'} value={meta.token} onChange={e => setMeta({ ...meta, token: e.target.value })} />
                </Field>
                <Field label="Phone number ID"><Input placeholder="1234567890" value={meta.phoneNumberId} onChange={e => setMeta({ ...meta, phoneNumberId: e.target.value })} /></Field>
                <Field label="WhatsApp Business Account ID" hint="Optional: lists your approved templates"><Input placeholder="optional" value={meta.wabaId} onChange={e => setMeta({ ...meta, wabaId: e.target.value })} /></Field>
                <Field label="First-message template" hint="hello_world works on the test number">
                  {metaInfo?.templates?.length ? (
                    <Select className="w-full" value={meta.ackTemplate} onChange={v => { const t = metaInfo.templates.find(x => x.name === v); setMeta({ ...meta, ackTemplate: v, ackLang: t?.language ?? meta.ackLang }); }}
                      options={metaInfo.templates.filter(t => t.status === 'APPROVED').map(t => ({ value: t.name, label: `${t.name} · ${t.language}` }))} />
                  ) : <Input value={meta.ackTemplate} onChange={e => setMeta({ ...meta, ackTemplate: e.target.value })} />}
                </Field>
                <Field label="Template language"><Input value={meta.ackLang} onChange={e => setMeta({ ...meta, ackLang: e.target.value })} /></Field>
                <Field label="Template variables" hint="Lead fields for {{1}}, {{2}}…, e.g. name,property"><Input placeholder="name,property" value={meta.ackParams} onChange={e => setMeta({ ...meta, ackParams: e.target.value })} /></Field>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="primary" loading={busy === 'save'} onClick={async () => { if (await save({ whatsapp: { provider: 'meta', meta } }, 'WhatsApp settings saved')) setMeta(m => ({ ...m, token: '' })); }}>Save</Button>
                <Button icon={<ApiOutlined />} loading={busy === 'wa-test'} onClick={testWa}>Test connection</Button>
                {view.whatsapp.meta.tokenSet && <Button danger type="text" onClick={() => run('clear', () => clearSecretAction('meta'), r => setView(r.view), 'Token removed')}>Remove token</Button>}
              </div>
              {metaInfo?.meta && (
                <div className="rounded-[16px] bg-lime-soft p-3 text-[13px]">
                  <b>{metaInfo.meta.name || 'Business number'}</b> · {metaInfo.meta.number} · quality {metaInfo.meta.quality || 'n/a'}{metaInfo.meta.tier ? ` · ${metaInfo.meta.tier}` : ''}
                  {metaInfo.templates.length > 0 && <div className="mt-1 text-muted">{metaInfo.templates.filter(t => t.status === 'APPROVED').length} approved templates</div>}
                </div>
              )}
              <div className="rounded-[16px] border border-dashed border-line p-3">
                <div className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-muted">Receive replies (webhook)</div>
                {isLocal && <p className="mb-2 text-[12px] text-[#7a5200]">Meta can&apos;t reach localhost. Deploy to Vercel (or use a tunnel) to receive leads&apos; replies; sending works from here.</p>}
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  <Copy label="Callback URL" text={`${origin}/api/webhooks/whatsapp`} />
                  <Copy label="Verify token" text={view.whatsapp.meta.verifyToken} />
                </div>
                <p className="mt-2 text-[11.5px] text-faint">Meta app → WhatsApp → Configuration → Webhook. Subscribe to <b>messages</b>.</p>
              </div>
            </div>
          )}

          {waProvider === 'openwa' && (
            <div className="mt-4 space-y-3">
              <p className="text-[12.5px] text-muted"><b>OpenWA</b> is the open-source WhatsApp Web gateway the first version of this CRM used. Run it on a server (Docker), then link any WhatsApp number by scanning a QR code. Free text at any time, no templates. Unofficial: good for demos and pilots; Meta&apos;s API is the safe choice for volume.</p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <Field label="OpenWA URL" hint="Must be reachable from this server"><Input placeholder="https://openwa.yourserver.com" value={owaForm.url} onChange={e => setOwaForm({ ...owaForm, url: e.target.value })} /></Field>
                <Field label="OpenWA API key" hint={view.whatsapp.openwa.apiKeySet ? `Saved (${view.whatsapp.openwa.apiKey})` : undefined}>
                  <Input.Password autoComplete="off" placeholder={view.whatsapp.openwa.apiKeySet ? 'Saved' : 'API key'} value={owaForm.apiKey} onChange={e => setOwaForm({ ...owaForm, apiKey: e.target.value })} />
                </Field>
                <Field label="Session name"><Input value={owaForm.sessionName} onChange={e => setOwaForm({ ...owaForm, sessionName: e.target.value })} /></Field>
                <Field label="This CRM's public URL" hint="So OpenWA can deliver leads' replies"><Input placeholder={isLocal ? 'https://your-app.vercel.app' : origin} value={owaForm.publicUrl} onChange={e => setOwaForm({ ...owaForm, publicUrl: e.target.value })} /></Field>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="primary" loading={busy === 'save'} onClick={async () => { if (await save({ whatsapp: { provider: 'openwa', openwa: owaForm } }, 'OpenWA settings saved')) setOwaForm(f => ({ ...f, apiKey: '' })); }}>Save</Button>
                <Button icon={<QrcodeOutlined />} loading={busy === 'owa'} disabled={!view.whatsapp.openwa.apiKeySet} onClick={() => run('owa', openwaConnectAction, r => setOwa(r.openwa))}>Connect WhatsApp</Button>
                {owa?.status === 'ready' && <Button icon={<DisconnectOutlined />} onClick={() => run('owa', openwaDisconnectAction, r => setOwa(r.openwa), 'Disconnected')}>Disconnect</Button>}
              </div>
              {owa && (
                <div className="flex items-start gap-4 rounded-[18px] bg-soft p-4">
                  {owa.qr ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={owa.qr} alt="WhatsApp QR code" className="size-44 rounded-[12px] bg-white p-2 [image-rendering:pixelated]" />
                  ) : (
                    <span className={cn('flex size-14 items-center justify-center rounded-[14px] text-[24px]', owa.status === 'ready' ? 'bg-wa text-white' : 'bg-white text-muted')}>
                      {owa.status === 'ready' ? <CheckCircleFilled /> : <QrcodeOutlined />}
                    </span>
                  )}
                  <div className="min-w-0 text-[13px]">
                    <div className="font-semibold">{owa.status === 'ready' ? `Connected${owa.phone ? ` · +${String(owa.phone).replace(/\D/g, '')}` : ''}` : OWA_LABEL[owa.status] ?? owa.status}</div>
                    {owa.error && <div className="mt-1 text-coral">{owa.error}</div>}
                    {owa.webhook && <div className="mt-1 text-muted">Replies webhook: {owa.webhook}</div>}
                    {owaWaiting && <div className="mt-1 flex items-center gap-1.5 text-muted"><LiveDot /> checking every 3 s</div>}
                  </div>
                </div>
              )}
            </div>
          )}

          {waProvider === 'off' && (
            <div className="mt-4 space-y-3">
              <p className="text-[13px] text-muted">Messages are simulated with realistic delivery ticks. Choose Meta or OpenWA to send real WhatsApp messages.</p>
              {view.whatsapp.provider !== 'off' && <Button onClick={() => save({ whatsapp: { provider: 'off' } }, 'WhatsApp switched to simulation')}>Switch to simulation</Button>}
            </div>
          )}

          {waLive && (
            <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-line/70 pt-4">
              <Field label="Send a test WhatsApp to"><Input prefix={<span className="text-faint">+91</span>} className="!w-56" value={testPhone} onChange={e => setTestPhone(e.target.value)} placeholder="98xxxxxxxx" /></Field>
              <Button icon={<SendOutlined />} loading={busy === 'wa-send'} onClick={() => run('wa-send', () => sendTestWhatsAppAction(testPhone), undefined, 'Sent. Check the phone.')}>Send test</Button>
            </div>
          )}
        </section>

        {/* ---------------- Bolna ---------------- */}
        <section className={CARD}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-[14px] bg-ink text-[20px] text-lime"><AudioOutlined /></span>
              <div><h3 className="text-[16px] font-semibold">Bolna voice agent</h3><p className="text-[13px] text-muted">Hindi / Hinglish AI calls, transcripts, recordings</p></div>
            </div>
            {bolnaLive ? <Pill tone="ok">Live</Pill> : view.bolna.apiKeySet ? <Pill tone="warn">Pick an agent</Pill> : <Pill tone="off">Simulated</Pill>}
          </div>

          <ol className="mt-5 space-y-4">
            <li className="flex gap-3">
              <span className={STEP}>1</span>
              <div className="flex-1 space-y-2">
                <Field label="API key" hint={view.bolna.apiKeySet ? `Saved (${view.bolna.apiKey}). Leave blank to keep it.` : 'platform.bolna.ai → Developers → API Keys (shown once)'}>
                  <Input.Password autoComplete="off" placeholder={view.bolna.apiKeySet ? 'Saved' : 'bn-…'} value={bol.apiKey} onChange={e => setBol({ ...bol, apiKey: e.target.value })} />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button type="primary" loading={busy === 'save'} disabled={!bol.apiKey} onClick={async () => { if (await save({ bolna: { apiKey: bol.apiKey } }, 'Key saved')) { setBol(b => ({ ...b, apiKey: '' })); testBolna(); } }}>Save key</Button>
                  <Button icon={<ReloadOutlined />} loading={busy === 'bolna-test'} disabled={!view.bolna.apiKeySet} onClick={testBolna}>Check account</Button>
                  {view.bolna.apiKeySet && <Button danger type="text" onClick={() => run('clear', () => clearSecretAction('bolna'), r => { setView(r.view); setBolInfo(null); }, 'Key removed')}>Remove</Button>}
                </div>
                {bolInfo && (
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-[14px] bg-soft p-3"><div className="text-[11.5px] text-muted">Account</div><div className="truncate text-[13.5px] font-semibold">{bolInfo.account.name || '—'}</div></div>
                    <div className="rounded-[14px] bg-lime-soft p-3"><div className="flex items-center gap-1 text-[11.5px] text-muted"><WalletOutlined /> Wallet</div><div className="tabular text-[13.5px] font-semibold">{bolInfo.account.wallet ?? '—'}</div></div>
                    <div className="rounded-[14px] bg-soft p-3"><div className="text-[11.5px] text-muted">Calls at once</div><div className="tabular text-[13.5px] font-semibold">{bolInfo.account.concurrency ? `${bolInfo.account.concurrency.current ?? 0} / ${bolInfo.account.concurrency.max ?? '?'}` : '—'}</div></div>
                  </div>
                )}
              </div>
            </li>
            <li className="flex gap-3">
              <span className={STEP}>2</span>
              <div className="flex-1 space-y-2">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <Field label="Agent" hint={bolInfo && !bolInfo.agents.length ? 'No agents yet: create one in Bolna (prompt in VOICE_AGENT_PROMPT.md)' : undefined}>
                    {bolInfo?.agents.length ? (
                      <Select className="w-full" value={bol.agentId || undefined} placeholder="Choose the agent" onChange={v => setBol({ ...bol, agentId: v })}
                        options={bolInfo.agents.map(a => ({ value: a.id, label: a.name }))} />
                    ) : <Input placeholder="123e4567-e89b-…" value={bol.agentId} onChange={e => setBol({ ...bol, agentId: e.target.value })} />}
                  </Field>
                  <Field label="Caller number" hint="Blank = Bolna's shared number">
                    {bolInfo?.numbers.length ? (
                      <Select className="w-full" allowClear value={bol.fromNumber || undefined} placeholder="Bolna default" onChange={v => setBol({ ...bol, fromNumber: v ?? '' })}
                        options={bolInfo.numbers.map(n => ({ value: n.phone, label: `${n.phone} · ${n.provider}` }))} />
                    ) : <Input placeholder="Bolna default" value={bol.fromNumber} onChange={e => setBol({ ...bol, fromNumber: e.target.value })} />}
                  </Field>
                </div>
                <Button type="primary" loading={busy === 'save'} onClick={() => save({ bolna: { agentId: bol.agentId, fromNumber: bol.fromNumber } }, 'Agent saved')}>Save agent</Button>
                {bolInfo?.agent && (
                  <div className="rounded-[16px] bg-soft p-3 text-[12.5px]">
                    <div className="font-semibold">{bolInfo.agent.name}</div>
                    {bolInfo.agent.welcome && <div className="mt-1 line-clamp-2 text-muted">“{bolInfo.agent.welcome}”</div>}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {bolInfo.agent.summary === false && <Pill tone="warn">Turn on Call summary in Bolna</Pill>}
                      {bolInfo.agent.promptVars.length > 0 && <span className="text-muted">Prompt uses: {bolInfo.agent.promptVars.map(v => `{${v}}`).join(' ')}</span>}
                    </div>
                  </div>
                )}
              </div>
            </li>
            <li className="flex gap-3">
              <span className={STEP}>3</span>
              <div className="flex-1 space-y-2">
                <Copy label="Webhook URL (Bolna → agent → Analytics → webhook)" text={`${origin}/api/webhooks/bolna?secret=${view.bolna.webhookSecret}`} />
                <p className="text-[11.5px] text-faint">{isLocal ? 'Optional here: the CRM checks Bolna every 3 seconds during a call, so it works on localhost too.' : 'Makes results instant. The CRM also checks Bolna itself, so calls finish even without it.'}</p>
              </div>
            </li>
          </ol>

          <div className="mt-4 rounded-[16px] bg-lilac-soft p-3.5 text-[12.5px] leading-relaxed text-ink-2">
            <div className="mb-1 flex items-center gap-1.5 font-semibold"><InfoCircleOutlined /> Bolna trial and limits</div>
            <ul className="list-disc space-y-0.5 pl-4 text-muted">
              <li>New accounts get free credit; calls stop when the wallet runs out. About $0.04–0.06 a minute after that.</li>
              <li>Trial accounts can only call <b>verified numbers</b>: add yours in the Bolna dashboard (OTP) first.</li>
              <li>Up to 2 calls at once on the trial; extra calls queue. Calls go out on Bolna&apos;s shared number unless you buy one.</li>
              <li>The CRM sends: name, full_name, property, budget, room_preference, move_in, stay_for, college, rent_range, gender, brand, lead_id.</li>
              <li>Add extractions <b>visit_booked</b> (yes/no) and <b>visit_time</b> so a booked visit moves the lead automatically.</li>
            </ul>
          </div>

          {bolnaLive && (
            <div className="mt-4 border-t border-line/70 pt-4">
              <div className="flex items-center justify-between">
                <div className="text-[13.5px] font-semibold">Recent calls in your Bolna account</div>
                <Button size="small" icon={<ReloadOutlined />} loading={busy === 'log'} onClick={() => run('log', bolnaCallLogAction, r => setLog(r.calls))}>{log ? 'Refresh' : 'Load last 7 days'}</Button>
              </div>
              {log && (
                <div className="scroll-thin mt-2 max-h-80 space-y-2 overflow-y-auto pr-1">
                  {!log.length && <p className="text-[12.5px] text-muted">No calls in the last 7 days.</p>}
                  {log.map(c => (
                    <div key={c.id} className="rounded-[14px] border border-line/70 p-3 text-[12.5px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono">{c.to || '—'}</span>
                        <span className="text-muted">{c.at ? new Date(c.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''} · {c.status}{c.duration ? ` · ${c.duration}s` : ''}{c.cost != null ? ` · cost ${c.cost}` : ''}</span>
                      </div>
                      {c.summary && <p className="mt-1 text-muted">{c.summary}</p>}
                      {c.recording && <audio controls preload="none" className="mt-2 h-8 w-full" src={`/api/bolna/recording/${encodeURIComponent(c.id)}`} />}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-5">
        <section className="rounded-[24px] bg-lilac-soft p-6 xl:col-span-2">
          <h3 className="flex items-center gap-2 text-[16px] font-semibold"><SafetyCertificateOutlined /> Who gets real messages and calls</h3>
          <Segmented className="mt-4" value={liveFor} onChange={v => setLiveFor(v as typeof liveFor)}
            options={[{ value: 'demo', label: 'Only test numbers' }, { value: 'all', label: 'Every new lead' }]} />
          <p className="mt-3 text-[12.5px] text-muted">
            {liveFor === 'demo'
              ? 'Safe for demos: only these numbers get real WhatsApp messages and AI calls. Everyone else is simulated.'
              : 'Every lead from now on gets a real WhatsApp and (with consent) a real AI call between 9 am and 9 pm IST.'}
          </p>
          <div className="mt-3">
            <Field label="Test numbers">
              <Select mode="tags" className="w-full" value={phones} onChange={setPhones} tokenSeparators={[',', ' ']} placeholder="Type a number and press Enter" open={false} suffix={null} />
            </Field>
          </div>
          <Button className="mt-3" type="primary" loading={busy === 'save'} onClick={() => save({ liveFor, demoPhones: phones }, 'Saved')}>Save</Button>
          <p className="mt-3 text-[11.5px] text-faint">Keys are {view.storage}.</p>
        </section>

        <section className="relative overflow-hidden rounded-[24px] bg-ink p-6 text-white xl:col-span-3">
          <div className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-lime/20 blur-3xl" />
          <h3 className="relative flex items-center gap-2 text-[16px] font-semibold"><RocketOutlined className="text-lime" /> Run a live test</h3>
          <p className="relative mt-1 max-w-xl text-[13px] text-white/60">Creates a lead for your number. Within seconds the WhatsApp acknowledgement arrives, then the AI agent calls you. Watch it on the lead page; the transcript and recording appear when the call ends.</p>
          <div className="relative mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            <Input placeholder="Your name" value={liveTest.name} onChange={e => setLiveTest({ ...liveTest, name: e.target.value })} />
            <Input prefix={<span className="text-faint">+91</span>} placeholder="98xxxxxxxx" value={liveTest.phone} onChange={e => setLiveTest({ ...liveTest, phone: e.target.value })} />
            <Select value={liveTest.property} onChange={v => setLiveTest({ ...liveTest, property: v })} options={properties.map(p => ({ value: p, label: p }))} />
          </div>
          <div className="relative mt-4 flex flex-wrap items-center gap-3">
            <Button type="primary" size="large" icon={<PlayCircleOutlined />} loading={busy === 'live'} className="!bg-lime !text-ink"
              onClick={() => run('live', () => runLiveTestAction(liveTest), r => router.push(`/leads/${r.id}`))}>Start live test</Button>
            <span className="flex flex-wrap items-center gap-2 text-[12px] text-white/60">
              <span className="flex items-center gap-1"><WhatsAppOutlined /> {waLive ? 'real WhatsApp' : 'simulated WhatsApp'}</span>·
              <span className="flex items-center gap-1"><PhoneOutlined /> {bolnaLive ? 'real AI call' : 'simulated call'}</span>
            </span>
          </div>
          {bolnaLive && <p className="relative mt-3 text-[11.5px] text-white/40">Bolna trial: verify this number in the Bolna dashboard first, or Bolna refuses the call. The number is added to your test list automatically.</p>}
        </section>
      </div>

      <section className={cn(CARD, 'mt-4')}>
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-[16px] font-semibold"><ThunderboltOutlined className="text-lime-deep" /> Automation rules</h3>
          <Button type="primary" loading={pending} onClick={saveRules}>Save rules</Button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
          {([['ackDelaySec', 'WhatsApp after (s)', 0, 60], ['callDelaySec', 'AI call after (s)', 0, 600], ['retryDelaySec', 'Retry after (s)', 10, 3600], ['maxAttempts', 'Call attempts', 1, 5]] as const).map(([k, label, min, max]) => (
            <Field key={k} label={label}><InputNumber className="!w-full" min={min} max={max} value={s[k]} onChange={v => set(k, Number(v ?? min))} /></Field>
          ))}
        </div>
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
          {([['simulateReplies', 'Simulated leads ask a question', 'Simulated chats only: shows the AI answering'],
            ['aiFaq', 'AI answers on WhatsApp', 'Hands over to staff when it cannot answer'],
            ['enforceCallingHours', `Calling hours ${s.callingHours[0]}:00–${s.callingHours[1]}:00 IST`, 'Real calls only (TRAI). Simulated calls run any time']] as const).map(([k, label, hint]) => (
            <div key={k} className={cn('flex items-start justify-between gap-3 rounded-[16px] p-3', s[k] ? 'bg-lime-soft' : 'bg-soft')}>
              <div><div className="text-[13.5px] font-medium">{label}</div><div className="text-[12px] text-muted">{hint}</div></div>
              <Tooltip title={label}><Switch checked={s[k]} onChange={v => set(k, v)} /></Tooltip>
            </div>
          ))}
        </div>
        <div className="mt-5">
          <div className="mb-1.5 text-[12px] font-medium text-muted">How simulated calls end (leads without a real call)</div>
          <Segmented value={s.simPlan} onChange={v => set('simPlan', v as SimPlan)}
            options={[{ value: 'visit', label: 'Visit booked' }, { value: 'callback', label: 'Call back later' }, { value: 'refused', label: 'Not interested' }, { value: 'no-answer', label: 'No answer → retry' }]} />
        </div>
      </section>
    </>
  );
}
