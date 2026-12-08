// Fallout-4-style dialogue: up to 4 short-labelled choices on a wheel (Up = ask, Left = sarcastic, Right = refuse, Down = agree)
export type Cond = (s: QuestState) => boolean;
export type Choice = { dir: 'up' | 'left' | 'right' | 'down'; label: string; line: string; next?: string; end?: boolean; if?: Cond; act?: (s: QuestState, api: DialogueAPI) => void; check?: number };
export type Node = { text: string | ((s: QuestState) => string); choices: Choice[] };
export type QuestState = { stage: number; kills: number; need: number; persuaded: boolean; sarcastic: number; rewarded: boolean; bossDead: boolean };
export interface DialogueAPI { giveGold(n: number): void; giveItem(kind: 'unique' | 'rare' | 'potions'): void; heal(): void; toast(t: string): void; save(): void }
export const NPC = { name: 'Ysolde', title: 'Warden of Cinderwatch' };
export function entry(s: QuestState): string {
  if (s.stage === 0) return 'intro';
  if (s.stage === 3 && !s.rewarded) return 'victory';
  if (s.stage >= 4) return 'after';
  return 'reminder';
}
export const TREE: Record<string, Node> = {
  intro: {
    text: "You walked in off the moor at night and you're still breathing. That makes you the most useful person I've met in a month. The chapel bells stopped ringing nine days ago. Since then the dead won't stay in the ground.",
    choices: [
      { dir: 'up', label: 'The bells?', line: 'What do bells have to do with the dead?', next: 'bells' },
      { dir: 'left', label: 'Sarcastic', line: "Let me guess. You need a hero, and I'm the only fool with a sword.", next: 'sarcasm', act: s => { s.sarcastic++; } },
      { dir: 'right', label: 'Not my problem', line: "I'm only passing through. Find someone else.", next: 'refuse' },
      { dir: 'down', label: "I'll help", line: 'Tell me where to start.', next: 'accept' },
    ],
  },
  bells: {
    text: "The Bell-King was buried under Hollowmere with his bells above him. As long as they rang, he slept. Someone silenced them, and now his warden walks the crypt door and the graves empty one by one.",
    choices: [
      { dir: 'up', label: 'The warden?', line: 'What kind of warden?', next: 'warden' },
      { dir: 'down', label: "I'll go", line: "Then I'll put them back in the ground.", next: 'accept' },
      { dir: 'right', label: 'Too risky', line: 'That sounds like a good way to die.', next: 'refuse' },
    ],
  },
  warden: {
    text: "Something with horns and a voice like a forge. My scouts saw it at the crypt door past the graves. They didn't come back to describe it twice.",
    choices: [
      { dir: 'down', label: 'Point the way', line: "Point me at it.", next: 'accept' },
      { dir: 'left', label: 'Sarcastic', line: 'Horns and a forge voice. So, a normal Tuesday.', next: 'sarcasm2', act: s => { s.sarcastic++; } },
    ],
  },
  sarcasm: {
    text: "Fool, hero... out here they're the same word. Still, a fool with a sword beats a camp full of the wise who don't have one.",
    choices: [
      { dir: 'up', label: 'What happened?', line: 'Fine. What happened here?', next: 'bells' },
      { dir: 'down', label: "I'll help", line: "All right. I'm in.", next: 'accept' },
      { dir: 'right', label: 'Pay first', line: "Heroes cost coin. What's it pay?", next: 'haggle' },
    ],
  },
  sarcasm2: { text: 'Ha. Keep that humor. You will need it at the graves.', choices: [{ dir: 'down', label: 'Go on', line: 'Where do I start?', next: 'accept' }] },
  refuse: {
    text: "Then take a warm meal and go. But the road east is the only road out, and it runs straight through Mournfield.",
    choices: [
      { dir: 'right', label: 'Pay me', line: "Make it worth my while and I'll reconsider.", next: 'haggle' },
      { dir: 'down', label: 'Fine', line: '...Fine. I will clear the road.', next: 'accept' },
      { dir: 'left', label: 'Leave', line: "Maybe I'll stay and watch you all die.", end: true },
    ],
  },
  haggle: {
    text: "The camp has little. But the Bell-King was buried with his treasury, and his warden guards it.",
    choices: [
      { dir: 'up', label: '[Persuade] More', line: "Your camp lives or dies on this. Add gold from the camp chest and you have a deal.", check: 60, next: 'persuade_ok',
        act: (s, api) => { s.persuaded = true; api.giveGold(150); } },
      { dir: 'down', label: 'Deal', line: "The treasury will do. Deal.", next: 'accept' },
    ],
  },
  persuade_ok: { text: "...You drive a hard bargain, sellsword. Here, a hundred and fifty, the whole chest. Don't make me regret it.", choices: [{ dir: 'down', label: 'Pleasure', line: 'Pleasure doing business.', next: 'accept' }] },
  persuade_fail: { text: "Nice try. The treasury, or nothing.", choices: [{ dir: 'down', label: 'Fine', line: 'Fine. The treasury.', next: 'accept' }] },
  accept: {
    text: "Go east through the gate into Mournfield. Thin the restless dead on your way, ten of them at least, so the camp can breathe. Then follow the road past the ruins to Hollowmere and the crypt door. Take these. You'll need them.",
    choices: [{ dir: 'down', label: 'On my way', line: "I'll be back.", end: true, act: (s, api) => { s.stage = 1; api.giveItem('potions'); api.toast('Quest started: The Silent Bells'); api.save(); } }],
  },
  reminder: {
    text: s => s.stage === 1 ? `The dead still walk. You've put down ${s.kills} of ${s.need}. Keep at it, then find the crypt door past Hollowmere.` : 'The warden still holds the crypt door past the graves. End it.',
    choices: [
      { dir: 'up', label: 'Remind me', line: 'Where was the crypt again?', next: 'directions' },
      { dir: 'left', label: 'Heal me', line: 'Patch me up before I go back out.', end: true, act: (s, api) => { api.heal(); api.toast('Ysolde tends your wounds.'); } },
      { dir: 'down', label: 'Going', line: "I'm going.", end: true },
    ],
  },
  directions: { text: 'East through the gate, follow the road past the old chapel ruins, then north-east to the graves. The crypt door is in the hill behind them. You will feel the heat.', choices: [{ dir: 'down', label: 'Got it', line: 'Got it.', end: true }] },
  victory: {
    text: "The bells... I can hear them again. Faint, but ringing. You actually did it. The warden's gone and the graves are quiet.",
    choices: [
      { dir: 'down', label: 'Reward', line: "I believe there was mention of a treasury.", end: true, act: (s, api) => { s.rewarded = true; s.stage = 4; api.giveItem('unique'); api.giveGold(s.persuaded ? 200 : 300); api.toast('Quest complete: The Silent Bells'); api.save(); } },
      { dir: 'left', label: 'Sarcastic', line: "Don't cry. It ruins the moment.", end: true, act: (s, api) => { s.sarcastic++; s.rewarded = true; s.stage = 4; api.giveItem('unique'); api.giveGold(250); api.toast('Quest complete: The Silent Bells'); api.save(); } },
    ],
  },
  after: { text: "Cinderwatch owes you its life. The road east is yours. They say there's more beneath the crypt... but that's a story for another night.", choices: [{ dir: 'down', label: 'Farewell', line: 'Until next time.', end: true }] },
};
