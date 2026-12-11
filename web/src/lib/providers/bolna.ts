// Bolna AI voice agent (Hindi/Hinglish). API: https://api.bolna.ai, Bearer key.
// Calls, executions (transcript, summary, extracted data, recording, cost), agents, numbers,
// wallet, and batch calling. Trial accounts can call only numbers verified in the Bolna dashboard.
import 'server-only';
import { integrations } from '../integrations';
import { bolnaBase } from './config';
import type { CallStatus } from '../types';

const key = () => integrations().bolna.apiKey;

async function api<T = Record<string, unknown>>(path: string, init: RequestInit = {}, timeout = 15_000): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${bolnaBase()}${path}`, {
      ...init, cache: 'no-store', signal: AbortSignal.timeout(timeout),
      headers: { Authorization: `Bearer ${key()}`, ...(init.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...(init.headers ?? {}) },
    });
  } catch (e) {
    throw new Error(`Can't reach Bolna (${(e as Error).message})`);
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = j?.message || j?.detail || j?.error || `HTTP ${r.status}`;
    throw new Error(r.status === 401 ? 'Bolna rejected the API key (401)' : typeof msg === 'string' ? msg : JSON.stringify(msg));
  }
  return j as T;
}

/** IST offset ISO string: Bolna rejects a trailing "Z". */
export const istIso = (ms: number) => new Date(ms + 5.5 * 3600_000).toISOString().replace(/\.\d+Z$/, '+05:30');

export async function startCall(to: string, vars: Record<string, string>, opts: { scheduleAt?: number } = {}) {
  const b = integrations().bolna;
  const body: Record<string, unknown> = { agent_id: b.agentId, recipient_phone_number: to, user_data: vars };
  if (b.fromNumber) body.from_phone_number = b.fromNumber;
  if (opts.scheduleAt) body.scheduled_at = istIso(opts.scheduleAt);
  if (b.retry) body.retry_config = { enabled: true, max_retries: Math.min(3, Math.max(1, b.maxRetries)), retry_on_statuses: ['no-answer', 'busy', 'failed'], retry_intervals_minutes: [Math.max(1, b.retryMinutes)] };
  try {
    const j = await api<{ execution_id?: string; id?: string; status?: string }>('/call', { method: 'POST', body: JSON.stringify(body) });
    return { ok: true as const, id: String(j.execution_id ?? j.id ?? ''), status: j.status ?? 'queued' };
  } catch (e) {
    let error = (e as Error).message;
    if (/verified/i.test(error)) error += ' Add this number under Verified numbers in your Bolna dashboard (trial accounts), or top up the wallet.';
    return { ok: false as const, error };
  }
}

/** Cancel a call that is still queued or scheduled. */
export const stopCall = (id: string) => api(`/call/${encodeURIComponent(id)}/stop`, { method: 'POST' });

export const getExecution = (id: string) => api<BolnaExecution>(`/executions/${encodeURIComponent(id)}`, {}, 10_000);

export async function listExecutions(agentId: string, days = 7, page = 1) {
  const to = new Date(), from = new Date(Date.now() - Math.min(7, days) * 86400_000);
  const q = new URLSearchParams({ from: from.toISOString(), to: to.toISOString(), page_number: String(page), page_size: '50' });
  return api<{ total?: number; has_more?: boolean; data?: BolnaExecution[] }>(`/v2/agent/${encodeURIComponent(agentId)}/executions?${q}`);
}

export interface BolnaAgent { id: string; agent_name?: string; agent_status?: string; agent_type?: string; created_at?: string; call_summary_enabled?: boolean; agent_prompts?: Record<string, { system_prompt?: string }>; agent_config?: { agent_welcome_message?: string; webhook_url?: string } }
export const listAgents = () => api<BolnaAgent[]>('/v2/agent/all');
export const getAgent = (id: string) => api<BolnaAgent>(`/v2/agent/${encodeURIComponent(id)}`);

export interface BolnaNumber { id: string; phone_number: string; agent_id?: string | null; telephony_provider?: string; price?: string; rented?: boolean; renewal_at?: string }
export const listNumbers = () => api<BolnaNumber[]>('/phone-numbers/all');

export const me = () => api<{ id?: string; name?: string; email?: string; wallet?: number; concurrency?: { max?: number; current?: number } }>('/user/me');

