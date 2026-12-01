/* Taev Luxe · 3D-образ на three.js (r147).
   Безголовый манекен с латунными деталями, костюм из объёмных оболочек со складками,
   шёлковый галстук, оксфорды со шнурками, лакированный подиум.
   API: Outfit3D.story(canvas) для скролл-истории и Outfit3D.viewer(canvas) для конструктора. */
(function(){
'use strict';
const T=window.THREE;
function glOK(){try{const c=document.createElement('canvas');return !!(c.getContext('webgl2')||c.getContext('webgl'))}catch(e){return false}}
if(!T||!glOK()){window.Outfit3D={ok:false};return}

const lum=h=>{const n=parseInt(h.slice(1),16);return .299*(n>>16)+.587*((n>>8)&255)+.114*(n&255)};
const lerp=(a,b,t)=>a+(b-a)*t, cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), sm=t=>{t=cl(t);return t*t*(3-2*t)};
const V2=(x,y)=>new T.Vector2(x,y), V3=(x,y,z)=>new T.Vector3(x,y,z);
const gauss=(x,m,s)=>{const d=(x-m)/s;return Math.exp(-d*d)};
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const ZS=.62;                                   /* овальное сечение торса */
const DPR=Math.min(devicePixelRatio||1,1.5);

/* ---------- профиль торса ---------- */
const TORSO=[V2(.158,.895),V2(.168,.96),V2(.152,1.05),V2(.149,1.1),V2(.168,1.21),V2(.184,1.31),V2(.19,1.4),V2(.18,1.465),V2(.13,1.5),V2(.072,1.517)];
const torsoPts=new T.SplineCurve(TORSO).getPoints(64);
function rAt(y){for(let i=0;i<torsoPts.length-1;i++){const a=torsoPts[i],b=torsoPts[i+1];if((y-a.y)*(y-b.y)<=0)return lerp(a.x,b.x,(y-a.y)/((b.y-a.y)||1))}return .1}
const shell=(f,from=0,extraBottom=null)=>{const p=torsoPts.slice(from).map(v=>V2(v.x*f,v.y));if(extraBottom)p.unshift(extraBottom);return p};
const front=(y,f)=>rAt(y)*f*ZS;

/* ---------- складки: смещение вершин ---------- */
/* оболочка вращения: радиальное смещение d(θ, y) в локальных координатах (до масштаба по z) */
function wrinkleLathe(geo,fn){
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),r=Math.hypot(x,z);if(r<1e-4)continue;
    const th=Math.atan2(x,z),d=fn(th,y,r),k=(r+d)/r;p.setX(i,x*k);p.setZ(i,z*k)}
  p.needsUpdate=true;geo.computeVertexNormals();return geo;
}
/* трубка: смещение по нормали, u вдоль рукава 0..1, a угол вокруг */
function wrinkleTube(geo,tubular,radial,fn){
  const p=geo.attributes.position,n=geo.attributes.normal;
  for(let i=0;i<p.count;i++){const u=Math.floor(i/(radial+1))/tubular,a=(i%(radial+1))/radial*Math.PI*2,d=fn(u,a);
    p.setXYZ(i,p.getX(i)+n.getX(i)*d,p.getY(i)+n.getY(i)*d,p.getZ(i)+n.getZ(i)*d)}
  p.needsUpdate=true;geo.computeVertexNormals();return geo;
}

/* ---------- текстуры ---------- */
const texCache={};
function canvasTex(key,w,draw,srgb=true){
  if(texCache[key])return texCache[key];
  const c=document.createElement('canvas');c.width=c.height=w;const x=c.getContext('2d');draw(x,w);
  const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;if(srgb)t.encoding=T.sRGBEncoding;
  return texCache[key]=t;
}
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
function grain(x,w,amp){const d=x.getImageData(0,0,w,w),a=d.data;for(let i=0;i<a.length;i+=4){const n=(rnd()-.5)*amp;a[i]+=n;a[i+1]+=n;a[i+2]+=n}x.putImageData(d,0,0)}
function fabricTex(pat,hex){
  return canvasTex('f'+pat+hex,256,(x,w)=>{
    x.fillStyle=hex;x.fillRect(0,0,w,w);grain(x,w,9);
    const light=lum(hex)>150,line=light?'rgba(30,24,12,.30)':'rgba(240,232,214,.30)';
    x.fillStyle=line;x.strokeStyle=line;
    if(pat==='pin')for(let i=0;i<w;i+=32)x.fillRect(i,0,2,w);
    if(pat==='herr'){x.lineWidth=2;for(let yy=0;yy<w;yy+=16)for(let xx=0;xx<w;xx+=16){x.beginPath();x.moveTo(xx,yy+16);x.lineTo(xx+8,yy);x.lineTo(xx+16,yy+16);x.stroke()}}
    if(pat==='check'){for(let i=0;i<w;i+=64){x.fillRect(i,0,2,w);x.fillRect(0,i,w,2)}x.globalAlpha=.3;for(let i=32;i<w;i+=64){x.fillRect(i-5,0,10,w);x.fillRect(0,i-5,w,10)}x.globalAlpha=1}
  });
}
const weave=()=>canvasTex('weave',128,(x,w)=>{x.fillStyle='#808080';x.fillRect(0,0,w,w);x.strokeStyle='rgba(255,255,255,.35)';x.lineWidth=1;for(let i=-w;i<w*2;i+=4){x.beginPath();x.moveTo(i,0);x.lineTo(i+w,w);x.stroke()}grain(x,w,40)},false);
function tieTex(hex){
  return canvasTex('t'+hex,128,(x,w)=>{
    x.fillStyle=hex;x.fillRect(0,0,w,w);
    const c=new T.Color(hex),hi=c.clone().lerp(new T.Color(lum(hex)>150?'#3a2a12':'#c9a45c'),.32);
    x.save();x.translate(w/2,w/2);x.rotate(-Math.PI/4);x.fillStyle='#'+hi.getHexString();
    for(let i=-w;i<w;i+=32)x.fillRect(i,-w,4,w*2);x.restore();grain(x,w,8);
  });
}

