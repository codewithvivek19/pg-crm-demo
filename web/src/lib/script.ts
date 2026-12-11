// Words the automation uses: the WhatsApp acknowledgement, FAQ answers and the simulated
// AI voice call (Hinglish, as in the SOW). Live Bolna calls use the agent prompt in VOICE_AGENT_PROMPT.md.
import type { Lead, Property, SimPlan, TranscriptLine } from './types';

export const BRAND = 'North Campus Stays';
export const AGENT_NAME = 'Ananya';
export const first = (name: string) => name.trim().split(/\s+/)[0] || name;
const when = (m: string) => (/^(next|this|immediately)/i.test(m) ? m.toLowerCase() : m ? `by ${m}` : 'next month');
const inr = (n: number) => '₹' + n.toLocaleString('en-IN');

export const PROPERTY_INFO: Record<string, { metro: string; walk: string; map: string }> = {
  'Kamla Nagar': { metro: 'Vishwavidyalaya metro', walk: '8 min walk', map: 'https://maps.google.com/?q=Kamla+Nagar+Delhi' },
  'Hudson Lane': { metro: 'GTB Nagar metro', walk: '5 min walk', map: 'https://maps.google.com/?q=Hudson+Lane+Delhi' },
  'GTB Nagar': { metro: 'GTB Nagar metro', walk: '3 min walk', map: 'https://maps.google.com/?q=GTB+Nagar+Delhi' },
  'Vijay Nagar': { metro: 'GTB Nagar metro', walk: '7 min walk', map: 'https://maps.google.com/?q=Vijay+Nagar+Delhi' },
  'Mukherjee Nagar': { metro: 'GTB Nagar metro', walk: '10 min walk', map: 'https://maps.google.com/?q=Mukherjee+Nagar+Delhi' },
  'Shakti Nagar': { metro: 'Pul Bangash metro', walk: '9 min walk', map: 'https://maps.google.com/?q=Shakti+Nagar+Delhi' },
  'Malka Ganj': { metro: 'Vishwavidyalaya metro', walk: '6 min walk', map: 'https://maps.google.com/?q=Malka+Ganj+Delhi' },
  'Outram Lines': { metro: 'GTB Nagar metro', walk: '6 min walk', map: 'https://maps.google.com/?q=Outram+Lines+Delhi' },
};

const priceFor = (p: Property | undefined, room: Lead['roomPref']) => {
  if (!p) return 'from ₹10,000 to ₹21,000 a month';
  const span = p.rentTo - p.rentFrom;
  const [lo, hi] = room === 'Single' ? [p.rentFrom + span * 0.6, p.rentTo] : room === 'Triple sharing' ? [p.rentFrom, p.rentFrom + span * 0.35] : [p.rentFrom + span * 0.3, p.rentFrom + span * 0.7];
  const r = (n: number) => Math.round(n / 500) * 500;
  return `${inr(r(lo))}–${inr(r(hi))} a month`;
};

/** The acknowledgement (SOW module 3): thank you, photos, price range, location. No promises. */
export function ackMessage(lead: Lead, prop?: Property) {
  const where = lead.property || 'our North Campus PGs';
  const info = PROPERTY_INFO[lead.property];
  return {
    text: `Hi ${first(lead.name)} 👋 Thanks for your enquiry with ${BRAND}! Here are details for ${where}. Our team will call you in a few minutes to understand what you need. Reply STOP to opt out.`,
    card: {
      title: lead.property ? `${lead.property} · ${prop?.gender ?? ''} PG` : 'North Campus Stays · 8 locations',
      lines: [
        `${lead.roomPref}: ${priceFor(prop, lead.roomPref)}`,
        'Includes 3 meals, Wi-Fi, laundry, housekeeping',
        info ? `${info.walk} from ${info.metro}` : 'Near Vishwavidyalaya & GTB Nagar metro',
      ],
    },
  };
}

export function visitConfirmMessage(lead: Lead, when: string) {
  const info = PROPERTY_INFO[lead.property];
  return {
    text: `Your visit to ${lead.property || BRAND} is confirmed for ${when} ✅ Ask for ${AGENT_NAME} at the reception. Reply here to change the time.`,
    card: { title: '📍 Location', lines: [lead.property || BRAND, info ? `${info.walk} from ${info.metro}` : '', info?.map ?? ''].filter(Boolean) },
  };
}

/** Questions a simulated lead asks on WhatsApp during a demo. */
export const SIM_QUESTIONS = [
  'Hi! Is food included? And what is the rent for twin sharing?',
  'Kitna door hai metro se?',
  'Is there AC in the rooms?',
];