// ---------- batch calling ----------
export async function createBatch(rows: Record<string, string>[], webhookUrl?: string) {
  const b = integrations().bolna;
  const cols = Array.from(new Set(rows.flatMap(r => Object.keys(r))));
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const csv = [cols.join(','), ...rows.map(r => cols.map(c => esc(r[c] ?? '')).join(','))].join('\n');
  const fd = new FormData();
  fd.append('agent_id', b.agentId);
  fd.append('file', new Blob([csv], { type: 'text/csv' }), 'leads.csv');
  if (b.fromNumber) fd.append('from_phone_numbers', JSON.stringify([b.fromNumber]));
  if (webhookUrl) fd.append('webhook_url', webhookUrl);
  return api<{ batch_id: string; state: string }>('/batches', { method: 'POST', body: fd }, 30_000);
}
export function scheduleBatch(batchId: string, at: number) {
  const fd = new FormData();
  fd.append('scheduled_at', istIso(at));
  return api<{ state: string }>(`/batches/${encodeURIComponent(batchId)}/schedule`, { method: 'POST', body: fd });
}
export const getBatch = (id: string) => api<{ batch_id: string; status: string; scheduled_at?: string; valid_contacts?: number; total_contacts?: number; execution_status?: Record<string, number> }>(`/batches/${encodeURIComponent(id)}`);
export const stopBatch = (id: string) => api(`/batches/${encodeURIComponent(id)}/stop`, { method: 'POST' });

// ---------- mapping ----------
export interface BolnaExecution {
  id?: string;
  execution_id?: string;
  agent_id?: string;
  batch_id?: string | null;
  status?: string;
  termination_reason?: string | null;
  conversation_duration?: number;
  total_cost?: number;
  transcript?: string;
  summary?: string | null;
  extracted_data?: Record<string, unknown> | null;
  user_number?: string;
  answered_by_voice_mail?: boolean;
  error_message?: string | null;
  created_at?: string;
  context_details?: { recipient_data?: Record<string, string> } | null;
  telephony_data?: { recording_url?: string; hangup_reason?: string; hangup_by?: string; duration?: string | number; to_number?: string } | null;
}

const NO_ANSWER = ['busy', 'no-answer'];
const FAILED = ['canceled', 'failed', 'stopped', 'error', 'balance-low'];

/** Map a Bolna execution to our call fields. call-disconnected comes before completed: keep waiting for the final data. */
export function mapExecution(j: BolnaExecution) {
  const s = String(j.status ?? '').toLowerCase();
  const done = s === 'completed' || NO_ANSWER.includes(s) || FAILED.includes(s);
  const status: CallStatus =
    s === 'completed' ? 'completed'
      : NO_ANSWER.includes(s) ? 'no-answer'
        : FAILED.includes(s) ? 'failed'
          : s === 'call-disconnected' ? 'processing'
            : s === 'in-progress' ? 'in-progress'
              : s === 'scheduled' || s === 'rescheduled' ? 'scheduled'
                : s === 'ringing' || s === 'initiated' ? 'ringing' : 'queued';
  const extracted: Record<string, string> = {};
  const flat = (o: unknown, prefix = '') => {
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) flat(v, `${prefix}${k} `);
      else if (v != null && String(v).trim()) extracted[`${prefix}${k}`.trim()] = String(v).trim();
    }
  };
  flat(j.extracted_data);
  const summaryKey = Object.keys(extracted).find(k => /call summary/i.test(k));
  const answeredByVm = j.answered_by_voice_mail === true;
  return {
    done, status: answeredByVm && done ? ('no-answer' as CallStatus) : status,
    duration: j.conversation_duration ? Math.round(j.conversation_duration) : undefined,
    rawTranscript: j.transcript || undefined,
    summary: j.summary || (summaryKey ? extracted[summaryKey] : undefined),
    extracted,
    recordingUrl: j.telephony_data?.recording_url || undefined,
    cost: typeof j.total_cost === 'number' ? j.total_cost : undefined,
    endedBy: j.telephony_data?.hangup_by || j.termination_reason || undefined,
    error: done && status === 'failed' ? (j.error_message || j.telephony_data?.hangup_reason || s) : answeredByVm ? 'Voicemail answered' : undefined,
  };
}

/** Bolna returns the transcript as "assistant: ...\nuser: ..." text. */
export function splitTranscript(raw?: string) {
  if (!raw) return [];
  return raw.split(/\n+/).map(l => l.trim()).filter(Boolean).map((l, i) => {
    const m = l.match(/^(assistant|agent|bot|user|customer|human)\s*:\s*(.*)$/i);
    return { who: (m && /^(user|customer|human)$/i.test(m[1]) ? 'lead' : 'agent') as 'agent' | 'lead', text: m ? m[2] : l, t: i };
  });
}