/* ---------- материалы (кэш по ключу, чтобы смена образа не пересоздавала шейдеры) ---------- */
const matCache={};const mk=(k,f)=>matCache[k]||(matCache[k]=f());
/* ---------- ветер: ткань колышется волнами, как ковёр, пока вещь летит ---------- */
const WIND={uWT:{value:0},uWS:{value:0}};
const WKIND={cloth:['clamp((1.62-position.y)/0.85,0.25,1.0)','0.013'],shirt:['clamp((1.62-position.y)/0.85,0.2,1.0)','0.009'],tie:['clamp(-position.y/0.47,0.0,1.0)','0.022']};
function windify(mat,kind){
  const [wgt,amp]=WKIND[kind];
  mat.onBeforeCompile=sh=>{
    sh.uniforms.uWT=WIND.uWT;sh.uniforms.uWS=WIND.uWS;
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uWT;uniform float uWS;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      {float w=${wgt};float t=uWT;float A=${amp}*uWS*w;
       float rip=sin(position.y*11.0-t*5.2+position.x*7.0)*0.6+sin(position.y*23.0-t*7.9+position.z*9.0)*0.25+sin(position.x*13.0+t*3.1)*0.15;
       transformed+=normalize(objectNormal+vec3(0.0,0.0,0.35))*rip*A;
       transformed.x+=sin(t*1.7+position.y*3.5)*A*1.6*w;
       transformed.z+=cos(t*2.1+position.y*4.1)*A*2.2*w;}`);
  };
  mat.customProgramCacheKey=()=>'wind-'+kind;
  return mat;
}
function fabricMat(hex,pat,{velvet=false,rot=false,rep=[4,3]}={}){
  return mk(['fab',hex,pat,velvet,rot,rep].join('|'),()=>{
    let map=null;
    if(pat&&pat!=='solid'&&pat!=='velvet'){map=fabricTex(pat,hex).clone();map.needsUpdate=true;map.repeat.set(rep[0],rep[1]);if(rot){map.center.set(.5,.5);map.rotation=Math.PI/2}}
    const b=weave().clone();b.needsUpdate=true;b.repeat.set(rep[0]*6,rep[1]*6);
    const c=new T.Color(hex);if(lum(hex)>180)c.multiplyScalar(.9);
    return windify(new T.MeshPhysicalMaterial({color:map?0xffffff:c,map,bumpMap:b,bumpScale:.0016,roughness:velvet?.95:.84,metalness:0,
      sheen:velvet?1:.55,sheenRoughness:velvet?.35:.7,sheenColor:c.clone().lerp(new T.Color('#ffffff'),velvet?.5:.22),side:T.DoubleSide,envMapIntensity:.6}),'cloth');
  });
}
const brassMat=()=>mk('brass',()=>new T.MeshPhysicalMaterial({color:0xb8914f,metalness:1,roughness:.26,clearcoat:.4,envMapIntensity:1.5}));
const boneMat=()=>mk('bone',()=>new T.MeshPhysicalMaterial({color:0xe2dacb,roughness:.5,clearcoat:.25,clearcoatRoughness:.5,envMapIntensity:.8}));
const leatherMat=hex=>mk('lea'+hex,()=>new T.MeshStandardMaterial({color:new T.Color(hex),roughness:.42,metalness:0,envMapIntensity:.28}));
const soleMat=()=>mk('sole',()=>new T.MeshStandardMaterial({color:0x1a120c,roughness:.6}));
const silkMat=hex=>mk('silk'+hex,()=>{const m=tieTex(hex).clone();m.needsUpdate=true;m.repeat.set(16,16);return windify(new T.MeshPhysicalMaterial({map:m,roughness:.4,clearcoat:.35,clearcoatRoughness:.35,sheen:.3,sheenRoughness:.5,sheenColor:new T.Color(hex).lerp(new T.Color('#ffffff'),.3),envMapIntensity:1}),'tie')});
const satinMat=()=>mk('satin',()=>new T.MeshPhysicalMaterial({color:0x0b0b0d,roughness:.2,clearcoat:.8,clearcoatRoughness:.15,sheen:.6,sheenColor:new T.Color('#888888'),envMapIntensity:1.1}));
const shirtMat=hex=>mk('sh'+hex,()=>{const b=weave().clone();b.needsUpdate=true;b.repeat.set(30,20);return windify(new T.MeshPhysicalMaterial({color:new T.Color(hex).multiplyScalar(lum(hex)>180?.93:1),bumpMap:b,bumpScale:.0008,roughness:.68,sheen:.4,sheenColor:new T.Color('#ffffff'),side:T.DoubleSide,envMapIntensity:.6}),'shirt')});
const btnMat=()=>mk('btn',()=>new T.MeshPhysicalMaterial({color:0x15110d,roughness:.3,clearcoat:.6}));

/* ---------- базовые детали ---------- */
function armCurve(s){return new T.CatmullRomCurve3([V3(s*.17,1.445,0),V3(s*.235,1.365,-.005),V3(s*.262,1.16,.012),V3(s*.272,.93,.05)])}
function mesh(g,m){const o=new T.Mesh(g,m);o.castShadow=o.receiveShadow=true;return o}
function lathe(points,mat,{phiStart=0,phiLen=Math.PI*2,seg=96,wr=null,zs=ZS}={}){const g=new T.LatheGeometry(points,seg,phiStart,phiLen);if(wr)wrinkleLathe(g,wr);const m=mesh(g,mat);m.scale.z=zs;return m}
function tube(curve,r,mat,wr=null){const TU=72,RA=24,g=new T.TubeGeometry(curve,TU,r,RA,false);if(wr)wrinkleTube(g,TU,RA,wr);return mesh(g,mat)}
function capAt(curve,r,mat,h=.016){const m=mesh(new T.CylinderGeometry(r,r,h,32),mat);m.position.copy(curve.getPoint(1));m.quaternion.setFromUnitVectors(V3(0,1,0),curve.getTangent(1));return m}
/* деталь на поверхности пиджака: угол a от центра спереди, высота y */
function onSurface(obj,a,y,f,lift=.002){const r=rAt(y)*f;obj.position.set(r*Math.sin(a),y,r*Math.cos(a)*ZS+lift*Math.cos(a));obj.rotation.y=Math.atan2(Math.sin(a),Math.cos(a)*ZS);return obj}
const JF=1.13;                                   /* запас пиджака над рубашкой */
const vGap=(y,gap)=>gap/2*sm((y-1.05)/(1.36-1.05));      /* V-вырез: закрыт ниже пуговицы */
/* оболочка пиджака: полный круг, но спереди раскрывается V-вырезом, который сходится на пуговице */
function vLathe(points,mat,gap,wr){
  const seg=128,g=new T.LatheGeometry(points,seg,0,Math.PI*2),p=g.attributes.position,n=points.length;
  for(let i=0;i<p.count;i++){const phi=Math.floor(i/n)/seg*Math.PI*2,x=p.getX(i),y=p.getY(i),z=p.getZ(i),r=Math.hypot(x,z);
    const gy=vGap(y,gap),th=gy+phi*(1-gy/Math.PI),d=wr?wr(th>Math.PI?th-2*Math.PI:th,y):0;
    p.setX(i,(r+d)*Math.sin(th));p.setZ(i,(r+d)*Math.cos(th))}
  p.needsUpdate=true;g.computeVertexNormals();const m=mesh(g,mat);m.scale.z=ZS;return m;
}
/* кладёт плоскую деталь на поверхность: x деформируется по дуге, z становится отступом от ткани */
function wrapOn(geo,{a0=0,y0,f=JF,lift=.002,side=1,edge=null,sy=1,bulge=null}){
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){const lx=p.getX(i),ly=p.getY(i),lz=p.getZ(i),y=y0+ly*sy,r=rAt(y)*f;
    const base=edge?edge(y):a0,th=side*(base+lx/r),rr=r+lift+lz+(bulge?bulge(lx,ly):0);
    p.setXYZ(i,rr*Math.sin(th),y,rr*Math.cos(th)*ZS)}
  if(side<0)flipWinding(geo);
  p.needsUpdate=true;geo.computeVertexNormals();return geo;
}
/* зеркальная деталь: разворачиваем треугольники, иначе нормали смотрят внутрь и деталь темнеет */
function flipWinding(geo){
  if(geo.index){const ix=geo.index.array;for(let i=0;i<ix.length;i+=3){const t=ix[i+1];ix[i+1]=ix[i+2];ix[i+2]=t}geo.index.needsUpdate=true;return}
  for(const name of Object.keys(geo.attributes)){const at=geo.attributes[name],n=at.itemSize,a=at.array;
    for(let i=0;i<at.count;i+=3)for(let k=0;k<n;k++){const t=a[(i+1)*n+k];a[(i+1)*n+k]=a[(i+2)*n+k];a[(i+2)*n+k]=t}at.needsUpdate=true}
}
function bendToBody(geo,topY,f,extra){const p=geo.attributes.position;for(let i=0;i<p.count;i++){const y=topY+p.getY(i);p.setZ(i,p.getZ(i)+front(y,f)+extra)}p.needsUpdate=true;geo.computeVertexNormals()}

function tieMesh(hex){
  const s=new T.Shape([V2(-.024,0),V2(.024,0),V2(.017,-.052),V2(.043,-.42),V2(0,-.468),V2(-.043,-.42),V2(-.017,-.052)]);
  const g=new T.ExtrudeGeometry(s,{depth:.003,bevelEnabled:true,bevelThickness:.003,bevelSize:.004,bevelSegments:4,curveSegments:8,steps:1});
  /* узел объёмнее и лёгкая волна шёлка */
  const p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);if(y>-.055)p.setZ(i,p.getZ(i)*1.9+.004);p.setX(i,p.getX(i)+Math.sin(y*14)*.0025)}
  bendToBody(g,1.505,1.035,.004);
  const m=mesh(g,silkMat(hex));m.position.y=1.505;
  const dimple=mesh(new T.SphereGeometry(.006,12,8),silkMat(hex));dimple.position.set(0,1.448,front(1.448,1.035)+.016);
  const grp=new T.Group();grp.add(m,dimple);return grp;
}
function bowMesh(hex){
  const grp=new T.Group(),mat=silkMat(hex);
  const wing=new T.Shape();wing.moveTo(0,0);wing.quadraticCurveTo(.035,.034,.072,.026);wing.quadraticCurveTo(.06,0,.075,-.026);wing.quadraticCurveTo(.035,-.034,0,0);
  const opt={depth:.012,bevelEnabled:true,bevelThickness:.007,bevelSize:.006,bevelSegments:5,curveSegments:16};
  const r=mesh(new T.ExtrudeGeometry(wing,opt),mat),l=r.clone();l.scale.x=-1;
  const k=mesh(new T.CapsuleGeometry(.011,.012,6,12),mat);k.position.z=.012;
  grp.add(r,l,k);grp.position.set(0,1.497,front(1.497,1.035)+.012);return grp;
}
function lapel(side,mat,gap){
  const s=new T.Shape();s.moveTo(0,0);s.lineTo(.01,0);s.quadraticCurveTo(.05,.16,.075,.27);s.lineTo(.052,.3);s.lineTo(.06,.33);s.quadraticCurveTo(.042,.36,.024,.375);s.lineTo(0,.375);s.lineTo(0,0);
  const g=new T.ExtrudeGeometry(s,{depth:.003,bevelEnabled:true,bevelThickness:.003,bevelSize:.003,bevelSegments:4,curveSegments:14,steps:1});
  wrapOn(g,{y0:1.05,side,edge:y=>vGap(y,gap)-.006,lift:.003,bulge:(lx,ly)=>Math.sin(cl(ly/.375)*Math.PI)*.008*(1-lx/.08)});
  return mesh(g,mat);
}
function lapelOld(side,mat,gap){
  const s=new T.Shape();s.moveTo(0,0);s.lineTo(.012,0);s.quadraticCurveTo(.05,.14,.074,.26);s.lineTo(.05,.29);s.lineTo(.058,.32);s.quadraticCurveTo(.04,.355,.022,.37);s.lineTo(0,.37);s.lineTo(0,0);
  const g=new T.ExtrudeGeometry(s,{depth:.005,bevelEnabled:true,bevelThickness:.004,bevelSize:.003,bevelSegments:4,curveSegments:12});
  /* лацкан плавно перекатывается: выпуклость в середине */
  const p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i),x=p.getX(i);p.setZ(i,p.getZ(i)+Math.sin(cl(y/.37)*Math.PI)*.012*(1-x/.08))}g.computeVertexNormals();
  const m=mesh(g,mat);
  const a=gap/2,y0=1.1,r=rAt(1.3)*1.095;
  const grp=new T.Group();grp.position.set(side*r*Math.sin(a),y0,r*Math.cos(a)*ZS);
  grp.rotation.y=Math.atan2(side*Math.sin(a),Math.cos(a)*ZS);grp.rotation.x=-.05;
  if(side<0)m.scale.x=-1;grp.add(m);return grp;
}
function flapGeo(w,h){const s=new T.Shape();s.moveTo(-w/2,0);s.lineTo(w/2,0);s.lineTo(w/2,-h+.006);s.quadraticCurveTo(w/2,-h,w/2-.006,-h);s.lineTo(-w/2+.006,-h);s.quadraticCurveTo(-w/2,-h,-w/2,-h+.006);s.lineTo(-w/2,0);
  return new T.ExtrudeGeometry(s,{depth:.002,bevelEnabled:true,bevelThickness:.002,bevelSize:.002,bevelSegments:2,curveSegments:6})}
function flap(w,h,mat){const s=new T.Shape();s.moveTo(-w/2,0);s.lineTo(w/2,0);s.lineTo(w/2,-h+.006);s.quadraticCurveTo(w/2,-h,w/2-.006,-h);s.lineTo(-w/2+.006,-h);s.quadraticCurveTo(-w/2,-h,-w/2,-h+.006);s.lineTo(-w/2,0);
  return mesh(new T.ExtrudeGeometry(s,{depth:.003,bevelEnabled:true,bevelThickness:.002,bevelSize:.002,bevelSegments:2,curveSegments:6}),mat)}
function oxford(side,hex){
  const grp=new T.Group(),lea=leatherMat(hex);
  /* верх: вытянутая сфера, сплющенная снизу и сужающаяся к носку */
  const g=new T.SphereGeometry(1,56,28),p=g.attributes.position;
  for(let i=0;i<p.count;i++){let x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    if(y<0)y*=.22;
    const toe=cl((z+.2)/1.2);x*=1-.28*toe*toe;y*=1-.35*toe;          /* узкий низкий носок */
    if(z<-.6)y*=1+(-.6-z)*.6;                                       /* пятка выше */
    p.setXYZ(i,x,y,z)}
  g.computeVertexNormals();
  const up=mesh(g,lea);up.scale.set(.05,.052,.142);up.position.set(0,.03,.045);
  const sole=mesh(new T.CylinderGeometry(1,1,1,48),soleMat());sole.scale.set(.054,.011,.148);sole.position.set(0,.006,.045);
  const heel=mesh(new T.BoxGeometry(.074,.024,.05),soleMat());heel.position.set(0,.012,-.06);
  grp.add(up,sole,heel);
  /* шнуровка */
  const lace=mk('lace',()=>new T.MeshStandardMaterial({color:0x2a1d14,roughness:.8}));
  for(let i=0;i<4;i++){const l=mesh(new T.CylinderGeometry(.0018,.0018,.04,8),lace);l.rotation.z=Math.PI/2;l.position.set(0,.066-i*.004,.02+i*.014);grp.add(l)}
  const tc=mesh(new T.TorusGeometry(.036,.0012,6,40,Math.PI),mk('seam'+hex,()=>new T.MeshStandardMaterial({color:new T.Color(hex).multiplyScalar(.6),roughness:.5})));tc.rotation.set(-Math.PI/2+.5,0,0);tc.position.set(0,.045,.12);grp.add(tc);
  grp.position.x=side*.092;grp.rotation.y=side*.06;return grp;
}


/* ---------- настоящие модели (Sketchfab, CC BY): костюм Style3D, оксфорды, бабочка ---------- */
/* костюм: одна текстура с зонами (рубашка белая, галстук в полоску, остальное ткань),
   поэтому цвет ткани, рубашки и галстука меняем в шейдере по зоне текстуры */
const MODELS={ok:false,suitUp:[],suitLow:[],suitShirt:[],suitTie:[],shoe:null,bow:null,map:null,nmap:null,listeners:[]};
const MDROP=.03;                                    /* опускаем костюм, чтобы брюки накрывали обувь */
const TIE_UV=[.428,.502,.528,.752];                 /* u0,u1,v0,v1 зоны галстука на текстуре */
function suitMat(cfg,anchor=1.58,span=.8,shirtOn=0){
  const m=new T.MeshStandardMaterial({map:MODELS.map,normalMap:MODELS.nmap,roughness:.82,metalness:0,side:T.DoubleSide,envMapIntensity:.55});
  const lin=h=>new T.Color(h).convertSRGBToLinear();
  const U={uSuit:{value:lin(cfg.jc)},uTrou:{value:lin(cfg.tc||cfg.jc)},uShirt:{value:lin(cfg.shirt)},
    uTie:{value:lin(cfg.tie&&cfg.tie.type==='tie'?cfg.tie.color:'#000000')},uTieOn:{value:cfg.tie&&cfg.tie.type==='tie'?1:0},
    uPat:{value:({pin:1,check:2,herr:3})[cfg.tpat==='solid'?'':cfg.pat]||0},uPatT:{value:({pin:1,check:2,herr:3})[cfg.tpat||cfg.pat]||0},
    uAnchor:{value:anchor},uSegInv:{value:7/span},uAmt:{value:0},uFold:{value:0},uShirtOn:{value:shirtOn},uChain:{value:Array.from({length:8},()=>new T.Vector3())}};
  m.userData.U=U;
  m.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,U);sh.uniforms.uWT=WIND.uWT;sh.uniforms.uWS=WIND.uWS;
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uWT;uniform float uWS;uniform float uAnchor;uniform float uSegInv;uniform float uAmt;uniform float uFold;uniform vec3 uChain[8];varying vec3 vOP;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      vOP=position;
      /* плавание: волна бежит от воротника (голова) к подолу (хвост), хвост бьёт сильнее, голова почти неподвижна */
      {float s=clamp((uAnchor-position.y)*uSegInv/7.0,0.0,1.0);
       float env=s*s*(0.35+0.65*s);
       float ph=6.2831853*s*0.95-uWT*uFold;
       transformed.x+=sin(ph)*env*uAmt;
       transformed.z+=sin(ph+1.4)*env*uAmt*0.45;
       transformed.y+=(1.0-cos(ph))*env*uAmt*0.18;}
      {float w=clamp((1.62-position.y)/0.85,0.25,1.0);float t=uWT;float A=0.013*uWS*w;
       float rip=sin(position.y*11.0-t*5.2+position.x*7.0)*0.6+sin(position.y*23.0-t*7.9+position.z*9.0)*0.25+sin(position.x*13.0+t*3.1)*0.15;
       transformed+=normalize(objectNormal+vec3(0.0,0.0,0.35))*rip*A;
       transformed.x+=sin(t*1.7+position.y*3.5)*A*1.6*w;transformed.z+=cos(t*2.1+position.y*4.1)*A*2.2*w;}`);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform vec3 uSuit,uTrou,uShirt,uTie;uniform float uTieOn,uPat,uPatT,uShirtOn;varying vec3 vOP;')
      .replace('#include <map_fragment>',`
      #ifdef USE_MAP
      vec3 tx=texture2D(map,vUv).rgb;
      float L=dot(tx,vec3(.299,.587,.114));
      float tieM=step(${TIE_UV[0]},vUv.x)*step(vUv.x,${TIE_UV[1]})*step(${TIE_UV[2]},vUv.y)*step(vUv.y,${TIE_UV[3]});
      if(tieM>.5&&uTieOn<.5)discard;
      bool low=vOP.y<0.80;
      float pat=low?uPatT:uPat;
      vec3 sc=low?uTrou:uSuit;
      float var=1.0;
      vec3 base=sc*var;
      if(pat>.5&&pat<1.5){float s=abs(fract(vOP.x*70.0+vOP.z*40.0)-.5);base=mix(base,base*1.9+.02,smoothstep(.46,.5,s)*.6);}
      if(pat>1.5&&pat<2.5){float a=abs(fract(vOP.x*22.0+vOP.z*14.0)-.5),b=abs(fract(vOP.y*22.0)-.5);base=mix(base,base*1.6+.015,max(smoothstep(.45,.5,a),smoothstep(.45,.5,b))*.55);}
      float shirtM=smoothstep(.22,.42,L)*(1.0-tieM)*uShirtOn;
      vec3 col=mix(base,uShirt*(L/0.82),shirtM);
      vec3 tieC=mix(uTie,uTie*1.7+.04,smoothstep(.02,.18,L));
      col=mix(col,tieC,tieM);
      diffuseColor.rgb*=col;
      #endif`);
  };
  m.customProgramCacheKey=()=>'suit-model';
  return m;
}
function compact(g,tris){
  const pos=g.attributes.position,uv=g.attributes.uv,map=new Map(),Pp=[],Uu=[],I=[];
  for(const v of tris){let n=map.get(v);if(n===undefined){n=Pp.length/3;map.set(v,n);Pp.push(pos.getX(v),pos.getY(v),pos.getZ(v));if(uv)Uu.push(uv.getX(v),uv.getY(v))}I.push(n)}
  const r=new T.BufferGeometry();r.setAttribute('position',new T.Float32BufferAttribute(Pp,3));if(uv)r.setAttribute('uv',new T.Float32BufferAttribute(Uu,2));
  r.setIndex(I);r.computeVertexNormals();r.computeBoundingBox();r.computeBoundingSphere();r.userData.shared=true;return r;
}
function prepSuit(gltf){
  const s=gltf.scene;s.updateMatrixWorld(true);let mi=-1;
  s.traverse(o=>{
    if(!o.isMesh)return;mi++;
    if(!MODELS.map&&o.material.map){MODELS.map=o.material.map;MODELS.nmap=o.material.normalMap||null}
    const g=o.geometry.clone().applyMatrix4(o.matrixWorld);g.scale(.001,.001,.001);g.translate(0,-MDROP,0);
    /* делим треугольники: ниже бёдер брюки, выше пиджак с рубашкой и галстуком */
    const pos=g.attributes.position,idx=g.index?g.index.array:null,n=idx?idx.length:pos.count;
    /* делим по целым деталям кроя (острова), а не по отдельным треугольникам: края чистые, обрывков нет */
    const up=[],lo=[],sh=[],ti=[],uv=g.attributes.uv,np=pos.count,par=new Int32Array(np);
    for(let i=0;i<np;i++)par[i]=i;
    const fd=x=>{while(par[x]!==x){par[x]=par[par[x]];x=par[x]}return x};
    for(let i=0;i<n;i+=3){const a=fd(idx?idx[i]:i);par[fd(idx?idx[i+1]:i+1)]=a;par[fd(idx?idx[i+2]:i+2)]=a}
    const st=new Map();
    for(let i=0;i<n;i+=3)for(let q=0;q<3;q++){const v=idx?idx[i+q]:i+q,r=fd(v);let o=st.get(r);
      if(!o){o={c:0,u:0,v:0,x:0,y:0,lo:[1e9,1e9,1e9],hi:[-1e9,-1e9,-1e9]};st.set(r,o)}
      const X=pos.getX(v),Y=pos.getY(v),Z=pos.getZ(v);o.c++;o.u+=uv?uv.getX(v):.5;o.v+=uv?uv.getY(v):.5;o.x+=X;o.y+=Y;
      o.lo[0]=Math.min(o.lo[0],X);o.lo[1]=Math.min(o.lo[1],Y);o.lo[2]=Math.min(o.lo[2],Z);o.hi[0]=Math.max(o.hi[0],X);o.hi[1]=Math.max(o.hi[1],Y);o.hi[2]=Math.max(o.hi[2],Z)}
    const cls=new Map();
    st.forEach((o,r)=>{const cu=o.u/o.c,cv=o.v/o.c,cx=o.x/o.c,cy=o.y/o.c,d=Math.hypot(o.hi[0]-o.lo[0],o.hi[1]-o.lo[1],o.hi[2]-o.lo[2]);
      const inTie=cu>=TIE_UV[0]&&cu<=TIE_UV[1]&&cv>=TIE_UV[2]&&cv<=TIE_UV[3];
      let k;
      if(inTie)k=(Math.abs(cx)<.05&&cy>1.1&&cy<1.56&&d>.03)?'ti':'x';
      else if(cu<.335&&(cy>1.05||d>.4||(Math.abs(cx)>.15&&cy>.85)))k='sh';
      else if(d<.08)k='x';
      else k=(mi>=12&&cy<1.15)?'lo':'up';
      cls.set(r,k)});
    for(let i=0;i<n;i+=3){const a=idx?idx[i]:i,b=idx?idx[i+1]:i+1,c=idx?idx[i+2]:i+2,k=cls.get(fd(a));
      (k==='ti'?ti:k==='sh'?sh:k==='lo'?lo:k==='up'?up:null)?.push(a,b,c)}
    for(const [arr,dst] of [[up,MODELS.suitUp],[lo,MODELS.suitLow],[sh,MODELS.suitShirt],[ti,MODELS.suitTie]]){
      if(!arr.length)continue;dst.push(compact(g,arr))}
  });
}
function prepShoe(gltf){
  const s=gltf.scene;s.updateMatrixWorld(true);const geos=[];
  s.traverse(o=>{if(o.isMesh){const g=o.geometry.clone().applyMatrix4(o.matrixWorld);geos.push([g,o.material])}});
  const box=new T.Box3();geos.forEach(([g])=>{g.computeBoundingBox();box.union(g.boundingBox)});
  const sz=box.getSize(V3(0,0,0)),c=box.getCenter(V3(0,0,0));
  const alongX=sz.x>sz.z,L=Math.max(sz.x,sz.z),k=.29/L;
  geos.forEach(([g])=>{g.translate(-c.x,-box.min.y,-c.z);if(alongX)g.rotateY(-Math.PI/2);g.scale(k,k,k)});
  /* пятка выше носка: если пятка спереди, разворачиваем */
  let hz=0,hzN=0,tz=0,tzN=0;geos.forEach(([g])=>{const p=g.attributes.position;for(let i=0;i<p.count;i+=7){const y=p.getY(i),z=p.getZ(i);if(z>0){hz=Math.max(hz,y)}else{tz=Math.max(tz,y)}}});
  if(hz>tz)geos.forEach(([g])=>g.rotateY(Math.PI));
  MODELS.shoe=geos.map(([g,m])=>{g.userData.shared=true;g.computeVertexNormals();return [g,m]});
}
function prepBow(gltf){
  const s=gltf.scene;s.updateMatrixWorld(true);const geos=[];
  s.traverse(o=>{if(o.isMesh)geos.push(o.geometry.clone().applyMatrix4(o.matrixWorld))});
  const box=new T.Box3();geos.forEach(g=>{g.computeBoundingBox();box.union(g.boundingBox)});
  const sz=box.getSize(V3(0,0,0)),c=box.getCenter(V3(0,0,0));
  const wide=Math.max(sz.x,sz.y,sz.z),k=.115/wide;
  geos.forEach(g=>{g.translate(-c.x,-c.y,-c.z);if(sz.z>sz.x)g.rotateY(Math.PI/2);g.scale(k,k,k);g.userData.shared=true;g.computeVertexNormals()});
  MODELS.bow=geos;
}
function loadModels(base){
  if(!T.GLTFLoader||MODELS.loading)return;MODELS.loading=true;
  const ld=new T.GLTFLoader(),get=f=>new Promise((res,rej)=>ld.load(base+f,res,undefined,rej));
  Promise.all([get('suit.glb'),get('shoe.glb'),get('bow.glb')]).then(([s,sh,b])=>{
    prepSuit(s);prepShoe(sh);prepBow(b);MODELS.ok=MODELS.suitUp.length>0;MODELS.listeners.forEach(f=>f());
  }).catch(e=>console.warn('3D-модели не загрузились, остаётся процедурный костюм',e));
}
const BTN=[ /* [x, y, z, ось]: ось z смотрит вперёд, x наружу рукава */
 [.012,1.300,.150,'z'],[.012,1.235,.150,'z'],[.012,1.164,.150,'z'],[.012,1.093,.150,'z'],[.012,1.026,.150,'z'],
 [.030,1.115,.196,'z'],[.048,.998,.196,'z'],
 [-.252,.935,-.028,'x'],[-.252,.916,-.030,'x'],[-.252,.900,-.032,'x'],[-.252,.884,-.034,'x'],
 [.252,.935,-.028,'x'],[.252,.916,-.030,'x'],[.252,.900,-.032,'x'],[.252,.884,-.034,'x']];
