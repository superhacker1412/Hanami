import * as THREE from 'three';

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Adapted from the player's local Centenario LP 770-4 by SDC PERFORMANCE.
// Complete attribution and license in assets/player/CREDITS.txt.
const {clamp,smoothstep,lerp} = THREE.MathUtils;
const turn = Math.PI * 2;

function groundMask(root,name,w,l,z,color,opacity,additive,alpha) {
  const nx=128, ny=256;
  const bytes=new Uint8Array(nx*ny*4);
  for(let j=0;j<ny;j++) for(let i=0;i<nx;i++) {
    const x=((i+.5)/nx-.5)*w, depth=(.5-(j+.5)/ny)*l;
    const p=4*(j*nx+i);
    bytes[p]=bytes[p+1]=bytes[p+2]=255;
    bytes[p+3]=Math.round(clamp(alpha(x,depth),0,1)*255);
  }
  const tex=new THREE.DataTexture(bytes,nx,ny);
  tex.minFilter=THREE.LinearMipmapLinearFilter; tex.magFilter=THREE.LinearFilter;
  tex.generateMipmaps=true; tex.needsUpdate=true;
  const m=new THREE.MeshBasicMaterial({
    map:tex, transparent:true, depthWrite:false, color, opacity, toneMapped:false,
    blending:additive?THREE.AdditiveBlending:THREE.NormalBlending,
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2
  });
  const patch=new THREE.Mesh(new THREE.PlaneGeometry(w,l),m);
  patch.name=name; patch.rotation.x=-Math.PI/2; patch.position.set(0,.011,z);
  patch.renderOrder=additive?2:1;
  root.add(patch);
  return patch;
}

function roadIllumination(root) {
  groundMask(root,'Contact',4.45,7.34,0,0x050508,.995,false,(x,z)=>{
    x=Math.abs(x);
    const dz=z-.07;
    const distance=Math.hypot(Math.max(x-.77,0),Math.max(Math.abs(dz)-2.02,0));
    const base=.61*Math.exp(-distance*distance*7.5)+.34*Math.exp(-distance*distance*2.6);
    const wheels = Math.exp(-((x-.865)**2*23+(z+1.228)**2*10))
                 + Math.exp(-((x-.84)**2*18+(z-1.465)**2*10));
    return base + .56*wheels;
  });
  const lamps=groundMask(root,'Low_Beam',12,24,-13.55,0xe8eeff,.061,true,(x,z)=>{
    const d=12-z;
    const width=.48+d*.132;
    const plume=(Math.abs(x)-(.74+d*.035))/width;
    return smoothstep(d,0,1.9)*(1-smoothstep(d,3,23.7))*Math.exp(-plume*plume)
      *(1-smoothstep(Math.abs(x),4.8,6));
  });
  const stop=groundMask(root,'Stop_Reflection',4,2.7,3.06,0xff220e,.0,true,(x,z)=>{
    return Math.exp(-((Math.abs(x)-.76)**2*6.3+(z+.49)**2*2.62)) * smoothstep(z,-1.35,-.72);
  });
  return {lamps,stop};
}

// In a curved panel one screen pixel can see many cubemap texels. Integrate
// that angular footprint with the finish width authored for the 384px probe.
// Derive the continuous ray, never face UVs, so a cube seam cannot blow up LOD.
const probeFilter=`
float streetLod(vec3 ray,float finishMip){
  vec3 dx=dFdx(ray),dy=dFdy(ray),a=abs(ray);
  float side=float(textureSize(uRoadSky,0).x);
  float texels=.5*side/max(a.x,max(a.y,a.z));
  float spread=max(dot(dx,dx),dot(dy,dy))*texels*texels;
  float finish=exp2(finishMip)*(side/384.);
  return .5*log2(max(1.,finish*finish+min(spread,256.)));
}
`;

