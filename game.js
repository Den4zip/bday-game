(() => {
  'use strict';
  const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const $ = id => document.getElementById(id);
  const W = 360, H = 640, G = .24, JUMP = 8.6, STEP = 96, COUNT = 65;
  const colors = { sky:'#101d3c', snow:'#dcecf2', tree:'#164c45', tree2:'#1d6354', trunk:'#80574b', red:'#e95b57', cream:'#fff5d6', gold:'#ffcf63', dark:'#263047', cake:'#e99a83', pink:'#f8c5b6', brown:'#805748' };
  let state = 'intro', platforms, treats, player, camera, score, keys, last, tick=0, finishAt=0, particles=[], scorePopups=[];
  let soundEnabled=true;
  const soundCache={};
  function playSound(name){
    if(!soundEnabled || typeof Audio==='undefined')return;
    try{
      const sound=soundCache[name] ||= new Audio(`sounds/${name}.ogg`);
      sound.volume=(name==='jump'||name==='coin')?.06:.12;sound.currentTime=0;
      const playback=sound.play();
      if(playback && typeof playback.catch==='function')playback.catch(()=>{});
    }catch{ /* Sound is optional; gameplay must continue if playback is unavailable. */ }
  }
  let turbo=0, ambientClock=0;
  const snow = Array.from({length:42}, (_,i) => ({x:(i*83+19)%W, y:(i*131+13)%H, s:i%4===0?3:2, speed:.25+(i%3)*.14}));
  function reset() {
    platforms = [];
    const brittleLevels = new Set([22, 27, 33, 39, 43, 47, 51, 55, 59, 62]);
    const spikeLevels = new Set([30, 36, 41, 46, 50, 54, 58, 61, 63]);
    for (let i=0;i<COUNT;i++) {
      const x = i===0 ? 115 : Math.round(180 + 92*Math.sin(i*.72) + 35*Math.sin(i*.29));
      platforms.push({x:Math.max(14,Math.min(260,x-40)), y:35+i*STEP, w:i<10?100:i<30?88:i<48?80:72, moving:i>=12 && i<COUNT-1 && !brittleLevels.has(i) && !spikeLevels.has(i) && i%4===0, phase:i*.9, speed:i<30?.022:i<48?.028:.034, spring:i===18||i===38, brittle:brittleLevels.has(i), broken:false, breakTick:0, spike:spikeLevels.has(i)});
    }
    treats = platforms.filter((_,i)=>i>0&&i%2===0).map((p,i)=>({x:p.x+p.w/2+(i%2?18:0), y:p.y+36+(i%3===0?22:0), got:false}));
    player={x:148,y:35,w:22,h:30,vy:JUMP,checkpoint:0,jet:0,jetTaken:false,facing:1};
    camera=0; score=0; keys={left:false,right:false}; tick=0; particles=[]; scorePopups=[];turbo=0;ambientClock=0;
    $('score').textContent='0'; updateProgress();
  }
  function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),w,h)}
  function text(t,x,y,size,color,align='center'){ctx.fillStyle=color;ctx.font=`bold ${size}px monospace`;ctx.textAlign=align;ctx.fillText(t,x,y)}
  function sy(y){return H-85-(y-camera)}
  function drawBackground() {
    rect(0,0,W,H,colors.sky);
    // Layered fir silhouette continues throughout the climb.
    rect(164,0,32,H,colors.trunk);
    for(let i=0;i<8;i++){
      const y=((i*106 + camera*.15)%850)-105;
      const width=210+i%3*34;
      ctx.fillStyle=i%2?colors.tree:colors.tree2;
      ctx.beginPath();ctx.moveTo(180,y-115);ctx.lineTo(180-width/2,y+80);ctx.lineTo(180+width/2,y+80);ctx.closePath();ctx.fill();
      rect(180-width/2,y+77,width,5,colors.tree);
    }
    // Garlands and ornaments repeat with the branches as the camera rises.
    for(let i=0;i<8;i++){
      const branchY=((i*106+camera*.15)%850)-105;
      const width=210+i%3*34, left=180-width*.34;
      for(let j=0;j<12;j++){
        const x=left+j*(width*.68/12);
        const drape=Math.round((1-Math.abs(j-5.5)/5.5)*12);
        rect(x,branchY+45+drape,Math.ceil(width*.68/12)+1,3,colors.gold);
      }
      for(let j=0;j<4;j++){
        const x=left+12+j*(width*.68-24)/3, y=branchY+20+(j%2)*18;
        rect(x,y,7,7,(i+j)%2?colors.red:colors.cream);
        rect(x+2,y-3,3,3,colors.gold);
      }
    }
    for(const s of snow){const y=((s.y+ambientClock*s.speed+camera)%H+H)%H;rect(s.x,y,s.s,s.s+Math.round(turbo*10),colors.snow)}
    if(turbo>0){
      ctx.save();ctx.globalAlpha=Math.min(.7,turbo*.42);
      for(let i=0;i<12;i++){
        const x=12+(i*79)%W, y=((i*167+ambientClock*(2+i%3)+camera)%H+H)%H;
        rect(x,y,2,Math.round(8+turbo*(15+i%3*8)),colors.snow);
      }
      ctx.restore();
    }
  }
  function drawPlatform(p) {
    const y=sy(p.y), x=p.drawX ?? p.x;
    if(y < -60 || y > H+60)return;
    if(p.broken){
      const age=tick-p.breakTick;
      if(age<28){
        const step=Math.floor(age/4);
        for(let i=0;i<6;i++){
          const dx=Math.round((i-2.5)*step*2), dy=Math.floor(step*step*.65);
          rect(x+Math.floor(i*p.w/6)+dx,y+dy,Math.ceil(p.w/6)-2,5,i%2?colors.red:colors.cream);
        }
      }
      return;
    }
    rect(x,y,p.w,10,colors.cream);rect(x,y+8,p.w,4,colors.red);
    for(let a=0;a<p.w;a+=22){rect(x+a,y,9,4,colors.red);rect(x+a+4,y+4,9,4,colors.red)}
    if(p.brittle){const c=x+Math.floor(p.w/2);rect(c-2,y,4,3,colors.brown);rect(c,y+3,4,3,colors.brown);rect(c-2,y+6,4,4,colors.brown)}
    if(p.spring){rect(x+p.w/2-9,y-4,18,4,colors.gold);for(let n=0;n<3;n++)rect(x+p.w/2-6+(n%2)*4,y-8-n*3,11,2,colors.dark)}
    if(p.spike){
      const sx=x+p.w-30;
      rect(sx,y-3,27,3,colors.cream);
      ctx.fillStyle=colors.cream;ctx.beginPath();ctx.moveTo(sx,y-3);ctx.lineTo(sx+7,y-23);ctx.lineTo(sx+14,y-3);ctx.lineTo(sx+20,y-23);ctx.lineTo(sx+27,y-3);ctx.fill();
      ctx.fillStyle=colors.red;ctx.beginPath();ctx.moveTo(sx+3,y-4);ctx.lineTo(sx+7,y-18);ctx.lineTo(sx+11,y-4);ctx.moveTo(sx+16,y-4);ctx.lineTo(sx+20,y-18);ctx.lineTo(sx+24,y-4);ctx.fill();
    }
  }
  function elf(x,y, jet=false){
    x=Math.round(x);y=Math.round(y); // y is the character's feet
    if(jet){rect(x-5,y-24,6,13,colors.brown);rect(x-5,y-11,6,(Math.floor(tick/5)%2?8:5),colors.gold)}
    rect(x+4,y-9,6,9,colors.dark);rect(x+14,y-9,6,9,colors.dark);
    rect(x+3,y-20,18,12,colors.tree2);rect(x+1,y-18,4,8,colors.cream);rect(x+20,y-18,4,8,colors.cream);
    rect(x+5,y-28,15,10,colors.cream);rect(x+16,y-25,2,2,colors.dark);rect(x+3,y-30,18,4,colors.red);rect(x+5,y-34,12,4,colors.red);rect(x+9+(Math.floor(tick/16)%2)*2,y-38,8,4,colors.red);rect(x+15+(Math.floor(tick/16)%2)*2,y-39,4,4,colors.cream);
  }
  function cookie(x,y){
    // Large pixel silhouette and contrasting chocolate chips remain legible on a phone.
    rect(x-7,y-10,14,20,colors.brown);rect(x-10,y-7,20,14,colors.brown);
    rect(x-6,y-8,12,16,'#e4ad6f');rect(x-8,y-6,16,12,'#e4ad6f');
    rect(x-5,y-5,3,3,colors.dark);rect(x+2,y-6,3,3,colors.brown);rect(x-1,y,3,3,colors.dark);rect(x+4,y+3,3,3,colors.dark);rect(x-6,y+3,3,3,colors.brown);
  }
  function finishLine(p){
    const x=p.drawX ?? p.x, y=sy(p.y);
    rect(x,y-38,3,38,colors.cream);rect(x+p.w-3,y-38,3,38,colors.cream);
    for(let row=0;row<2;row++)for(let col=0;col<Math.ceil(p.w/8);col++){
      const width=Math.min(8,p.w-col*8);
      rect(x+col*8,y-38+row*8,width,8,(row+col)%2?colors.dark:colors.cream);
    }
  }
  function drawFlames(x,y,size){
    if(score<15)return;
    const palette=score>=25?['#3279e9','#79b8ff','#d6f1ff']:['#d33f38','#ff8350','#ffda7a'];
    // Stepped, nested flame silhouettes; the elf remains visible in front.
    const shape=[
      '.........1.........',
      '........11.........',
      '........111....1...',
      '...1...1111...11...',
      '...11..11111..111..',
      '..111.111111.1111..',
      '..111111111111111..',
      '.11111111211111111.',
      '.11111112221111111.',
      '.11111122222111111.',
      '1111112222222111111',
      '1111122223222211111',
      '1111222233322221111',
      '1111222333332221111',
      '.11122233333222111.',
      '.11122233333222111.',
      '..111222333222111..',
      '...1112222222111...',
      '....11111111111....'
    ];
    const tongues=[
      ['.........1.........','........11.........','........111....1...','...1...1111...11...','...11..11111..111..','..111.111111.1111..','..111111111111111..'],
      ['......1............','......11......1....','......111.....11...','..1...1111...111...','..11..11111..1111..','..111.111111.1111..','..111111111111111..'],
      ['............1......','............11.....','....1......111.....','....11....1111..1..','...111...11111..11.','..1111..111111.111.','..111111111111111..']
    ];
    const frame=Math.floor(ambientClock/7)%tongues.length;
    for(let i=0;i<tongues[frame].length;i++)shape[i]=tongues[frame][i];
    const pixel=2.4*size, left=x+player.w*size/2-shape[0].length*pixel/2, top=y-shape.length*pixel+3*size;
    const mirror=frame===2;
    shape.forEach((row,ry)=>{
      for(let rx=0;rx<row.length;rx++){
        const colour=Number(row[mirror?row.length-1-rx:rx]);
        if(colour)rect(left+rx*pixel,top+ry*pixel,Math.ceil(pixel),Math.ceil(pixel),palette[colour-1]);
      }
    });
  }
  function drawGame(){
    drawBackground();
    for(const p of platforms)drawPlatform(p);
    for(const t of treats)if(!t.got){const y=sy(t.y);if(y>-20&&y<H+20)cookie(t.x,y)}
    const jp=platforms[52], jy=sy(jp.y+35); if(!player.jetTaken && jy>-30&&jy<H+30){rect(jp.x+20,jy-12,16,19,colors.red);rect(jp.x+23,jy-9,10,9,colors.cream);rect(jp.x+25,jy+7,6,5,colors.gold)}
    finishLine(platforms[COUNT-1]);
    const size=1+score*.02;
    drawFlames(player.x-(size-1)*player.w/2,sy(player.y),size);
    ctx.save();ctx.translate(Math.round(player.x+player.w/2),Math.round(sy(player.y)));ctx.scale(size*player.facing,size);
    elf(-player.w/2,0,player.jet>0);ctx.restore();
    for(const popup of scorePopups){
      const age=tick-popup.start;
      ctx.save();ctx.globalAlpha=Math.max(0,1-age/45);
      text('+1',popup.x,sy(popup.y)-Math.floor(age/3),16,colors.gold);
      ctx.restore();
    }
  }
  function cake(){
    drawBackground();rect(0,0,W,H,'#101d3c55');
    const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cakeFrame=reducedMotion?0:Math.floor(tick/10)%4;
    const cakeLift=[0,2,4,2][cakeFrame];
    ctx.save();ctx.translate(0,-cakeLift);
    // Pixel cake, candles and flames fit inside the fixed logical canvas.
    rect(52,498,256,12,colors.cream);rect(70,419,220,79,colors.cake);rect(70,419,220,12,colors.cream);rect(70,456,220,8,colors.pink);
    for(let i=0;i<8;i++)rect(76+i*27,430,12,(i%2?14:9),colors.cream);
    rect(91,355,178,64,colors.cake);rect(91,355,178,12,colors.cream);rect(91,385,178,7,colors.pink);
    for(let i=0;i<6;i++)rect(100+i*28,365,12,(i%2?13:8),colors.cream);
    // Block numerals 1 and 8.
    rect(139,294,12,53,colors.cream);rect(132,303,7,8,colors.cream);rect(133,340,25,7,colors.cream);
    rect(197,294,24,7,colors.cream);rect(197,316,24,7,colors.cream);rect(197,340,24,7,colors.cream);rect(197,294,7,53,colors.cream);rect(214,294,7,53,colors.cream);
    const flick=reducedMotion?0:Math.floor(tick/12)%2;rect(142,281-flick*2,6,9,colors.gold);rect(206,281-(1-flick)*2,6,9,colors.gold);rect(144,278-flick*2,2,4,colors.cream);rect(208,278-(1-flick)*2,2,4,colors.cream);
    const sparkle=reducedMotion?0:Math.floor(tick/10)%4;
    for(let i=0;i<5;i++){
      const x=90+i*44, y=445+(i%2)*28;
      rect(x,y,4,4,(i+sparkle)%3===0?colors.gold:colors.cream);
    }
    ctx.restore();
  }
  function updateProgress(){const pct=Math.min(100,Math.max(0,Math.round(player.y/(35+(COUNT-1)*STEP)*100)));$('progress-fill').style.width=pct+'%';document.querySelector('.progress').setAttribute('aria-valuenow',pct)}
  function deductCookies(){score=Math.max(0,score-5);$('score').textContent=score;scorePopups=[];}
  function respawn(){playSound('restart');deductCookies();for(let i=player.checkpoint+1;i<platforms.length;i++)platforms[i].broken=false;const p=platforms[player.checkpoint];player.x=(p.drawX??p.x)+p.w/2-player.w/2;player.y=p.y+1;player.vy=JUMP;player.jet=0;camera=Math.max(0,player.y-230);$('announcer').textContent='Падение! Минус до пяти печенек. Возвращаемся на последнюю платформу.'}
  function returnToStart(){
    playSound('restart');
    deductCookies();
    for(const t of treats)t.got=false;
    for(const p of platforms)p.broken=false;
    player.checkpoint=0;player.x=148;player.y=36;player.vy=JUMP;player.jet=0;player.jetTaken=false;player.facing=1;scorePopups=[];
    camera=0;keys.left=keys.right=false;
    document.querySelectorAll('.move').forEach(button=>button.classList.remove('active'));
    $('announcer').textContent='Шипы! Минус до пяти печенек. Эльф вернулся на старт, печеньки появились снова.';
  }
  function update() {
    tick++;
    if(state==='playing'){
      const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const turboTarget=reduceMotion?0:score>=25?2:score>=15?1:0;
      turbo+=Math.max(-.035,Math.min(.035,turboTarget-turbo));
      ambientClock+=1+turbo*5;
      for(const p of platforms)p.drawX=p.x+(p.moving?Math.sin(tick*p.speed+p.phase)*32:0);
      let dx=(keys.right?1:0)-(keys.left?1:0);player.x=Math.max(0,Math.min(W-player.w,player.x+dx*(player.jet>0?4.3:3.1)));
      if(dx)player.facing=dx;
      scorePopups=scorePopups.filter(popup=>tick-popup.start<45);
      const old=player.y;
      if(player.jet>0){player.jet--;player.vy=7.5}else player.vy-=G;
      player.y+=player.vy;
      // Keep the finish in view when the jetpack carries the elf to the top.
      const maximumAltitude=platforms[COUNT-1].y+130;
      if(player.y>maximumAltitude){player.y=maximumAltitude;player.vy=0;player.jet=0;}
      if(player.vy<=0){
        for(let i=0;i<platforms.length;i++){
          const p=platforms[i], x=p.drawX;
          if(p.broken)continue;
          if(p.spike && old>=p.y && player.y<=p.y+23 && player.x+player.w>x+p.w-30 && player.x<x+p.w-3){returnToStart();break}
          if(old>=p.y && player.y<=p.y && player.x+player.w>x && player.x<x+p.w){
            player.y=p.y;player.vy=p.spring?13:JUMP;
            if(i!==COUNT-1)playSound(p.spring?'spring':'jump');
            if(p.brittle){playSound('break');p.broken=true;p.breakTick=tick;$('announcer').textContent='Платформа сломалась!';}
            else if(!p.spike)player.checkpoint=i;
            if(i===COUNT-1){playSound('win');state='celebrating';finishAt=tick;keys.left=keys.right=false;$('controls').hidden=true;$('hud').hidden=true;for(let n=0;n<100;n++)particles.push({x:(n*79)%W,y:(n*53)%H});}
            break;
          }
        }
      }
      for(const t of treats)if(!t.got && Math.abs(player.x+11-t.x)<18&&Math.abs(player.y+15-t.y)<24){playSound('coin');t.got=true;score++;scorePopups.push({x:player.x+player.w/2,y:player.y+50+score*.8,start:tick});$('score').textContent=score;$('announcer').textContent='Печенек: '+score}
      const jp=platforms[52];if(!player.jetTaken && Math.abs(player.x+11-(jp.x+28))<24 && Math.abs(player.y+15-(jp.y+35))<26){playSound('jetpack');player.jetTaken=true;player.jet=135;$('announcer').textContent='Джетпак включён'}
      camera=Math.max(camera,player.y-245);if(player.y<camera-100)respawn();updateProgress();drawGame();
    } else if(state==='celebrating') {ambientClock++;drawGame();for(const p of particles){p.y=(p.y+8)%H;rect(p.x,p.y,5,5,colors.snow)}if(tick-finishAt>90){state='ending';$('ending').hidden=false;$('replay').focus()}}
    else if(state==='ending'){ambientClock++;cake();}
  }
  function loop(now){if(last===undefined)last=now;let delta=Math.min(now-last,50);if(!document.hidden){accumulator+=delta;while(accumulator>=1000/60){update();accumulator-=1000/60}}last=now;requestAnimationFrame(loop)}
  let accumulator=0;
  function start(){reset();state='playing';$('intro').hidden=true;canvas.hidden=false;$('ending').hidden=true;$('hud').hidden=false;$('controls').hidden=false;$('sound-toggle').hidden=false;playSound('coin');$('announcer').textContent='Игра началась. Удерживай стрелки, чтобы двигаться.'}
  $('start').addEventListener('click',start);$('replay').addEventListener('click',start);
  $('sound-toggle').addEventListener('click',()=>{soundEnabled=!soundEnabled;const button=$('sound-toggle');button.setAttribute('aria-pressed',String(soundEnabled));button.setAttribute('aria-label',soundEnabled?'Выключить звук':'Включить звук');if(!soundEnabled)for(const sound of Object.values(soundCache)){sound.pause();sound.currentTime=0;}});
  document.querySelectorAll('.move').forEach(button=>{
    const direction=button.dataset.direction;
    function release(e){keys[direction]=false;button.classList.remove('active');if(e && button.hasPointerCapture(e.pointerId))button.releasePointerCapture(e.pointerId)}
    button.addEventListener('pointerdown',e=>{e.preventDefault();button.setPointerCapture(e.pointerId);keys[direction]=true;button.classList.add('active')});
    button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);button.addEventListener('lostpointercapture',()=>{keys[direction]=false;button.classList.remove('active')});
  });
  window.addEventListener('keydown',e=>{if(state!=='playing')return;if(['ArrowLeft','ArrowRight','a','d','ф','в'].includes(e.key)){e.preventDefault();keys[e.key==='ArrowLeft'||e.key==='a'||e.key==='ф'?'left':'right']=true}});
  window.addEventListener('keyup',e=>{if(['ArrowLeft','a','ф'].includes(e.key))keys.left=false;if(['ArrowRight','d','в'].includes(e.key))keys.right=false});
  window.addEventListener('blur',()=>{keys.left=keys.right=false;document.querySelectorAll('.move').forEach(b=>b.classList.remove('active'))});
  document.addEventListener('visibilitychange',()=>{keys.left=keys.right=false;document.querySelectorAll('.move').forEach(b=>b.classList.remove('active'));$('pause').hidden=!document.hidden||state!=='playing';last=undefined;accumulator=0});
  reset();requestAnimationFrame(loop);
})();
