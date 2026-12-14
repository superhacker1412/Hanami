import {clamp,districts} from './drive.js'

export const weatherTypes=['Sunny','Overcast','Rain','Storm']
export const views=['Close','Chase','Bonnet','Far']
export const defaults={
  cam:0,camRig:2,quality:'Auto',weather:'Sunny',exposure:1,blur:.67,shake:.86,density:.54,
  volume:.55,hud:true,stats:true,record:0,muted:false,rays:true
}
const qualities=['Eco','Auto','High','Ultra']
const ranges=[
  ['density','Traffic density',0,100],['shake','Camera shake',0,130],['blur','Motion blur',0,100],
  ['exposure','Brightness',70,135],['volume','Master volume',0,100]
]
const memory='hanami-1.0'
export function isMobile(){
  return !!navigator.userAgentData?.mobile||/iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent)
    ||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
}
export function readSettings(test){
  const settings={...defaults}
  if(test)return settings
  let saved
  try{
    saved=JSON.parse(localStorage.getItem(memory))
  }catch{return settings}
  if(!saved||typeof saved!=='object'||Array.isArray(saved))return settings
  // Start once on the new close view, then remember any later camera selection.
  if(saved.camRig===settings.camRig&&Number.isInteger(saved.cam)&&saved.cam>=0&&saved.cam<views.length)settings.cam=saved.cam
  if(qualities.includes(saved.quality))settings.quality=saved.quality
  if(weatherTypes.includes(saved.weather))settings.weather=saved.weather
  for(const k of ['hud','stats','muted','rays'])if(typeof saved[k]==='boolean')settings[k]=saved[k]
  for(const [k,,min,max] of ranges){
    if(Number.isFinite(saved[k]))settings[k]=clamp(Math.round(saved[k]*100),min,max)/100
  }
  if(Number.isFinite(saved.record)&&saved.record>=0&&saved.record<=Number.MAX_SAFE_INTEGER)settings.record=saved.record
  return settings
}

const glyphs={
  settings:'<path d="M3 6h5m5 0h8M3 12h11m5 0h2M3 18h2m5 0h11"/><circle cx="10.5" cy="6" r="2.2"/><circle cx="16.5" cy="12" r="2.2"/><circle cx="7.5" cy="18" r="2.2"/>',
  audio:'<path d="M3 9v6h4l5 4V5L7 9zM15 9q3 3 0 6m3-9q6 6 0 12"/>',
  muted:'<path d="M3 9v6h4l5 4V5L7 9zM16 10l5 5m0-5-5 5"/>',
  fullscreen:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  close:'<path d="m5 5 14 14M5 19 19 5"/>',
  camera:'<path d="m3 7 5 0 2-3h4l2 3h5v12H3z"/><circle cx="12" cy="13" r="3"/>',
  pause:'<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  left:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 5 7 7-7 7"/>',
  hand:'<circle cx="12" cy="12" r="7"/><path d="M3.9 5q-5.5 7 0 14M20.1 5q5.5 7 0 14M10.6 15V9h2a2 2 0 1 1 0 4h-2"/>',
  rear:'<path d="M5 6h14c2 0 3 1 3 3l-1 6q0 2-2 2H5q-2 0-2-2L2 9c0-2 1-3 3-3ZM12 3v3M8 13l2-2m0 3 4-4"/>',
  gas:'<path d="M5 18l7-6 7 6M5 11l7-6 7 6"/>',
  nitro:'<path d="M14 2 4 14h7l-1 8 10-12h-7z"/>',
  brake:'<path d="M5 5h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM8 9v6m4-6v6m4-6v6"/>',
  headlights:'<path d="M13 5q9 0 9 7t-9 7Q9 12 13 5ZM2 9l6-2m-6 6 6-2m-6 6 6-2"/>',
  brakes:'<circle cx="12" cy="12" r="7"/><path d="M3.9 5q-5.5 7 0 14M20.1 5q5.5 7 0 14M12 8v5m0 2.5v.2"/>',
  Sunny:'<circle cx="12" cy="12" r="4.7"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4.3 4.3l2.2 2.2m11 11 2.2 2.2m0-15.4-2.2 2.2m-11 11-2.2 2.2"/>',
  Overcast:'<path d="M5 18a4 4 0 0 1 0-8 6.5 6.5 0 0 1 12.5-1A4.5 4.5 0 1 1 18 18Z"/>',
  Rain:'<path d="M5 14a3.5 3.5 0 0 1 0-7 6.5 6.5 0 0 1 12.5 0 3.5 3.5 0 1 1 0 7ZM7 17l-1 3m6-3-1 3m6-3-1 3"/>',
  Storm:'<path d="M5 15a4 4 0 0 1 0-8 6.5 6.5 0 0 1 12.5 0 4 4 0 1 1 0 8M13 10l-4 6h5l-4 6"/>'
}
const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${glyphs[k]}</svg>`
const button=(id,glyph,title)=>`<button id="${id}" class="square" title="${title}" aria-label="${title}">${icon(glyph)}</button>`
const blossom=`<svg class="blossom" viewBox="-51 -51 102 102" fill="currentColor" aria-hidden="true">
  ${[0,72,144,216,288].map(a=>`<g transform="rotate(${a})">
    <path d="M-2-7C-15-16-23-35-7-48L0-37 7-48C23-35 15-16 2-7L0-20Z"/>
    <circle cy="-3" r="2.5"/>
  </g>`).join('')}
