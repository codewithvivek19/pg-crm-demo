// Which integrations are live. Keys come from the Integrations page (or env vars).
// By default live channels are used only for numbers on the demo list, so a client demo never
// messages or calls a real enquirer by accident. "Live for everyone" switches that off.
import 'server-only';
import { integrations } from '../integrations';

const env = (k: string, d = '') => (process.env[k] ?? d).trim();
/** API hosts (overridable for testing against a mock). */
export const waBase = () => env('WHATSAPP_API_BASE', 'https://graph.facebook.com');
export const bolnaBase = () => env('BOLNA_API_BASE', 'https://api.bolna.ai');

export const normalizePhone = (raw: string) => {
  const d = String(raw || '').replace(/\D/g, '');
  if (d.length === 10) return '+91' + d;
  if (d.length === 12 && d.startsWith('91')) return '+' + d;
  if (d.length > 10 && d.length <= 15) return '+' + d;
  return '';
};

export type WaMode = 'meta' | 'openwa' | 'off';
export function waProvider(): WaMode {
  const w = integrations().whatsapp;
  if (w.provider === 'meta' && w.meta.token && w.meta.phoneNumberId) return 'meta';
  if (w.provider === 'openwa' && w.openwa.apiKey && w.openwa.url) return 'openwa';
  return 'off';
}
export const bolnaConfigured = () => { const b = integrations().bolna; return !!(b.apiKey && b.agentId); };

export const demoPhones = () => integrations().demoPhones.map(normalizePhone).filter(Boolean);
export const isDemoPhone = (phone: string) => demoPhones().includes(normalizePhone(phone));
const allowed = (phone: string) => integrations().liveFor === 'all' || isDemoPhone(phone);

export const waLiveFor = (phone: string) => waProvider() !== 'off' && allowed(phone);
export const callLiveFor = (phone: string) => bolnaConfigured() && allowed(phone);

export const mask = (s: string) => (!s ? '' : s.length <= 8 ? '••••' : `${s.slice(0, 4)}••••${s.slice(-4)}`);
