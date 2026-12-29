const W=300,H=500,R=3;
function surface(w=W,h=H,r=R) {
  const c=document.createElement('canvas');
  c.width=w*r; c.height=h*r;
  const g=c.getContext('2d');
  g.scale(r,r);
  return g;
}
const clamp=(n,lo=0,hi=1)=>Math.min(hi,Math.max(lo,n));
function randomStream(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
// Subdivide cut edges at three scales, down to individual paper fibres.
function fray(points,rand,roughness=1){
  const out=[];
  function split(a,b){
    const x=b[0]-a[0],y=b[1]-a[1],len=Math.hypot(x,y);
    if(len<.75){out.push(a);return}
    const t=.41+rand()*.18;
    const shift=(rand()-.5)*Math.min(3.6,Math.pow(len,.64)*.91)*roughness/len;
    const mid=[a[0]+x*t-y*shift,a[1]+y*t+x*shift];
    split(a,mid);split(mid,b);
  }
  points.slice(1).forEach((b,i)=>split(points[i],b));
  out.push(points.at(-1));
  return out;
}
function polygon(points) {
  const path=new Path2D();
  for(const [x,y] of points) path.lineTo(x,y);
  path.closePath(); return path;
}
function texture(rand) {
  const g=surface(240,240,1);
  const bitmap=g.createImageData(240,240);
  for(let i=0;i<bitmap.data.length;i+=4){
    const k=(rand()+rand()-1)*22;
    bitmap.data.set([246+k,244+k,237+k,255],i);
  }
  g.putImageData(bitmap,0,0);
  for(let i=0;i<2600;i++){
    const x=rand()*240,y=rand()*240;
    g.strokeStyle=rand()>.5?'#69625622':'#ffffff88'; g.lineWidth=rand();
    g.beginPath(); g.moveTo(x,y); g.lineTo(x+rand()*12-6,y+rand()*12-6);g.stroke();
  }
  return g.canvas;
}
// Intersect the right paper edge with the centre line of the adhesive strip.
function tabAnchor(contour,index){
  const y=index%3===0?82:93;
  let x=0;
  contour.forEach(([ax,ay],i)=>{
    const [bx,by]=contour[(i+1)%contour.length];
    if((ay>y)!==(by>y))x=Math.max(x,ax+(bx-ax)*(y-ay)/(by-ay));
  });
  return {x,y,tilt:(index%3===0?-3:-.5)*Math.PI/180};
}
function sheet(index,img) {
  const rand=randomStream(955+index*174);
  const face=surface(),back=index%3===2?null:surface(),shadow=surface();
  const paper=texture(rand);
  const [width,cx,top,sole,points]=looks[index];
  const s=392/(sole-top), dx=150-cx*s, dy=54-top*s;
  const contour=points.map(([x,y])=>[x*s+dx,y*s+dy]);
  const edge=fray(contour.concat([contour[0]]),rand,1.25);
  const cut=polygon(edge);
  // Map the photographed ink onto the paper. Balance the cool top and warm foot
  // of each paper sheet while keeping the translucent overlapping pink strokes.
  const ink=surface(), scale=s*width/1280;
  ink.drawImage(img,dx+240*scale,dy+160*scale,768*scale,1360*scale);
  const pixels=ink.getImageData(0,0,W*R,H*R),data=pixels.data;
  for(let y=0;y<H*R;y++){
    const t=clamp((y/(H*R)-.33)*1.6);
    const green=1.10+t*.10,blue=1.045+t*.15;
    for(let i=y*W*R*4,end=i+W*R*4;i<end;i+=4){
      if(!data[i+3])continue;
      data[i]*=1.105;data[i+1]*=green;data[i+2]*=blue;
    }
  }
  ink.putImageData(pixels,0,0);
  for(const g of [face,back].filter(Boolean)){
    g.save();
    g.lineJoin='round';g.lineWidth=2.2;
    g.strokeStyle='#fffef8';g.stroke(cut);
    for(let i=0;i<edge.length;i+=2){
      const [x,y]=edge[i];
      g.lineWidth=.25+rand()*.7;
      g.beginPath();g.moveTo(x,y);g.lineTo(x+rand()*4-2,y+rand()*4-2);g.stroke();
    }
    g.clip(cut);
    g.scale(.48,.48);
    g.fillStyle=g.createPattern(paper,'repeat');g.fillRect(0,0,650,1100);
    g.scale(1/.48,1/.48);
    g.globalCompositeOperation='multiply';
    g.globalAlpha=g===face?1:.1;
    g.drawImage(ink.canvas,0,0,W,H);
    g.globalCompositeOperation='source-over';g.globalAlpha=1;
    g.strokeStyle='#ffffff94';g.lineWidth=2.3;g.stroke(cut);
    for(let i=0;i<edge.length;i+=3){
      const [x,y]=edge[i];
      g.strokeStyle='#ffffff9e';g.lineWidth=rand()*1.5;
      g.beginPath();g.moveTo(x,y);g.lineTo(x+rand()*7-3.5,y+rand()*7-3.5);g.stroke();
    }
    g.restore();
  }
  // Cast a tight contact shadow and a wider, softer shadow onto the photo.
  for(const [offset,blur,alpha] of [[4,5,.36],[1,1,.34]]){
    shadow.shadowColor='rgba(20,12,5,'+alpha+')';
    shadow.shadowOffsetX=R*offset*.6;shadow.shadowOffsetY=R*offset;
    shadow.shadowBlur=R*blur;
    shadow.drawImage(face.canvas,0,0,W,H);
  }
  ink.canvas.width=face.canvas.width=0;
  return {face:shadow.canvas,back:back?.canvas,anchor:tabAnchor(contour,index),contour};
}
function paperRenderer(canvas,photos,tab){
  const cache=new Map();
  function get(index){
    if(!cache.has(index))cache.set(index,sheet(index,photos['look'+(index+1)]));
    return cache.get(index);
  }
  function select(index,under=index%3===2?null:index+1){
    for(const [key,value] of cache){
      if(Math.floor(key/3)===Math.floor(index/3)||key===under)continue;
      value.face.width=0;
      if(value.back)value.back.width=0;
      cache.delete(key);
    }
    before=get(index);
    after=under===null?null:get(under);
    tab.hidden=!before.back;
  }
  let before,after;
  // Leave room for the flap past the original paper rectangle, especially
  // when the upper tab is pulled toward the edge of the screen.
  const padX=64,padY=80;
  const viewWidth=W+padX*2,viewHeight=H+padY*2;
  canvas.width=viewWidth*R;canvas.height=viewHeight*R;
  canvas.style.width=viewWidth/W*100+'%';
  canvas.style.height=viewHeight/H*100+'%';
  canvas.style.left=-padX/W*100+'%';
  canvas.style.top=-padY/H*100+'%';
  const ctx=canvas.getContext('2d');
  ctx.scale(R,R);ctx.translate(padX,padY);
  const fold=surface(viewWidth,viewHeight),rand=randomStream(754);
  fold.translate(padX,padY);
  const rip=fray(Array.from({length:53},(_,i)=>[(i-26)*12,rand()*3-1.5]),rand,1.03);
  const bits=Array.from({length:100},()=>[rand(),rand()-.5,rand()*5,rand()*3]);
  const draw=(g,c)=>g.drawImage(c,0,0,W,H);
  // The fold travels along the drag vector. Project both silhouettes onto
  // that vector so the first and last frames include the entire paper.
  function extent(x,y){
    let lo=Infinity,hi=-Infinity;
    for(const layer of [before,after]){
      for(const [px,py] of layer.contour){
        const q=(px-W/2)*x+(py-H/2)*y;
        lo=Math.min(lo,q);hi=Math.max(hi,q);
      }
    }
    return [lo-6,hi+8];
  }
  function direction(dx,dy,grip=null){
    const a=before.anchor,c=Math.cos(a.tilt),s=Math.sin(a.tilt);
    const nx=c*dx+s*dy,ny=c*dy-s*dx;
    const tagged=!grip||grip.byTab;
    const gx=tagged?a.x-W/2:c*grip.x+s*grip.y;
    const gy=tagged?a.y-H/2:c*grip.y-s*grip.x;
    const [lo,hi]=extent(nx,ny);
    const span=hi-lo;
    const origin=clamp((gx*nx+gy*ny-lo)/span);
    // For an outward tug the free edge travels with the hand, while a
    // pull across the sheet folds the back over the remaining front.
    const outward=clamp((origin-.55)/.3);
    const side=clamp((gx*ny-gy*nx)/78,-1,1);
    const bias=side*(.13+.8*ny*ny)*(1-outward);
    const travel=tagged?Math.max(88,hi-(gx*nx+gy*ny)):span*.91;
    return {dx,dy,nx,ny,bias,outward,tagged,travel};
  }
  function placeTab(p,tx=0,ty=0,angle=0){
    const a=before.anchor;
    tab.style.left=(a.x+tx)/W*100+'%';
    tab.style.top=(a.y+ty)/H*100+'%';
    tab.style.setProperty('--angle',(-5+angle)+'deg');
    tab.style.opacity=clamp((.975-p)*11);
  }
  function paint(progress,pull,sticking=false){
    ctx.clearRect(-padX,-padY,viewWidth,viewHeight);
    if(progress===0 || progress===1){
      draw(ctx,progress?after.face:before.face);
      if(before.back)placeTab(progress);
      return;
    }
    const {nx,ny,bias,outward,tagged,travel}=pull;
    const slope=bias*(1-progress)**4;
    // The tangent is perpendicular to the pull. A corner grip adds a
    // small skew to the crease, which flattens as the sheet rolls up.
    const mx=nx-slope*ny,my=ny+slope*nx;
    const [lo,hi]=extent(mx,my);
    const diagonal=4*nx*nx*ny*ny;
    const k=(.31+.39*Math.exp(-progress*5))*(1-clamp((progress-.59)/.41))*(1-.34*diagonal);
    const a=before.anchor;
    const anchor=(a.x-W/2)*mx+(a.y-H/2)*my;
    const catchUp=1-Math.max(0,1-progress/.085)**2;
    const start=lo+(tagged?Math.min(anchor-lo,(hi-lo)*.23)*catchUp*(1-outward):0);
    const shift=outward*progress*Math.min(travel,(hi-lo)*.68,98);
    const seam=start+shift+((hi-start)*progress-shift)/(1+k);
    const depth=Math.max(2,(seam-shift-lo)*k);
    const rolled=Math.max(0,seam-shift-anchor)*(1+k);
    const attached=shift+rolled;
    const tabDistance=tagged?clamp(progress*travel,attached-8,attached+8):attached;
    const lift=clamp(tabDistance/35);
    placeTab(progress,nx*tabDistance,ny*tabDistance,lift*(ny*20+nx*10));

    const cx=W/2+nx*seam,cy=H/2+ny*seam;
    const at=(u,v)=>[cx+ny*u+nx*(v+slope*u),cy-nx*u+ny*(v+slope*u)];
    const line=rip.map(([u,v])=>at(u,v));
    const revealed=polygon([at(-312,-1100),...line,at(312,-1100)]);
    const remaining=polygon([at(-312,1100),...line,at(312,1100)]);
    ctx.save();ctx.clip(revealed);draw(ctx,after.face);ctx.restore();
    ctx.save();ctx.clip(remaining);ctx.translate(nx*shift,ny*shift);
    draw(ctx,before.face);ctx.restore();

    // Reflect the lifted side through the crease, foreshortening only
    // along the pull direction. The printed side always stays upright.
    const r=1+k;
    fold.clearRect(-padX,-padY,viewWidth,viewHeight);
    fold.save();fold.clip(remaining);
    fold.translate(cx,cy);
    fold.transform(1-r*nx*mx,-r*ny*mx,-r*nx*my,1-r*ny*my,0,0);
    fold.translate(nx*shift-cx,ny*shift-cy);
    draw(fold,before.back);
    fold.restore();
    fold.save();
    fold.globalCompositeOperation='source-atop';
    const length=depth/(mx*mx+my*my);
    const shade=fold.createLinearGradient(cx,cy,cx+mx*length,cy+my*length);
    for(const [t,c] of [[0,'#887a65a8'],[.055,'#fffdf6c9'],[.22,'#ffffff4a'],[.72,'#8a775a43'],[1,'#564a3f6b']])shade.addColorStop(t,c);
    fold.fillStyle=shade;fold.fillRect(-padX,-padY,viewWidth,viewHeight);
    const torn=new Path2D();
    for(const [x,v] of line)torn.lineTo(x,v);
    fold.strokeStyle='#fffef8';fold.lineWidth=3.6;
    fold.stroke(torn);fold.restore();
    ctx.save();ctx.shadowColor='#20150780';ctx.shadowBlur=R*4;
    ctx.shadowOffsetX=R*3*nx;ctx.shadowOffsetY=R*(1+3*ny);
    ctx.drawImage(fold.canvas,-padX,-padY,viewWidth,viewHeight);ctx.restore();
    if(sticking)return;
    for(const [t,n,w,h] of bits){
      const age=(progress-t)*9;
      if(age<0||age>1)continue;
      const [x,y]=at(n*(110+140*age),-30*age+8*n);
      ctx.save();ctx.translate(x,y+14*age*age);
      ctx.rotate(age*11+n*20);ctx.globalAlpha=1-age;ctx.fillStyle='#fffdf6';
      ctx.fill(polygon([[0,0],[w,-1],[2,h]]));ctx.restore();
    }
  }
  return {select,paint,direction};
}