</svg>`

// Hand-lettered condensed logotype. Incline the letters as a unit to preserve spacing.
const wordmark=`<svg class="wordmark" viewBox="0 0 552 112" aria-label="Hanami" role="img">
  <g fill="currentColor" transform="translate(24 1) skewX(-12)">
    <path d="M0 0H28V43H56V0H84V110H56V66H28V110H0Z"/>
    <path fill-rule="evenodd" d="M91 110 115 0H162L185 110H156L153 90H118L115 110ZM123 68H149L141 22H133Z"/>
    <path d="M192 110V0H222L250 54V0H276V110H248L218 53V110Z"/>
    <path fill-rule="evenodd" d="M283 110 307 0H354L377 110H348L345 90H310L307 110ZM315 68H341L333 22H325Z"/>
    <path d="M384 110V0H420L437 48 454 0H490V110H463V48L442 99H432L411 48V110Z"/>
    <path d="M498 0H526V110H498Z"/>
  </g>
</svg>`
// The seal uses vector strokes for 花見, so it also works on machines without CJK fonts.
const seal=`<svg class="seal" viewBox="0 0 53 98" aria-hidden="true">
  <rect x="1.5" y="1.5" width="50" height="95" rx="3" fill="none" stroke="currentColor" stroke-width="3"/>
  <path fill="none" stroke="currentColor" stroke-linecap="square" stroke-linejoin="bevel" stroke-width="3.4" d="M9 15 44 14M19 10l1 10M35 10l-1 9M22 23q-3 6-12 12M17 30v13M29 22v17q0 4 10 3 5 0 5-6M41 24q-5 5-12 8M15 55v21M15 55h23v21H15M16 62h21M16 69h21M23 76q-2 9-14 11M30 76v8q0 4 9 3 5 0 5-5"/>