function rainFinish(){
  const size=512, pixels=new Uint8Array(size*size*4);
  for(let i=0;i<pixels.length;i+=4)pixels[i]=pixels[i+1]=128;
  let seed=0x608c0001;
  function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
  for(let drop=0;drop<1920;drop++){
    const x=random()*size, y=random()*size;
    const radius=.93+3.62*random()**2.8;
    const height=radius*(.85+random()*.39+(random()<.08?random()*2:0));
    const skew=(random()-.5)*.22;
    const reach=Math.ceil(Math.max(radius,height)*(1+Math.abs(skew))+1);
    for(let j=Math.floor(y)-reach;j<=y+reach;j++)for(let i=Math.floor(x)-reach;i<=x+reach;i++){
      const u=((i+.5-x)+skew*(j+.5-y))/radius;
      const v=(j+.5-y)/height;
      const d=u*u+v*v;
      if(d>=1) continue;
      const p=4*((j&(size-1))*size+(i&(size-1)));
      const cover=Math.min(1,(1-d)*radius*1.3);
      if(pixels[p+2]>cover*255)continue;
      const slope=cover*(.51+.44*d);
      pixels[p]=128+Math.round(u*127*slope);
      pixels[p+1]=128+Math.round(v*127*slope);
      pixels[p+2]=Math.round(cover*255);
      const glint=Math.max(0,1-6*((u+.19)**2+(v-.61)**2));
      pixels[p+3]=Math.round(255*glint*glint*cover);
    }
  }
  const tex=new THREE.DataTexture(pixels,size,size);
  tex.name='Hydrophobic clearcoat';
  tex.minFilter=THREE.LinearMipmapLinearFilter; tex.magFilter=THREE.LinearFilter;
  tex.generateMipmaps=true;tex.anisotropy=4;
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.needsUpdate=true;
  return {uCarBeads:{value:tex},uCarRain:{value:0},uRoadSky:{value:null}};
}

// One car-space projection per surface keeps the film attached when steering or
// switching cameras. Oblique coordinates naturally elongate beads down the doors.
function addRainFinish(shader,film){
  Object.assign(shader.uniforms,film);
  const vary='varying vec3 vFilmX, vFilmY;\nvarying float vFacingSky;\n';
  shader.vertexShader=vary+shader.vertexShader.replace('vCoach=position;',`
    vCoach=position;
    vFilmX=normalMatrix*vec3(1.,.47,0.);
    vFilmY=normalMatrix*vec3(0.,-.63,1.);
    vFacingSky=max(0.,normal.y);
  `);
  shader.fragmentShader=vary+'uniform sampler2D uCarBeads;\nuniform samplerCube uRoadSky;\nuniform float uCarRain;\n'+probeFilter+shader.fragmentShader
    .replace('#include <clearcoat_normal_fragment_maps>',`
      #include <clearcoat_normal_fragment_maps>
      vec2 waterRim=vec2(0.);
      if(uCarRain>.0001){
        vec2 projection=(vCoach.xz+vCoach.y*vec2(.47,-.63))*1.59;
        projection+=.014*sin(projection.yx*5.19+.7);
        vec4 bead=texture2D(uCarBeads,projection);
        float filmAmount=uCarRain*(.38+.62*vFacingSky)*smoothstep(.03,.41,vCoach.y);
        vec2 slopeUV=(bead.rg-vec2(128./255.))*2.;
        vec3 tilt=vFilmX*slopeUV.x+vFilmY*slopeUV.y;
        tilt-=normal*dot(tilt,normal);
        normal=normalize(normal+tilt*(.76*filmAmount));
        #ifdef USE_CLEARCOAT
          clearcoatNormal=normal;
        #endif
        waterRim=bead.ba*filmAmount;
        roughnessFactor*=1.-.24*filmAmount;
        diffuseColor.rgb*=1.-.048*filmAmount;
      }
    `)
    .replace('#include <opaque_fragment>',`
      #ifdef USE_ENVMAP
        outgoingLight=outgoingLight*(1.-.15*waterRim.x)+vec3(.77,.83,.9)*waterRim.y*envMapIntensity;
      #endif
      #include <opaque_fragment>
    `);
}

