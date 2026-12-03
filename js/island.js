/* Portfolio Island
   An explorable low-poly island where each landmark opens a case study.

   index.html loads this file on demand (never on the home page's first load) and calls
   PortfolioIsland.create(window.__sea3d, opts). The island is drawn into the hero's own
   three.js scene, so the hero sailboat can sail straight out to it and then circle it.

   All case-study text is read from the page's existing HTML (the Portfolio, Experience and
   "How I Build Products" sections) and cloned into the panel, so the island always says
   exactly what the list view says. Nothing is drawn as text in 3D. */
(function(){
'use strict';

const ORDER=['build','techno','nlp','senti','charts','harbor'];
const NAMES={build:'How I Build',techno:'Techno Blockz',nlp:'NLP for Social Determinants of Health',
  senti:'Review Sentiment Visualizer',charts:'Recreating Published Charts',harbor:'Experience'};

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
  // 1. How I Build: the "How I Build Products" section on the home page
  const sec=$$('#home section').find(s=>/How I Build Products/.test(txt($('h2',s))));
  if(sec){
    const steps=el('ol','isl-steps');
    $$('.card',sec).forEach(card=>{
      const li=el('li');
      li.append(el('h3',null,txt($('h3',card))));
      if($('.sub',card))li.append(el('p',null,txt($('.sub',card))));
      if($('.proof',card))li.append(el('p','proof',txt($('.proof',card))));
      steps.append(li);
    });
    C.build={kicker:txt($('.kicker',sec)),title:txt($('h2',sec)),summary:$('.lead',sec)?clean($('.lead',sec)):null,extra:steps,links:[],stats:[]};
  }
  // 2-5. Portfolio cards
  C.techno=projectContent('Techno Blockz');
  C.nlp=projectContent('NLP for Social',()=>({stats:$$('#case-study .metric').map(clean)}));
  C.senti=projectContent('Review Sentiment');
  C.charts=projectContent('Recreating Published',c=>{
    if(c.links.length)return {};
    const a=el('a','btn solid','View in portfolio →');a.href='#list';
    return {links:[a]};
  });
  // 6. Experience: a short summary of the roles, plus the Experience page and the résumé
  const ex=$('#experience');
  if(ex){
    const roles=el('ul','isl-roles');
    $$('.role',ex).forEach(r=>{
      const li=el('li');
      const head=el('div','isl-role-head');
      head.append(el('b',null,txt($('h3',r))),el('span','date',txt($('.date',r))));
      li.append(head,el('div','meta',txt($('.meta',r))));
      if($('.sum',r))li.append(el('p',null,txt($('.sum',r))));
      roles.append(li);
    });
    const page=el('a','btn solid','Open my Experience page');page.href='#experience';
    const cv=$('.hero-cta a',ex);
    const stat=$$('#skills .metric').find(m=>/internships/i.test(txt(m)));
    C.harbor={
      kicker:txt($('.page-hero .kicker',ex)),
      title:txt($('.page-hero h1',ex)),
      summary:$('.page-hero .lead',ex)?clean($('.page-hero .lead',ex)):null,
      extra:roles,
      stats:stat?[clean(stat)]:[],
      links:[page].concat(cv?asButtons([cv]).map(b=>{b.className='btn';return b;}):[])
    };
  }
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
  const UP=V(0,1,0);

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

  // 1. How I Build: three signal buoys in the water, one per step (discover, plan, measure)
  const buoys=[];
  {
    const a0=2.75,r=25,cx=Math.cos(a0)*r,cz=Math.sin(a0)*r;
    landmark('build',cx,cz,{y:0,hitGeo:new T.CylinderGeometry(5.2,5.2,5,12),hitY:1.5,labelY:4.6,focusY:1,dist:24,elev:.42});
    [-1,0,1].forEach((k,i)=>{
      const a=a0+k*.15,bx=Math.cos(a)*(r+k*k*.6),bz=Math.sin(a)*(r+k*k*.6);
      const b=new T.Group();
      b.add(mesh(new T.CylinderGeometry(.7,.95,1.1,8),flat(i===1?COL.white:COL.accent),0,.2,0));
      b.add(mesh(new T.CylinderGeometry(.74,.74,.22,8),flat(i===1?COL.accent:COL.white),0,.62,0));
      b.add(mesh(new T.CylinderGeometry(.07,.07,1.7,5),flat(COL.ink),0,1.5,0));
      const top=new T.Group();top.position.y=2.45;b.add(top);
      if(i===0){ // a lens: discovery and research
        const ring=mesh(new T.TorusGeometry(.32,.08,5,10),flat(COL.accent));top.add(ring);
        const handle=mesh(new T.CylinderGeometry(.06,.06,.4,5),flat(COL.ink),.3,-.3,0);handle.rotation.z=.8;top.add(handle);
      }else if(i===1){ // a pennant: strategy and roadmapping
        const s=new T.Shape();s.moveTo(0,.35);s.lineTo(.8,.12);s.lineTo(0,-.12);s.closePath();
        top.add(mesh(new T.ShapeGeometry(s),flat(COL.accent,{side:T.DoubleSide}),0,0,0));
      }else{ // bars: delivery and metrics
        [[-.24,.3],[0,.55],[.24,.42]].forEach(([bx2,h])=>top.add(box(.16,h,.16,COL.accent,bx2,h/2-.2,0)));
      }
      const lamp=mesh(new T.SphereGeometry(.13,6,4),flat(COL.soft,{emissive:0xEAF1F9,emissiveIntensity:.6}),0,2.05,0);b.add(lamp);
      b.userData={x:cx+(bx-cx),z:cz+(bz-cz),ph:i*1.7};
      b.position.set(bx-cx,0,bz-cz);
      LM.build.group.add(b);buoys.push(b);
    });
  }

  // 2. Techno Blockz: a beach DJ stage; four light panels pulse on the beat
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

  // 3. NLP for Social Determinants of Health: a research hut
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

  // 4. Review Sentiment Visualizer: a lighthouse with a rotating beam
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

  // 5. Recreating Published Charts: a cartographer's hut on top of the hill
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

  // 6. Experience: a harbor with a dock and moored boats
  const moored=[];
  {
    const a=-2.1,dir=V(Math.cos(a),0,Math.sin(a));
    let rs=8;while(rs<30&&ground(dir.x*rs,dir.z*rs)>.95)rs+=.25;
    const x=dir.x*(rs-.5),z=dir.z*(rs-.5);
    const g=landmark('harbor',x,z,{y:1.0,hitGeo:new T.BoxGeometry(9,4,12),hitY:.8,labelY:3.6,focusY:.4,dist:26,elev:.45});
    faceOut(g,x,z);
    g.add(box(1.9,.22,10.5,COL.wood,0,.05,5));
    g.add(box(5,.22,1.9,COL.wood,0,.05,10.2));
    for(let k=0;k<5;k++)[-.85,.85].forEach(px=>g.add(mesh(new T.CylinderGeometry(.11,.11,2.6,5),flat(COL.woodDark),px,-1.2,1.4+k*2.2)));
    [-2.3,2.3].forEach(px=>g.add(mesh(new T.CylinderGeometry(.13,.13,2.8,5),flat(COL.woodDark),px,-1.1,10.2)));
    // boathouse and crates on the shore
    g.add(box(2.6,1.6,2.2,0xF4EEE2,-2.6,.6,-.6));
    const r2=mesh(new T.ConeGeometry(2.1,1,4),flat(COL.rock),-2.6,1.9,-.6);r2.rotation.y=Math.PI/4;r2.scale.z=.85;g.add(r2);
    g.add(box(.6,.6,.6,COL.woodDark,1.5,.2,-.3));g.add(box(.5,.5,.5,COL.wood,1.6,.75,-.3));
    // moored boats
    const hs=new T.Shape();hs.moveTo(-1.5,.42);hs.lineTo(1.7,.42);hs.lineTo(1.1,-.25);hs.lineTo(-1.05,-.25);hs.closePath();
    const hg=new T.ExtrudeGeometry(hs,{depth:1.05,bevelEnabled:false});hg.translate(0,0,-.525);
    [[2.3,4.2,COL.white,COL.accent],[-2.4,7.6,COL.accent,COL.white]].forEach(([px,pz,hull,trim],i)=>{
      const b=new T.Group();
      b.add(new T.Mesh(hg,flat(hull)));
      b.add(box(3.1,.1,1.12,trim,.1,.32,0));
      b.add(box(1,.55,.8,i?COL.white:COL.soft,-.3,.7,0));
      if(i===0)b.add(box(.06,1.9,.06,COL.ink,.5,1.3,0));
      b.rotation.y=Math.PI/2+(i?.08:-.06);
      b.position.set(px,0,pz);b.userData={lx:px,lz:pz,ph:i*2.1};
      g.add(b);moored.push(b);
    });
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
      if(Object.values(LM).some(l=>Math.hypot(l.group.position.x-x,l.group.position.z-z)<(l.id==='harbor'?6:4.6)))continue;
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
    b.innerHTML=`<span class="n">${i+1}</span> <span class="t"></span>`;
    b.querySelector('.t').textContent=NAMES[id];
    b.addEventListener('click',()=>{location.hash='#'+id;});
    li.append(b);pinList.append(li);pins[id]=b;
  });
  const panel=el('aside','isl-panel');panel.hidden=true;
  panel.setAttribute('role','region');panel.setAttribute('aria-labelledby','isl-title');
  panel.innerHTML='<div class="isl-top"><span class="isl-count"></span><button type="button" class="isl-close" aria-label="Close and return to the island overview"><svg class="i" aria-hidden="true"><use href="#i-x"/></svg></button></div><div class="isl-scroll"></div>';
  const scroller=panel.querySelector('.isl-scroll'),countEl=panel.querySelector('.isl-count');
  panel.querySelector('.isl-close').addEventListener('click',()=>{location.hash='#island';});
  page.append(pinList,panel);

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
    const prev=ORDER[(i+5)%6],next=ORDER[(i+1)%6];
    const pa=el('a','isl-prev');pa.href='#'+prev;pa.innerHTML='<span aria-hidden="true">←</span> ';pa.append(`${ORDER.indexOf(prev)+1} ${NAMES[prev]}`);
    pa.setAttribute('aria-label',`Previous landmark: ${NAMES[prev]}`);
    const na=el('a','isl-next');na.href='#'+next;na.append(`${ORDER.indexOf(next)+1} ${NAMES[next]}`);na.insertAdjacentHTML('beforeend',' <span aria-hidden="true">→</span>');
    na.setAttribute('aria-label',`Next landmark: ${NAMES[next]}`);
    nav.append(pa,el('span','isl-of',`${i+1} of 6`),na);
    scroller.append(nav);
    countEl.textContent=`${i+1} of 6`;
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
  controls.addEventListener('start',()=>{touched=true;controls.autoRotate=false;});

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

  function flyTo(toPos,toTarget,vo1,done){
    const from={pos:cam.position.clone(),target:controls.target.clone(),vo};
    if(state==='fly'&&fl)from.target.copy(fl.cur);
    fl={t0:performance.now(),u:0,from,toPos:toPos.clone(),toT:toTarget.clone(),vo1,done,cur:from.target.clone()};
    state='fly';controls.enabled=false;controls.autoRotate=false;
    if(reduce.matches)flyStep(0,true);
  }
  function flyStep(dt,instant){
    fl.u=instant?1:Math.min(1,(performance.now()-fl.t0)/1300);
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
      buoys.forEach(b=>{
        const wx=C.x+LM.build.group.position.x+b.position.x,wz=C.z+LM.build.group.position.z+b.position.z;
        b.position.y=S.wave(wx,wz,t)-.15;
        b.rotation.set(Math.sin(t*1.2+b.userData.ph)*.1,b.userData.ph,Math.cos(t*1.05+b.userData.ph)*.09);
      });
      const hg=LM.harbor.group;
      moored.forEach(b=>{
        tmp2.set(b.userData.lx,0,b.userData.lz).applyAxisAngle(UP,hg.rotation.y).add(hg.position).add(C);
        b.position.y=S.wave(tmp2.x,tmp2.z,t)-hg.position.y+.05;
        b.rotation.z=Math.sin(t*1.1+b.userData.ph)*.06;
      });
      // DJ stage: 124 BPM, the lit panel steps along the row on every beat
      const beat=t*124/60,step=Math.floor(beat)%4,env=Math.pow(1-(beat%1),2.2);
      djPanels.forEach((m,i)=>{m.emissiveIntensity=reduce.matches?.9:(i===step?.35+env*2.4:.3);});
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
    ORDER.forEach(id=>{
      const lm=LM[id],b=pins[id];
      pv.copy(lm.anchor).add(C);
      const dCam=pv.distanceTo(cam.position);
      pv.project(cam);
      const on=pv.z<1&&pv.x>-1.15&&pv.x<1.15&&pv.y>-1.15&&pv.y<1.3;
      b.style.visibility=on?'':'hidden';
      if(!on)return;
      list.push({b,x:(pv.x+1)/2*W,y:(1-pv.y)/2*H,d:dCam,w:b.offsetWidth||120,h:b.offsetHeight||44});
    });
    // nearest pins keep their spot; a pin that would cover another is lifted above it
    list.sort((a,b)=>a.d-b.d);placed.length=0;
    list.forEach(p=>{
      let y=p.y;
      for(let guard=0;guard<6;guard++){
        const hit=placed.find(q=>Math.abs(q.x-p.x)<(q.w+p.w)/2+6&&Math.abs(q.y-y)<(q.h+p.h)/2+4);
        if(!hit)break;
        y=hit.y-(hit.h+p.h)/2-6;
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
    const prevId=openId;openId=id;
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
      ovTarget.set(C.x,1.5,C.z);
      const az=Math.atan2(P0.z-C.z,P0.x-C.x)-dirS*.55;
      poseAround(ovTarget,az,narrow()?86:66,.86,ovPos);
      cam.far=700;cam.updateProjectionMatrix();
      S.buoys.forEach(b=>b.visible=false);
      controls.enabled=false;controls.autoRotate=false;
      window.__islandHook=hook;
    },
    exit(){
      active=false;state='off';window.__islandHook=null;arrived=false;pending=undefined;
      controls.enabled=false;controls.autoRotate=false;
      openId=null;panel.hidden=true;pinList.hidden=true;fl=null;vo=0;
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
