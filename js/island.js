/* Portfolio Island
   An explorable low-poly island where each landmark opens a case study.

   index.html loads this file on demand (never on the home page's first load) and calls
   PortfolioIsland.create(window.__sea3d, opts). The island is drawn into the hero's own
   three.js scene, so the hero sailboat can sail straight out to it and then circle it.

   All case-study text is read from the page's existing HTML (the Portfolio list view)
   and cloned into the panel, so the island always says
   exactly what the list view says. Nothing is drawn as text in 3D. */
(function(){
'use strict';

const ORDER=['techno','nlp','senti','charts','rave','chroma'];
const NAMES={techno:'Techno Blockz',nlp:'NLP for Social Determinants of Health',
  senti:'Review Sentiment Visualizer',charts:'Recreating Published Charts',rave:'RAVE.EXE',chroma:'Chroma Kei'};
// short labels for the pins on phones, where the full names don't fit
const SHORT={techno:'Techno Blockz',nlp:'NLP Research',senti:'Sentiment',charts:'Charts',rave:'RAVE.EXE',chroma:'Chroma Kei'};

const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const ss=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const easeIO=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
const hash=k=>{const s=Math.sin(k*127.1+311.7)*43758.5453;return s-Math.floor(s);};
const nextFrame=()=>new Promise(r=>requestAnimationFrame(()=>r()));

// =========================================================================================
// Content: cloned from the page's own markup
// =========================================================================================
const $=(s,r)=>(r||document).querySelector(s);
const $$=(s,r)=>[...(r||document).querySelectorAll(s)];
const txt=el=>el?el.textContent.replace(/\s+/g,' ').trim():'';
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};

// Clone a node without the scroll-reveal hooks (which would leave it invisible) or ids.
function clean(node){
  const n=node.cloneNode(true);
  [n,...n.querySelectorAll('*')].forEach(e=>{
    if(e.dataset&&e.dataset.final)e.textContent=e.dataset.final; // count-up numbers: always the final value
    ['data-reveal','data-stagger','data-count','data-final','data-words','style','id'].forEach(a=>e.removeAttribute(a));
    e.classList.remove('tilt','in');
  });
  return n;
}
function asButtons(links){
  return links.map((a,i)=>{const b=clean(a);b.className=i===0?'btn solid':'btn';return b;});
}

function projectContent(prefix,extra){
  const card=$$('#project-grid article').find(a=>txt($('h3',a)).startsWith(prefix));
  if(!card)return null;
  const img=$('.frame img',card);
  const c={
    kicker:txt($('.kicker',card)),
    title:txt($('h3',card)),
    img:img?{src:img.getAttribute('src'),alt:img.getAttribute('alt')||'',w:img.getAttribute('width'),h:img.getAttribute('height')}:null,
    summary:$('.desc',card)?clean($('.desc',card)):null,
    facts:$('dl.facts',card)?clean($('dl.facts',card)):null,
    tags:$('.tags',card)?clean($('.tags',card)):null,
    links:asButtons($$('a.go',card)),
    stats:[]
  };
  return Object.assign(c,extra?extra(c):{});
}

function buildContent(){
  const C={};
  // 1-4. Portfolio cards
  C.techno=projectContent('Techno Blockz');
  C.nlp=projectContent('NLP for Social',()=>({stats:$$('#case-study .metric').map(clean)}));
  C.senti=projectContent('Review Sentiment');
  C.charts=projectContent('Recreating Published',c=>{
    if(c.links.length)return {};
    const a=el('a','btn solid','View in portfolio →');a.href='#list';
    return {links:[a]};
  });
  // 5. RAVE.EXE, plus its measured results as stat tiles
  C.rave=projectContent('RAVE.EXE',()=>({stats:[['0.23%','Worst tempo error across 12 test tempos'],['110 ms','To analyze a full 3:36 song']].map(([v,t])=>{
    const m=el('div','metric');m.append(el('b',null,v),el('small',null,t));return m;})}));
  // 6. Chroma Kei, with its scale as stat tiles
  C.chroma=projectContent('Chroma Kei',()=>({stats:[['9','Rivals, each with their own world, moves and song'],['139','Automated checks in the test run']].map(([v,t])=>{
    const m=el('div','metric');m.append(el('b',null,v),el('small',null,t));return m;})}));
  return C;
}

// =========================================================================================
// The island
// =========================================================================================
window.PortfolioIsland={async create(S,opts){
  const T=S.T,scene=S.scene,cam=S.camera,canvas=S.renderer.domElement;
  const reduce=opts.reduce;
  const progress=opts.onProgress||(()=>{});
  const narrow=()=>innerWidth<600;
  const V=(x,y,z)=>new T.Vector3(x||0,y||0,z||0);

  const matCache={};
  const flat=(c,o)=>{
    const k=c+(o?JSON.stringify(o):'');
    return matCache[k]||(matCache[k]=new T.MeshStandardMaterial(Object.assign({color:c,flatShading:true,roughness:.85,metalness:0},o||{})));
  };
  const mesh=(geo,mat,x,y,z)=>{const m=new T.Mesh(geo,mat);m.position.set(x||0,y||0,z||0);return m;};
  const box=(w,h,d,c,x,y,z)=>mesh(new T.BoxGeometry(w,h,d),flat(c),x,y,z);

  const COL={sand:0xE8D9B5,grass:0x8DB38A,hillLo:0x6F9C70,hillHi:0x5B8A60,rock:0x9AA3AE,
    accent:0x1F5A96,accentDark:0x17446F,soft:0xEAF1F9,ink:0x1F1F1F,white:0xFFFFFF,wood:0xB48A5E,woodDark:0x8A6A4A};

  const island=new T.Group();island.visible=false;scene.add(island);

  // ---------------------------------------------------------------- terrain
  const rOf=a=>17+2.4*Math.sin(3*a+.4)+1.3*Math.sin(5*a+1.3)+.7*Math.sin(7*a+2.1);
  const HILL=[-2.5,-3.5];
  function ground(x,z){
    const u=Math.hypot(x,z)/rOf(Math.atan2(z,x));
    let h=-1.9+3.5*ss(1.12,.7,u);
    const inland=ss(.95,.6,u);
    h+=6.2*Math.exp(-((x-HILL[0])**2+(z-HILL[1])**2)/(2*4.2*4.2))*inland;
    h+=2.0*Math.exp(-((x+9)**2+(z-1)**2)/(2*2.8*2.8))*inland;
    h+=1.3*Math.exp(-((x-3.5)**2+(z+10)**2)/(2*2.4*2.4))*inland;
    h+=.18*Math.sin(x*.9+z*.4)*inland;
    return h;
  }
  const uAt=(x,z)=>Math.hypot(x,z)/rOf(Math.atan2(z,x));
  {
    const SIZE=58,SEG=38;
    let geo=new T.PlaneGeometry(SIZE,SIZE,SEG,SEG);geo.rotateX(-Math.PI/2);
    const p=geo.attributes.position,cell=SIZE/SEG;
    for(let i=0;i<p.count;i++){
      let x=p.getX(i),z=p.getZ(i);
      if(Math.abs(x)<SIZE/2-.01&&Math.abs(z)<SIZE/2-.01){x+=(hash(i*1.7)-.5)*cell*.55;z+=(hash(i*2.3+.5)-.5)*cell*.55;}
      p.setXYZ(i,x,ground(x,z),z);
    }
    geo=geo.toNonIndexed();
    const q=geo.attributes.position,cols=new Float32Array(q.count*3),c=new T.Color(),lo=new T.Color(COL.hillLo),hi=new T.Color(COL.hillHi);
    for(let f=0;f<q.count;f+=3){
      const h=(q.getY(f)+q.getY(f+1)+q.getY(f+2))/3;
      if(h<.8)c.setHex(COL.sand);
      else if(h<2.6)c.setHex(COL.grass);
      else c.copy(lo).lerp(hi,clamp((h-2.6)/4.6,0,1));
      for(let k=0;k<3;k++){cols[(f+k)*3]=c.r;cols[(f+k)*3+1]=c.g;cols[(f+k)*3+2]=c.b;}
    }
    geo.setAttribute('color',new T.BufferAttribute(cols,3));
    geo.computeVertexNormals();
    island.add(new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.95,metalness:0})));
  }
  progress(.25);await nextFrame();

  // ---------------------------------------------------------------- landmarks
  const LM={};
  const hitMat=new T.MeshBasicMaterial({visible:false});
  function landmark(id,x,z,o){
    const g=new T.Group();g.position.set(x,o.y!=null?o.y:ground(x,z),z);g.userData.id=id;island.add(g);
    const hit=new T.Mesh(o.hitGeo,hitMat);hit.position.y=o.hitY||0;hit.userData.id=id;g.add(hit);
    LM[id]={id,group:g,hit,anchor:V(x,g.position.y+o.labelY,z),focus:V(x,g.position.y+(o.focusY||1.5),z),dist:o.dist,elev:o.elev,radial:o.radial!==false};
    return g;
  }
  const faceOut=(g,x,z)=>{g.rotation.y=Math.atan2(x,z);};

  // 1. Techno Blockz: a beach DJ stage; four light panels pulse on the beat
  const djPanels=[];
  {
    const a=1.75,r=rOf(a)*.68,x=Math.cos(a)*r,z=Math.sin(a)*r;
    const g=landmark('techno',x,z,{hitGeo:new T.BoxGeometry(6.4,5,5),hitY:2.2,labelY:5.6,focusY:1.8,dist:22,elev:.36});
    faceOut(g,x,z);
    g.add(box(5.6,.7,3.8,0x2A2F36,0,.15,0));
    g.add(box(5.8,.12,4,0x3A4048,0,.55,0));
    g.add(box(2.6,.9,.9,0x3A4048,0,1.05,.6));                       // booth
    [-.65,.65].forEach(px=>{const d=mesh(new T.CylinderGeometry(.34,.34,.08,10),flat(COL.ink),px,1.54,.6);g.add(d);
      g.add(mesh(new T.CylinderGeometry(.07,.07,.1,6),flat(0xC9CED6),px,1.6,.6));});
    [-2.4,2.4].forEach(px=>{g.add(box(.85,1.6,.8,COL.ink,px,1.4,.9));g.add(mesh(new T.CylinderGeometry(.24,.24,.06,10),flat(0x555B63),px,1.6,1.31).rotateX(Math.PI/2));});
    [-2.7,2.7].forEach(px=>g.add(box(.18,3.6,.18,0xC9CED6,px,2.35,-1.5)));   // truss
    g.add(box(5.6,.18,.18,0xC9CED6,0,4.1,-1.5));
    g.add(box(5.2,2.1,.1,0x2A2F36,0,2.75,-1.62));                    // back wall
    const colors=[0x36C5E0,0xE5484D,0x36C5E0,0xE5484D];
    colors.forEach((c,i)=>{
      const m=new T.MeshStandardMaterial({color:0x1C2026,emissive:c,emissiveIntensity:.4,flatShading:true,roughness:.4});
      const p=mesh(new T.BoxGeometry(1.05,1.05,.12),m,-1.8+i*1.2,2.75,-1.52);g.add(p);djPanels.push(m);
    });
  }

  // 2. NLP for Social Determinants of Health: a research hut
  {
    const a=.55,r=rOf(a)*.48,x=Math.cos(a)*r,z=Math.sin(a)*r;
    const g=landmark('nlp',x,z,{hitGeo:new T.BoxGeometry(5,5,4.4),hitY:2,labelY:5.4,focusY:1.6,dist:21,elev:.42});
    faceOut(g,x,z);
    g.add(box(3.6,.3,3,0x9AA3AE,0,.05,0));
    g.add(box(3.2,2.2,2.6,0xF4EEE2,0,1.3,0));
    const roof=mesh(new T.ConeGeometry(2.7,1.7,4),flat(COL.accent),0,3.25,0);roof.rotation.y=Math.PI/4;roof.scale.z=.85;g.add(roof);
    g.add(box(.8,1.4,.1,COL.accentDark,0,.9,1.32));
    [-1.05,1.05].forEach(px=>g.add(box(.6,.55,.1,COL.soft,px,1.55,1.32)));
    g.add(box(.08,2.4,.08,COL.ink,1.3,3.6,-.6));                      // antenna
    const dish=mesh(new T.SphereGeometry(.45,8,4,0,Math.PI*2,0,Math.PI/2),flat(COL.white,{side:T.DoubleSide}),1.3,4.8,-.6);dish.rotation.x=-2.2;g.add(dish);
    [[-1.9,.4,1.4],[-1.9,.62,1.4],[-1.75,.84,1.35]].forEach(([px,py,pz],i)=>g.add(box(.7,.2,.5,i===2?COL.accent:COL.white,px,py,pz))); // papers
  }

  // 3. Review Sentiment Visualizer: a lighthouse with a rotating beam
  let beam=null;
  {
    const a=-.55,r=rOf(a)*.83,x=Math.cos(a)*r,z=Math.sin(a)*r;
    const g=landmark('senti',x,z,{hitGeo:new T.CylinderGeometry(2,2.4,10,10),hitY:4.5,labelY:10.2,focusY:4,dist:30,elev:.3});
    const rock=mesh(new T.DodecahedronGeometry(2,0),flat(COL.rock),0,-.4,0);rock.scale.set(1.2,.55,1.2);g.add(rock);
    g.add(mesh(new T.CylinderGeometry(.72,1.15,6.6,10),flat(COL.white),0,3.6,0));
    [1.9,4.4].forEach(py=>g.add(mesh(new T.CylinderGeometry(.94-py*.06,1.0-py*.06,.75,10),flat(COL.accent),0,py,0)));
    g.add(mesh(new T.CylinderGeometry(1.15,1.15,.18,10),flat(COL.ink),0,6.95,0));
    g.add(mesh(new T.CylinderGeometry(.58,.58,.95,8),flat(0xFFF3C4,{emissive:0xFFE9A0,emissiveIntensity:.9}),0,7.5,0));
    g.add(mesh(new T.ConeGeometry(.8,.85,8),flat(COL.accent),0,8.4,0));
    g.add(box(.8,1.2,.1,COL.accentDark,0,.95,1.12));
    beam=new T.Group();beam.position.y=7.5;g.add(beam);
    const bg=new T.ConeGeometry(1.5,13,16,1,true);bg.translate(0,-6.5,0);bg.rotateX(-Math.PI/2);
    const bm=new T.MeshBasicMaterial({color:0xFFF2C8,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide,fog:true});
    const b1=new T.Mesh(bg,bm);b1.rotation.x=.06;beam.add(b1);
  }

  // 4. Recreating Published Charts: a cartographer's hut on top of the hill
  {
    const x=HILL[0],z=HILL[1];
    const g=landmark('charts',x,z,{hitGeo:new T.BoxGeometry(5,4.6,4.4),hitY:1.8,labelY:5,focusY:1.4,dist:22,elev:.45,radial:false});
    g.rotation.y=.5;
    g.add(box(3,.3,2.6,COL.rock,0,-.05,0));
    g.add(box(2.4,1.8,2.0,0xEFE6D2,0,1.0,0));
    const roof=mesh(new T.ConeGeometry(2.05,1.35,4),flat(0xB9654A),0,2.55,0);roof.rotation.y=Math.PI/4;roof.scale.z=.85;g.add(roof);
    g.add(box(.7,1.15,.1,0x7A4A33,0,.68,1.02));
    g.add(box(.5,.45,.1,COL.soft,.75,1.25,1.02));
    // easel with a little chart
    const easel=new T.Group();easel.position.set(2.1,0,.9);easel.rotation.y=-.5;g.add(easel);
    [-.4,.4].forEach(px=>{const l=box(.07,1.7,.07,COL.woodDark,px,.8,0);l.rotation.x=-.12;easel.add(l);});
    easel.add(box(1.25,.9,.06,COL.white,0,1.35,.1));
    [[-.35,.3],[-.05,.55],[.25,.42]].forEach(([bx,h])=>easel.add(box(.18,h,.04,COL.accent,bx,1.0+h/2,.15)));
    // flag
    g.add(box(.07,2.4,.07,COL.ink,-1.4,2.1,-.8));
    const fg=new T.PlaneGeometry(.75,.42);fg.translate(.375,0,0);
    g.add(mesh(fg,flat(COL.accent,{side:T.DoubleSide}),-1.4,3.05,-.8));
  }

  // 5. RAVE.EXE: a wooden desk on the beach with a beige retro computer on it; a chrome donut spins on its blue screen
  let raveDonut=null;
  {
    const a=-2.1,r=rOf(a)*.74,x=Math.cos(a)*r,z=Math.sin(a)*r;
    const g=landmark('rave',x,z,{hitGeo:new T.BoxGeometry(6.4,6.6,5),hitY:2.6,labelY:6.6,focusY:2.8,dist:25,elev:.32});
    faceOut(g,x,z);
    const BEIGE=0xE9E2CF,BEIGE_D=0xCFC6AE,TOP=2.1;
    // desk: top, four legs, a drawer pedestal and a back rail
    g.add(box(5.8,.24,3.2,COL.wood,0,TOP,0));
    [[-2.65,-1.35],[2.65,-1.35],[-2.65,1.35],[2.65,1.35]].forEach(([lx,lz])=>g.add(box(.24,TOP,.24,COL.woodDark,lx,TOP/2,lz)));
    g.add(box(1.7,1.6,2.8,COL.wood,1.9,1.18,0));
    [.75,1.4].forEach(dy=>{g.add(box(1.5,.5,.06,COL.woodDark,1.9,dy+.05,1.42));g.add(box(.4,.07,.08,0xC9CED6,1.9,dy+.05,1.47));});
    g.add(box(5.2,.18,.12,COL.woodDark,0,.55,-1.35));
    const y0=TOP+.12;
    // computer: desktop unit, monitor on top, keyboard in front
    g.add(box(3,.6,2,BEIGE,-.3,y0+.3,-.35));
    g.add(box(1,.07,.06,0x8C8574,-1.1,y0+.32,.66));                   // floppy slot
    g.add(box(2.6,2.1,1.8,BEIGE,-.3,y0+1.65,-.45));                   // monitor
    g.add(box(2.3,1.8,.1,BEIGE_D,-.3,y0+1.68,.46));                    // bezel
    const raveScreen=new T.MeshStandardMaterial({color:0x0B2A6B,emissive:0x1F5FD6,emissiveIntensity:.75,flatShading:true,roughness:.3});
    g.add(mesh(new T.BoxGeometry(1.95,1.45,.05),raveScreen,-.3,y0+1.72,.53));
    for(let k=0;k<3;k++)g.add(box(1.85,.03,.02,0x36C5E0,-.3,y0+1.18+k*.12,.56));  // neon grid lines
    raveDonut=mesh(new T.TorusGeometry(.26,.12,8,14),flat(0xE6E9EE,{metalness:.6,roughness:.25}),-.3,y0+1.85,.68);
    g.add(raveDonut);
    [0xE5484D,0xF5A623,0x5BC46A,0x36C5E0].forEach((c,i)=>g.add(box(.06,.045,.03,c,-1.3,y0+.92-i*.045,.52))); // rainbow badge
    g.add(box(2.6,.12,.8,BEIGE,-.3,y0+.06,1.05));                      // keyboard
    for(let k=0;k<3;k++)g.add(box(2.3,.04,.16,BEIGE_D,-.3,y0+.14,.8+k*.22));
    g.add(box(.35,.1,.5,BEIGE,1.55,y0+.05,1.05));                      // mouse
    // a speaker on the desk and a stool in front of it
    g.add(box(.6,1,.6,COL.ink,2.2,y0+.5,-.6));
    g.add(mesh(new T.CylinderGeometry(.2,.2,.04,10),flat(0x555B63),2.2,y0+.6,-.29).rotateX(Math.PI/2));
    g.add(mesh(new T.CylinderGeometry(.75,.75,.18,10),flat(COL.accent),-.3,1.25,2.4));
    g.add(mesh(new T.CylinderGeometry(.1,.1,1.15,6),flat(COL.ink),-.3,.6,2.4));
    g.add(mesh(new T.CylinderGeometry(.55,.55,.08,10),flat(COL.ink),-.3,.04,2.4));
  }
  // 6. Chroma Kei: a standing manga panel on the western knoll, Kei bursting out of its frame. It steps
  //    through the nine stolen colours and turns on its pole to face whoever is sailing past
  const KEI_COLORS=[0xE5402C,0xFF8A1C,0xFFD400,0x35AD45,0x2F86E8,0x5A46B8,0xA244C8,0xF4F2EA,0x2B2633];
  let keiPaint,keiPanel,keiSign;
  {
    const x=-9.6,z=1.6,INK=0x17131D;
    const g=landmark('chroma',x,z,{hitGeo:new T.CylinderGeometry(2.5,2.5,7.2,10),hitY:3.4,labelY:6.9,focusY:2.9,dist:23,elev:.3,radial:false});
    keiSign=g;g.rotation.y=-2.1;
    // the panel hangs above the highest ground anywhere under it, so the hill never cuts into it
    let top=-9;for(let r=0;r<=3.3;r+=.3)for(let a=0;a<24;a++)top=Math.max(top,ground(x+Math.cos(a*Math.PI/12)*r,z+Math.sin(a*Math.PI/12)*r));
    const lift=top-g.position.y+.3;
    g.add(mesh(new T.CylinderGeometry(.17,.17,lift+1.2,10),flat(INK),0,(lift+1.2)/2-1,0));
    const p=keiPanel=new T.Group();p.position.y=lift;g.add(p);
    const quad=q=>{const h=new T.Shape();q.forEach((v,k)=>h[k?'lineTo':'moveTo'](v[0],v[1]));h.closePath();return h;};
    const OUT=[[-2.3,0],[2.22,.12],[2.4,4.14],[-2.14,3.86]],INNER=[[-2.05,.28],[1.98,.38],[2.12,3.86],[-1.9,3.62]];
    const slab=new T.ExtrudeGeometry(quad(OUT),{depth:.36,bevelEnabled:false});slab.translate(0,0,-.18);
    p.add(new T.Mesh(slab,flat(INK)));
    const paint=c=>new T.MeshBasicMaterial({color:c,toneMapped:false});
    keiPaint=paint(KEI_COLORS[0]);
    const art=file=>{const t=new T.TextureLoader().load(file);if(T.SRGBColorSpace)t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
      return new T.MeshBasicMaterial({map:t,transparent:true,alphaTest:.04,toneMapped:false});};
    const bg=new T.Mesh(new T.ShapeGeometry(quad(INNER)),keiPaint);bg.position.z=.2;p.add(bg);
    p.add(mesh(new T.PlaneGeometry(5.6,5.6),art('img/kei_icon.webp'),0,2.8,.25));
  }
  progress(.6);await nextFrame();

  // ---------------------------------------------------------------- rocks and trees
  {
    for(let i=0;i<14;i++){
      const a=hash(i*3.3)*Math.PI*2,u=.93+hash(i*5.1)*.14,r=rOf(a)*u,x=Math.cos(a)*r,z=Math.sin(a)*r;
      if(Object.values(LM).some(l=>Math.hypot(l.group.position.x-x,l.group.position.z-z)<4.5))continue;
      const s=.5+hash(i*7.7)*.9;
      const m=mesh(new T.DodecahedronGeometry(s,0),flat(COL.rock),x,ground(x,z)-.1,z);
      m.rotation.set(hash(i)*3,hash(i+1)*3,0);m.scale.y=.7;island.add(m);
    }
    const trunk=new T.CylinderGeometry(.12,.17,1,5),crowns=[new T.ConeGeometry(.9,2,6),new T.IcosahedronGeometry(.9,0)];
    let placed=0;
    for(let i=0;i<80&&placed<18;i++){
      const a=hash(i*1.31+.2)*Math.PI*2,u=.18+hash(i*2.71)*.55,r=rOf(a)*u,x=Math.cos(a)*r,z=Math.sin(a)*r;
      if(Object.values(LM).some(l=>Math.hypot(l.group.position.x-x,l.group.position.z-z)<(l.id==='rave'?5.4:4.6)))continue;
      const y=ground(x,z);if(y<1.1)continue;
      const t=new T.Group();t.position.set(x,y,z);const s=.75+hash(i*9.1)*.6;t.scale.setScalar(s);
      t.add(mesh(trunk,flat(COL.woodDark),0,.5,0));
      const k=placed%3===0?1:0;
      t.add(mesh(crowns[k],flat(k?COL.hillLo:COL.hillHi),0,k?1.6:1.85,0));
      island.add(t);placed++;
    }
  }
  progress(.75);await nextFrame();

  // ---------------------------------------------------------------- sea around the island
  // Uses the hero's sea materials, so the hero sea can hand over to it without a seam.
  const ISEA=440,ISEG=narrow()?72:136;
  const iseaGeo=new T.PlaneGeometry(ISEA,ISEA,ISEG,ISEG);
  const isea=new T.Mesh(iseaGeo,S.sea.material),igrid=new T.Mesh(iseaGeo,S.grid.material);
  isea.rotation.x=igrid.rotation.x=-Math.PI/2;igrid.renderOrder=1;
  isea.visible=igrid.visible=false;scene.add(isea);scene.add(igrid);
  const heroCol={sea:S.sea.material.color.clone(),grid:S.grid.material.color.clone(),op:S.grid.material.opacity,
    fogN:scene.fog.near,fogF:scene.fog.far,fov:cam.fov,far:cam.far};
  // #BCD2EA on screen: the scene's lights brighten a surface by about 1.13x, so the base colour is pre-darkened
  const isleCol={sea:new T.Color(0xA6BAD0),grid:new T.Color(0x3F74AE),op:.5};
  function seaBlend(k){
    S.sea.material.color.copy(heroCol.sea).lerp(isleCol.sea,k);
    S.grid.material.color.copy(heroCol.grid).lerp(isleCol.grid,k);
    S.grid.material.opacity=lerp(heroCol.op,isleCol.op,k);
  }

  // ---------------------------------------------------------------- DOM: pins and panel
  const page=document.getElementById('island');
  const content=buildContent();
  const pinList=el('ol','isl-pins');pinList.setAttribute('aria-label','Island landmarks');pinList.hidden=true;
  const pins={};
  ORDER.forEach((id,i)=>{
    const li=el('li'),b=el('button','isl-pin');b.type='button';b.dataset.id=id;
    b.innerHTML=`<span class="n">${i+1}</span> <span class="t"></span><span class="s" aria-hidden="true"></span>`;
    b.querySelector('.t').textContent=NAMES[id];b.querySelector('.s').textContent=SHORT[id];
    b.addEventListener('click',()=>{location.hash='#'+id;});
    li.append(b);pinList.append(li);pins[id]=b;
  });
  const panel=el('aside','isl-panel');panel.hidden=true;
  panel.setAttribute('role','region');panel.setAttribute('aria-labelledby','isl-title');
  panel.innerHTML='<div class="isl-top"><span class="isl-count"></span><button type="button" class="isl-close" aria-label="Close and return to the island overview"><svg class="i" aria-hidden="true"><use href="#i-x"/></svg></button></div><div class="isl-scroll"></div>';
  const scroller=panel.querySelector('.isl-scroll'),countEl=panel.querySelector('.isl-count');
  panel.querySelector('.isl-close').addEventListener('click',()=>{location.hash='#island';});
  const hint=el('div','isl-orbit-hint');hint.hidden=true;hint.setAttribute('aria-hidden','true');
  hint.innerHTML='<svg viewBox="0 0 48 24" class="isl-orbit-ico"><path d="M6 12c0-4 8-7 18-7s18 3 18 7-8 7-18 7"/><path d="m28 15-4 4 4 4"/></svg><span></span>';
  const touch=matchMedia('(hover:none)').matches;
  hint.querySelector('span').textContent=touch?'Swipe to sail around the island':'Drag with your mouse to sail around the island';
  const hideHint=()=>{if(!hint.hidden){hint.classList.add('gone');setTimeout(()=>{hint.hidden=true;},400);}};
  page.append(pinList,panel,hint);

  function renderPanel(id){
    const c=content[id]||{title:NAMES[id]},i=ORDER.indexOf(id);
    scroller.textContent='';
    if(c.kicker)scroller.append(el('div','kicker',c.kicker));
    const h=el('h2',null,c.title);h.id='isl-title';h.tabIndex=-1;scroller.append(h);
    if(c.img){
      const im=el('img','isl-img');im.src=c.img.src;im.alt=c.img.alt;im.loading='lazy';im.decoding='async';
      if(c.img.w){im.width=+c.img.w;im.height=+c.img.h;}
      scroller.append(im);
    }
    if(c.summary){const s=c.summary.cloneNode(true);s.className='isl-sum';scroller.append(s);}
    if(c.extra)scroller.append(c.extra.cloneNode(true));
    if(c.facts)scroller.append(c.facts.cloneNode(true));
    if(c.stats&&c.stats.length){const g=el('div','isl-stats');c.stats.forEach(s=>g.append(s.cloneNode(true)));scroller.append(g);}
    if(c.tags)scroller.append(c.tags.cloneNode(true));
    if(c.links&&c.links.length){const g=el('div','isl-links');c.links.forEach(a=>g.append(a.cloneNode(true)));scroller.append(g);}
    // previous / next landmark
    const nav=el('nav','isl-nav');nav.setAttribute('aria-label','Previous and next landmark');
    const N=ORDER.length,prev=ORDER[(i+N-1)%N],next=ORDER[(i+1)%N];
    const pa=el('a','isl-prev');pa.href='#'+prev;pa.innerHTML='<span aria-hidden="true">←</span> ';pa.append(`${ORDER.indexOf(prev)+1} ${NAMES[prev]}`);
    pa.setAttribute('aria-label',`Previous landmark: ${NAMES[prev]}`);
    const na=el('a','isl-next');na.href='#'+next;na.append(`${ORDER.indexOf(next)+1} ${NAMES[next]}`);na.insertAdjacentHTML('beforeend',' <span aria-hidden="true">→</span>');
    na.setAttribute('aria-label',`Next landmark: ${NAMES[next]}`);
    nav.append(pa,el('span','isl-of',`${i+1} of ${ORDER.length}`),na);
    scroller.append(nav);
    countEl.textContent=`${i+1} of ${ORDER.length}`;
    scroller.scrollTop=0;
  }

  // ---------------------------------------------------------------- controls
  const controls=new T.OrbitControls(cam,canvas);
  controls.enabled=false;controls.enablePan=false;controls.enableDamping=true;controls.dampingFactor=.08;
  controls.minDistance=14;controls.maxDistance=110;
  controls.minPolarAngle=.12;controls.maxPolarAngle=Math.PI*.43;   // never below the sea
  controls.rotateSpeed=.6;controls.zoomSpeed=.8;
  controls.autoRotateSpeed=.45;
  let touched=false;
  controls.addEventListener('start',()=>{touched=true;controls.autoRotate=false;hideHint();});

  // ---------------------------------------------------------------- state
  const R=34;                                   // the sailboat's circle around the island
  const C=V(),P0=V(),tmp=V(),tmp2=V(),look=V(),boatPos=V();
  let active=false,state='off',u=0,phi=0,dirS=1,yaw0=0,speed=1.6;
  let enterT0=0;
  const camFrom=V(),lookFrom=V(),startOff=V(),chasePos=V(),chaseLook=V(),ovPos=V(),ovTarget=V();
  let fl=null,vo=0,openId=null,homePos=V(),homeTarget=V(),onArrive=null,arrived=false,pending=undefined;
  const fov=()=>narrow()?60:45;
  const headerEl=document.querySelector('header.site');

  function poseAround(target,az,dist,polar,outPos){
    outPos.set(target.x+Math.cos(az)*Math.sin(polar)*dist,target.y+Math.cos(polar)*dist,target.z+Math.sin(az)*Math.sin(polar)*dist);
    return outPos;
  }
  function framing(lm,outPos,outTarget){
    outTarget.copy(lm.focus).add(C);
    let az;
    if(lm.radial)az=Math.atan2(lm.focus.z,lm.focus.x);
    else az=Math.atan2(cam.position.z-C.z,cam.position.x-C.x);
    const d=lm.dist*(narrow()?1.5:1);
    poseAround(outTarget,az,d,Math.PI/2-lm.elev,outPos);
  }

  function viewOffset(){
    const W=innerWidth,H=innerHeight;
    if(vo<=.001){if(cam.view&&cam.view.enabled)cam.clearViewOffset();return;}
    if(W<600){
      // phones: centre the landmark in the strip between the header and the bottom sheet
      const top=headerEl?headerEl.getBoundingClientRect().bottom:0,sheet=H*.28;
      cam.setViewOffset(W,H,0,(H/2-(top+sheet)/2)*vo,W,H);
    }else cam.setViewOffset(W,H,Math.min(520,W)/2*vo,0,W,H);
  }

  function flyTo(toPos,toTarget,vo1,done,dur){
    const from={pos:cam.position.clone(),target:controls.target.clone(),vo};
    if(state==='fly'&&fl)from.target.copy(fl.cur);
    fl={t0:performance.now(),dur:dur||1300,u:0,from,toPos:toPos.clone(),toT:toTarget.clone(),vo1,done,cur:from.target.clone()};
    state='fly';controls.enabled=false;controls.autoRotate=false;
    if(reduce.matches)flyStep(0,true);
  }
  function flyStep(dt,instant){
    fl.u=instant?1:Math.min(1,(performance.now()-fl.t0)/fl.dur);
    const e=easeIO(fl.u),f=fl.from;
    // move around the island on a cylinder so the camera never cuts through the hill
    const a0=Math.atan2(f.pos.z-C.z,f.pos.x-C.x),a1=Math.atan2(fl.toPos.z-C.z,fl.toPos.x-C.x);
    let da=a1-a0;da=Math.atan2(Math.sin(da),Math.cos(da));
    const r0=Math.hypot(f.pos.x-C.x,f.pos.z-C.z),r1=Math.hypot(fl.toPos.x-C.x,fl.toPos.z-C.z);
    const a=a0+da*e,r=lerp(r0,r1,e),y=lerp(f.pos.y,fl.toPos.y,e)+Math.sin(Math.PI*e)*Math.min(6,Math.abs(da)*5);
    cam.position.set(C.x+Math.cos(a)*r,y,C.z+Math.sin(a)*r);
    fl.cur.copy(f.target).lerp(fl.toT,e);
    cam.lookAt(fl.cur);
    vo=lerp(f.vo,fl.vo1,e);
    if(fl.u>=1){
      state='free';controls.target.copy(fl.toT);controls.enabled=true;
      controls.autoRotate=!openId&&!touched&&!reduce.matches;
      controls.update();
      const d=fl.done;fl=null;if(d)d();
    }
  }

  function setFog(k){scene.fog.near=lerp(heroCol.fogN,95,k);scene.fog.far=lerp(heroCol.fogF,270,k);}

  function enterStep(dt){
    u=reduce.matches?1:Math.min(1,(performance.now()-enterT0)/1500);
    const bp=S.boat.position,by=S.boat.rotation.y,bf=tmp.set(Math.cos(by),0,-Math.sin(by));
    // chase: behind the boat and a little to the outside of its circle
    const ox=bp.x-C.x,oz=bp.z-C.z,ol=Math.hypot(ox,oz)||1;
    chasePos.copy(bp).addScaledVector(bf,-15);chasePos.x+=ox/ol*6;chasePos.z+=oz/ol*6;chasePos.y=5.5;
    chaseLook.copy(bp).addScaledVector(bf,12);chaseLook.y=1.4;
    if(u<.42){
      // swing around the boat (not through it) from the hero view to the chase view
      const e=easeIO(u/.42);
      const a0=Math.atan2(startOff.z,startOff.x),a1=Math.atan2(chasePos.z-bp.z,chasePos.x-bp.x);
      let da=a1-a0;da=Math.atan2(Math.sin(da),Math.cos(da));
      const r=lerp(Math.hypot(startOff.x,startOff.z),Math.hypot(chasePos.x-bp.x,chasePos.z-bp.z),e),a=a0+da*e;
      cam.position.set(bp.x+Math.cos(a)*r,lerp(startOff.y,chasePos.y,e),bp.z+Math.sin(a)*r);
      look.copy(lookFrom).lerp(chaseLook,e);
    }else{
      const e=easeIO((u-.42)/.58);
      cam.position.copy(chasePos).lerp(ovPos,e);cam.position.y+=Math.sin(Math.PI*e)*6;
      look.copy(chaseLook).lerp(ovTarget,e);
    }
    cam.lookAt(look);
    seaBlend(ss(0,.5,u));
    setFog(ss(.3,1,u));
    cam.fov=lerp(heroCol.fov,fov(),ss(.3,1,u));cam.updateProjectionMatrix();
    if(u>=.55&&!isea.visible){isea.visible=igrid.visible=true;S.sea.visible=S.grid.visible=false;}
    speed=lerp(7,1.6,ss(0,1,u));
    if(u>=1){
      state='free';arrived=true;
      controls.target.copy(ovTarget);controls.enabled=true;
      controls.autoRotate=!touched&&!reduce.matches;controls.enableDamping=!reduce.matches;
      controls.update();
      pinList.hidden=false;
      if(!touched){hint.classList.remove('gone');hint.hidden=false;}
      const cb=onArrive;onArrive=null;if(cb)cb();
      if(pending!==undefined){const p=pending;pending=undefined;go(p);}
    }
  }

  // ---------------------------------------------------------------- per-frame hook (called by the hero's draw loop)
  const clouds=S.clouds||[];
  const hook={
    boatPose(t,dt){
      phi+=dirS*speed/R*dt;
      boatPos.set(C.x+Math.cos(phi)*R,0,C.z+Math.sin(phi)*R);
      const dx=-Math.sin(phi)*dirS,dz=Math.cos(phi)*dirS;
      return {pos:boatPos,yaw:Math.atan2(-dz,dx)};
    },
    placeSea(){ // false: let the hero keep its sea under the boat until the hand-over
      if(!isea.visible)return false;
      isea.position.set(C.x,0,C.z);igrid.position.set(C.x,.02,C.z);return true;
    },
    update(t,dt){
      // DJ stage: 124 BPM, the lit panel steps along the row on every beat
      const beat=t*124/60,step=Math.floor(beat)%4,env=Math.pow(1-(beat%1),2.2);
      djPanels.forEach((m,i)=>{m.emissiveIntensity=reduce.matches?.9:(i===step?.35+env*2.4:.3);});
      // RAVE.EXE: the chrome donut spins on the blue screen
      if(!reduce.matches)raveDonut.rotation.set(t*1.3,t*.9,0);
      // Chroma Kei: the panel keeps facing the camera, so it is never seen edge-on
      keiSign.rotation.y=Math.atan2(cam.position.x-island.position.x-keiSign.position.x,cam.position.z-island.position.z-keiSign.position.z);
      // a new colour every beat of the show, and the panel pops as it lands
      if(!reduce.matches){
        const n=Math.floor(t/1.6),k=t%1.6,j=Math.exp(-k*5);
        keiPaint.color.setHex(KEI_COLORS[n%KEI_COLORS.length]);
        keiPanel.scale.setScalar(1+.07*j*Math.cos(k*15));keiPanel.rotation.z=.03*j*Math.sin(k*18)*(n%2?1:-1);
      }
      if(beam&&!reduce.matches)beam.rotation.y=t*.9;
      clouds.forEach((c,i)=>{
        const a=i*.9+t*.006,rr=78+(i%3)*14;
        c.position.set(C.x+Math.cos(a)*rr,24+(i%4)*3,C.z+Math.sin(a)*rr);
      });
    },
    camera(c,pos,yaw,hC,t,dt){
      if(state==='enter')enterStep(dt);
      else if(state==='fly')flyStep(dt);
      else if(state==='free')controls.update();
      viewOffset();
    },
    after(){updatePins();}
  };

  // ---------------------------------------------------------------- pins follow their landmarks
  const pv=V(),placed=[];
  function updatePins(){
    if(pinList.hidden)return;
    const W=innerWidth,H=innerHeight,list=[];
    // phones: with a case study open there's only a thin strip above the sheet, and the sheet already names
    // the landmark, so the pins step aside and leave the landmark in view
    const solo=narrow()&&openId;
    ORDER.forEach(id=>{
      const lm=LM[id],b=pins[id];
      if(solo){b.style.visibility='hidden';return;}
      pv.copy(lm.anchor).add(C);
      const dCam=pv.distanceTo(cam.position);
      pv.project(cam);
      const on=pv.z<1&&pv.x>-1.15&&pv.x<1.15&&pv.y>-1.15&&pv.y<1.3;
      b.style.visibility=on?'':'hidden';
      if(!on)return;
      list.push({b,x:(pv.x+1)/2*W,y:(1-pv.y)/2*H,d:dCam,w:b.offsetWidth||120,h:b.offsetHeight||44});
    });
    // keep every pin below the floating header and above the bottom buttons
    const minY=(headerEl?headerEl.getBoundingClientRect().bottom:0)+10+12,maxY=H-84;
    const fit=(p,y)=>clamp(y,minY+p.h,Math.max(minY+p.h,maxY));
    const clash=(p,y)=>placed.find(q=>Math.abs(q.x-p.x)<(q.w+p.w)/2+6&&Math.abs(q.y-y)<(q.h+p.h)/2+4);
    // with Chroma Kei open, a label that would land on the drawing steps aside until the panel closes
    if(openId==='chroma'){
      const spot=y=>{pv.copy(LM.chroma.anchor).add(C);pv.y+=y;pv.project(cam);return[(pv.x+1)/2*W,(1-pv.y)/2*H];};
      const[ax,top]=spot(-.5),[,low]=spot(-6.4),half=(low-top)*.55;
      for(let i=list.length;i--;){const p=list[i];
        if(p.b!==pins.chroma&&Math.abs(p.x-ax)<half+p.w/2&&p.y-12>top&&p.y-12-p.h<low){p.b.style.visibility='hidden';list.splice(i,1);}}
    }
    // nearest pins keep their spot; a pin that would cover another moves just above it, or below it near the header
    list.sort((a,b)=>a.d-b.d);placed.length=0;
    list.forEach(p=>{
      let y=fit(p,p.y);
      for(let guard=0;guard<8;guard++){
        const hit=clash(p,y);if(!hit)break;
        const up=hit.y-(hit.h+p.h)/2-6,down=hit.y+(hit.h+p.h)/2+6;
        y=(up-p.h>=minY&&!clash(p,up))?up:(clash(p,down)&&up-p.h>=minY?up:fit(p,down));
      }
      p.y=y;placed.push(p);
      p.b.style.transform=`translate3d(${p.x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,calc(-100% - 12px))`;
      p.b.style.zIndex=String(1000-Math.round(p.d));
    });
  }

  // ---------------------------------------------------------------- picking landmarks in 3D
  const ray=new T.Raycaster(),ndc=new T.Vector2();
  const hits=ORDER.map(id=>LM[id].hit);
  function pick(e){
    const r=canvas.getBoundingClientRect();
    ndc.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
    ray.setFromCamera(ndc,cam);
    const h=ray.intersectObjects(hits,false)[0];
    return h?h.object.userData.id:null;
  }
  let down=null,hoverQueued=false,lastMove=null;
  canvas.addEventListener('pointerdown',e=>{if(active)down={x:e.clientX,y:e.clientY,t:performance.now()};});
  canvas.addEventListener('pointerup',e=>{
    if(!active||!down||!arrived)return;
    const moved=Math.hypot(e.clientX-down.x,e.clientY-down.y),dtm=performance.now()-down.t;down=null;
    if(moved>7||dtm>700)return;
    const id=pick(e);if(id)location.hash='#'+id;
  });
  canvas.addEventListener('pointermove',e=>{
    if(!active||e.pointerType!=='mouse'||e.buttons)return;
    lastMove=e;if(hoverQueued)return;hoverQueued=true;
    requestAnimationFrame(()=>{hoverQueued=false;if(active&&lastMove)canvas.style.cursor=arrived&&pick(lastMove)?'pointer':'grab';});
  });

  document.addEventListener('keydown',e=>{
    if(!active||e.key!=='Escape'||!openId||document.querySelector('dialog[open]'))return;
    e.preventDefault();location.hash='#island';
  });
  addEventListener('resize',()=>{if(active&&state!=='enter'){cam.fov=fov();cam.updateProjectionMatrix();}});

  // ---------------------------------------------------------------- open / close
  function open(id){
    const lm=LM[id];if(!lm)return;
    if(!openId){homePos.copy(cam.position);homeTarget.copy(controls.target);}
    const prevId=openId;openId=id;hideHint();
    ORDER.forEach(k=>pins[k].setAttribute('aria-current',String(k===id)));
    renderPanel(id);
    panel.hidden=false;
    if(!prevId){panel.classList.remove('in');void panel.offsetWidth;panel.classList.add('in');}
    const t=document.getElementById('isl-title');if(t)t.focus({preventScroll:true});
    const p=V(),tg=V();framing(lm,p,tg);flyTo(p,tg,1);
  }
  function close(){
    const id=openId;if(!id)return;
    openId=null;panel.hidden=true;
    ORDER.forEach(k=>pins[k].setAttribute('aria-current','false'));
    flyTo(homePos,homeTarget,0);
    updatePins();   // un-hide the pins first so focus can return to this one
    if(pins[id])pins[id].focus({preventScroll:true});
  }
  function go(id){
    if(!arrived){pending=id;return;}
    if(!id||!LM[id]){close();return;}
    if(id!==openId)open(id);
  }

  progress(1);

  return {
    enter(o){
      active=true;arrived=false;pending=undefined;onArrive=o&&o.onArrive;
      state='enter';u=0;openId=null;panel.hidden=true;pinList.hidden=true;vo=0;
      ORDER.forEach(k=>pins[k].setAttribute('aria-current','false'));
      // place the island beside the boat, so the boat is already on its circle and heading along it
      P0.copy(S.boat.position);P0.y=0;yaw0=S.boat.rotation.y;
      const f=V(Math.cos(yaw0),0,-Math.sin(yaw0)),n=V(Math.sin(yaw0),0,Math.cos(yaw0));
      C.copy(P0).addScaledVector(n,R);
      island.position.copy(C);island.visible=true;
      phi=Math.atan2(P0.z-C.z,P0.x-C.x);
      dirS=(-Math.sin(phi)*f.x+Math.cos(phi)*f.z)>=0?1:-1;
      speed=reduce.matches?0:7;
      camFrom.copy(cam.position);cam.getWorldDirection(tmp);lookFrom.copy(cam.position).addScaledVector(tmp,20);
      startOff.copy(cam.position).sub(S.boat.position);enterT0=performance.now();
      // first view: low over the water, from the side the boat sails in on (not a bird's-eye view)
      ovTarget.set(C.x,4.6,C.z);   // aim a little above the island so it sits lower, leaving room for the pins
      const az=Math.atan2(P0.z-C.z,P0.x-C.x)+dirS*.35;
      poseAround(ovTarget,az,narrow()?74:60,1.22,ovPos);
      cam.far=700;cam.updateProjectionMatrix();
      S.buoys.forEach(b=>b.visible=false);
      controls.enabled=false;controls.autoRotate=false;
      window.__islandHook=hook;
    },
    leave(){ // exit animation: pins and panel go, the camera pulls up and away from the island
      if(!active)return;
      hideHint();pinList.hidden=true;panel.hidden=true;openId=null;
      const out=V(cam.position.x-C.x,0,cam.position.z-C.z).normalize();
      const to=cam.position.clone().addScaledVector(out,28);to.y+=24;
      flyTo(to,V(C.x,2,C.z),0,null,900);
    },
    exit(){
      active=false;state='off';window.__islandHook=null;arrived=false;pending=undefined;
      controls.enabled=false;controls.autoRotate=false;
      openId=null;panel.hidden=true;pinList.hidden=true;hint.hidden=true;fl=null;vo=0;
      island.visible=false;isea.visible=igrid.visible=false;S.sea.visible=S.grid.visible=true;
      seaBlend(0);
      scene.fog.near=heroCol.fogN;scene.fog.far=heroCol.fogF;
      cam.clearViewOffset();cam.fov=heroCol.fov;cam.far=heroCol.far;cam.updateProjectionMatrix();
      S.buoys.forEach(b=>b.visible=true);
      canvas.style.cursor='';
      S.resetCam();
    },
    go,
    get arrived(){return arrived;}
  };
}};
})();
