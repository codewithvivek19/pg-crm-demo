// Domain types for the PG CRM demo. Names follow the SOW (module 1: lead record fields).

export const STAGES = [
  'New', 'Contacted', 'Qualified', 'Visit scheduled', 'Visited', 'Booked', 'Tenant', 'Not reachable', 'Lost',
] as const;
export type Stage = (typeof STAGES)[number];

/** The main path shown on the record page; Not reachable and Lost sit off the path. */
export const PATH_STAGES: Stage[] = ['New', 'Contacted', 'Qualified', 'Visit scheduled', 'Visited', 'Booked', 'Tenant'];
export const OPEN_STAGES: Stage[] = ['New', 'Contacted', 'Qualified', 'Visit scheduled', 'Visited', 'Not reachable'];

export const SOURCES = [
  'Meta Ads', 'Google Ads', 'Website', 'WhatsApp', 'Walk-in',
  '99acres', 'Housing', 'NoBroker', 'HexaHome', 'Justdial', 'Manual',
] as const;
export type Source = (typeof SOURCES)[number];

export type StayFor = 'Student' | 'Parent' | 'Working professional';
export type RoomType = 'Single' | 'Twin sharing' | 'Triple sharing';

export const ROLES = ['Owner', 'Manager', 'Calling staff', 'Warden'] as const;
export type Role = (typeof ROLES)[number];

export interface User {
  id: string;
  name: string;
  role: Role;
  /** Empty = all properties (Owner, Manager). */
  properties: string[];
}

export interface Property {
  id: string;
  name: string;
  gender: 'Girls' | 'Boys' | 'Co-living';
  beds: number;
  occupied: number;
  rentFrom: number;
  rentTo: number;
}

export interface Consent {
  at: string;
  channel: 'form' | 'qr' | 'whatsapp' | 'portal' | 'staff';
  noticeVersion: string;
  revokedAt?: string;
}

export interface Lead {
  id: string;
  name: string;
  phone: string;
  stayFor: StayFor;
  college: string;
  budget: number | null;
  roomPref: RoomType;
  moveIn: string;
  property: string;          // '' = not chosen yet
  source: Source;
  sources: Source[];         // every touch, kept on duplicate merge
  campaign: string;
  ad: string;
  stage: Stage;
  lostReason?: string;
  ownerId: string;
  nextAction: string;
  nextActionDue: string | null;
  createdAt: string;
  updatedAt: string;
  /** Speed-to-lead measures from the SOW success table. */
  firstWhatsAppAt: string | null;
  firstCallAt: string | null;
  consent: Consent | null;
  visitAt: string | null;
  /** The AI could not answer on WhatsApp: a person should reply */
  needsHuman?: boolean;
  optedOut?: string | null;
  aiPaused?: boolean;
  unread?: number;
  /** OpenWA chat id when it is not phone@c.us */
  waChatId?: string;
  /** Inbox case for this lead's WhatsApp conversation */
  case?: LeadCase;
}

export type CaseStatus = 'open' | 'pending' | 'resolved';
export type Priority = 'low' | 'normal' | 'high' | 'urgent';
export interface LeadCase {
  status: CaseStatus;
  priority: Priority;
  assigneeId?: string;
  tags: string[];
  openedAt: string;
  resolvedAt?: string;
  /** The lead's oldest message nobody has answered yet (drives the reply timer) */
  awaitingSince?: string;
}

// ---------- M2: conversation, calls, activity, automation ----------

export type Mode = 'live' | 'simulated';
export type MsgStatus = 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'received';

export interface Message {
  id: string;
  leadId: string;
  dir: 'out' | 'in';
  /** automation = acknowledgement/confirmations, ai = FAQ bot, staff = a person, lead = the enquirer */
  by: 'automation' | 'ai' | 'staff' | 'lead';
  byName?: string;
  text: string;
  at: string;
  status: MsgStatus;
  mode: Mode;
  /** Live sender: Meta Cloud API or OpenWA */
  provider?: 'meta' | 'openwa';
  template?: string;
  error?: string;
  providerId?: string;
  card?: { title: string; lines: string[] };
}

/** processing = the line dropped, Bolna is still preparing the transcript and recording */
export type CallStatus = 'scheduled' | 'queued' | 'ringing' | 'in-progress' | 'processing' | 'completed' | 'no-answer' | 'failed' | 'blocked';
/** A call that is still happening (scheduled calls are not active yet). */
export const ACTIVE_CALL: CallStatus[] = ['queued', 'ringing', 'in-progress', 'processing'];
export type CallOutcome = 'visit' | 'callback' | 'qualified' | 'refused' | 'no-answer' | 'failed' | 'unknown';

export interface TranscriptLine { who: 'agent' | 'lead'; text: string; t: number }

export interface Call {
  id: string;
  leadId: string;
  attempt: number;
  status: CallStatus;
  mode: Mode;
  provider: 'bolna' | null;
  providerId?: string;
  by: string;
  createdAt: string;
  startedAt?: string;
  endedAt?: string;
  duration?: number;
  transcript: TranscriptLine[];
  /** Transcript text as returned by Bolna for live calls */
  rawTranscript?: string;
  summary?: string;
  extracted?: Record<string, string>;
  outcome?: CallOutcome;
  recordingUrl?: string;
  /** Bolna total_cost as returned */
  cost?: number;
  endedBy?: string;
  batchId?: string;
  scheduledFor?: string;
  note?: string;
  error?: string;
  /** Simulated calls play a script against the clock */
  sim?: { ringSec: number; plan: SimPlan; script: TranscriptLine[] };
}

export interface Activity {
  id: string;
  leadId: string;
  at: string;
  kind: 'created' | 'stage' | 'note' | 'whatsapp' | 'call' | 'system' | 'handover' | 'visit';
  text: string;
  by: string;
}

export type JobKind = 'wa_ack' | 'call' | 'call_poll' | 'batch_poll' | 'sim_reply' | 'bot_reply' | 'visit_confirm';
export interface Job { id: string; leadId: string; kind: JobKind; runAt: number; data?: Record<string, string | number> }

export type SimPlan = 'visit' | 'callback' | 'refused' | 'no-answer';
export interface AutomationSettings {
  ackDelaySec: number;
  callDelaySec: number;
  retryDelaySec: number;
  maxAttempts: number;
  simulateReplies: boolean;
  aiFaq: boolean;
  simPlan: SimPlan;
  callingHours: [number, number];
  enforceCallingHours: boolean;
}

export const LOST_REASONS = ['Budget too low', 'Found another PG', 'Wanted a different area', 'Plans changed', 'Not interested on call', 'Not reachable after retries'];