</svg>`
const flag=`<svg viewBox="0 0 28 25" aria-hidden="true" fill="currentColor"><g transform="translate(5 2) skewX(-12)"><path d="M0 0H2V21H0ZM4 0H9V5H4ZM14 0H19V5H14ZM9 5H14V10H9ZM19 5H24V10H19ZM4 10H9V15H4ZM14 10H19V15H14Z"/></g></svg>`

function dashboard(){
  const sweep=248
  const point=(angle,r)=>{
    const rad=(angle-sweep/2)*Math.PI/180
    return [(120+Math.sin(rad)*r).toFixed(2),(120-Math.cos(rad)*r).toFixed(2)]
  }
  const arc=(r,a=0,b=sweep)=>`M${point(a,r)}A${r},${r} 0 ${b-a>180?1:0} 1 ${point(b,r)}`
  let scale=''
  for(let mark=0;mark<=45;mark++){
    const angle=mark*sweep/45
    const major=mark%5===0
    const [x,y]=point(angle,77)
    scale+=`<path d="M${point(angle,101)} L${point(angle,major?89:96)}" stroke="${mark>=40?'#ff7698':'currentColor'}" stroke-width="${major?2:1}" opacity="${major?1:.68}"/>`
    if(major)scale+=`<text x="${x}" y="${y}" dy=".34em" fill="${mark>=40?'#ff8da7':'currentColor'}">${mark/5}</text>`
  }
  return `<div id="meters">
    <svg class="dial" viewBox="0 0 240 224" aria-hidden="true">
      <defs>
        <radialGradient id="dialShade"><stop offset="0" stop-color="#160c1d" stop-opacity=".84"/><stop offset=".73" stop-color="#160c1d" stop-opacity=".62"/><stop offset="1" stop-color="#1b0f1e" stop-opacity="0"/></radialGradient>
        <linearGradient id="rpmColor"><stop stop-color="#fff6ec"/><stop offset=".59" stop-color="#ffb5cf"/><stop offset="1" stop-color="#ff4e89"/></linearGradient>
      </defs>
      <circle cx="120" cy="120" r="119" fill="url(#dialShade)"/>
      <path d="${arc(109)}" stroke="#261025" stroke-opacity=".45" stroke-width="9" fill="none"/>
      <path d="${arc(109)}" stroke="currentColor" stroke-opacity=".35" stroke-width="5" fill="none"/>
      <path d="${arc(109,8*sweep/9)}" stroke="#ff4c80" stroke-opacity=".75" stroke-width="5" fill="none"/>
      <path id="rev" d="${arc(109)}" stroke="url(#rpmColor)" stroke-width="6" fill="none" pathLength="100" stroke-dasharray="100 100" stroke-dashoffset="100"/>
      ${scale}
      <path id="pointer" d="M117 2H123L120 34Z" fill="white" transform="rotate(-124 120 120)"/>
      <path d="M53 188Q78 211 120 211T187 188" fill="none" stroke="#fff5"/>
    </svg>
    <div id="gear">1</div>
    <b id="speed">0</b>
    <div id="driveData"><span id="lamps" title="Headlights">${icon('headlights')}</span>KM/H<span id="disc" title="Brake">${icon('brakes')}</span></div>
    <span id="revN">950 RPM</span>
  </div>`
}

function layout(){
  return `<section id="landing">
    <div id="brandbox"><div id="brand">${blossom}MORAX <b>HUB</b></div></div>
    <div class="tools">${button('speaker','audio','Sound · M')}${button('screen','fullscreen','Fullscreen · F11 / F')}</div>
    <div id="intro">
      <div class="overline"><i></i> ENDLESS DRIVE</div>
      <h1>${wordmark}${seal}</h1>
      <div class="edition">Lamborghini <b>Centenario LP 770-4</b> · V12</div>
      <div id="launch">
        <button class="primary" id="drive" disabled>${flag}<span>LOADING</span><kbd>Enter</kbd></button>
        ${button('options','settings','Settings')}
      </div>
    </div>
    <div class="heroFoot">
      <div class="route"><span id="skyIcon"></span><span id="sky"></span><i></i>${districts[0][1]}</div>
      <div id="best">Personal best <b>0.00 KM</b></div>
    </div>
  </section>
  <section id="hud" hidden>
    <div class="runInfo">
      <div class="location">${blossom}<div><span id="district"></span><b id="distance"></b></div></div>
      <div id="tank">${icon('nitro')}<strong id="nitroState">NITRO</strong><span><i id="nitroFill"></i></span><b id="nitroPercent">100%</b></div>
      <div id="slide" hidden><strong>DRIFT</strong><span id="slideAngle"></span><span id="slideLength"></span></div>
    </div>
    ${dashboard()}
    <div class="clean"><div>Clean run<strong id="km">0.00 KM</strong></div><div>Passes<strong id="overtakes">0</strong></div></div>
    <div id="help"><kbd>W A S D</kbd> Drive <kbd>Space</kbd> Drift <kbd>W + Shift</kbd> Nitro <kbd>C</kbd> Camera <kbd>Esc</kbd> Pause</div>
  </section>
  <section id="actions" hidden>${button('camera','camera','Camera · C')}${button('pause','pause','Pause · Esc')}</section>
  <section id="touch" hidden>
    <div>${button('rear','rear','Look back')}${button('left','left','Steer left')}${button('right','right','Steer right')}</div>
    <div>${button('nitro','nitro','Nitro + gas')}${button('hand','hand','Handbrake')}${button('brake','brake','Brake')}${button('gas','gas','Accelerate')}</div>
  </section>
  <div id="stats" hidden></div><div id="toast" role="status" hidden></div>
  <section id="panel" role="dialog" aria-modal="true" aria-labelledby="panelHeading" hidden>
    <article>
      <header>${blossom}<h2 id="panelHeading">SETTINGS</h2>${button('close','close','Close')}</header>
      <div id="settings">
        <div class="row">Camera<div role="group" aria-label="Camera" class="select" id="cameras"></div></div>
        <div class="row">Graphics<div role="group" aria-label="Graphics" class="select" id="quality"></div></div>
        <div class="row">Weather<div role="group" aria-label="Weather" class="select" id="weather"></div></div>
        ${ranges.map(([k,label,min,max])=>`<label for="${k}">${label}<input type="range" id="${k}" min="${min}" max="${max}" step="1"><output for="${k}"></output></label>`).join('')}
        <label>Ray-traced reflections <input type="checkbox" id="rays"></label>
        <label>Driving HUD<input type="checkbox" id="showHud"></label>
        <label>FPS counter<input type="checkbox" id="showStats"></label>
      </div>
      <details><summary>Controls</summary>
        <p class="touchHelp">Hold the lightning bolt for nitro with gas. Tap the handbrake while steering to start a drift.</p>
        <p>Drift and pass cars cleanly to refill nitro faster.</p>
        <p><kbd>W S</kbd> Accelerate / brake · <kbd>A D</kbd> Steer · Arrow keys also work</p>
        <p><kbd>Shift</kbd> + gas for nitro · <kbd>Space</kbd> Handbrake + steer to drift</p>
        <p><kbd>R</kbd> Restart · <kbd>L</kbd> Lights</p>
        <p><kbd>K</kbd> Active rear spoiler · Auto / Extended</p>
        <p><kbd>C</kbd> Camera · <kbd>V</kbd> / <kbd>B</kbd> Rear view · Drag to orbit</p>
        <p><kbd>H</kbd> HUD · <kbd>M</kbd> Sound · <kbd>F11</kbd> / <kbd>F</kbd> Fullscreen</p>
        <p><kbd>Esc</kbd> Pause / resume · <kbd>P</kbd> FPS · <kbd>T</kbd> Weather</p>
        <p>Gamepad · Left stick to steer, right stick to orbit, RT / LT to drive, RT + B for nitro, A for handbrake, Y for camera and Start to pause.</p>
      </details>
      <details><summary>Credits</summary>
        <p>Hanami 1.3 by Morax Hub.</p>
        <p><a href="https://sketchfab.com/3d-models/lamborghini-centenario-lp-770-interior-sdc-d679af35b5694301a185c7454a700c73" target="_blank" rel="noopener">Lamborghini Centenario LP 770-4</a> by SDC PERFORMANCE (Lambo_SC04). Adapted for this game under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.</p>
        <p><a href="./CREDITS.md" target="_blank" rel="noopener">All credits and licenses</a></p>
      </details>
      <div class="panelFoot"><button class="primary" id="resume">DONE</button><button id="restart">RESTART</button><button id="menu">MAIN MENU</button></div>
    </article>
  </section>`
}

function setupTouches(D,actions){
  const held=new Map()
  const release=event=>{
    const name=held.get(event.pointerId)
    if(!name)return
    held.delete(event.pointerId)
    for(const active of held.values())if(active===name)return
    D[name].classList.remove('pressed')
    actions.touch(name,false)
  }
  for(const name of ['left','right','gas','brake','rear','hand','nitro']){
    const el=D[name]
    el.onpointerdown=event=>{
      event.preventDefault()
      el.setPointerCapture(event.pointerId)
      held.set(event.pointerId,name)
      el.classList.add('pressed')
      actions.touch(name,true)
    }
    el.onpointercancel=el.onlostpointercapture=el.onpointerup=release
  }
  return ()=>{
    for(const pointerId of held.keys())release({pointerId})
  }
}

export function ui(app,settings,actions,test){
  app.classList.toggle('touch-device',isMobile()||matchMedia('(pointer: coarse)').matches)
  app.innerHTML=layout()
  // Native offline players do not open browser windows.
  if(window.chrome?.webview){
    for(const link of app.querySelectorAll('details a')){
      link.replaceWith(link.href.endsWith('CREDITS.md')?'Full attribution in CREDITS.md in the game folder':link.textContent)
    }
  }
  const D=Object.fromEntries(Array.from(app.querySelectorAll('[id]'),node=>[node.id,node]))
  const resetTouches=setupTouches(D,actions)
  let mode='loading',timer=0,shown=false
  function save(){
    if(!test)try{localStorage.setItem(memory,JSON.stringify(settings))}catch{}
  }
  function notify(str){
    D.toast.textContent=str;D.toast.hidden=false;clearTimeout(timer)
    timer=setTimeout(()=>D.toast.hidden=true,1550)
  }
  function select(el,options,key){
    el.innerHTML=options.map(v=>`<button>${v}</button>`).join('')
    Array.from(el.children).forEach((button,i)=>button.onclick=()=>{
      settings[key]=key==='cam'?i:options[i]
      actions.settings(key)
      sync()
    })
  }
  function highlight(el,index){
    Array.from(el.children).forEach((button,i)=>{
      button.classList.toggle('active',index===i)
      button.setAttribute('aria-pressed',String(index===i))
    })
  }
  function sliders(){
    for(const [key,,min,max] of ranges){
      const value=Math.round(settings[key]*100)
      const el=D[key]
      el.value=value
      el.style.setProperty('--filled',((value-min)/(max-min)*100)+'%')
      el.nextElementSibling.value=value+'%'
    }
  }
  select(D.cameras,views,'cam');select(D.quality,qualities,'quality');select(D.weather,weatherTypes,'weather')
  for(const [key] of ranges){
    D[key].oninput=()=>{
      settings[key]=Number(D[key].value)/100
      if(key==='volume')settings.muted=false
      actions.settings(key)
      sync()
    }
  }
  D.showHud.onchange=()=>{settings.hud=D.showHud.checked;sync()}
  D.rays.onchange=()=>{settings.rays=D.rays.checked;actions.settings('rays');sync()}
  D.showStats.onchange=()=>{settings.stats=D.showStats.checked;sync()}
  function sync(){
    D.speaker.innerHTML=icon(settings.muted||!settings.volume?'muted':'audio')
    D.speaker.setAttribute('aria-pressed',String(!settings.muted&&!!settings.volume))
    D.best.querySelector('b').textContent=(settings.record/1000).toFixed(2)+' KM'
    D.sky.textContent=settings.weather
    D.skyIcon.innerHTML=icon(settings.weather)
    D.showHud.checked=settings.hud;D.showStats.checked=settings.stats
    D.rays.checked=settings.rays
    D.rays.disabled=settings.quality==='Eco'
    sliders()
    highlight(D.quality,qualities.indexOf(settings.quality))
    highlight(D.weather,weatherTypes.indexOf(settings.weather))
    highlight(D.cameras,settings.cam)
    D.stats.hidden=!settings.stats||mode!=='run'
    D.hud.hidden=mode!=='run'||!settings.hud
    D.actions.hidden=mode!=='run'
    D.actions.classList.toggle('pause-only',!settings.hud)
    D.actions.classList.toggle('no-stats',!settings.stats)
    D.camera.hidden=!settings.hud
    D.touch.hidden=mode!=='run'
    D.landing.hidden=!(mode==='menu'||mode==='loading')
    D.panel.hidden=mode!=='settings'&&mode!=='pause'
    D.menu.hidden=D.restart.hidden=mode!=='pause'
    D.resume.textContent=mode==='pause'?'RESUME':'DONE'
    D.panelHeading.textContent=mode==='pause'?'PAUSED':'SETTINGS'
    D.options.disabled=D.drive.disabled=mode==='loading'
    D.drive.querySelector('span').textContent=mode==='loading'?'LOADING':'DRIVE'
    save()
  }
  function set(next){
    mode=next;D.toast.hidden=true;sync()
    if(mode!=='run')resetTouches()
    if(!D.panel.hidden)D.panel.querySelector('article').scrollTop=0
    if(mode==='run'&&!shown){
      D.help.classList.add('show');shown=true
      setTimeout(()=>D.help.classList.remove('show'),5200)
    }
  }
  for(const name of ['options','pause','resume','close'])D[name].onclick=()=>actions.pause()
  // Pointer clicks must leave Enter and Space available for driving.
  for(const el of [D.camera,D.speaker,D.screen])el.onmousedown=event=>event.preventDefault()
  D.drive.onclick=()=>actions.run()
  D.restart.onclick=()=>actions.run()
  D.menu.onclick=()=>actions.menu()
  D.screen.onclick=actions.fullscreen
  D.speaker.onclick=actions.mute
  D.camera.onclick=actions.cam
  D.panel.onclick=ev=>{if(ev.target===D.panel)actions.pause()}
  const text=(element,value)=>{
    const str=String(value)
    if(element.textContent!==str)element.textContent=str
  }
  let lastRpm=-1,lastCharge=-1
  function show(p,fps){
    if(!D.stats.hidden)text(D.stats,fps)
    const boosting=p.boost>.05
    D.nitro.classList.toggle('boosting',boosting)
    if(D.hud.hidden)return
    const charge=Math.round(100*clamp(p.nitro??1))
    if(charge!==lastCharge){
      D.nitroFill.style.transform='scaleX('+charge/100+')'
      text(D.nitroPercent,charge+'%')
      lastCharge=charge
    }
    D.tank.classList.toggle('boosting',boosting)
    text(D.nitroState,boosting?'BOOST':'NITRO')
    const drifting=p.drift>.07
    if(D.slide.hidden===drifting)D.slide.hidden=!drifting
    if(drifting){
      text(D.slideAngle,Math.round(Math.abs(p.driftAngle)*180/Math.PI)+'°')
      text(D.slideLength,Math.round(p.driftDistance)+' M')
    }
    text(D.speed,Math.round(p.speed*3.6))
    text(D.gear,p.gear)
    const rpm=Math.round(p.rpm/25)*25
    if(lastRpm!==rpm){
      const ratio=clamp(rpm/9250)
      D.rev.setAttribute('stroke-dashoffset',(100*(1-ratio)).toFixed(2))
      D.pointer.setAttribute('transform',`rotate(${(ratio*248-124).toFixed(2)} 120 120)`)
      D.gear.classList.toggle('redline',rpm>=8300)
      text(D.revN,rpm+' RPM')
      lastRpm=rpm
    }
    D.lamps.classList.toggle('on',!!p.lights)
    D.disc.classList.toggle('on',p.brake>.1||p.hand>.1)
    D.disc.classList.toggle('hot',p.heat>.7)
    text(D.km,(p.clean/1000).toFixed(2)+' KM')
    text(D.district,districts[p.district][1])
    text(D.distance,(p.s/1000).toFixed(2)+' KM')
    text(D.overtakes,p.passes)
  }
  sync()
  return {set,show,sync,save,notify,mode:()=>mode}
}
