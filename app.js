/* =========================================================================
   T.MD — PORTFOLIO OS
   Vanilla JS + Three.js + GSAP. No frameworks, no build step.
   ========================================================================= */

(function(){
'use strict';

// Safety net: if anything throws during setup, force the loader out of the
// way instead of leaving the visitor stuck on a black screen forever.
window.addEventListener('error', function(){
  const l = document.getElementById('loader');
  if(l && !l.classList.contains('hide')){
    l.classList.add('hide');
    l.style.opacity = '0';
  }
});
setTimeout(function(){
  const l = document.getElementById('loader');
  if(l && !l.classList.contains('hide')){
    l.classList.add('hide');
    l.style.opacity = '0';
    if(typeof startExperience === 'function'){ try{ startExperience(); }catch(e){} }
  }
}, 9000);

gsap.registerPlugin(ScrollTrigger);

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const IS_TOUCH = window.matchMedia('(hover: none)').matches;

/* =========================================================================
   SOUND ENGINE — procedural, no external audio files needed
   ========================================================================= */
const Sound = (function(){
  let ctx = null;
  let enabled = true;
  function ensure(){
    if(!ctx){
      try{ ctx = new (window.AudioContext||window.webkitAudioContext)(); }catch(e){ enabled=false; }
    }
    if(ctx && ctx.state === 'suspended') ctx.resume();
  }
  function tone({freq=440, dur=0.08, type='sine', gain=0.05, glideTo=null}={}){
    if(!enabled) return;
    ensure();
    if(!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if(glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  }
  return {
    hover(){ tone({freq:1200, dur:0.05, type:'sine', gain:0.02}); },
    click(){ tone({freq:600, dur:0.09, type:'triangle', gain:0.05, glideTo:200}); },
    type(){ tone({freq:900+Math.random()*300, dur:0.02, type:'square', gain:0.015}); },
    boot(){ tone({freq:80, dur:1.4, type:'sine', gain:0.04, glideTo:440}); },
    whoosh(){ tone({freq:220, dur:0.6, type:'sine', gain:0.03, glideTo:20}); },
    setEnabled(v){ enabled = v; if(v) ensure(); },
    isEnabled(){ return enabled; }
  };
})();

// Unlock audio context on first interaction
['click','touchstart','keydown'].forEach(evt=>{
  window.addEventListener(evt, ()=>{ if(Sound.isEnabled()) Sound.click; }, {once:true, passive:true});
});

const soundToggle = document.getElementById('sound-toggle');
const soundLabel = document.getElementById('sound-label');
soundToggle.addEventListener('click', ()=>{
  const next = !Sound.isEnabled();
  Sound.setEnabled(next);
  soundToggle.classList.toggle('muted', !next);
  soundLabel.textContent = next ? 'AUDIO ON' : 'AUDIO OFF';
});

/* =========================================================================
   CUSTOM CURSOR
   ========================================================================= */
if(!IS_TOUCH){
  const dot = document.getElementById('cursor-dot');
  const ring = document.getElementById('cursor-ring');
  let mx=innerWidth/2, my=innerHeight/2, rx=mx, ry=my;

  window.addEventListener('mousemove', e=>{
    mx = e.clientX; my = e.clientY;
    dot.style.left = mx+'px'; dot.style.top = my+'px';
  });

  function ringLoop(){
    rx += (mx-rx)*0.18; ry += (my-ry)*0.18;
    ring.style.left = rx+'px'; ring.style.top = ry+'px';
    requestAnimationFrame(ringLoop);
  }
  ringLoop();

  function spawnParticle(x,y){
    const p = document.createElement('div');
    p.className='cursor-particle';
    p.style.left=x+'px'; p.style.top=y+'px';
    document.body.appendChild(p);
    const ang = Math.random()*Math.PI*2;
    const dist = 18+Math.random()*26;
    gsap.to(p, {
      x: Math.cos(ang)*dist, y: Math.sin(ang)*dist,
      opacity:0, duration:0.6+Math.random()*0.4, ease:'power2.out',
      onComplete:()=>p.remove()
    });
  }

  document.addEventListener('mouseover', e=>{
    const hoverable = e.target.closest('[data-hover], a, button, .skill-node, .project-row, .about-tag');
    if(hoverable){
      ring.classList.add('active');
      if(!hoverable.dataset.soundBound){
        hoverable.dataset.soundBound='1';
      }
      Sound.hover();
    }
  });
  document.addEventListener('mouseout', e=>{
    const hoverable = e.target.closest('[data-hover], a, button, .skill-node, .project-row, .about-tag');
    if(hoverable) ring.classList.remove('active');
  });
  document.addEventListener('click', e=>{
    Sound.click();
    for(let i=0;i<8;i++) spawnParticle(e.clientX, e.clientY);
  });
}

/* =========================================================================
   SCROLL PROGRESS BAR
   ========================================================================= */
const progressBar = document.getElementById('scroll-progress');
function updateProgress(){
  const h = document.documentElement;
  const scrolled = (h.scrollTop) / (h.scrollHeight - h.clientHeight) * 100;
  progressBar.style.width = scrolled + '%';
}
window.addEventListener('scroll', updateProgress, {passive:true});

/* =========================================================================
   AMBIENT BACKGROUND — infinite particle universe (persistent three.js layer)
   ========================================================================= */
const BG = (function(){
  const canvas = document.getElementById('bg-canvas');
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.setSize(innerWidth, innerHeight);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, innerWidth/innerHeight, 0.1, 2000);
  camera.position.set(0,0,60);

  // Starfield
  const STAR_COUNT = IS_TOUCH ? 1400 : 3200;
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(STAR_COUNT*3);
  for(let i=0;i<STAR_COUNT;i++){
    starPos[i*3]   = (Math.random()-0.5)*900;
    starPos[i*3+1] = (Math.random()-0.5)*900;
    starPos[i*3+2] = (Math.random()-0.5)*900;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos,3));
  const starMat = new THREE.PointsMaterial({color:0xffffff, size:0.9, transparent:true, opacity:0.7, sizeAttenuation:true});
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  // Slow-drifting dust particles (closer, larger, softer)
  const DUST_COUNT = IS_TOUCH ? 200 : 500;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(DUST_COUNT*3);
  const dustSpeed = new Float32Array(DUST_COUNT);
  for(let i=0;i<DUST_COUNT;i++){
    dustPos[i*3]   = (Math.random()-0.5)*220;
    dustPos[i*3+1] = (Math.random()-0.5)*220;
    dustPos[i*3+2] = (Math.random()-0.5)*220;
    dustSpeed[i] = 0.02+Math.random()*0.05;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos,3));
  const dustMat = new THREE.PointsMaterial({color:0xffffff, size:1.6, transparent:true, opacity:0.35});
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);

  // Wireframe grid plane (floor), faint
  const grid = new THREE.GridHelper(600, 40, 0x222222, 0x161616);
  grid.position.y = -60;
  scene.add(grid);

  // Floating wireframe geometries
  const floaters = [];
  const shapes = [
    new THREE.IcosahedronGeometry(6,0),
    new THREE.OctahedronGeometry(5,0),
    new THREE.TorusGeometry(5,1.2,6,16),
    new THREE.TetrahedronGeometry(6,0)
  ];
  for(let i=0;i<10;i++){
    const geo = shapes[i % shapes.length];
    const mat = new THREE.MeshBasicMaterial({color:0xffffff, wireframe:true, transparent:true, opacity:0.12});
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((Math.random()-0.5)*160,(Math.random()-0.5)*160,(Math.random()-0.5)*160 - 40);
    mesh.userData.rotSpeed = (Math.random()-0.5)*0.004;
    mesh.userData.floatOffset = Math.random()*Math.PI*2;
    scene.add(mesh);
    floaters.push(mesh);
  }

  let targetRX=0, targetRY=0, curRX=0, curRY=0;
  window.addEventListener('mousemove', e=>{
    targetRY = (e.clientX/innerWidth - 0.5) * 0.35;
    targetRX = (e.clientY/innerHeight - 0.5) * 0.2;
  });

  let scrollFactor = 0;
  window.addEventListener('scroll', ()=>{
    scrollFactor = window.scrollY / (document.documentElement.scrollHeight - innerHeight);
  }, {passive:true});

  const clock = new THREE.Clock();
  let paused = false;
  document.addEventListener('visibilitychange', ()=>{ paused = document.hidden; });

  function animate(){
    requestAnimationFrame(animate);
    if(paused) return;
    const t = clock.getElapsedTime();

    curRX += (targetRX-curRX)*0.03;
    curRY += (targetRY-curRY)*0.03;

    stars.rotation.y = t*0.008 + curRY*0.4;
    stars.rotation.x = curRX*0.3;

    // camera "flies" gently forward as user scrolls — cinematic dimension travel
    camera.position.z = 60 - scrollFactor*40;
    camera.position.y = -scrollFactor*10;
    camera.rotation.x = curRX*0.15;
    camera.rotation.y = curRY*0.15;

    const dp = dust.geometry.attributes.position.array;
    for(let i=0;i<DUST_COUNT;i++){
      dp[i*3+1] += dustSpeed[i]*0.06;
      if(dp[i*3+1] > 110) dp[i*3+1] = -110;
    }
    dust.geometry.attributes.position.needsUpdate = true;

    floaters.forEach(m=>{
      m.rotation.x += m.userData.rotSpeed;
      m.rotation.y += m.userData.rotSpeed*1.3;
      m.position.y += Math.sin(t*0.4 + m.userData.floatOffset)*0.01;
    });

    grid.material.opacity = 0.35;

    renderer.render(scene, camera);
  }
  if(!REDUCED_MOTION) animate(); else renderer.render(scene,camera);

  window.addEventListener('resize', ()=>{
    camera.aspect = innerWidth/innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  return {scene, camera, renderer};
})();

/* =========================================================================
   PARTICLE NAME FORMATION — samples target text to points, animates
   from a scattered cloud into the assembled name, then hands off to DOM text
   ========================================================================= */
function initParticleName(onComplete){
  const el = document.getElementById('hero-name-target');
  const text = el.textContent;
  const canvas = document.getElementById('name-canvas');
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.setSize(innerWidth, innerHeight);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, innerWidth/innerHeight, 0.1, 1000);
  camera.position.z = 100;

  // Render text to an offscreen 2D canvas to sample pixel positions
  function sampleTextPoints(){
    const off = document.createElement('canvas');
    const scale = 2;
    off.width = innerWidth*scale;
    off.height = 300*scale;
    const ctx2d = off.getContext('2d');
    ctx2d.fillStyle = '#000';
    ctx2d.fillRect(0,0,off.width,off.height);
    let fontSize = Math.min(innerWidth*0.09, 132) * scale;
    fontSize = Math.max(fontSize, 34*scale);
    ctx2d.fillStyle = '#fff';
    ctx2d.font = `900 ${fontSize}px Orbitron, sans-serif`;
    ctx2d.textAlign = 'center';
    ctx2d.textBaseline = 'middle';
    ctx2d.fillText(text, off.width/2, off.height/2);
    const imgData = ctx2d.getImageData(0,0,off.width,off.height).data;

    const pts = [];
    const gap = IS_TOUCH ? 5 : 3.2;
    for(let y=0;y<off.height;y+=gap){
      for(let x=0;x<off.width;x+=gap){
        const idx = (Math.floor(y)*off.width + Math.floor(x))*4;
        if(imgData[idx] > 128){
          pts.push({
            x: (x - off.width/2)/scale/4.6,
            y: -(y - off.height/2)/scale/4.6
          });
        }
      }
    }
    return pts;
  }

  const points = sampleTextPoints();
  const count = points.length || 1;

  const geo = new THREE.BufferGeometry();
  const targetPos = new Float32Array(count*3);
  const startPos = new Float32Array(count*3);
  const currentPos = new Float32Array(count*3);

  for(let i=0;i<count;i++){
    const p = points[i] || {x:0,y:0};
    targetPos[i*3] = p.x;
    targetPos[i*3+1] = p.y;
    targetPos[i*3+2] = (Math.random()-0.5)*4;

    startPos[i*3]   = (Math.random()-0.5)*260;
    startPos[i*3+1] = (Math.random()-0.5)*220;
    startPos[i*3+2] = (Math.random()-0.5)*260 - 80;

    currentPos[i*3]=startPos[i*3]; currentPos[i*3+1]=startPos[i*3+1]; currentPos[i*3+2]=startPos[i*3+2];
  }
  geo.setAttribute('position', new THREE.BufferAttribute(currentPos,3));

  const mat = new THREE.PointsMaterial({
    color:0xffffff, size: IS_TOUCH?1.6:1.3, transparent:true, opacity:0.95,
    blending:THREE.AdditiveBlending, depthWrite:false
  });
  const cloud = new THREE.Points(geo, mat);
  scene.add(cloud);

  const progress = {v:0};
  const noise = new Float32Array(count);
  for(let i=0;i<count;i++) noise[i] = Math.random();

  function render(){
    const pos = geo.attributes.position.array;
    const ease = progress.v;
    for(let i=0;i<count;i++){
      const jitter = (1-ease) * 6 * Math.sin(performance.now()*0.001 + noise[i]*10);
      pos[i*3]   = startPos[i*3]   + (targetPos[i*3]   - startPos[i*3])   * ease;
      pos[i*3+1] = startPos[i*3+1] + (targetPos[i*3+1] - startPos[i*3+1]) * ease + jitter*(1-ease);
      pos[i*3+2] = startPos[i*3+2] + (targetPos[i*3+2] - startPos[i*3+2]) * ease;
    }
    geo.attributes.position.needsUpdate = true;
    renderer.render(scene, camera);
  }
  render();

  function loop(){
    render();
    if(progress.v < 1 || document.body.dataset.nameLoopForever==='1') requestAnimationFrame(loop);
  }

  gsap.to(progress, {
    v:1, duration: REDUCED_MOTION?0.6:3.4, ease:'power3.out',
    onStart(){ requestAnimationFrame(loop); },
    onUpdate:render,
    onComplete(){
      // gentle ambient drift forever
      document.body.dataset.nameLoopForever='1';
      gsap.to(mat, {opacity:0, duration:1.1, delay:0.5, onComplete(){
        canvas.style.display='none';
      }});
      el.style.transition = 'color 1s ease';
      el.style.color = '#fff';
      if(onComplete) onComplete();
    }
  });

  window.addEventListener('resize', ()=>{
    camera.aspect = innerWidth/innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
}

/* =========================================================================
   LOADER SEQUENCE
   ========================================================================= */
const loader = document.getElementById('loader');
const loaderPct = document.getElementById('loader-pct');
const loaderRing = document.getElementById('loader-ring-fg');
const loaderStatus = document.getElementById('loader-status');
const CIRC = 439.8;
const statuses = ['SYSTEM','NEURAL NET','RENDER CORE','PARTICLE FIELD','READY'];

function runLoader(){
  const counter = {v:0};
  Sound.boot();
  gsap.to(counter, {
    v:100, duration: REDUCED_MOTION?0.4:2.6, ease:'power2.inOut',
    onUpdate(){
      const val = Math.floor(counter.v);
      loaderPct.textContent = String(val).padStart(2,'0');
      loaderRing.style.strokeDashoffset = CIRC - (CIRC*val/100);
      loaderStatus.textContent = statuses[Math.min(Math.floor(val/25), statuses.length-1)];
    },
    onComplete(){
      Sound.whoosh();
      gsap.to(loader, {opacity:0, duration:0.9, delay:0.15, onComplete(){
        loader.classList.add('hide');
        startExperience();
      }});
    }
  });
}
window.addEventListener('load', ()=>{ setTimeout(runLoader, 250); });
// fallback in case load event already fired
if(document.readyState==='complete') setTimeout(runLoader, 250);

/* =========================================================================
   HERO REVEAL SEQUENCE + SCROLL-TRIGGERED SECTION ANIMATIONS
   ========================================================================= */
let started = false;
function startExperience(){
  if(started) return;
  started = true;

  gsap.to('#nav', {opacity:1, duration:0.8, delay:0.3});

  initParticleName(()=>{
    const tl = gsap.timeline({delay:0.1});
    tl.to('.hud-frame', {opacity:1, duration:1});
    tl.to('#hero-role', {opacity:1, duration:0.8}, '-=0.6');
    tl.to('#hero-sub', {opacity:1, duration:0.8}, '-=0.4');
    tl.to('#scroll-cue', {opacity:1, duration:0.8}, '-=0.3');
  });

  initScrollReveals();
  initSkillsOrbit();
  initGlobe();
  initProjects();
  initExperiencePath();
  initTerminal();
}

function splitWords(){
  document.querySelectorAll('[data-split]').forEach(node=>{
    if(node.dataset.done) return;
    node.dataset.done = '1';
    const html = node.innerHTML;
    // preserve inner <span class="dim"> wrapping by splitting only text nodes
    const wrapper = document.createElement('span');
    wrapper.innerHTML = html;
    const walk = (parent)=>{
      parent.childNodes.forEach(child=>{
        if(child.nodeType === 3){ // text
          const frag = document.createDocumentFragment();
          child.textContent.split(' ').forEach((w,i,arr)=>{
            const span = document.createElement('span');
            span.className='word';
            span.textContent = w + (i<arr.length-1 ? '\u00A0':'');
            frag.appendChild(span);
          });
          child.replaceWith(frag);
        } else if(child.nodeType===1){
          walk(child);
        }
      });
    };
    walk(wrapper);
    node.innerHTML = wrapper.innerHTML;
  });
}
splitWords();

function initScrollReveals(){
  document.querySelectorAll('section').forEach(section=>{
    const words = section.querySelectorAll('.word');
    if(words.length){
      gsap.to(words, {
        opacity:1, y:0, rotateX:0, duration:0.9, stagger:0.045, ease:'power3.out',
        scrollTrigger:{trigger:section, start:'top 75%'}
      });
    }
    const tags = section.querySelectorAll('.about-tag');
    if(tags.length){
      gsap.to(tags, {
        opacity:1, y:0, duration:0.6, stagger:0.08, ease:'power2.out',
        scrollTrigger:{trigger:section, start:'top 65%'}
      });
    }
  });

  // subtle depth-fly for each section as it enters, echoing "flying through a room"
  document.querySelectorAll('section').forEach((section,i)=>{
    if(i===0) return;
    gsap.fromTo(section, {opacity:0.4}, {
      opacity:1, duration:1,
      scrollTrigger:{trigger:section, start:'top 90%', end:'top 40%', scrub:true}
    });
  });
}

/* =========================================================================
   SKILLS ORBIT — 3D CSS ring of nodes around a core, auto-rotating + tilt
   ========================================================================= */
function initSkillsOrbit(){
  const stage = document.getElementById('orbit-stage');
  const wrap = document.getElementById('orbit-wrap');
  const skills = [
    {name:'Python', desc:'ML pipelines & backend scripting'},
    {name:'JavaScript', desc:'Interactive web applications'},
    {name:'React', desc:'Component-driven interfaces'},
    {name:'Flutter', desc:'Cross-platform mobile apps'},
    {name:'Firebase', desc:'Realtime backend & auth'},
    {name:'MongoDB', desc:'Document-oriented data'},
    {name:'MySQL', desc:'Relational data modeling'},
    {name:'HTML', desc:'Semantic structure'},
    {name:'CSS', desc:'Interface craftsmanship'},
    {name:'GitHub', desc:'Version control & collaboration'},
    {name:'VS Code', desc:'Daily development environment'},
    {name:'Android Studio', desc:'Native app tooling'}
  ];
  const radius = 260;
  const n = skills.length;
  skills.forEach((s,i)=>{
    const angle = (i/n)*Math.PI*2;
    const node = document.createElement('div');
    node.className = 'skill-node';
    node.setAttribute('data-hover','');
    node.style.transform = `rotateY(${angle}rad) translateZ(${radius}px)`;
    node.innerHTML = `<b>${s.name}</b><span class="skill-desc">${s.desc}</span>`;
    stage.appendChild(node);
  });

  let rot = 0;
  let tiltX = 8, tiltY = 0;
  let targetTiltY = 0;
  wrap.addEventListener('mousemove', e=>{
    const r = wrap.getBoundingClientRect();
    targetTiltY = ((e.clientX - r.left)/r.width - 0.5)*20;
  });

  function loop(){
    if(!REDUCED_MOTION) rot += 0.09;
    tiltY += (targetTiltY - tiltY)*0.04;
    stage.style.transform = `rotateX(${tiltX+tiltY*0.15}deg) rotateY(${rot}deg)`;
    requestAnimationFrame(loop);
  }
  loop();
}

/* =========================================================================
   ABOUT — rotating wireframe globe
   ========================================================================= */
function initGlobe(){
  const canvas = document.getElementById('globe-canvas');
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true});
  const parent = canvas.parentElement;
  function size(){
    const s = parent.clientWidth;
    renderer.setSize(s,s);
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    return s;
  }
  let s = size();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.z = 5.2;

  const geo = new THREE.SphereGeometry(2, 22, 16);
  const mat = new THREE.MeshBasicMaterial({color:0xffffff, wireframe:true, transparent:true, opacity:0.28});
  const sphere = new THREE.Mesh(geo, mat);
  scene.add(sphere);

  const geo2 = new THREE.SphereGeometry(2.02, 12, 8);
  const mat2 = new THREE.MeshBasicMaterial({color:0xffffff, wireframe:true, transparent:true, opacity:0.12});
  scene.add(new THREE.Mesh(geo2, mat2));

  // orbiting point cloud ring
  const ringGeo = new THREE.BufferGeometry();
  const ringCount = 160;
  const ringPos = new Float32Array(ringCount*3);
  for(let i=0;i<ringCount;i++){
    const a = (i/ringCount)*Math.PI*2;
    ringPos[i*3] = Math.cos(a)*2.9;
    ringPos[i*3+1] = (Math.random()-0.5)*0.3;
    ringPos[i*3+2] = Math.sin(a)*2.9;
  }
  ringGeo.setAttribute('position', new THREE.BufferAttribute(ringPos,3));
  const ring = new THREE.Points(ringGeo, new THREE.PointsMaterial({color:0xffffff, size:0.035, transparent:true, opacity:0.7}));
  ring.rotation.x = 0.4;
  scene.add(ring);

  function animate(){
    requestAnimationFrame(animate);
    if(document.hidden) return;
    sphere.rotation.y += 0.0022;
    ring.rotation.y -= 0.0016;
    renderer.render(scene, camera);
  }
  if(!REDUCED_MOTION) animate(); else renderer.render(scene,camera);

  window.addEventListener('resize', size);
}

/* =========================================================================
   PROJECTS — expandable rows, each with its own tiny three.js viz
   ========================================================================= */
const PROJECTS = [
  {name:'Med_Pathway', tags:'Healthcare / AI', desc:'A guided care-navigation platform that helps patients understand next steps in their treatment journey using rule-based and predictive recommendations.', stack:['Python','Flask','ML','MySQL'], shape:'icosahedron'},
  {name:'Sehat Connect', tags:'Telemedicine', desc:'A telehealth application connecting patients with doctors remotely, with appointment scheduling, secure messaging, and health record access.', stack:['Flutter','Firebase','REST API'], shape:'torus'},
  {name:'FoodieGo', tags:'Food Delivery', desc:'A full-stack food ordering and delivery experience with live order tracking, restaurant discovery, and a streamlined checkout flow.', stack:['React','Node.js','MongoDB'], shape:'octahedron'},
  {name:'Hydrascan', tags:'IoT / Data', desc:'A water-quality monitoring dashboard that visualizes live sensor readings and flags anomalies for faster response.', stack:['Python','IoT','Data Viz'], shape:'tetrahedron'},
  {name:'Portfolio', tags:'Web / 3D', desc:'This very site — a particle-driven, cinematic portfolio experience built to feel like a futuristic operating system.', stack:['Three.js','GSAP','WebGL'], shape:'wireframe-cube'}
];

function initProjects(){
  const list = document.getElementById('project-list');
  PROJECTS.forEach((p,i)=>{
    const row = document.createElement('div');
    row.className = 'project-row';
    row.setAttribute('data-hover','');
    row.innerHTML = `
      <div class="project-glow"></div>
      <div class="project-index">${String(i+1).padStart(2,'0')}</div>
      <div class="project-name">${p.name}</div>
      <div class="project-tags">${p.tags}</div>
      <div class="project-panel">
        <div class="project-panel-inner">
          <div>
            <p>${p.desc}</p>
            <div class="project-stack">${p.stack.map(s=>`<span>${s}</span>`).join('')}</div>
            <div class="project-links">
              <a href="#" data-hover>GitHub &rarr;</a>
              <a href="#" data-hover>Live Demo &rarr;</a>
            </div>
          </div>
          <div class="project-viz"><canvas></canvas></div>
        </div>
      </div>
    `;
    list.appendChild(row);

    let vizStarted = false;
    row.addEventListener('click', (e)=>{
      if(e.target.closest('a')) return;
      const wasOpen = row.classList.contains('open');
      document.querySelectorAll('.project-row.open').forEach(r=>{ if(r!==row) r.classList.remove('open'); });
      row.classList.toggle('open');
      if(!wasOpen && !vizStarted){
        vizStarted = true;
        initProjectViz(row.querySelector('.project-viz canvas'), p.shape);
      }
    });
  });
}

function initProjectViz(canvas, shapeType){
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true});
  const parent = canvas.parentElement;
  function size(){
    const w = parent.clientWidth, h = parent.clientHeight || 180;
    renderer.setSize(w,h);
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    return {w,h};
  }
  let {w,h} = size();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, w/h, 0.1, 100);
  camera.position.z = 6;

  let geo;
  switch(shapeType){
    case 'torus': geo = new THREE.TorusKnotGeometry(1.2,0.35,120,12); break;
    case 'octahedron': geo = new THREE.OctahedronGeometry(1.8,1); break;
    case 'tetrahedron': geo = new THREE.TetrahedronGeometry(2,2); break;
    case 'wireframe-cube': geo = new THREE.BoxGeometry(2.2,2.2,2.2); break;
    default: geo = new THREE.IcosahedronGeometry(1.8,1);
  }
  const mat = new THREE.MeshBasicMaterial({color:0xffffff, wireframe:true, transparent:true, opacity:0.55});
  const mesh = new THREE.Mesh(geo, mat);
  scene.add(mesh);

  const light = new THREE.PointLight(0xffffff, 1);
  light.position.set(4,4,4);
  scene.add(light);

  function animate(){
    requestAnimationFrame(animate);
    if(document.hidden) return;
    mesh.rotation.x += 0.004;
    mesh.rotation.y += 0.006;
    renderer.render(scene, camera);
  }
  if(!REDUCED_MOTION) animate(); else renderer.render(scene,camera);

  window.addEventListener('resize', ()=>{
    const s = size();
    camera.aspect = s.w/s.h;
    camera.updateProjectionMatrix();
  });
}

