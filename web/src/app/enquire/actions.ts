'use server';
import { createLead } from '@/lib/store';
import type { RoomType, Source, StayFor } from '@/lib/types';

const UTM: Record<string, Source> = { facebook: 'Meta Ads', fb: 'Meta Ads', instagram: 'Meta Ads', ig: 'Meta Ads', meta: 'Meta Ads', google: 'Google Ads', '99acres': '99acres', housing: 'Housing', nobroker: 'NoBroker', justdial: 'Justdial' };

export async function submitEnquiry(input: {
  name: string; phone: string; stayFor: StayFor; property?: string; roomPref: RoomType; budget?: number; moveIn?: string; college?: string;
  consent: boolean; src?: string; utm_source?: string; utm_campaign?: string; utm_content?: string; website?: string;
}) {
  if (input.website) return { ok: true as const, name: '' }; // honeypot: bots fill hidden fields
  try {
    const qr = input.src === 'qr';
    const source: Source = qr ? 'Walk-in' : UTM[(input.utm_source ?? '').toLowerCase()] ?? 'Website';
    const { lead } = createLead({
      name: input.name, phone: input.phone, source, property: input.property, stayFor: input.stayFor, roomPref: input.roomPref,
      budget: input.budget ?? null, moveIn: input.moveIn, college: input.college, consent: !!input.consent,
      consentChannel: qr ? 'qr' : 'form', campaign: input.utm_campaign?.slice(0, 80), ad: input.utm_content?.slice(0, 80),
    }, qr ? 'QR at the gate' : 'Website form');
    return { ok: true as const, name: lead.name.split(' ')[0] };
  } catch (e) {
    return { ok: false as const, error: (e as Error).message };
  }
}
