import { QCOLOR, itemLines, type Item, type Slot, Inventory } from './items';
const ICON = {
  sword: '<svg viewBox="0 0 64 64"><path d="M50 6 58 6 58 14 28 44 20 36Z" fill="#d8dde6" stroke="#3a3f48" stroke-width="2"/><path d="M14 38 26 50 22 54 18 50 10 58 6 54 14 46 10 42Z" fill="#c9a45c" stroke="#4a3416" stroke-width="2"/></svg>',
  bolt: '<svg viewBox="0 0 64 64"><defs><radialGradient id="fb" cx="40%" cy="35%"><stop offset="0" stop-color="#fff6c0"/><stop offset=".4" stop-color="#ffae3a"/><stop offset="1" stop-color="#c2280a"/></radialGradient></defs><path d="M32 4C40 18 52 22 50 38 48 52 40 60 32 60 22 60 14 52 14 40 14 30 20 26 22 18 26 26 28 28 30 30 30 20 28 12 32 4Z" fill="url(#fb)"/></svg>',
  slam: '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="46" rx="26" ry="9" fill="none" stroke="#ffb35a" stroke-width="3"/><ellipse cx="32" cy="46" rx="15" ry="5" fill="none" stroke="#ffe0a0" stroke-width="2"/><path d="M28 8h8v26l6-4-10 14-10-14 6 4Z" fill="#d8dde6" stroke="#3a3f48" stroke-width="2"/></svg>',
  potion: '<svg viewBox="0 0 64 64"><path d="M26 6h12v6h-2v8c8 3 14 10 14 20 0 11-8 18-18 18S14 51 14 40c0-10 6-17 14-20v-8h-2Z" fill="#2a0806" stroke="#c9a45c" stroke-width="2"/><path d="M18 40c0-4 6-6 14-4s14 0 14 4c0 9-6 14-14 14s-14-5-14-14Z" fill="#d1201a"/><circle cx="26" cy="36" r="3" fill="#ff9a8a" opacity=".8"/></svg>',
  bag: '<svg viewBox="0 0 24 24"><path d="M8 7V5a4 4 0 0 1 8 0v2h3l1 14H4L5 7Zm2 0h4V5a2 2 0 0 0-4 0Z" fill="#f0d79a"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z" fill="#f0d79a"/></svg>',
};
const h = (html: string) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild as HTMLElement; };
export class UI {
  root = document.getElementById('ui')!; el: Record<string, HTMLElement> = {};
  icons: Record<string, string> = {};
  constructor() {
    const r = this.root;
    r.innerHTML = `
      <div class="top"><div class="quest" id="quest"><b>The Silent Bells</b><span>Speak with Ysolde by the fire.</span></div>
        <div><div class="tbtns"><div class="ibtn pe" id="bInv">${ICON.bag}</div><div class="ibtn pe" id="bMenu">${ICON.menu}</div></div><div class="lvl" id="lvl">Level 1</div></div></div>
      <div class="boss" id="boss"><b id="bossName"></b><div><i id="bossFill"></i></div></div>
      <div class="banner" id="banner"><h1></h1><p></p></div>
      <div class="toast" id="toast"></div>
      <div id="labels"></div><div id="dmgs"></div>
      <div id="joy"><i></i></div>
      <div class="orb hp"><div class="glass"><div class="fill" id="hpFill"></div></div><div class="shine"></div><div class="ring"></div><div class="val" id="hpVal"></div></div>
      <div class="orb mp"><div class="glass"><div class="fill" id="mpFill"></div></div><div class="shine"></div><div class="ring"></div><div class="val" id="mpVal"></div></div>
      <div class="xp"><i id="xpFill"></i></div>
      <div class="skills" id="skills" style="display:block;width:150px;height:150px">
        <div class="sbtn big pe" id="sAtk" style="position:absolute;right:0;bottom:0">${ICON.sword}<span class="key">A</span></div>
        <div class="sbtn pe" id="sBolt" style="position:absolute;right:86px;bottom:2px">${ICON.bolt}<span class="key">1</span><div class="cd"></div></div>
        <div class="sbtn pe" id="sSlam" style="position:absolute;right:66px;bottom:72px">${ICON.slam}<span class="key">2</span><div class="cd"></div></div>
        <div class="sbtn pe" id="sPot" style="position:absolute;right:4px;bottom:88px">${ICON.potion}<span class="key">Q</span><span class="cnt" id="potCnt">3</span></div>
      </div>
      <div class="panel pe" id="dlg"><div class="who"></div><div class="txt"></div><div class="wheel"></div></div>
      <div class="panel pe" id="inv"><button class="close" data-close="inv">✕</button><h2>Inventory</h2><div class="stats" id="stats"></div><div class="eqgrid" id="eq"></div><div class="bag" id="bag"></div><div class="tip" id="tip"></div></div>
      <div class="panel pe" id="menu"><button class="close" data-close="menu">✕</button><h2>Ashen Crypt</h2>
        <button class="btn" id="mSave">Save game</button><button class="btn" id="mLoad">Load game</button><button class="btn" id="mTown">Return to camp</button>
        <button class="btn" id="mQual">Quality: </button><button class="btn" id="mFull">Fullscreen</button><button class="btn" id="mNew">New game</button>
        <p>Move: drag the left side, or tap the ground. Tap enemies to attack. Desktop: click / WASD, 1 2 skills, Q potion, I bag.<br>Tip: Share ▸ Add to Home Screen to play fullscreen on iPhone.</p></div>`;
    for (const id of ['quest', 'lvl', 'boss', 'bossName', 'bossFill', 'banner', 'toast', 'labels', 'dmgs', 'joy', 'hpFill', 'mpFill', 'hpVal', 'mpVal', 'xpFill', 'dlg', 'inv', 'menu', 'eq', 'bag', 'tip', 'stats', 'potCnt', 'sBolt', 'sSlam', 'sAtk', 'sPot', 'bInv', 'bMenu', 'mSave', 'mLoad', 'mTown', 'mQual', 'mFull', 'mNew'])
      this.el[id] = r.querySelector('#' + id) as HTMLElement;
    r.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => this.show((b as HTMLElement).dataset.close!, false)));
  }
  show(id: string, on: boolean) { this.el[id].classList.toggle('on', on); }
  isOpen(id: string) { return this.el[id].classList.contains('on'); }
  orbs(hp: number, mhp: number, mp: number, mmp: number) {
    this.el.hpFill.style.height = Math.max(0, hp / mhp * 100) + '%'; this.el.mpFill.style.height = Math.max(0, mp / mmp * 100) + '%';
    this.el.hpVal.textContent = `${Math.ceil(hp)}`; this.el.mpVal.textContent = `${Math.floor(mp)}`;
  }
  cd(id: string, p: number) { (this.el[id].querySelector('.cd') as HTMLElement).style.setProperty('--p', (p * 100) + '%'); }
  private bannerT = 0;
  banner(t: string, s = '') { const b = this.el.banner; b.querySelector('h1')!.textContent = t; b.querySelector('p')!.textContent = s; b.classList.add('on'); clearTimeout(this.bannerT); this.bannerT = window.setTimeout(() => b.classList.remove('on'), 3200); }
  toast(t: string) { const d = document.createElement('div'); d.textContent = t; this.el.toast.appendChild(d); setTimeout(() => d.remove(), 3600); while (this.el.toast.children.length > 3) this.el.toast.firstChild!.remove(); }
  quest(title: string, line: string) { this.el.quest.innerHTML = `<b>${title}</b><span>${line}</span>`; }
  // floating damage numbers
  private pool: { e: HTMLElement; x: number; y: number; z: number; t: number }[] = [];
  number(text: string, cls: string, x: number, y: number, z: number) {
    let p = this.pool.find(q => q.t <= 0);
    if (!p) { if (this.pool.length > 40) return; p = { e: h('<div class="dmg"></div>'), x: 0, y: 0, z: 0, t: 0 }; this.el.dmgs.appendChild(p.e); this.pool.push(p); }
    p.e.className = 'dmg ' + cls; p.e.textContent = text; p.x = x + (Math.random() - 0.5) * 0.5; p.y = y; p.z = z; p.t = 1; p.e.style.display = 'block';
  }
  updateNumbers(dt: number, project: (x: number, y: number, z: number) => [number, number, boolean]) {
    for (const p of this.pool) {
      if (p.t <= 0) continue; p.t -= dt * 0.9; p.y += dt * 1.6;
      const [sx, sy, vis] = project(p.x, p.y, p.z);
      if (p.t <= 0 || !vis) { p.e.style.display = 'none'; continue; }
      p.e.style.left = sx + 'px'; p.e.style.top = sy + 'px'; p.e.style.opacity = String(Math.min(1, p.t * 2.5));
    }
  }
  // dialogue
  dialogue(who: string, title: string, text: string, choices: { dir: string; label: string; line: string; check?: number }[], pick: (i: number) => void) {
    const d = this.el.dlg; d.querySelector('.who')!.innerHTML = `${who}<small>${title}</small>`; d.querySelector('.txt')!.textContent = text;
    const w = d.querySelector('.wheel')!; w.innerHTML = '<div class="hub"></div>';
    const keys: Record<string, string> = { up: 'W', left: 'A', right: 'D', down: 'S' };
    choices.forEach((c, i) => { const b = document.createElement('button'); b.className = c.dir; b.innerHTML = `<span class="k">${keys[c.dir]}</span>${c.label}${c.check ? ` <span style="color:#c9a45c">${c.check}%</span>` : ''}`; b.title = c.line; b.onclick = (e) => { e.stopPropagation(); pick(i); }; w.appendChild(b); });
    this.show('dlg', true);
  }
  // inventory
  sel: { where: 'bag' | 'eq'; i: number | Slot } | null = null;
  renderInv(inv: Inventory, stats: string, actions: { equip(i: number): void; unequip(s: Slot): void; drop(i: number): void; rerender(): void }) {
    this.el.stats.innerHTML = stats;
    const slots: Slot[] = ['weapon', 'shield', 'helm', 'armor', 'ring', 'amulet'];
    const cell = (it: Item | null | undefined, label = '') => `<div class="cell ${it ? 'q-' + it.quality : ''}">${it ? `<img src="${this.icons[it.base] || ''}">` : ''}${label ? `<span class="sl">${label}</span>` : ''}</div>`;
    this.el.eq.innerHTML = slots.map(s => cell(inv.eq[s], inv.eq[s] ? '' : s)).join('');
    this.el.bag.innerHTML = inv.bag.map(it => cell(it)).join('');
    const tip = (it: Item | null | undefined, btns: string) => {
      if (!it) { this.el.tip.innerHTML = '<span class="base">Tap an item to inspect it.</span>'; return; }
      const cmp = inv.eq[it.slot]; const lines = itemLines(it);
      this.el.tip.innerHTML = `<div class="nm" style="color:${QCOLOR[it.quality]}">${it.name}</div>${it.quality !== 'normal' && it.quality !== 'unique' ? '' : ''}<div class="base">${it.quality === 'normal' ? '' : it.base === 'plate' ? 'Ashen Plate' : ''} ${it.slot} · item level ${it.ilvl}</div>` +
        lines.map((l, k) => `<div class="${(it.dmg && k === 0) || (it.def && k === 0) ? 'base' : 'ln'}">${l}</div>`).join('') + (it.flavor ? `<div class="fl">“${it.flavor}”</div>` : '') +
        (cmp && cmp !== it ? `<div class="base" style="margin-top:4px">Equipped: <span style="color:${QCOLOR[cmp.quality]}">${cmp.name}</span></div>` : '') + `<div class="row">${btns}</div>`;
    };
    tip(null, '');
    this.el.bag.querySelectorAll('.cell').forEach((c, i) => c.addEventListener('click', () => {
      this.el.bag.querySelectorAll('.cell').forEach(x => x.classList.remove('sel')); this.el.eq.querySelectorAll('.cell').forEach(x => x.classList.remove('sel')); c.classList.add('sel');
      const it = inv.bag[i]; tip(it, it ? `<button class="btn" id="tEq">Equip</button><button class="btn" id="tDrop">Drop</button>` : '');
      this.el.tip.querySelector('#tEq')?.addEventListener('click', () => { actions.equip(i); actions.rerender(); });
      this.el.tip.querySelector('#tDrop')?.addEventListener('click', () => { actions.drop(i); actions.rerender(); });
    }));
    this.el.eq.querySelectorAll('.cell').forEach((c, i) => c.addEventListener('click', () => {
      this.el.bag.querySelectorAll('.cell').forEach(x => x.classList.remove('sel')); this.el.eq.querySelectorAll('.cell').forEach(x => x.classList.remove('sel')); c.classList.add('sel');
      const s = slots[i]; const it = inv.eq[s]; tip(it, it ? `<button class="btn" id="tUn">Unequip</button>` : '');
      this.el.tip.querySelector('#tUn')?.addEventListener('click', () => { actions.unequip(s); actions.rerender(); });
    }));
  }
}