// The local road probe carries distance in alpha. reflections.js extends the
// same shader with parallax correction and, at full detail, shell ray hits.
function finish(material,kind,film){
  const glossy=kind==='paint'||kind==='glass';
  const response=kind==='glass'?`
    float glaze=.34+.64*pow(fresnel,3.);
    outgoingLight=mix(outgoingLight*vec3(.23,.29,.38),sky*vec3(.82,.94,1.),glaze);
    diffuseColor.a=mix(.62,.98,glaze);
  `:kind==='paint'?`
    float clear=.072+.91*pow(fresnel,4.05);
    float top=smoothstep(.04,.92,vFacingSky);
    float coat=mix(clear,1.,.047+.123*top+.055*uCarRain);
    vec3 metal=totalDiffuse*vec3(.93,.98,1.07)+max(outgoingLight-totalDiffuse,vec3(0.))*.36;
    outgoingLight=mix(metal,sky*vec3(.83,.89,.95),coat);
  `:`
    float polish=.052+.19*pow(fresnel,3.);
    outgoingLight=mix(outgoingLight,sky*vec3(.42,.45,.49),polish);
  `;
  material.customProgramCacheKey=()=> 'hanami-'+kind;
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vCoach;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vCoach=position;');
    shader.fragmentShader='varying vec3 vCoach;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eye=normalize(vViewPosition);
      vec3 incidence=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
      float streetMip=streetLod(incidence,${glossy?'.41': '1.85'}+.09*uCarRain);
      vec3 sky=textureLod(uRoadSky,incidence,streetMip).rgb;
      float fresnel=1.-clamp(dot(normal,eye),0.,1.);
      ${response}
      outgoingLight*=mix(.43,1.,smoothstep(.015,.4,vCoach.y));
      #include <opaque_fragment>`);
    addRainFinish(shader,film);
  };
}

function dress(root,film){
  const palette=new Map();
  root.traverse(o=>{
    if(!o.isMesh)return;
    const key=o.material.name;
    const id=key+(o.geometry.hasAttribute('color')?'_ao':'');
    if(!palette.has(id)){
      let m=o.material;
      if(m.map)m.map.anisotropy=4;
      if(key==='paint'||key==='glass'){
        m=new THREE.MeshPhysicalMaterial();
        THREE.MeshStandardMaterial.prototype.copy.call(m,o.material);
        m.clearcoat=1;m.clearcoatRoughness=.055;m.ior=1.51;
        if(key==='paint'){
          m.color.setRGB(.039,.046,.066);m.roughness=.28;m.metalness=.54;
        }else{
          m.transparent=true;m.depthWrite=false;m.roughness=.081;m.metalness=.12;
          m.color.setRGB(.06,.088,.11);m.side=THREE.FrontSide;
        }
        finish(m,key,film);
      }
      if(['carbon','diffuser','titanium','rim','steel'].includes(key)){
        m.metalness=key==='carbon'?.26:.68;m.roughness=key==='diffuser'?.43:.29;
        if(key==='carbon'){m.color.setScalar(.68);m.map.repeat.set(3,3);m.map.wrapS=m.map.wrapT=THREE.RepeatWrapping}
        if(key==='diffuser'){m.color.setRGB(.013,.016,.019);m.envMapIntensity=.33}
        if(key==='steel')m.color.setRGB(.044,.048,.053);
        if(key!=='rim'&&key!=='steel')finish(m,'metal',film);
      }
      if(key==='alloy'){m.color.setRGB(.061,.065,.076);m.metalness=.8}
      if(key==='rim'||key==='trim'||key==='steel'){m.envMapIntensity=.45}
      if(key==='mesh'){m.color.setRGB(.006,.008,.011);m.roughness=.65}
      if(['tire','rim','diffuser','mesh','trim','steel'].includes(key))m.side=THREE.DoubleSide;
      if(key==='tire'){m.roughness=.8;m.metalness=0;m.color.setRGB(.009,.0095,.011)}
      if(key==='lens'){m.transparent=true;m.opacity=.145;m.depthWrite=false;m.roughness=.09;m.metalness=.44}
      if(key==='mirror'){m.color.setScalar(.62);m.metalness=.92;m.roughness=.045;finish(m,'metal',film)}
      if(key==='accent'||key==='sidewall'){m.color.setRGB(1,.55,.006);m.roughness=.26;m.metalness=.27}
      if(key==='fabric'||key==='leather'||key==='cockpit'){m.roughness=.69;m.metalness=.01}
      if(key==='lamp')m.emissive.setRGB(.77,.91,1);
      if(key==='rear'||key==='brake')m.emissive.setRGB(1,.006,.0015);
      if(key==='core'){m.emissive.setRGB(.73,.035,.001);m.emissiveIntensity=.54}
      if(key==='ring'){m.emissive.setRGB(1,.104,.003);m.emissiveIntensity=.89}
      palette.set(id,m);
    }
    o.material=palette.get(id);
    o.castShadow=o.receiveShadow=!o.material.transparent;
    if(o.material.transparent)o.renderOrder=4;
  });
  return Object.fromEntries(palette);
}