/* =========================================================================
   EXPERIENCE — glowing pathway, nodes light up on scroll
   ========================================================================= */
const EXPERIENCE = [
  {period:'2024 — Present', role:'Full Stack &amp; AI Developer', org:'Independent / Freelance', desc:'Designing and building end-to-end applications spanning mobile, web, and applied machine learning.'},
  {period:'2023 — 2024', role:'AI/ML Project Lead', org:'Academic Research Team', desc:'Led a team building predictive models and data pipelines for real-world healthcare and IoT datasets.'},
  {period:'2022 — 2023', role:'Full Stack Development Intern', org:'Startup Engineering Team', desc:'Shipped features across the stack, from Firebase-backed mobile clients to REST APIs.'},
  {period:'2021', role:'Foundations', org:'Started the Journey', desc:'Began exploring programming, data structures, and the fundamentals of intelligent systems.'}
];

function initExperiencePath(){
  const container = document.getElementById('path-nodes');
  EXPERIENCE.forEach(e=>{
    const node = document.createElement('div');
    node.className='path-node';
    node.innerHTML = `
      <div class="path-dot"></div>
      <div class="path-period">${e.period}</div>
      <div class="path-role">${e.role}</div>
      <div class="path-org">${e.org}</div>
      <div class="path-desc">${e.desc}</div>
    `;
    container.appendChild(node);
  });

  const nodes = document.querySelectorAll('.path-node');
  const fill = document.getElementById('path-line-fill');
  const wrap = document.getElementById('path-wrap');

  ScrollTrigger.create({
    trigger: wrap,
    start:'top 70%',
    end:'bottom 60%',
    scrub:true,
    onUpdate(self){
      fill.style.height = (self.progress*100)+'%';
    }
  });

  nodes.forEach(node=>{
    ScrollTrigger.create({
      trigger:node, start:'top 75%',
      onEnter:()=>node.classList.add('lit'),
    });
  });
}

