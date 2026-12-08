// Item bases, affix rolls (rarity colours like classic ARPGs) and inventory
export type Quality = 'normal' | 'magic' | 'rare' | 'unique';
export type Slot = 'weapon' | 'shield' | 'armor' | 'helm' | 'ring' | 'amulet';
export type Affix = { stat: string; value: number; label: string };
export type Item = { uid: number; base: string; name: string; slot: Slot; quality: Quality; ilvl: number; dmg?: [number, number]; def?: number; affixes: Affix[]; flavor?: string };
export type Base = { id: string; name: string; slot: Slot; model: string; dmg?: [number, number]; def?: [number, number]; qlvl: number };
export const QCOLOR: Record<Quality, string> = { normal: '#e8e2d4', magic: '#7c8cff', rare: '#ffd84a', unique: '#c8a25a' };
export const BASES: Base[] = [
  { id: 'estoc', name: 'Estoc', slot: 'weapon', model: 'antique_estoc', dmg: [5, 11], qlvl: 1 },
  { id: 'mace', name: 'Flanged Mace', slot: 'weapon', model: 'ornate_medieval_mace', dmg: [7, 13], qlvl: 2 },
  { id: 'kite', name: 'Kite Shield', slot: 'shield', model: 'kite_shield', def: [8, 14], qlvl: 1 },
  { id: 'plate', name: 'Ashen Plate', slot: 'armor', model: 'hero', def: [14, 24], qlvl: 1 },
  { id: 'helm', name: 'Barbute Helm', slot: 'helm', model: 'hero', def: [5, 9], qlvl: 1 },
  { id: 'ring', name: 'Ring', slot: 'ring', model: 'gem', qlvl: 1 },
  { id: 'amulet', name: 'Amulet', slot: 'amulet', model: 'gem', qlvl: 3 },
];
type AffixDef = { stat: string; pre?: string; suf?: string; min: number; max: number; on: Slot[]; fmt: (v: number) => string };
const AFFIXES: AffixDef[] = [
  { stat: 'dmgPct', pre: 'Cruel', min: 15, max: 45, on: ['weapon'], fmt: v => `+${v}% Enhanced Damage` },
  { stat: 'dmgFlat', pre: 'Jagged', min: 2, max: 6, on: ['weapon', 'ring', 'amulet'], fmt: v => `+${v} to Maximum Damage` },
  { stat: 'fire', pre: 'Smoldering', min: 3, max: 9, on: ['weapon', 'ring', 'amulet'], fmt: v => `Adds ${v} Fire Damage` },
  { stat: 'life', suf: 'of the Wolf', min: 8, max: 25, on: ['armor', 'helm', 'shield', 'ring', 'amulet'], fmt: v => `+${v} to Life` },
  { stat: 'mana', suf: 'of the Owl', min: 6, max: 20, on: ['helm', 'ring', 'amulet', 'armor'], fmt: v => `+${v} to Mana` },
  { stat: 'defPct', pre: 'Stalwart', min: 15, max: 50, on: ['armor', 'helm', 'shield'], fmt: v => `+${v}% Enhanced Defense` },
  { stat: 'leech', suf: 'of the Leech', min: 2, max: 6, on: ['weapon', 'ring', 'amulet'], fmt: v => `${v}% Life Stolen per Hit` },
  { stat: 'speed', suf: 'of Haste', min: 5, max: 15, on: ['weapon', 'amulet'], fmt: v => `+${v}% Attack Speed` },
  { stat: 'mf', suf: 'of Fortune', min: 8, max: 25, on: ['ring', 'amulet', 'helm'], fmt: v => `${v}% Better Chance of Getting Magic Items` },
  { stat: 'regen', suf: 'of Embers', min: 1, max: 3, on: ['armor', 'amulet', 'ring'], fmt: v => `Replenish Life +${v}` },
];
const RARE1 = ['Grim', 'Doom', 'Ash', 'Bone', 'Corpse', 'Pale', 'Raven', 'Gloom', 'Blood', 'Storm'];
const RARE2: Record<Slot, string[]> = { weapon: ['Bite', 'Song', 'Thirst', 'Fang'], shield: ['Ward', 'Wall', 'Aegis'], armor: ['Shell', 'Hide', 'Carapace'], helm: ['Visage', 'Crown', 'Brow'], ring: ['Coil', 'Loop', 'Knot'], amulet: ['Heart', 'Eye', 'Charm'] };
export const UNIQUES = [{ id: 'bellbreaker', base: 'mace', name: "Bellbreaker", flavor: 'It rang once. The dead remembered.', aff: [['dmgPct', 80], ['fire', 12], ['leech', 6], ['life', 20]] as [string, number][] }];
let uid = 1; export function setUid(n: number) { uid = Math.max(uid, n); }
const rnd = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
export function affixLabel(stat: string, v: number) { const d = AFFIXES.find(a => a.stat === stat); return d ? d.fmt(v) : `${stat} ${v}`; }
export function makeItem(ilvl: number, mf = 0, force?: Quality, baseId?: string): Item {
  const b = baseId ? BASES.find(x => x.id === baseId)! : pick(BASES.filter(x => x.qlvl <= ilvl + 1));
  let q: Quality = force ?? (Math.random() < 0.025 * (1 + mf / 100) ? 'unique' : Math.random() < 0.09 * (1 + mf / 100) ? 'rare' : Math.random() < 0.38 * (1 + mf / 100) ? 'magic' : 'normal');
  if (q === 'unique') { return makeUnique('bellbreaker'); }
  if (b.slot === 'ring' || b.slot === 'amulet') if (q === 'normal') q = 'magic';
  const it: Item = { uid: uid++, base: b.id, name: b.name, slot: b.slot, quality: q, ilvl, affixes: [] };
  if (b.dmg) it.dmg = [b.dmg[0] + Math.floor(ilvl / 2), b.dmg[1] + ilvl];
  if (b.def) it.def = rnd(b.def[0], b.def[1]) + ilvl;
  const pool = AFFIXES.filter(a => a.on.includes(b.slot));
  const roll = (n: number) => { const used = new Set<string>(); for (let i = 0; i < n && pool.length; i++) { const a = pick(pool.filter(p => !used.has(p.stat))); if (!a) break; used.add(a.stat); const v = rnd(a.min, a.max + ilvl); it.affixes.push({ stat: a.stat, value: v, label: a.fmt(v) }); } };
  if (q === 'magic') { roll(rnd(1, 2)); const pre = it.affixes.map(a => AFFIXES.find(d => d.stat === a.stat)!).find(d => d.pre); const suf = it.affixes.map(a => AFFIXES.find(d => d.stat === a.stat)!).find(d => d.suf); it.name = [pre?.pre, b.name, suf?.suf].filter(Boolean).join(' '); }
  if (q === 'rare') { roll(rnd(3, 4)); it.name = `${pick(RARE1)} ${pick(RARE2[b.slot])}`; }
  return it;
}
export function makeUnique(id: string): Item {
  const u = UNIQUES.find(x => x.id === id)!; const b = BASES.find(x => x.id === u.base)!;
  return { uid: uid++, base: b.id, name: u.name, slot: b.slot, quality: 'unique', ilvl: 8, dmg: [b.dmg![0] + 6, b.dmg![1] + 12], affixes: u.aff.map(([s, v]) => ({ stat: s, value: v, label: affixLabel(s, v) })), flavor: u.flavor };
}
export function itemLines(it: Item): string[] {
  const l: string[] = [];
  if (it.dmg) l.push(`Damage: ${it.dmg[0]} to ${it.dmg[1]}`);
  if (it.def) l.push(`Defense: ${it.def}`);
  for (const a of it.affixes) l.push(a.label);
  return l;
}
export const INV_W = 8, INV_H = 5;
export class Inventory {
  bag: (Item | null)[] = new Array(INV_W * INV_H).fill(null);
  eq: Partial<Record<Slot, Item>> = {};
  gold = 0; hp = 3; mp = 2; // potions
  add(it: Item) { const i = this.bag.indexOf(null); if (i < 0) return false; this.bag[i] = it; return true; }
  equip(i: number) {
    const it = this.bag[i]; if (!it) return; const prev = this.eq[it.slot] ?? null; this.eq[it.slot] = it; this.bag[i] = prev;
  }
  unequip(s: Slot) { const it = this.eq[s]; if (!it) return; const i = this.bag.indexOf(null); if (i < 0) return; this.bag[i] = it; delete this.eq[s]; }
  stat(s: string) { let v = 0; for (const it of Object.values(this.eq)) if (it) for (const a of it.affixes) if (a.stat === s) v += a.value; return v; }
}