export async function createCar(){
  const url=new URL('../assets/player/centenario.glb',import.meta.url);
  const {scene:body}=await new GLTFLoader().loadAsync(url.href);
  const root=new THREE.Group();root.name='Centenario LP 770-4';
  root.add(body);body.name='Shell';
  const film=rainFinish(),mat=dress(body,film);
  const {lamps,stop}=roadIllumination(root);
  // Hubs turn with the steering rack. Brake discs and calipers sit behind the rims.
  const bell=new THREE.CylinderGeometry(.232,.232,.043,40).rotateZ(Math.PI*.5);
  const casing=new THREE.MeshStandardMaterial({color:0x16171c,roughness:.52,metalness:.39});
  const wheels=['FL','FR','RL','RR'].map((end,i)=>{
    const pod=body.getObjectByName('Wheel'+end);
    const tire=pod.getObjectByName('Wheel'+end+'_tire');
    const box=tire.geometry.boundingBox;
    const hub=new THREE.Group(),axle=new THREE.Group();
    hub.name='Hub_'+end;axle.name='Axle_'+end;
    const center=box.getCenter(new THREE.Vector3());
    const radius=(box.max.y-box.min.y)*.5;
    root.add(hub);hub.add(axle);axle.add(pod);
    pod.position.copy(center).negate();
    hub.position.copy(center);hub.position.y=radius;
    const motor=new THREE.Mesh(bell,casing);
    motor.position.x=-Math.sign(center.x)*.092;
    hub.add(motor);
    return {hub,axle,radius,front:i<2};
  });
  const wheelbase=wheels[2].hub.position.z-wheels[0].hub.position.z;
  const yoke=body.getObjectByName('Yoke'),column=new THREE.Group();
  column.position.set(-.356,.75,-.144);
  yoke.position.copy(column.position).negate();column.add(yoke);body.add(column);
  const steeringAxis=new THREE.Vector3(0,.264,.965).normalize();
  const wing=body.getObjectByName('Airbrake');
  const blade=new THREE.Group();
  blade.position.set(0,.925,2.285);
  wing.position.copy(blade.position).negate();blade.add(wing);body.add(blade);
  const piston=new THREE.BoxGeometry(.028,1,.059).translate(0,.5,0);
  const guides=[-1,1].map(sign=>{
    const guide=new THREE.Mesh(piston,casing);
    guide.position.set(sign*.483,.867,2.264);
    body.add(guide);
    return guide;
  });
  let deployed=false,phase=0;
  const duration=.82;
  function aero(dt,state){
    const kmh=state.speed*3.6;
    if(state.time===0){phase=0;deployed=false;for(const w of wheels)w.axle.rotation.x=0;}
    if(kmh>112||(kmh>62&&state.brake>.49))deployed=true;
    else if(kmh<78&&state.brake<.25||kmh<35)deployed=false;
    phase=clamp(phase+(deployed||state.aeroHold?dt:-dt),0,duration);
    const f=smoothstep(phase,0,duration);
    blade.position.y=.925+.155*f;
    blade.position.z=2.285+.035*f;
    blade.rotation.x=-.16*f;
    for(const guide of guides){
      guide.scale.y=.052+.155*f;
      guide.rotation.x=.168*f;
      guide.visible=f>.005;
    }
  }
  let pitch=0,roll=0,pitchV=0,rollV=0,heave=0,heaveV=0,roadPhase=0;
  function update(dt,state) {
    const speed=state.speed||0, accel=state.accel||0, g=state.lateralAcc||0;
    const rain=clamp(state.rain||0,0,1);
    film.uCarRain.value=rain;
    mat.paint.clearcoatRoughness=mat.paint_ao.clearcoatRoughness=.04-.012*rain;
    const brake=clamp(state.brake||0,0,1), steer=clamp(state.steer||0,-34*Math.PI/180,34*Math.PI/180);
    column.quaternion.setFromAxisAngle(steeringAxis,-steer*4.6);
    aero(dt,state);
    const bend=Math.tan(steer)/wheelbase;
    const travel=speed*clamp(dt,0,.12);
    const rearRoll=1-smoothstep(state.hand||0,.06,.95);
    const motion=smoothstep(Math.abs(speed),.1,7);
    for(const w of wheels) {
      const factor=1-w.hub.position.x*bend;
      // Ackermann steering and individual rolling distances about one turn
      // centre. Calipers turn with the hub, only the axle rolls.
      const angle=w.front?lerp(steer,Math.atan2(wheelbase*bend,factor),.85):0;
      w.hub.rotation.y=-angle;
      const path=w.front?factor/Math.cos(angle):factor*rearRoll;
      w.axle.rotation.x=(w.axle.rotation.x-travel*path/w.radius)%turn;
    }
    // Integrate load transfer on sprung parts only. Hubs remain in contact.
    roadPhase=(roadPhase+speed*dt*.35)%(turn*100);
    const pitchCmd=clamp(accel*.00162,-.018,.014);
    const rollCmd=clamp(g*.00238,-.034,.034);
    const heaveCmd=motion*.0014*(Math.sin(roadPhase)+.30*Math.sin(roadPhase*2));
    for(let t=Math.min(dt,.15);t>1e-7;t-=1/120) {
      const h=Math.min(t,1/120);
      pitchV+=((pitchCmd-pitch)*218-pitchV*19)*h;
      rollV+=((rollCmd-roll)*197-rollV*17.8)*h;
      heaveV+=((heaveCmd-heave)*780-heaveV*31)*h;
      pitch+=pitchV*h; roll+=rollV*h; heave+=heaveV*h;
    }
    const settle=smoothstep(Math.abs(speed),0,2.8);
    body.rotation.set(pitch*settle,0,roll*settle);
    body.position.y=heave*settle-.004*motion;

    const lit=state.lights!==false;
    const pedal=smoothstep(Math.max(brake,.43*(state.hand||0)),.005,.32);
    mat.lamp.emissiveIntensity=lit?3.3:.022;
    mat.rear.emissiveIntensity=(lit?1.5:.09)+pedal*3.45;
    lamps.visible=lit;
    stop.visible=pedal>.015;
    stop.material.opacity=pedal*lerp(.065,.18,brake);
  }
  update(0,{lights:true,time:0});
  return {root,update,body,wheels,localSky:film.uRoadSky,get deployment(){return phase/duration}};
}