/* =========================================================================
   CONTACT TERMINAL
   ========================================================================= */
function initTerminal(){
  const body = document.getElementById('terminal-body');
  const input = document.getElementById('terminal-input');
  const bootLines = [
    {t:'t-prompt', text:'&gt; establishing secure uplink...'},
    {t:'t-prompt', text:'&gt; connection established.'},
    {t:'t-white', text:'Hello, I\'m Faisal\'s terminal. Type a message below and press enter.'}
  ];

  let triggered = false;
  ScrollTrigger.create({
    trigger:'#contact', start:'top 70%',
    onEnter(){
      if(triggered) return;
      triggered = true;
      typeLines(bootLines);
    }
  });

  function appendLine(cls, html){
    const div = document.createElement('div');
    div.className = `t-line ${cls}`;
    div.innerHTML = html;
    body.appendChild(div);
    body.scrollTop = body.scrollHeight;
    return div;
  }

  function typeLines(lines, i=0){
    if(i>=lines.length) return;
    const line = lines[i];
    const div = appendLine(line.t, '');
    let charIndex = 0;
    const raw = line.text;
    function step(){
      if(charIndex <= raw.length){
        div.innerHTML = raw.slice(0,charIndex);
        charIndex+=2;
        if(charIndex % 4===0) Sound.type();
        setTimeout(step, 12);
      } else {
        setTimeout(()=>typeLines(lines, i+1), 250);
      }
    }
    step();
  }

  input.addEventListener('keydown', e=>{
    if(e.key === 'Enter' && input.value.trim()){
      const msg = input.value.trim();
      appendLine('t-white', '&gt; ' + escapeHtml(msg));
      input.value='';
      Sound.click();
      setTimeout(()=>{
        typeLines([
          {t:'t-prompt', text:'&gt; message received. transmitting to faisal@terminal...'},
          {t:'t-prompt', text:'&gt; delivered. thank you — expect a reply soon.'}
        ]);
      }, 400);
    } else {
      Sound.type();
    }
  });

  function escapeHtml(str){
    return str.replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
}

})();