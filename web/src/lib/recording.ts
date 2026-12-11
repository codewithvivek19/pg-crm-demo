// Stream a recording through the CRM, adding the Bolna key when the file is on Bolna's own host.
import 'server-only';
import { integrations } from './integrations';
import { bolnaBase } from './providers/config';

export async function streamRecording(src: string, req: Request) {
  let url: URL;
  try { url = new URL(src); } catch { return new Response('Bad recording URL', { status: 502 }); }
  const headers: Record<string, string> = {};
  if (url.host === new URL(bolnaBase()).host || url.host.endsWith('.bolna.ai')) headers.Authorization = `Bearer ${integrations().bolna.apiKey}`;
  const range = req.headers.get('range');
  if (range) headers.Range = range;
  const r = await fetch(url, { headers, cache: 'no-store' }).catch(() => null);
  if (!r || !r.ok || !r.body) return new Response('Recording not available yet', { status: 502 });
  const out = new Headers({ 'Content-Type': r.headers.get('content-type') || 'audio/mpeg', 'Cache-Control': 'private, max-age=3600' });
  for (const h of ['content-length', 'content-range', 'accept-ranges']) { const v = r.headers.get(h); if (v) out.set(h, v); }
  return new Response(r.body, { status: r.status, headers: out });
}
