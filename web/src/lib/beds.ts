// Room and bed map for each property (demo data, deterministic). Totals match PROPERTIES.
import 'server-only';
import { PROPERTIES } from './seed';
import { db } from './db';
import { OPEN_STAGES, type Property, type RoomType } from './types';

export type BedStatus = 'occupied' | 'notice' | 'reserved' | 'vacant';
export interface Bed { id: string; label: string; status: BedStatus; tenant?: string; since?: string; leavesOn?: string; reservedFor?: string; rent: number }
export interface Room { id: string; no: string; type: RoomType; ac: boolean; beds: Bed[] }
export interface Floor { no: number; name: string; rooms: Room[] }

function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}
const FIRST = ['Aditi', 'Riya', 'Sneha', 'Kavya', 'Ishita', 'Tanvi', 'Meera', 'Ananya', 'Diya', 'Pooja', 'Aarav', 'Kabir', 'Rohan', 'Arjun', 'Vivaan', 'Dev', 'Ishaan', 'Karan', 'Nikhil', 'Yash'];
const LAST = ['Sharma', 'Verma', 'Gupta', 'Mehta', 'Singh', 'Kapoor', 'Bansal', 'Arora', 'Jain', 'Malhotra', 'Chopra', 'Sethi'];
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function bedMap(p: Property, now: number) {
  const r = rng(p.id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  const rooms: { type: RoomType; size: number }[] = [];
  let left = p.beds;
  while (left > 0) {
    const roll = r();
    const size = Math.min(left, roll < 0.2 ? 1 : roll < 0.7 ? 2 : 3);
    rooms.push({ type: size === 1 ? 'Single' : size === 2 ? 'Twin sharing' : 'Triple sharing', size });
    left -= size;
  }
  // which beds are taken: spread vacancies around the building
  const total = p.beds;
  const order = Array.from({ length: total }, (_, i) => i).sort(() => r() - 0.5);
  const occupiedSet = new Set(order.slice(0, p.occupied));
  const vacantIdx = order.slice(p.occupied);
  const reservedSet = new Set(vacantIdx.slice(0, Math.max(1, Math.round(vacantIdx.length * 0.25))));
  const booked = db().leads.filter(l => l.property === p.name && l.stage === 'Booked').map(l => l.name);
  const span = p.rentTo - p.rentFrom;
  const rentFor = (t: RoomType, ac: boolean) => Math.round((p.rentFrom + span * (t === 'Single' ? 0.75 : t === 'Twin sharing' ? 0.35 : 0) + (ac ? 1500 : 0)) / 500) * 500;
  const floors: Floor[] = [];
  const perFloor = Math.ceil(rooms.length / Math.max(2, Math.ceil(total / 18)));
  let bedNo = 0, ri = 0;
  rooms.forEach((rm, i) => {
    const f = Math.floor(i / perFloor);
    if (!floors[f]) floors[f] = { no: f, name: f === 0 ? 'Ground floor' : `Floor ${f}`, rooms: [] };
    const no = `${f === 0 ? 'G' : f}${String((i % perFloor) + 1).padStart(2, '0')}`;
    const ac = r() < 0.45;
    const beds: Bed[] = Array.from({ length: rm.size }, (_, b) => {
      const idx = bedNo++;
      const label = `${no}-${'ABC'[b]}`;
      const rent = rentFor(rm.type, ac);
      if (occupiedSet.has(idx)) {
        const notice = r() < 0.09;
        return {
          id: `${p.id}-${label}`, label, rent, status: notice ? 'notice' : 'occupied',
          tenant: `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}`,
          since: day(now - (30 + Math.floor(r() * 500)) * 86400_000),
          leavesOn: notice ? day(now + (5 + Math.floor(r() * 25)) * 86400_000) : undefined,
        };
      }
      if (reservedSet.has(idx)) return { id: `${p.id}-${label}`, label, rent, status: 'reserved', reservedFor: booked[ri++] ?? `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}` };
      return { id: `${p.id}-${label}`, label, rent, status: 'vacant' };
    });
    floors[f].rooms.push({ id: `${p.id}-${no}`, no, type: rm.type, ac, beds });
  });
  return floors;
}

export function propertiesOverview(now: number) {
  const leads = db().leads;
  return PROPERTIES.map(p => {
    const floors = bedMap(p, now);
    const beds = floors.flatMap(f => f.rooms.flatMap(r => r.beds));
    const count = (s: BedStatus) => beds.filter(b => b.status === s).length;
    const open = leads.filter(l => l.property === p.name && OPEN_STAGES.includes(l.stage));
    return {
      ...p, floors,
      counts: { occupied: count('occupied'), notice: count('notice'), reserved: count('reserved'), vacant: count('vacant') },
      revenue: beds.filter(b => b.status === 'occupied' || b.status === 'notice').reduce((s, b) => s + b.rent, 0),
      pipeline: open.length,
      visits: open.filter(l => l.stage === 'Visit scheduled').length,
      leads: open.sort((a, b) => ['Visit scheduled', 'Visited', 'Qualified', 'Contacted', 'New', 'Not reachable'].indexOf(a.stage) - ['Visit scheduled', 'Visited', 'Qualified', 'Contacted', 'New', 'Not reachable'].indexOf(b.stage))
        .slice(0, 12).map(l => ({ id: l.id, name: l.name, stage: l.stage, budget: l.budget, roomPref: l.roomPref, moveIn: l.moveIn })),
    };
  });
}
export type PropertyOverview = ReturnType<typeof propertiesOverview>[number];
