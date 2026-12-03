const fs = await import('node:fs/promises');
const vm = await import('node:vm');
const assert = (await import('node:assert/strict')).default;
const source = await fs.readFile('game.js', 'utf8');
function makeGame() {
  const elements = {};
  function element(id) {
    return elements[id] ||= {hidden:false, style:{}, textContent:'', classList:{add(){},remove(){}}, addEventListener(){}, setAttribute(){}, focus(){}};
  }
  const ctx = new Proxy({}, {get:(target,key)=>target[key]||(()=>{}), set:(target,key,value)=>(target[key]=value,true)});
  element('game').getContext = () => ctx;
  const document = {hidden:false, getElementById:element, querySelector:()=>element('progress'), querySelectorAll:()=>[], addEventListener(){}};
  const sandbox = {document, window:{addEventListener(){}, matchMedia:()=>({matches:false})}, requestAnimationFrame(){}, Math};
  const marker = 'reset();requestAnimationFrame(loop);';
  assert(source.includes(marker), 'game test hook must match startup');
  vm.runInNewContext(source.replace(marker, 'reset();globalThis.test={start,update,respawn,returnToStart,getPlayer:()=>player,getPlatforms:()=>platforms,getTreats:()=>treats,getScore:()=>score,getState:()=>state,getTurbo:()=>turbo,getAmbientClock:()=>ambientClock,setScore:value=>score=value,setCamera:value=>camera=value,setKeys:value=>keys=value};'), sandbox);
  sandbox.test.start();
  return sandbox.test;
}
const cases = [];
function test(name, fn) { try { fn(); cases.push({name,pass:true}); } catch (e) { cases.push({name,pass:false,error:e.message}); } }
test('Landing on spikes after crossing their tip resets to start', () => {
  const g=makeGame(), p=g.getPlayer(), spike=g.getPlatforms()[30];
  g.setScore(12); p.checkpoint=20; p.x=spike.x+spike.w-25; p.y=spike.y+5; p.vy=-6;
  g.update(); assert.equal(p.checkpoint,0); assert.equal(g.getScore(),7);
});
test('Safe side of a spiked platform remains landable',()=>{
  const g=makeGame(), p=g.getPlayer(), spike=g.getPlatforms()[30];
  g.setScore(12);p.x=spike.x+2;p.y=spike.y+1;p.vy=-2;g.setCamera(spike.y-245);g.update();
  assert.equal(p.y,spike.y);assert(p.vy>0);assert.equal(g.getScore(),12);
});
test('Breaking platform bounces and is restored after falling',()=>{
  const g=makeGame(), p=g.getPlayer(), platform=g.getPlatforms()[22];
  p.x=platform.x+4;p.y=platform.y+1;p.vy=-2;g.update();
  assert.equal(platform.broken,true);assert(p.vy>0);g.respawn();assert.equal(platform.broken,false);
});
test('Spikes reset cookies and subtract no more than score',()=>{
  const g=makeGame(), treats=g.getTreats();treats[0].got=true;g.setScore(2);g.returnToStart();
  assert.equal(g.getScore(),0);assert.equal(treats[0].got,false);
});
test('Falling deducts five cookies and returns to a safe checkpoint',()=>{
  const g=makeGame(),p=g.getPlayer(),platform=g.getPlatforms()[10];
  g.setScore(12);p.checkpoint=10;p.y=0;g.setCamera(platform.y);g.update();
  assert.equal(g.getScore(),7);assert.equal(p.y,platform.y+1);assert(p.vy>0);
});
test('Jetpack moves upwards faster than a normal jump',()=>{
  const g=makeGame(), p=g.getPlayer();p.jet=60;p.y=1000;p.vy=0;g.setCamera(900);g.update();assert.equal(p.vy,7.5);assert.equal(p.jet,59);
});
test('Jetpack cannot carry finish beyond the visible screen',()=>{
  const g=makeGame(), p=g.getPlayer(), top=g.getPlatforms().at(-1);
  p.x=top.x+4;p.y=top.y-20;p.jet=135;g.setCamera(top.y-245);
  for(let i=0;i<100;i++)g.update();
  assert(p.y<=top.y+150,'jetpack carried elf too far above the finish');
});
test('Landing on finish enters celebration',()=>{
  const g=makeGame(), p=g.getPlayer(), top=g.getPlatforms().at(-1);p.x=top.x+4;p.y=top.y+1;p.vy=-2;g.setCamera(top.y-245);g.update();assert.equal(g.getState(),'celebrating');
});
test('Flame gradually speeds up the surroundings and slows when score drops',()=>{
  const g=makeGame();g.setScore(15);for(let i=0;i<20;i++)g.update();
  const fast=g.getTurbo(),clock=g.getAmbientClock();assert(fast>0);assert(clock>20);
  g.setScore(14);for(let i=0;i<20;i++)g.update();assert(g.getTurbo()<fast);
});
test('Blue flame accelerates the surroundings beyond red flame',()=>{
  const g=makeGame();g.setScore(15);for(let i=0;i<60;i++)g.update();
  const red=g.getTurbo();g.setScore(25);for(let i=0;i<60;i++)g.update();
  assert(g.getTurbo()>red*1.8);
});
const failed=cases.filter(x=>!x.pass);
for (const c of cases) console.log(`${c.pass?'PASS':'FAIL'} ${c.name}${c.error?': '+c.error:''}`);
assert.equal(failed.length,0,`${failed.length} test(s) failed`);