let btnGeo=null,btnMatM=null;
function buttonsMesh(){
  if(!btnGeo){btnGeo=new T.CylinderGeometry(.0085,.0085,.0042,20);btnGeo.userData.shared=true;
    btnMatM=new T.MeshPhysicalMaterial({color:0x14100c,roughness:.28,clearcoat:.8,clearcoatRoughness:.2,envMapIntensity:.9})}
  const im=new T.InstancedMesh(btnGeo,btnMatM,BTN.length),m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler();
  BTN.forEach((b,i)=>{e.set(b[3]==='z'?Math.PI/2:0,0,b[3]==='x'?Math.PI/2:0);q.setFromEuler(e);m.compose(V3(b[0],b[1],b[2]),q,V3(1,1,1));im.setMatrixAt(i,m)});
  im.castShadow=false;im.receiveShadow=false;im.userData.isButtons=true;return im;
}
function modelParts(cfg,parts,body){
  /* каждая вещь со своим материалом: у каждой своя точка подвеса и сила изгиба в полёте */
  const piece=(list,anchor,span,shirtOn)=>{const gr=new T.Group(),m=suitMat(cfg,anchor,span,shirtOn);list.forEach(g=>{const ms=mesh(g,m);ms.receiveShadow=false;gr.add(ms)});gr.userData.ownMat=true;gr.userData.mats=[m];gr.userData.anchor=anchor;gr.userData.span=span;return gr};
  parts.jacket=piece(MODELS.suitUp,1.58,.80,0);{const bm=buttonsMesh();bm.visible=false;parts.jacket.userData.buttons=bm}parts.trousers=piece(MODELS.suitLow,1.02,.95,0);parts.shirt=piece(MODELS.suitShirt,1.56,.68,1);
  /* цвет обуви задаём яркостью текстуры: чёрные остаются чёрными, детали кожи сохраняются */
  const so=new T.Group(),shoeLin=new T.Color(cfg.shoe).convertSRGBToLinear(),shoeMats=MODELS.shoe.map(([g,m])=>{const mm=m.clone();const U={uShoe:{value:shoeLin}};
    mm.onBeforeCompile=sh=>{sh.uniforms.uShoe=U.uShoe;sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform vec3 uShoe;').replace('#include <map_fragment>','#include <map_fragment>\n#ifdef USE_MAP\n{float l=dot(diffuseColor.rgb,vec3(.299,.587,.114));diffuseColor.rgb=uShoe*clamp(l/.16,.35,1.9);}\n#endif')};
    mm.customProgramCacheKey=()=>'shoe-tint';mm.roughness=Math.min(mm.roughness,.55);return mm});
  [1,-1].forEach(s=>{const one=new T.Group();MODELS.shoe.forEach(([g],i)=>{one.add(mesh(g,shoeMats[i]))});one.position.set(s*.095,0,.035);if(s<0)one.scale.x=-1;so.add(one)});
  parts.shoes=so;
  /* галстук тоже настоящий: он ведёт за собой остальные вещи */
  if(cfg.tie&&cfg.tie.type==='tie')parts.tie=piece(MODELS.suitTie,1.52,.55,0);
  if(!cfg.tie||cfg.tie.type==='none')parts.tie=new T.Group();
  if(cfg.tie&&cfg.tie.type==='bow'&&MODELS.bow){const tg=new T.Group(),bm=new T.MeshPhysicalMaterial({color:new T.Color(cfg.tie.color).convertSRGBToLinear(),roughness:.38,sheen:.5,sheenColor:new T.Color('#ffffff'),clearcoat:.3});
    MODELS.bow.forEach(g=>tg.add(mesh(g,bm)));tg.position.set(0,1.548-MDROP,.105);parts.tie=tg}
  /* шея манекена выше: у настоящего костюма воротник выше */
  body.children.forEach(o=>{if(o.position.y>1.5)o.position.y+=.045-MDROP+.012});
  body.children.filter(o=>o.position.y<1.4).forEach(o=>o.visible=false);
}

/* ---------- сборка образа ---------- */
/* cfg: {jc,tc,pat,satin,shirt,tie:{type,color}|null,shoe} */
function buildOutfit(cfg){
  const parts={},gap=.64,velvet=cfg.pat==='velvet';
  /* рубашка: мягкие складки у пояса */
  const sh=new T.Group(),shM=shirtMat(cfg.shirt);
  sh.add(lathe(shell(1.035,1),shM,{wr:(th,y)=>.0016*Math.sin(th*9+y*6)*sm((1.12-y)/.2)}));
  [1,-1].forEach(s=>sh.add(tube(armCurve(s),.05,shM,(u,a)=>.0015*Math.sin(a*4+u*30))));
  const col=mesh(new T.CylinderGeometry(.066,.074,.05,48,1,true),shM);col.scale.z=.82;col.position.y=1.53;sh.add(col);
  const cp=new T.Shape([V2(0,0),V2(.034,-.006),V2(.012,-.045)]);
  [1,-1].forEach(s=>{const m=mesh(new T.ExtrudeGeometry(cp,{depth:.002,bevelEnabled:true,bevelThickness:.0015,bevelSize:.0015,bevelSegments:2}),shM);m.scale.x=s;m.position.set(s*.008,1.52,front(1.5,1.035)+.012);m.rotation.x=-.25;sh.add(m)});
  parts.shirt=sh;
  /* галстук */
  const tg=new T.Group();
  if(cfg.tie&&cfg.tie.type==='tie')tg.add(tieMesh(cfg.tie.color));
  if(cfg.tie&&cfg.tie.type==='bow')tg.add(bowMesh(cfg.tie.color));
  parts.tie=tg;
  /* пиджак: драпировка ниже груди, сборки у талии по бокам, складки на локтях */
  const jk=new T.Group(),jM=fabricMat(cfg.jc,cfg.pat,{velvet}),jMs=fabricMat(cfg.jc,cfg.pat,{velvet,rot:true,rep:[3,1]});
  const jPts=shell(JF,1,V2(.183,.85));jPts[jPts.length-1]=V2(.088,1.512);
  jk.add(vLathe(jPts,jM,gap,(th,y)=>.0028*Math.sin(th*7+y*5)*sm((1.28-y)/.35)+.0035*Math.sin(y*55)*gauss(y,1.07,.05)*Math.abs(Math.sin(th))+.003*gauss(Math.abs(th),Math.PI,.08)*sm((1.3-y)/.3)));
  [1,-1].forEach(s=>{
    const c=armCurve(s);
    jk.add(tube(c,.06,jMs,(u,a)=>.006*Math.sin(a*3+u*46)*gauss(u,.52,.1)+.0025*Math.sin(a*5+u*12)+.003*sm((u-.92)/.08)));
    jk.add(lapel(s,cfg.satin?satinMat():jM,gap));
    for(let b=0;b<3;b++){const t=.86+b*.03,pt=c.getPoint(t),tg2=c.getTangent(t),out=V3(s,0,.35).normalize();const bt=mesh(new T.SphereGeometry(.0055,12,8),btnMat());bt.scale.y=.5;bt.position.copy(pt).addScaledVector(out,.059);bt.quaternion.setFromUnitVectors(V3(0,1,0),out);jk.add(bt)}
  });
  [1.035,.955].forEach(y=>{const b=mesh(new T.CylinderGeometry(.0095,.0095,.006,24),btnMat());b.rotation.x=Math.PI/2;b.position.set(0,y,rAt(y)*JF*ZS+.005);jk.add(b)});
  [1,-1].forEach(s=>jk.add(mesh(wrapOn(flapGeo(.13,.046),{a0:1.02,y0:.975,side:s,lift:.0025}),jM)));
  jk.add(mesh(wrapOn(flapGeo(.085,.014),{a0:.6,y0:1.345,side:-1,lift:.0025}),jM));
  const sq=new T.Shape([V2(-.022,0),V2(-.008,.026),V2(.004,.012),V2(.016,.03),V2(.024,0)]);
  const ps=mesh(new T.ExtrudeGeometry(sq,{depth:.003,bevelEnabled:true,bevelThickness:.002,bevelSize:.002,bevelSegments:2}),silkMat(cfg.tie&&cfg.tie.color?cfg.tie.color:'#f4f1ea'));
  wrapOn(ps.geometry,{a0:.6,y0:1.345,side:-1,lift:.003});jk.add(ps);
  parts.jacket=jk;
  /* брюки: стрелки, складки под коленом и залом над обувью */
  const tr=new T.Group(),tM=fabricMat(cfg.tc,cfg.tpat||(cfg.pat==='velvet'?'solid':cfg.pat),{velvet,rep:[2,4]});
  const legP=new T.SplineCurve([V2(.068,.075),V2(.07,.3),V2(.074,.5),V2(.085,.7),V2(.098,.88),V2(.104,1.0)]).getPoints(60);
  const legW=(th,y)=>.0055*gauss(th,0,.09)*sm((y-.12)/.1)                     /* отглаженная стрелка спереди */
    +.0035*gauss(Math.abs(th),Math.PI,.12)*sm((y-.12)/.1)                     /* стрелка сзади */
    +.0045*Math.sin(y*70+th*2)*gauss(y,.13,.05)*(.6+.4*Math.cos(th))          /* залом над обувью */
    +.0025*Math.sin(y*38+th*3)*gauss(y,.47,.07)                               /* складки у колена */
    +.0018*Math.sin(th*5+y*4);                                                /* общий драп */
  [1,-1].forEach(s=>{const m=lathe(legP,tM,{seg:72,wr:legW,zs:.9});m.position.x=s*.092;tr.add(m)});
  tr.add(lathe([V2(.12,.8),V2(.172,.9),V2(.176,1.02)],tM,{wr:(th,y)=>.002*Math.sin(th*6+y*30)}));
  parts.trousers=tr;
  /* обувь */
  const so=new T.Group();[1,-1].forEach(s=>so.add(oxford(s,cfg.shoe)));parts.shoes=so;
  /* манекен: шея с латунной крышкой и финиалом, латунные манжеты */
  const body=new T.Group(),bone=boneMat(),brass=brassMat();
  const neck=mesh(new T.CylinderGeometry(.05,.056,.1,48),bone);neck.position.y=1.565;body.add(neck);
  const cap=mesh(new T.CylinderGeometry(.058,.058,.02,48),brass);cap.position.y=1.623;body.add(cap);
  const ring=mesh(new T.TorusGeometry(.058,.003,10,48),brass);ring.rotation.x=Math.PI/2;ring.position.y=1.612;body.add(ring);
  const fin=mesh(new T.SphereGeometry(.02,32,16),brass);fin.position.y=1.652;body.add(fin);
  [1,-1].forEach(s=>body.add(capAt(armCurve(s),.046,brass)));
  parts.body=body;
  /* подиум */
  const plinth=new T.Group();
  const pl=mesh(new T.CylinderGeometry(.42,.45,.07,96),mk('plinth',()=>new T.MeshStandardMaterial({color:0x0c1c15,roughness:.8,metalness:0,envMapIntensity:.15})));pl.position.y=-.035;pl.castShadow=false;plinth.add(pl);
  const pr=mesh(new T.TorusGeometry(.42,.006,12,128),brass);pr.rotation.x=Math.PI/2;plinth.add(pr);
  parts.plinth=plinth;
  if(MODELS.ok)modelParts(cfg,parts,body);
  /* точки опоры */
  const root=new T.Group(),finals={};
  for(const k of Object.keys(parts)){
    const g=parts[k],box=new T.Box3().setFromObject(g),c=box.isEmpty()?V3(0,1,0):box.getCenter(V3(0,0,0));
    const pivot=new T.Group();pivot.position.copy(c);g.position.sub(c);pivot.add(g);root.add(pivot);parts[k]=pivot;finals[k]=c.clone();
  }
  /* пуговицы добавляем после расчёта центров, иначе их ограничивающий объём у начала координат сдвинет точку вращения */
  if(parts.jacket&&parts.jacket.children[0]&&parts.jacket.children[0].userData.buttons){const gr=parts.jacket.children[0];gr.add(gr.userData.buttons)}
  root.userData={parts,finals};
  return root;
}
/* материалы и текстуры кэшируются, поэтому освобождаем только геометрию */
function disposeTree(o){o.traverse(n=>{if(n.geometry&&!n.geometry.userData.shared)n.geometry.dispose();if(n.material&&n.parent&&n.parent.userData.ownMat)n.material.dispose()})}
/* прозрачность на уровне части: материалы общие, поэтому управляем видимостью и масштабом, а не opacity */
function setVis(g,a){const v=a>.02;if(g.visible!==v)g.visible=v}

/* ---------- сцена ---------- */
function makeStage(canvas){
  const r=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
  r.setPixelRatio(DPR);r.outputEncoding=T.sRGBEncoding;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1;
  r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.setClearColor(0x000000,0);
  const scene=new T.Scene(),pm=new T.PMREMGenerator(r);
  {const ec=document.createElement('canvas');ec.width=512;ec.height=256;const x=ec.getContext('2d');
   const g=x.createLinearGradient(0,0,0,256);g.addColorStop(0,'#3e3a30');g.addColorStop(.42,'#1c2823');g.addColorStop(1,'#050906');x.fillStyle=g;x.fillRect(0,0,512,256);
   x.filter='blur(14px)';x.fillStyle='rgba(255,238,214,.95)';x.fillRect(330,46,100,64);x.fillStyle='rgba(255,224,176,.5)';x.fillRect(70,60,46,96);x.fillStyle='rgba(210,225,255,.22)';x.fillRect(200,70,60,40);x.filter='none';
   const et=new T.CanvasTexture(ec);et.mapping=T.EquirectangularReflectionMapping;et.encoding=T.sRGBEncoding;
   scene.environment=pm.fromEquirectangular(et).texture;et.dispose();pm.dispose()}
  const key=new T.DirectionalLight(0xfff0da,1.05);key.position.set(2.4,4.2,3.4);key.castShadow=true;key.shadow.mapSize.set(1536,1536);
  Object.assign(key.shadow.camera,{left:-1.1,right:1.1,top:2,bottom:-.3,near:.5,far:12});key.shadow.bias=-.0003;key.shadow.normalBias=.012;key.shadow.radius=3;
  const fill=new T.DirectionalLight(0xcfdcff,.22);fill.position.set(-3,2,2);
  const rim=new T.DirectionalLight(0xffe2b0,.5);rim.position.set(-1.2,4.6,-2.4);
  scene.add(key,fill,rim,new T.HemisphereLight(0xfff6e8,0x1b2a22,.18));
  const ground=new T.Mesh(new T.PlaneGeometry(8,8),new T.ShadowMaterial({opacity:.2}));ground.rotation.x=-Math.PI/2;ground.position.y=-.07;ground.receiveShadow=true;scene.add(ground);
  const cam=new T.PerspectiveCamera(30,1,.05,60);
  return {r,scene,cam,ground,w:0,h:0};
}
/* меняем размер буфера только когда он реально изменился: иначе холст пересоздаётся каждый кадр */
function fit(st){const c=st.r.domElement,w=c.clientWidth,h=c.clientHeight;if(!w||!h)return false;if(w!==st.w||h!==st.h){st.w=w;st.h=h;st.r.setSize(w,h,false);st.cam.aspect=w/h;st.cam.updateProjectionMatrix()}return true}

function dragRotate(el,state){
  let down=false,x0=0,y0=0,lock=null;
  el.addEventListener('pointerdown',e=>{if(!state.enabled)return;down=true;lock=null;x0=e.clientX;y0=e.clientY;state.vel=0});
  addEventListener('pointermove',e=>{if(!down)return;const dx=e.clientX-x0,dy=e.clientY-y0;
    if(lock===null&&Math.hypot(dx,dy)>6)lock=Math.abs(dx)>Math.abs(dy)?'x':'y';
    if(lock==='x'){state.rot+=dx*.008;state.vel=dx*.008;x0=e.clientX;y0=e.clientY;el.style.cursor='grabbing'}},{passive:true});
  addEventListener('pointerup',()=>{down=false;el.style.cursor=''});
}

/* ---------- история по скроллу ---------- */
const WAY=[[0,.3,1.2,10,1.55],[.1,.08,1.42,-16,1.3],[.2,-.52,1.32,18,.86],[.42,.54,1.27,-20,.84],[.62,.56,.64,15,.86],[.78,-.14,.24,-12,1.18],[.88,0,.95,0,1]];
const PIECES=[
 {k:'tie'},
 {k:'shirt',way:2,pick:.2,lag:.08,off:[-.2,-.1,-.2]},
 {k:'jacket',way:3,pick:.42,lag:.06,off:[.22,.05,-.1]},
 {k:'trousers',way:4,pick:.62,lag:.045,off:[-.16,-.18,.1]},
 {k:'shoes',way:5,pick:.78,lag:.03,off:[.18,-.26,.2]}
];
function pathAt(p){p=cl(p,0,.88);let i=0;while(i<WAY.length-2&&p>WAY[i+1][0])i++;
  const a=WAY[i],b=WAY[i+1],u=(p-a[0])/(b[0]-a[0]),p0=WAY[Math.max(0,i-1)],p3=WAY[Math.min(WAY.length-1,i+2)],u2=u*u,u3=u2*u;
  const cr=k=>.5*(2*a[k]+(-p0[k]+b[k])*u+(2*p0[k]-5*a[k]+4*b[k]-p3[k])*u2+(-p0[k]+3*a[k]-3*b[k]+p3[k])*u3);
  return {kx:cr(1),y:cr(2),r:cr(3),s:cr(4)}}
/* куда плывём: угол движения по экрану, воротник смотрит вперёд */
function headingAt(pp,span){const a=pathAt(pp),b=pathAt(pp+.012),dx=(b.kx-a.kx)*span,dy=b.y-a.y;return (Math.abs(dx)+Math.abs(dy)<1e-5)?null:Math.atan2(dy,dx)-Math.PI/2}
const wrapA=a=>Math.atan2(Math.sin(a),Math.cos(a));

/* ---------- «ткань на ветру»: цепочка узлов с пружиной к форме, как рыба в воде ---------- */
const CH_N=8,CH_PAR={tie:[.075,.95,1.1,.8],shirt:[.11,.95,.8,.6],jacket:[.13,.952,.7,.5],trousers:[.15,.95,.6,.4]};
const _cm=new T.Matrix4(),_cm3=new T.Matrix3(),_cd=V3(0,0,0),_cs=V3(0,0,0);
function simChain(gr,kind,t,dt,windS,amt){
  const ud=gr.userData,ms=ud.mats;if(!ms)return;
  const pr=CH_PAR[kind]||CH_PAR.jacket;
  gr.updateWorldMatrix(true,false);const M=gr.matrixWorld,seg=ud.span/(CH_N-1);
  const rest=[];for(let i=0;i<CH_N;i++)rest.push(V3(0,ud.anchor-i*seg,0).applyMatrix4(M));
  let ch=ud.chain;
  if(!ch){ch=ud.chain={p:rest.map(v=>v.clone()),pp:rest.map(v=>v.clone())}}
  M.decompose(_cd,new T.Quaternion(),_cs);const segW=seg*_cs.x;
  const kf=1-Math.pow(1-pr[0],dt*60),dm=Math.pow(pr[1],dt*60),wa=(.003+.014*windS)*segW*5;
  ch.p[0].copy(rest[0]);ch.pp[0].copy(rest[0]);
  for(let i=1;i<CH_N;i++){
    const p=ch.p[i],pp=ch.pp[i],r=rest[i],u=i/CH_N;
    const vx=(p.x-pp.x)*dm,vy=(p.y-pp.y)*dm,vz=(p.z-pp.z)*dm;pp.copy(p);
    p.x+=vx+Math.sin(t*1.7+i*.9+segW*3)*wa*u;
    p.y+=vy-.35*dt*dt*segW*30;
    p.z+=vz+Math.cos(t*2.1+i*.7)*wa*u;
    p.x+=(r.x-p.x)*kf;p.y+=(r.y-p.y)*kf;p.z+=(r.z-p.z)*kf;
  }
  for(let it=0;it<3;it++)for(let i=1;i<CH_N;i++){
    const a=ch.p[i-1],b=ch.p[i];_cd.subVectors(b,a);const L=_cd.length()||1e-6,k=(L-segW)/L;
    if(i-1===0){b.x-=_cd.x*k;b.y-=_cd.y*k;b.z-=_cd.z*k}else{const h=.5*k;a.x+=_cd.x*h;a.y+=_cd.y*h;a.z+=_cd.z*h;b.x-=_cd.x*h;b.y-=_cd.y*h;b.z-=_cd.z*h}
  }
  _cm.copy(M).invert();_cm3.setFromMatrix4(_cm);
  const U=ms[0].userData.U;
  for(let i=0;i<CH_N;i++){_cd.subVectors(ch.p[i],rest[i]).applyMatrix3(_cm3);
    /* смещение не больше доли длины: ткань колышется, а не складывается в крылья */
    const lim=(i/(CH_N-1))*ud.span*.5,L=_cd.length();if(L>lim)_cd.multiplyScalar(lim/L);U.uChain.value[i].copy(_cd)}
  U.uAmt.value=amt;U.uFold.value=amt*pr[2]*(.35+windS*pr[3]);
  /* пока ткань деформируется шейдером, карта теней видит недеформированную вещь и даёт пятна: тень включаем только на собранном образе */
  const cast=amt<.001;if(ud.cast!==cast){ud.cast=cast;gr.children.forEach(m=>{if(!m.userData.isButtons)m.castShadow=cast});if(ud.buttons)ud.buttons.visible=cast}
}
const SWIM={tie:0,shirt:0,jacket:0,trousers:0};
function swimSet(gr,amt,spd){
  const ud=gr.userData,ms=ud.mats;if(!ms)return;const U=ms[0].userData.U;U.uAmt.value=amt;U.uFold.value=spd;
  const cast=amt<.001;if(ud.cast!==cast){ud.cast=cast;gr.children.forEach(m=>{if(!m.userData.isButtons)m.castShadow=cast});if(ud.buttons)ud.buttons.visible=cast}
}
function story(canvas){
  const st=makeStage(canvas);let root=null,P=null,F=null,key='';
  const drag={enabled:false,rot:0,vel:0},dragTarget=canvas;dragRotate(dragTarget,drag);
  const target=V3(.42,.8,0),D=4.6;
  let lastCfg=null;
  function setLook(cfg){lastCfg=cfg;const k=JSON.stringify(cfg)+MODELS.ok;if(k===key)return;key=k;if(root){st.scene.remove(root);disposeTree(root)}root=buildOutfit(cfg);P=root.userData.parts;F=root.userData.finals;st.scene.add(root);st.r.compile(st.scene,st.cam)}
  MODELS.listeners.push(()=>{if(lastCfg)setLook(lastCfg)});
  let lastP=0,lastT=0,windS=0,frameDt=.016;
  /* регулятор качества: если кадр дольше ~28 мс, снижаем плотность пикселей, на слабой видеокарте остаётся плавность */
  const gov={ratio:DPR,ema:.016,last:performance.now(),since:performance.now(),calm:0};
  function govern(){
    const n=performance.now(),raw=Math.min(.25,(n-gov.last)/1000);gov.last=n;gov.ema+=(raw-gov.ema)*.08;
    if(n-gov.since<1500)return;gov.since=n;
    if(gov.ema>.028&&gov.ratio>1){gov.ratio=Math.max(1,gov.ratio-.25);st.r.setPixelRatio(gov.ratio);st.w=0;gov.calm=0}
    else if(gov.ema<.019){if(++gov.calm>5&&gov.ratio<DPR){gov.ratio=Math.min(DPR,gov.ratio+.25);st.r.setPixelRatio(gov.ratio);st.w=0;gov.calm=0}}
    else gov.calm=0;
  }
  function update(p,t){
    if(!root||!fit(st))return;
    const asp=st.cam.aspect,halfH=Math.tan(15*Math.PI/180)*D*.85,halfW=halfH*asp,span=Math.min(halfW,1.55);
    const mm=cl(asp/.75,.55,1),f=sm((p-.86)/.13);
    {const dt=Math.min(.05,Math.max(.001,t-lastT)),vel=Math.abs(p-lastP)/dt;frameDt=dt;lastP=p;lastT=t;
     const goal=reduced?0:(.38+Math.min(1.3,vel*28))*(1-f);windS+=(goal-windS)*Math.min(1,dt*3.5);
     WIND.uWT.value=t;WIND.uWS.value=MODELS.ok?0:windS}
    for(const pc of PIECES){
      const g=P[pc.k],fin=F[pc.k];let x,y,z,rz,ry,s,op=1;
      if(!pc.way){const q=pathAt(p);x=q.kx*span;y=q.y;z=.25;rz=q.r*Math.PI/180+Math.sin(t*.9)*.08;ry=Math.sin(t*.7)*.5;s=q.s*mm}
      else{
        const W=WAY[pc.way],k=pc.way;
        const sx=W[1]*span,sy=W[2]+Math.sin(t*1.15+k)*.055,sz=(k%2?-.3:.2),sry=Math.sin(t*.58+k)*1.18,srz=W[3]*Math.PI/180*.6,ss=W[4]*mm*.92;
        const q=pathAt(p-pc.lag),fx=q.kx*span+pc.off[0]*mm,fy=q.y+pc.off[1]*mm,fz=pc.off[2],fs=q.s*.78*mm;
        const j=sm((p-pc.pick)/.06);
        x=lerp(sx,fx,j);y=lerp(sy,fy,j);z=lerp(sz,fz,j);ry=lerp(sry,Math.sin(t*.6+k)*.45,j);rz=lerp(srz,q.r*Math.PI/180*.5,j)+Math.sin(t*.8+k)*.06;s=lerp(ss,fs,j);
        op=sm((p-(pc.pick-.22))/.08);
      }
      /* на узком экране уводим вещи к правому краю, чтобы они не лежали на заголовке */
      x+=(asp<.8?.66:0)*(1-f);
      /* появление: вещь вырастает из точки, без смены прозрачности (не переключаем шейдеры) */
      const sc=Math.max(.001,lerp(s,1,f)*(pc.way?(.2+.8*op):1)*(g.children[0]&&g.children[0].userData.vanish?1-sm((p-.9)/.08):1));
      g.position.set(lerp(x,fin.x,f),lerp(y,fin.y,f),lerp(z,fin.z,f));
      g.rotation.set(0,lerp(ry,0,f),lerp(rz,0,f));g.scale.setScalar(sc);setVis(g,op);
    }
    const bo=sm((p-.94)/.05),pl=sm((p-.9)/.09);
    P.body.scale.setScalar(Math.max(.001,bo));setVis(P.body,bo);
    P.plinth.position.y=F.plinth.y-(1-pl)*.6;P.plinth.scale.setScalar(.6+.4*pl);setVis(P.plinth,pl);
    st.ground.material.opacity=.2*sm((p-.8)/.15);
    drag.enabled=!!document.getElementById('lkStage')?.classList.contains('active')&&p>.97;dragTarget.style.pointerEvents=drag.enabled?'auto':'none';dragTarget.style.cursor=drag.enabled?'grab':'';
    if(!drag.enabled)drag.rot*=.9;drag.vel*=.94;drag.rot+=drag.vel*.15;
    root.rotation.y=drag.rot+(reduced?0:Math.sin(t*.45)*.32*sm((p-.95)/.05));
    const az=lerp(.45,0,sm(p/.9))+(1-f)*Math.sin(t*.25)*.05,el=lerp(.05,.1,f);
    const DZ=D;
    st.cam.position.set(target.x+Math.sin(az)*DZ*Math.cos(el),target.y+Math.sin(el)*DZ+.05,target.z+Math.cos(az)*DZ*Math.cos(el));
    st.cam.lookAt(target);
    root.updateMatrixWorld(true);
    govern();
    for(const pc of PIECES){const g=P[pc.k],gr=g&&g.children[0];if(!gr||!gr.userData.mats)continue;
      if(!g.visible||reduced){gr.userData.chain=null;gr.userData.mats[0].userData.U.uAmt.value=0;if(gr.userData.buttons)gr.userData.buttons.visible=g.visible;continue}
      swimSet(gr,(1-f)*SWIM[pc.k]*(.5+.5*Math.min(1,windS)),3.0+2.2*windS);}
    st.r.render(st.scene,st.cam);
  }
  return {setLook,update,resize(){fit(st)},info(){let calls=0,tris=0;if(root)root.traverse(o=>{if(!o.isMesh)return;let v=true,p=o;while(p){if(!p.visible){v=false;break}p=p.parent}if(!v)return;calls++;const g=o.geometry;tris+=(g.index?g.index.count:g.attributes.position.count)/3*(o.isInstancedMesh?o.count:1)});return {calls,tris:Math.round(tris),textures:st.r.info.memory.textures,programs:st.r.info.programs?st.r.info.programs.length:0}}};
}

/* ---------- витрина для конструктора ---------- */
function viewer(canvas){
  const st=makeStage(canvas);let root=null,vis=false,t=0,last=performance.now(),key='',pop=1;
  const drag={enabled:true,rot:-.35,vel:0};dragRotate(canvas,drag);
  st.cam.fov=28;
  function setLook(cfg){const k=JSON.stringify(cfg);if(k===key)return;key=k;const prev=root;root=buildOutfit(cfg);st.scene.add(root);if(prev){st.scene.remove(prev);disposeTree(prev)}pop=0}
  new IntersectionObserver(([e])=>{vis=e.isIntersecting},{threshold:0}).observe(canvas);
  function loop(now){
    const dt=Math.min(.05,(now-last)/1000||.016);last=now;t+=dt;
    if(vis&&root&&!document.hidden&&fit(st)){
      pop=Math.min(1,pop+dt*2.2);const e=1-Math.pow(1-pop,3);root.scale.setScalar(.92+.08*e);root.position.y=(1-e)*.06;
      drag.vel*=.94;drag.rot+=drag.vel*.15;root.rotation.y=drag.rot+(reduced?0:Math.sin(t*.4)*.25);
      st.cam.position.set(0,1.24,4.3);st.cam.lookAt(0,.82,0);
      st.r.render(st.scene,st.cam);
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  return {setLook};
}

window.Outfit3D={ok:true,story,viewer,buildOutfit,loadModels,MODELS};
})();
