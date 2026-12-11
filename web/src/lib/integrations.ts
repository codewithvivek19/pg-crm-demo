// Integration settings entered on the Integrations page. Saved server-side (a JSON file in .data/),
// with environment variables as the fallback. Secrets never go back to the browser, only masked.
import 'server-only';
import fs from 'node:fs';
import path from 'node:path';

export type WaProvider = 'off' | 'meta' | 'openwa';
export interface IntegrationConfig {
  whatsapp: {
    provider: WaProvider;
    meta: { token: string; phoneNumberId: string; wabaId: string; version: string; ackTemplate: string; ackLang: string; ackParams: string; verifyToken: string };
    openwa: { url: string; apiKey: string; sessionName: string; sessionId: string; webhookToken: string; publicUrl: string };
  };
  bolna: { apiKey: string; agentId: string; fromNumber: string; webhookSecret: string; retry: boolean; maxRetries: number; retryMinutes: number };
  /** demo = live only for numbers on the list; all = every lead created from now on */
  liveFor: 'demo' | 'all';
  demoPhones: string[];
}

const env = (k: string, d = '') => (process.env[k] ?? d).trim();
const rand = () => Math.random().toString(36).slice(2, 12);

function fromEnv(): IntegrationConfig {
  const metaOn = !!(env('WHATSAPP_TOKEN') && env('WHATSAPP_PHONE_NUMBER_ID'));
  const owaOn = !!env('OPENWA_API_KEY');
  return {
    whatsapp: {
      provider: (env('WHATSAPP_PROVIDER') as WaProvider) || (owaOn ? 'openwa' : metaOn ? 'meta' : 'off'),
      meta: {
        token: env('WHATSAPP_TOKEN'), phoneNumberId: env('WHATSAPP_PHONE_NUMBER_ID'), wabaId: env('WHATSAPP_WABA_ID'), version: env('WHATSAPP_API_VERSION', 'v21.0'),
        ackTemplate: env('WHATSAPP_ACK_TEMPLATE', 'hello_world'), ackLang: env('WHATSAPP_ACK_LANG', 'en_US'), ackParams: env('WHATSAPP_ACK_PARAMS'),
        verifyToken: env('WHATSAPP_VERIFY_TOKEN', 'pgcrm-' + rand()),
      },
      openwa: {
        url: env('OPENWA_URL', 'http://localhost:2785'), apiKey: env('OPENWA_API_KEY'), sessionName: env('OPENWA_SESSION_NAME', 'pg-crm'),
        sessionId: env('OPENWA_SESSION_ID'), webhookToken: env('OPENWA_WEBHOOK_TOKEN', rand()), publicUrl: env('PUBLIC_APP_URL'),
      },
    },
    bolna: {
      apiKey: env('BOLNA_API_KEY'), agentId: env('BOLNA_AGENT_ID'), fromNumber: env('BOLNA_FROM_NUMBER'),
      webhookSecret: env('BOLNA_WEBHOOK_SECRET', rand()), retry: false, maxRetries: 1, retryMinutes: 5,
    },
    liveFor: env('LIVE_FOR') === 'all' ? 'all' : 'demo',
    demoPhones: env('DEMO_PHONES').split(',').map(s => s.trim()).filter(Boolean),
  };
}

// Local: web/.data/ (git-ignored). Vercel: /tmp (per instance; use env vars there for anything permanent).
const FILE = (() => {
  const dirs = [path.join(process.cwd(), '.data'), '/tmp/pgcrm'];
  for (const d of dirs) {
    try { fs.mkdirSync(d, { recursive: true }); fs.accessSync(d, fs.constants.W_OK); return path.join(d, 'integrations.json'); } catch { /* try next */ }
  }
  return '';
})();

const g = globalThis as unknown as { __pgcrmInt?: IntegrationConfig };
function merge<T>(base: T, over: unknown): T {
  if (!over || typeof over !== 'object' || Array.isArray(base)) return (over ?? base) as T;
  const out = { ...base } as Record<string, unknown>;
  for (const [k, v] of Object.entries(over)) out[k] = k in out && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k]) ? merge(out[k], v) : v;
  return out as T;
}

export function integrations(): IntegrationConfig {
  if (!g.__pgcrmInt) {
    let saved: unknown = null;
    try { if (FILE && fs.existsSync(FILE)) saved = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { /* corrupt file: ignore */ }
    g.__pgcrmInt = merge(fromEnv(), saved);
  }
  return g.__pgcrmInt;
}

export function saveIntegrations(patch: DeepPartial<IntegrationConfig>) {
  const next = merge(integrations(), patch);
  g.__pgcrmInt = next;
  try { if (FILE) fs.writeFileSync(FILE, JSON.stringify(next, null, 2), { mode: 0o600 }); } catch { /* read-only disk: memory only */ }
  return next;
}
export const storageNote = () => (FILE.startsWith('/tmp') ? 'temporary (/tmp): set environment variables on Vercel to keep keys' : 'saved on this server');

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? (T[K] extends unknown[] ? T[K] : DeepPartial<T[K]>) : T[K] };
export type { DeepPartial };
