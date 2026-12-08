const tp = (ev, x, z, yaw = 0) => ev(`G.heroPos.set(${x},0,${z}); G.placeHero(); G.setYaw(${yaw});`);
export default {
  town: async ({ ev, wait, shot }) => { await wait(3000); await shot('town'); },
  survey: async ({ ev, wait, shot }) => {
    await ev('G.zoom(1.0)'); await wait(2500); await shot('town-wide');
    await tp(ev, -40, 40); await wait(2500); await shot('field');
    await tp(ev, 14, 8); await wait(2500); await shot('ruins');
    await tp(ev, 66, -62); await wait(2500); await shot('graves');
    await tp(ev, 104, -112); await wait(2500); await shot('crypt');
  },
  crypt: async ({ ev, wait, shot }) => {
    await tp(ev, 104, -110); await ev('G.zoom(1.25)'); await wait(2500); await shot('crypt-close');
    console.log(await ev(`(()=>{const out=[];G.scene.traverse(o=>{if(o.isMesh&&/door/i.test(o.name)){const b=new G.THREE_Box().setFromObject(o);out.push(o.name+' '+b.min.toArray().map(v=>v.toFixed(1))+' / '+b.max.toArray().map(v=>v.toFixed(1)))}});return out.slice(0,5).join(' | ')})()`));
  },
  dbg: async ({ ev, wait, shot }) => {
    await tp(ev, -108.5, 92.5); await wait(2000);
    console.log(await ev("G.enemies.map(e=>e.kind+'@'+e.pos.x.toFixed(0)+','+e.pos.z.toFixed(0)+':'+e.state+':'+e.hp.toFixed(0)).join(' ')"));
    await tp(ev, -46, 49, 0.6); await wait(2200);
    console.log(await ev("G.heroPos.toArray().map(v=>v.toFixed(1))+' || '+G.enemies.map(e=>{const v=e.a.root.position.clone().project(G.camera);return e.kind+'@'+e.pos.x.toFixed(0)+','+e.pos.z.toFixed(0)+':'+e.state+':'+e.hp.toFixed(0)+':'+e.a.root.visible+':'+e.a.root.parent?.type+' scr '+v.x.toFixed(2)+','+v.y.toFixed(2)}).join(' | ')"));
    await shot('dbg');
    console.log(await ev("(()=>{const o={};for(const e of G.enemies){const b=new G.THREE_Box().setFromObject(e.a.root);o[e.kind]=(b.max.y-b.min.y).toFixed(2)};for(const k of ['ashspawn','warden','brute','husk']){G.spawnPack({kind:k,x:-40,z:40,n:1,spawned:false,id:99})};for(const e of G.enemies){const b=new G.THREE_Box().setFromObject(e.a.root);o[e.kind]=(b.max.y-b.min.y).toFixed(2)};const hb=new G.THREE_Box().setFromObject(G.hero.root);o.hero=(hb.max.y-hb.min.y).toFixed(2);return JSON.stringify(o)})()"));
  },
  close: async ({ ev, wait, shot }) => {
    await ev("for(const k of ['thrall','brute','husk','ashspawn']){G.spawnPack({kind:k,x:-100,z:80,n:1,spawned:false,id:99})}; G.enemies.forEach((e,i)=>{ if(e.pos.z>70&&e.pos.z<90&&e.pos.x>-110&&e.pos.x<-90){ e.pos.set(-104+i%4*1.6-2.4,0,82); e.aggro=0; } })");
    await tp(ev, -104.5, 84); await ev('G.zoom(0.42)'); await wait(1500); await shot('close');
  },
  skel: async ({ ev, wait }) => {
    console.log(await ev(`(()=>{const e=G.enemies.find(e=>e.kind==='thrall'); const a=e.a; const hn=Object.keys(a.bones).filter(n=>/head/i.test(n)); const head=a.bones[hn[0]]; const out=[hn.join('/')]; const v=new G.heroPos.constructor();
      for (const [k,c] of Object.entries(a.clips)) { a.mixer.stopAllAction(); const act=a.mixer.clipAction(c); act.reset().play(); const hs=[]; for(let t=0;t<c.duration;t+=c.duration/5){act.time=t;a.mixer.update(0);a.root.updateMatrixWorld(true);head.getWorldPosition(v);hs.push((v.y-a.root.position.y).toFixed(2));} out.push(k+'('+c.duration.toFixed(1)+'):'+hs.join(',')); }
      return out.join(' | ');})()`));
  },
  dlgp: async ({ ev, wait, shot }) => { await tp(ev, -108.5, 92.5); await wait(1500); await ev('G.openDialogue()'); await wait(1200); await shot('dialogue'); },
  showcase: async ({ ev, wait, shot }) => {
    const god = () => ev('G.P.hp = G.P.mhp; G.P.mp = G.P.mmp;');
    await ev('G.zoom(0.7)');
    // town
    await tp(ev, -108.5, 92.5); await wait(3000); await shot('town');
    // dialogue
    await ev('G.openDialogue()'); await wait(1500); await shot('dialogue');
    await ev("document.querySelectorAll('#dialogue button, .dlg button, .wheel button').forEach(()=>{}); G.ui.show('dlg', false)");
    // field with enemies
    await tp(ev, -57, 57, 0.6); await wait(2200); await shot('field');
    // combat
    await tp(ev, -46, 49, 0.6); await god(); await wait(2200);
    for (let i = 0; i < 3; i++) { await god(); await ev('G.doAttack()'); await wait(450); }
    await god(); await ev('G.doBolt()'); await wait(250); await ev('G.doBolt()'); await wait(200);
    await god(); await ev('G.doSlam()'); await wait(160); await shot('combat');
    for (let i = 0; i < 4; i++) { await god(); await ev('G.doSlam()'); await wait(700); await god(); await ev('G.doAttack()'); await wait(500); }
    await ev(`(()=>{const h=G.heroPos; for (const [q,dx,dz] of [['rare',1.6,0.8],['magic',-1.4,1.2],['unique',0.4,-1.8],['normal',-1.8,-0.9]]) G.dropItem(new G.heroPos.constructor(h.x+dx,h.y,h.z+dz), G.makeItem(8,0,q));})()`);
    await god(); await wait(1200); await shot('loot');
    // inventory
    await ev(`(()=>{for (const q of ['rare','magic','magic','unique','rare','normal','magic']) G.inv.add(G.makeItem(9,0,q)); G.inv.gold += 412; for (let i=0;i<3;i++) G.inv.equip(i);})()`);
    await ev('G.toggleInv()'); await wait(900); await shot('inventory');
    await ev('G.toggleInv()');
  },
};