/** Rule-based FAQ answers (SOW module 3: AI answers common questions, hands over when unsure). */
export function faqAnswer(text: string, lead: Lead, prop?: Property): { text: string; handover: boolean } | null {
  const t = text.toLowerCase();
  const where = lead.property || 'our PGs';
  const info = PROPERTY_INFO[lead.property];
  const parts: string[] = [];
  if (/(rent|price|kitna|kitne|fee|charges|cost|budget|₹|rs)/.test(t)) parts.push(`Rent at ${where}: ${lead.roomPref.toLowerCase()} ${priceFor(prop, lead.roomPref)}. Security deposit is one month's rent.`);
  if (/(food|khana|meal|mess|breakfast|dinner|lunch)/.test(t)) parts.push('Yes, 3 freshly cooked veg meals a day plus evening snacks are included.');
  if (/(metro|location|address|kahan|kaha|where|door|distance|far)/.test(t)) parts.push(info ? `${where} is a ${info.walk} from ${info.metro}. Map: ${info.map}` : 'All our PGs are within 10 minutes of Vishwavidyalaya or GTB Nagar metro.');
  if (/\bac\b|air ?condition/.test(t)) parts.push('AC rooms are available in single and twin sharing for ₹1,500 more a month.');
  if (/(wifi|wi-fi|internet)/.test(t)) parts.push('High-speed Wi-Fi is included on every floor.');
  if (/(visit|dekh|see the|come and see|tour)/.test(t)) parts.push('Visits are open 10 am–7 pm every day. Shall I book tomorrow 5 pm for you?');
  if (/(girls|boys|co-?living|gender)/.test(t)) parts.push(prop ? `${prop.name} is a ${prop.gender.toLowerCase()} PG.` : 'We have girls, boys and co-living PGs.');
  if (parts.length) return { text: parts.join(' '), handover: false };
  if (/^(hi|hello|hey|namaste|ok|okay|thanks|thank you|👍)[.!\s]*$/.test(t)) return { text: `Hi ${first(lead.name)}! Ask me anything about rent, food, location or visits 🙂`, handover: false };
  return null;
}

const tomorrowAt = (hour: number, now = Date.now()) => {
  // IST is UTC+5:30
  const ist = new Date(now + 5.5 * 3600_000);
  const d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + 1, hour, 0) - 5.5 * 3600_000);
  return d.toISOString();
};

/** A scripted Hinglish call. `t` is seconds after the lead picks up. */
export function callScript(lead: Lead, prop: Property | undefined, plan: SimPlan, now = Date.now()) {
  const n = first(lead.name);
  const where = lead.property || 'hamare North Campus PG';
  const lines: [TranscriptLine['who'], string][] = [
    ['agent', `Namaste ${n}! Main ${AGENT_NAME} bol rahi hoon, ${BRAND} se. Aapne abhi ${where} ke liye enquiry ki thi. Do minute baat kar sakte hain?`],
  ];
  if (plan === 'callback') {
    lines.push(['lead', 'Abhi main class mein hoon, shaam ko call kar sakte ho?'],
      ['agent', 'Bilkul, koi baat nahi. Main aapko aaj shaam 6 baje call karti hoon. Tab tak details WhatsApp pe bhej di hain.'],
      ['lead', 'Okay, thank you.']);
  } else if (plan === 'refused') {
    lines.push(['lead', 'Actually maine already ek PG le liya hai, ab zaroorat nahi hai.'],
      ['agent', 'Koi baat nahi, congratulations! Kabhi zaroorat ho toh isi number pe message kar dijiye. Have a good day!']);
  } else {
    lines.push(
      ['lead', 'Haan, boliye.'],
      ['agent', `Room aapke liye hi chahiye? Aur aap ${lead.stayFor === 'Working professional' ? 'kaam kahan karte hain' : 'kaunse college mein hain'}?`],
      ['lead', `Haan mere liye. ${lead.college || 'North Campus'}.`],
      ['agent', `Achha. Budget kitna soch rahe hain, aur ${lead.roomPref.toLowerCase()} chalega?`],
      ['lead', `Around ${lead.budget ? inr(lead.budget) : '15 hazaar'}. ${lead.roomPref} theek hai.`],
      ['agent', `Perfect. ${where} mein ${lead.roomPref.toLowerCase()} ${priceFor(prop, lead.roomPref)} hai, khaana aur Wi-Fi included. Move-in kab tak karna hai?`],
      ['lead', `${lead.moveIn || 'Next month'} tak.`],
      ['agent', 'Ek baar site visit pe aa jaiye? Kal shaam 5 baje ya Saturday 11 baje ka slot free hai.'],
      ['lead', 'Kal shaam 5 baje theek hai.'],
      ['agent', 'Done! Kal 5 baje ka visit book kar diya. Location WhatsApp pe bhej rahi hoon. Thank you!'],
    );
  }
  let t = 1;
  const script: TranscriptLine[] = lines.map(([who, text]) => {
    const line = { who, text, t };
    t += Math.max(2.4, text.length / 26);
    return line;
  });
  const duration = Math.round(t + 1);
  const visitAt = tomorrowAt(17, now);
  const summary = plan === 'visit'
    ? `${n} wants a ${lead.roomPref.toLowerCase()} at ${where} around ${lead.budget ? inr(lead.budget) : '₹15,000'}, moving in ${when(lead.moveIn)}. Agreed to a site visit tomorrow at 5 pm.`
    : plan === 'callback' ? `${n} was in class and asked for a call back this evening at 6 pm.`
      : plan === 'refused' ? `${n} has already taken another PG and is not interested.` : '';
  const extracted: Record<string, string> = plan === 'visit'
    ? { 'Visit booked': 'yes', 'Visit time': 'Tomorrow 5:00 pm', Property: lead.property, Budget: String(lead.budget ?? ''), 'Room type': lead.roomPref, 'Move-in': lead.moveIn }
    : plan === 'callback' ? { 'Visit booked': 'no', 'Call back': 'Today 6:00 pm' }
      : plan === 'refused' ? { 'Visit booked': 'no', Interested: 'no', Reason: 'Took another PG' } : {};
  return { script, duration, summary, extracted, visitAt };
}

export const fmtWhen = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
