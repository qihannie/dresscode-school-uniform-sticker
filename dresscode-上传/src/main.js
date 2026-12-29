const $=id=>document.getElementById(id);
const stage=$('stage'),hit=$('hit'),tab=$('tab');
const idleDelay=2000;
const returnSpeed=1.3;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const names=['scene1','scene2','scene3','scene4'];
let bag=[],scene=-1;
function nextScene(){
  if(!bag.length){
    bag=[0,1,2,3];
    for(let i=3;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [bag[i],bag[j]]=[bag[j],bag[i]];
    }
    let previous=scene;
    if(previous<0)try{previous=Number(sessionStorage.getItem('caany-scene')??-1)}catch{}
    if(bag.at(-1)===previous) [bag[0],bag[3]]=[bag[3],bag[0]];
  }
  scene=bag.pop();
  try{sessionStorage.setItem('caany-scene',String(scene))}catch{}
  const photos=$('photos'),newPhoto=images[names[scene]];
  const last=photos.lastElementChild;
  for(const child of Array.from(photos.children)) if(child!==last)child.remove();
  if(last)last.style.opacity=1;
  newPhoto.style.opacity=last?0:1;
  photos.append(newPhoto);
  newPhoto.getBoundingClientRect();
  newPhoto.style.opacity=1;
}
const images={};
const ready=Promise.all([...names,...looks.map((_,i)=>'look'+(i+1))].map(key=>new Promise((resolve,reject)=>{
  const img=images[key]=new Image();
  img.alt='';img.draggable=false;img.onload=resolve;img.onerror=reject;
  img.src=assets[key];
})));
const sound=(()=>{
  let audio,buffer,reversePaper,soft,enabled=true,next=0,previous=0;
  const bytes=Uint8Array.from(atob(assets.tear.split(',')[1]),c=>c.charCodeAt(0));
  function unlock(){
    if(!enabled)return;
    try{
      if(!audio){
        audio=new (window.AudioContext||window.webkitAudioContext)();
        soft=audio.createBiquadFilter();
        soft.type='lowpass';soft.frequency.value=3000;soft.Q.value=.4;
        soft.connect(audio.destination);
        const v=new DataView(bytes.buffer);
        let offset=12;
        while(offset+8<v.byteLength && v.getUint32(offset)!==0x64617461)
          offset+=8+v.getUint32(offset+4,true);
        buffer=audio.createBuffer(1,v.getUint32(offset+4,true)/2,v.getUint32(24,true));
        const data=buffer.getChannelData(0);
        for(let i=0;i<data.length;i++)data[i]=v.getInt16(offset+8+i*2,true)/32768;
        reversePaper=audio.createBuffer(1,data.length,buffer.sampleRate);
        reversePaper.getChannelData(0).set(data.slice().reverse());
      }
      if(audio.state!=='running')audio.resume().catch(()=>{});
    }catch{enabled=false}
  }
  function slice(start,duration,level,rate,when,fade,returning=false){
    if(!enabled||!buffer)return;
    const source=audio.createBufferSource(),env=audio.createGain();
    source.buffer=returning?reversePaper:buffer;source.playbackRate.value=rate;
    source.connect(env);env.connect(returning?soft:audio.destination);
    const time=when??audio.currentTime;
    const gain=env.gain;
    gain.setValueAtTime(0,time);
    gain.linearRampToValueAtTime(level,time+fade);
    gain.setValueAtTime(level,time+duration*.55);
    gain.linearRampToValueAtTime(0,time+duration);
    source.start(time,start);source.stop(time+duration);
  }
  function start(){
    unlock();if(!enabled||!buffer)return;
    previous=audio.currentTime;next=previous+.04;
    slice(.008,.135,.71,.94+Math.random()*.09,previous,.006);
  }
  // Adjacent overlapping pieces follow the hand, with no sustained loop at rest.
  function move(p,speed,reverse){
    if(!enabled||!buffer||speed<.015)return;
    const now=audio.currentTime;
    if(now-previous>.09)next=now;
    previous=now;next=Math.max(next,now);
    const energy=clamp(speed*.34);
    while(next<=now+.027){
      const start=.22+clamp(p*1.15)*.233+Math.random()*.033;
      slice(start,.088,(.25+energy*.38)*(reverse ? .27 : 1),.72+.36*energy+Math.random()*.09,next,.024);
      next+=.042;
    }
  }
  function end(){
    slice(.505,.166,.75,1.03+Math.random()*.08,undefined,.008);
  }
  const vary=(base,spread)=>base+spread*(Math.random()*2-1);
  function smoothDown(duration,outer){
    if(!enabled||!buffer||document.hidden)return;
    const seconds=duration/1000;
    // Separate passages of the reversed recording: light flutter, then a lower rub.
    if(outer){
      const length=seconds*vary(.79,.045);
      slice(vary(.332,.015),length,vary(.54,.045),vary(.76,.055),
        audio.currentTime+seconds-length-.012,.034,true);
    }else{
      slice(vary(.12,.015),seconds*.97,vary(.37,.03),vary(1.09,.06),undefined,.04,true);
    }
  }
  function press(outer){
    if(!enabled||!buffer||document.hidden)return;
    // The original recording has a soft crinkle and a separate, fuller paper tap.
    if(!outer){
      slice(.107,.047,vary(.68,.055),vary(1.12,.06),undefined,.003);
      return;
    }
    const now=audio.currentTime;
    slice(.048,.070,vary(1.16,.08),vary(.81,.05),now,.003);
    slice(vary(.428,.009),.064,vary(.41,.04),vary(.88,.05),now+vary(.014,.006),.005,true);
  }
  return {start,move,end,unlock,smoothDown,press};
})();
ready.then(()=>{
  nextScene();
  const noise=surface(180,180,1),d=noise.createImageData(180,180);
  for(let i=0;i<d.data.length;i+=4){
    const n=Math.random()*255;
    d.data.set([n,n,n,255],i);
  }
  noise.putImageData(d,0,0);
  $('grain').style.backgroundImage='url('+noise.canvas.toDataURL()+')';
  const {select,paint:render,direction}=paperRenderer($('art'),images,tab);
  let index=0;
  const lastLayer=()=>index%3===2;
  const peeled=[];
  let p=0,pull=null,drag=null,moving=false,frame=0,lastTime=0;
  let idleTimer;
  const touches=new Set();
  function restartIdle(){
    clearTimeout(idleTimer);
    if(index%3===0||touches.size||drag||moving||document.hidden)return;
    idleTimer=setTimeout(stickBack,idleDelay);
  }
  window.addEventListener('pointerdown',e=>{
    touches.add(e.pointerId);clearTimeout(idleTimer);
  },true);
  for(const event of ['pointerup','pointercancel']){
    window.addEventListener(event,e=>{
      touches.delete(e.pointerId);restartIdle();
    },true);
  }
  window.addEventListener('pointermove',e=>{
    if(e.pointerType==='mouse'&&(e.movementX||e.movementY))restartIdle();
  });
  document.addEventListener('visibilitychange',restartIdle);
  display(0);
  function display(next){
    index=next;
    const layer=index%3,group=1+Math.floor(index/3),open=lastLayer();
    select(index);render(0);
    stage.dataset.layer=layer+1;
    stage.dataset.group=group;
    stage.classList.toggle('open',open);
    hit.disabled=open;
    tab.setAttribute('aria-label','向任意方向拖动绿色页签，揭开第'+(layer+1)+'层');
    hit.setAttribute('aria-label',open?'静置'+idleDelay/1000+'秒后自动贴回':'向任意方向拖动或点击揭开第'+(layer+1)+'层贴纸');
    $('status').textContent='第'+group+'组，第'+(layer+1)+'张，'+descriptions[index]+'。';
  }
  function finish(advance){
    moving=false;frame=0;p=0;
    if(advance){
      peeled.push(pull);
      sound.end();
      display(index+1);
    }else render(0);
    pull=null;
    stage.classList.remove('busy');
    restartIdle();
  }
  function animate(to,duration){
    clearTimeout(idleTimer);
    cancelAnimationFrame(frame);
    moving=true;
    stage.classList.add('busy');
    const from=p,start=performance.now();
    let last=start;
    function tick(now){
      const t=clamp((now-start)/duration);
      if(t===1||reduced.matches){finish(to===1);return}
      const old=p;
      const k=to?t*(.7+.3*t):1-(1-t)**3;
      p=from+(to-from)*k;
      render(p,pull);
      if(p<.955)sound.move(p,Math.abs(p-old)*1000/Math.max(1,now-last),!to);
      last=now;
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
  }
  // Replace sheets in reverse order along their individual peel paths.
  function stickBack(){
    if(moving||drag||touches.size||document.hidden||index%3===0)return;
    moving=true;
    stage.classList.add('busy','returning');
    stage.classList.remove('open');
    const covers=lastLayer()?[index-1,(index+1)%looks.length]:[index-1];
    // Keep both layers on one timeline, even if rendering a frame runs late.
    let sheetStart=performance.now();
    function laySheet(){
      const target=covers.shift(),outer=target%3===0;
      select(target,index);
      const previous=peeled.pop();
      const path=previous&&target===index-1?previous:
        direction(previous?.dx??0,previous?.dy??1);
      if(outer)nextScene();
      stage.dataset.layer=target%3+1;
      const duration=(outer?420:320)/returnSpeed;
      const remaining=sheetStart+duration-performance.now();
      if(!reduced.matches&&remaining>90)sound.smoothDown(remaining,outer);
      function tick(){
        const t=clamp((performance.now()-sheetStart)/duration);
        if(t<1&&!reduced.matches){
          const amount=t*t*(3-2*t);
          render(1-amount,path,true);
          frame=requestAnimationFrame(tick);
          return;
        }
        index=target;render(0);
        if(!reduced.matches||outer)sound.press(outer);
        if(covers.length){sheetStart+=duration;laySheet();return}
        display(index);
        stage.classList.remove('returning','busy');
        moving=false;frame=0;
      }
      frame=requestAnimationFrame(tick);
    }
    laySheet();
  }
  function activate(dx=0,dy=1){
    if(moving||drag||lastLayer())return;
    pull=direction(dx,dy);
    sound.start();animate(1,430);
  }
  for(const el of [hit,tab]){
    el.addEventListener('click',e=>{if(e.detail===0)activate()});
    el.addEventListener('pointerdown',down);
    el.addEventListener('pointermove',move);
    el.addEventListener('pointerup',up);
    el.addEventListener('pointercancel',cancel);
    el.addEventListener('lostpointercapture',cancel);
  }
  function down(e){
    if(moving||drag||lastLayer()||!e.isPrimary||e.button!==0)return;
    e.preventDefault();
    sound.unlock();
    const box=$('figure').getBoundingClientRect(),scale=box.height/H;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,scale,distance:0,
      grip:{byTab:e.currentTarget===tab,x:(e.clientX-box.left)/scale-W/2,y:(e.clientY-box.top)/scale-H/2},
      time:performance.now(),speed:0,started:false};
    e.currentTarget.setPointerCapture(e.pointerId);
    stage.classList.add('dragging');
  }
  function move(e){
    if(!drag||e.pointerId!==drag.id||lastLayer())return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y,now=performance.now();
    const distance=Math.hypot(dx,dy);
    if(!drag.started){
      if(distance<5)return;
      drag.started=true;lastTime=now-16;sound.start();
      stage.classList.add('busy');
    }
    const dt=Math.max(1,now-drag.time);
    if(distance!==drag.distance){
      drag.speed=(distance-drag.distance)/dt;
      drag.time=now;drag.distance=distance;
    }
    if(distance>=5){
      const ux=dx/distance,uy=dy/distance;
      pull=direction(ux,uy,drag.grip);
      // Use the room remaining in this direction, especially when a
      // phone's right edge is only a thumb-width away from the tab.
      const roomX=ux===0?Infinity:(ux>0?innerWidth-drag.x:drag.x)/Math.abs(ux);
      const roomY=uy===0?Infinity:(uy>0?innerHeight-drag.y:drag.y)/Math.abs(uy);
      drag.range=Math.max(70,Math.min(pull.travel*drag.scale,roomX*.92,roomY*.92));
      pull.travel=drag.range/drag.scale;
    }
    drag.goal=distance<5?0:clamp(distance/drag.range,0,.998);
    if(!frame)frame=requestAnimationFrame(follow);
  }
  function follow(now){
    frame=0;
    if(!drag||!drag.started)return;
    const old=p;
    p=drag.goal;
    render(p,pull);
    sound.move(p,Math.abs(p-old)*1000/Math.max(8,now-lastTime),old>p);
    lastTime=now;
  }
  function release(){
    cancelAnimationFrame(frame);frame=0;
    const state=drag;drag=null;
    stage.classList.remove('dragging');
    return state;
  }
  function up(e){
    if(!drag||drag.id!==e.pointerId)return;
    sound.unlock();
    move(e);
    if(frame&&drag.started){cancelAnimationFrame(frame);follow(performance.now())}
    const state=release();
    if(!state.started){
      if(Math.hypot(e.clientX-state.x,e.clientY-state.y)<10)activate();
      else restartIdle();
      return;
    }
    const v=performance.now()-state.time<90?state.speed:0;
    const open=p>.9||(v>-.46&&(p>.35||state.distance>100||
      (state.distance>16&&p>.095&&v>.54)));
    animate(open?1:0,open?Math.max(85,300*(1-p)):165);
  }
  function cancel(e){
    if(!drag||drag.id!==e.pointerId)return;
    if(release().started)animate(0,165);
    else restartIdle();
  }
  window.addEventListener('blur',()=>{
    touches.clear();
    if(drag)cancel({pointerId:drag.id});
    restartIdle();
  });
  document.addEventListener('keydown',e=>{
    restartIdle();
    if(e.key==='Escape'&&drag)cancel({pointerId:drag.id});
    else if(!e.repeat){
      const arrows={ArrowDown:[0,1],ArrowUp:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
      if(arrows[e.key]){e.preventDefault();activate(...arrows[e.key])}
    }
  });
}).catch(err=>{console.error(err);$('status').className='';$('status').textContent='贴纸加载失败，请重新打开文件。'});
