import * as THREE from './three.module.min.js';
// IAMDOPAMINE SOFT v1.0 — Soft-Body Jelly Edition
const $=id=>document.getElementById(id);
const QS=new URLSearchParams(location.search);
const BOT=QS.has('bot'), LOCK_DPR=QS.has('lockdpr');
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const rand=(a,b)=>a+Math.random()*(b-a), randInt=(a,b)=>Math.floor(rand(a,b+1));
const BEST_KEY='iamdopamine_soft_best';
function haptic(type){try{if(window.AndroidHaptics&&window.AndroidHaptics.vibrate){window.AndroidHaptics.vibrate(type);return;}
 if(navigator.vibrate&&navigator.userActivation&&navigator.userActivation.hasBeenActive)navigator.vibrate({tick:12,impact:30,explosion:60,miss:[30,40,30]}[type]||12);}catch(e){}}
function lsGet(k){try{return localStorage.getItem(k);}catch(e){return null;}}
function lsSet(k,v){try{localStorage.setItem(k,v);}catch(e){}}

// ================= AUDIO ENGINE (zero-leak voice bags) =================
const PROG=[{root:41,n:[53,57,60,64]},{root:45,n:[57,60,64,67]},{root:38,n:[50,53,57,60]},{root:46,n:[58,62,65,69]}];
const mtof=m=>440*Math.pow(2,(m-69)/12);
const bpmForBar=b=>Math.min(140,124+2*Math.floor(b/8));
class Engine{
 init(){ if(this.ctx)return; const AC=window.AudioContext||window.webkitAudioContext; const c=this.ctx=new AC({latencyHint:'interactive'});
  try{ if(navigator.audioSession)navigator.audioSession.type='playback'; }catch(e){}
  this.comp=c.createDynamicsCompressor(); this.comp.threshold.value=-14; this.comp.knee.value=10; this.comp.ratio.value=3.5; this.comp.attack.value=0.004; this.comp.release.value=0.2;
  this.out=c.createGain(); this.out.gain.value=0.85; this.comp.connect(this.out); this.out.connect(c.destination);
  this.lp=c.createBiquadFilter(); this.lp.type='lowpass'; this.lp.Q.value=1.1; this.lp.frequency.value=800; this.lp.connect(this.comp);
  this.music=c.createGain(); this.music.connect(this.lp);
  this.sfx=c.createGain(); this.sfx.gain.value=0.8; this.sfx.connect(this.comp);
  this.L=[0,1,2,3].map(i=>{const g=c.createGain(); g.gain.value=i===0?1:0; g.connect(this.music); return g;});
  this.lv=[1,0,0,0]; this.lvSet=[1,0,0,0]; this.lpSet=800; this.lastParamT=0; this.delays=[];
  this.dIn=this.mkDelay(this.L[3],0.32); this.sIn=this.mkDelay(this.sfx,0.26); this.dSpb=0;
  const len=c.sampleRate*1.5, buf=c.createBuffer(1,len,c.sampleRate), d=buf.getChannelData(0); for(let i=0;i<len;i++)d[i]=Math.random()*2-1; this.noiseBuf=buf;
  this.running=false; this.beats=[0]; this.bag=[]; this.bagSrc=[]; this.live=0; this.made=0; this.silences=[]; this.step=0;
 }
 mkDelay(dest,fbv){ const c=this.ctx; const inp=c.createGain(), lpf=c.createBiquadFilter(), dl=c.createDelay(1), dr=c.createDelay(1), fb=c.createGain(); fb.gain.value=fbv; lpf.type='lowpass'; lpf.frequency.value=3200;
  const pl=c.createStereoPanner(), pr=c.createStereoPanner(); pl.pan.value=-0.75; pr.pan.value=0.75;
  inp.connect(lpf); lpf.connect(dl); dl.connect(pl); pl.connect(dest); dl.connect(dr); dr.connect(pr); pr.connect(dest); dr.connect(fb); fb.connect(lpf); this.delays.push(dl,dr); return inp; }
 unlock(){ this.init(); const c=this.ctx; if(c.state!=='running')c.resume(); if(!this.unlocked){ this.unlocked=true; const s=c.createBufferSource(); s.buffer=c.createBuffer(1,1,22050); s.connect(c.destination); s.onended=()=>{s.disconnect(); s.onended=null;}; s.start(0); } }
 glide(p,v,t,tc){ if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(t); else {p.cancelScheduledValues(t); p.setValueAtTime(p.value,t);} p.setTargetAtTime(v,t,tc); }
 start(){ const c=this.ctx; c.resume(); const t=c.currentTime; this.lp.frequency.cancelScheduledValues(0); this.lp.frequency.setValueAtTime(800,t); this.lpSet=800;
  this.beats=[t+0.25]; this.step=0; this.nextStepTime=this.beats[0]; this.running=true; this.silences.length=0; }
 beatTime(i){ while(this.beats.length<=i){const n=this.beats.length-1; this.beats.push(this.beats[n]+60/bpmForBar(Math.floor(n/4)));} return this.beats[i]; }
 spb(i){ return 60/bpmForBar(Math.floor(Math.max(0,i)/4)); }
 schedule(){ if(!this.running||!this.ctx)return; const c=this.ctx;
  while(this.nextStepTime<c.currentTime+0.14){ if(this.nextStepTime>c.currentTime-0.03&&!this.silent(this.nextStepTime))this.playStep(this.step,this.nextStepTime);
   this.step++; const b=this.step>>2; this.nextStepTime=this.beatTime(b)+(this.step&3)*this.spb(b)/4; } }
 silent(t){ const s=this.silences; while(s.length&&s[0][1]<t-1)s.shift(); for(let i=0;i<s.length;i++){ if(t>=s[i][0]-0.001&&t<s[i][1]-0.004)return true; } return false; }
 now(){ const c=this.ctx; if(!c)return 0; if(c.state==='running'&&c.getOutputTimestamp){const ts=c.getOutputTimestamp(); if(ts.contextTime>0&&ts.performanceTime>0){return Math.min(c.currentTime, ts.contextTime+(performance.now()-ts.performanceTime)/1000);}}
  return c.currentTime-(c.outputLatency||c.baseLatency||0.02); }
 evTime(stamp){ const n=this.now(); const dt=(performance.now()-stamp)/1000; return n-clamp(dt,0,0.1); }
 seal(){ const nodes=this.bag, srcs=this.bagSrc; this.bag=[]; this.bagSrc=[]; if(!srcs.length){ for(const n of nodes)n.disconnect(); return; }
  let left=srcs.length; this.live++; const self=this; const done=function(){ if(--left>0)return; for(const n of nodes){try{n.disconnect();}catch(e){}} for(const s of srcs){try{s.disconnect();}catch(e){} s.onended=null;} self.live--; };
  for(const s of srcs)s.onended=done; }
 env(g,t,a,peak,dec){ g.gain.setValueAtTime(0.0001,t); g.gain.linearRampToValueAtTime(peak,t+a); g.gain.exponentialRampToValueAtTime(0.0001,t+a+dec); }
 osc(type,f,t,dur,dest){ const o=this.ctx.createOscillator(); o.type=type; o.frequency.setValueAtTime(f,t); o.connect(dest); o.start(t); o.stop(t+dur+0.05); this.bagSrc.push(o); this.made++; return o; }
 gain(dest){ const g=this.ctx.createGain(); g.connect(dest); this.bag.push(g); return g; }
 pan(v,dest){ const p=this.ctx.createStereoPanner(); p.pan.value=v; p.connect(dest); this.bag.push(p); return p; }
 noise(t,dur,dest){ const s=this.ctx.createBufferSource(); s.buffer=this.noiseBuf; s.connect(dest); s.start(t,Math.random()*0.5); s.stop(t+dur+0.05); this.bagSrc.push(s); this.made++; return s; }
 filt(type,f,q,dest){ const b=this.ctx.createBiquadFilter(); b.type=type; b.frequency.value=f; b.Q.value=q; b.connect(dest); this.bag.push(b); return b; }
 send(g,amt,bus){ const sg=this.gain(bus); sg.gain.value=amt; g.connect(sg); }
 // --- instruments (call inside a voice, then seal) ---
 mar(t,m,amp,dec,dest,send,bus){ const f=mtof(m); const g=this.gain(dest); this.env(g,t,0.002,amp,dec); if(send)this.send(g,send,bus||this.sIn); this.osc('sine',f,t,dec+0.05,g);
  const g2=this.gain(dest); this.env(g2,t,0.001,amp*0.3,dec*0.2); this.osc('sine',f*4,t,dec*0.3+0.05,g2); }
 tine(t,m,amp,dec,dest,send,bus){ const f=mtof(m); const g=this.gain(dest); this.env(g,t,0.003,amp,dec); if(send)this.send(g,send,bus||this.sIn);
  const car=this.osc('sine',f,t,dec+0.05,g); const mg=this.gain(car.frequency); mg.gain.setValueAtTime(f*1.1,t); mg.gain.exponentialRampToValueAtTime(f*0.02+0.01,t+Math.min(0.35,dec)); this.osc('sine',f,t,dec+0.05,mg); }
 playStep(k,t){ const b=k>>2,s=k&3,bar=b>>2,bib=b&3,st=bib*4+s,ch=PROG[bar%4],spb=this.spb(b);
  if(spb!==this.dSpb){ this.dSpb=spb; for(const d of this.delays)d.delayTime.value=spb*0.75; }
  const pump=[0.45,0.8,1,0.9][s];
  if(s===0)this.kick(t);
  if(s===2)this.sub(t,ch.root,spb*0.45);
  if(this.lv[1]>0.01){ if(s===0&&(bib&1))this.snap(t); if(s===2||(s===3&&Math.random()<0.35))this.shaker(t,s===2?1:0.5,st); }
  if(this.lv[2]>0.01){ if(st===0)this.pad(t,ch.n,spb*4.1); if(s===2&&(bib&1))this.bassPluck(t,ch.root+12,spb*0.4,pump); }
  if(this.lv[3]>0.01){ if(st===0||st===6||st===10)this.rhodes(t,ch.n,pump); if(!(s&1)||Math.random()<0.25)this.arp(t,ch.n[(k+bar)%4]+12+((b&1)?12:0),pump); }
 }
 kick(t){ const g=this.gain(this.L[0]); this.env(g,t,0.006,0.95,0.32); const o=this.osc('sine',115,t,0.4,g); o.frequency.exponentialRampToValueAtTime(42,t+0.13); this.seal(); }
 sub(t,m,dur){ const g=this.gain(this.L[0]); this.env(g,t,0.02,0.3,dur); this.osc('sine',mtof(m),t,dur+0.03,g); this.seal(); }
 snap(t){ const p=this.pan(rand(-0.15,0.15),this.L[1]); const g=this.gain(p); this.env(g,t,0.002,0.2,0.09); this.noise(t,0.12,this.filt('bandpass',1700,0.9,g));
  const g2=this.gain(p); this.env(g2,t,0.002,0.1,0.12); this.osc('sine',330,t,0.15,g2).frequency.exponentialRampToValueAtTime(190,t+0.1); this.seal(); }
 shaker(t,v,i){ const p=this.pan((i&1)?0.3:-0.3,this.L[1]); const g=this.gain(p); this.env(g,t,0.004,v*0.07,0.05); this.noise(t,0.08,this.filt('highpass',6500,0.6,g)); this.seal(); }
 pad(t,notes,dur){ const g=this.gain(this.L[2]); g.gain.setValueAtTime(0.0001,t); g.gain.linearRampToValueAtTime(0.04,t+0.4); g.gain.setValueAtTime(0.04,t+dur-0.45); g.gain.linearRampToValueAtTime(0.0001,t+dur);
  const f=this.filt('lowpass',1300,0.7,g); this.send(g,0.2,this.dIn); for(const n of notes){ for(const dc of [-9,9]){ const o=this.osc('triangle',mtof(n),t,dur,f); o.detune.value=dc; } } this.seal(); }
 bassPluck(t,m,dur,pump){ const g=this.gain(this.L[2]); this.env(g,t,0.006,0.15*pump,dur); this.osc('triangle',mtof(m),t,dur,this.filt('lowpass',700,1.2,g)); this.seal(); }
 rhodes(t,notes,pump){ for(let i=0;i<3;i++)this.tine(t+i*0.012,notes[i]+12,0.035*(0.6+0.4*pump),0.55,this.L[3],0.25,this.dIn); this.seal(); }
 arp(t,m,pump){ this.mar(t,m+12,0.045*(0.5+0.5*pump),0.22,this.L[3],0.4,this.dIn); this.seal(); }
 update(I,dip){ if(!this.ctx)return; const t=this.ctx.currentTime; if(t-this.lastParamT<0.06)return; this.lastParamT=t;
  const tg=[1,smooth(0.18,0.28,I),smooth(0.38,0.5,I),smooth(0.62,0.74,I)]; this.lv=tg; const mul=[1,0.9,1,0.9];
  for(let i=0;i<4;i++){ const v=tg[i]*mul[i]; if(Math.abs(v-this.lvSet[i])>0.01){ this.lvSet[i]=v; this.glide(this.L[i].gain,v,t,0.15); } }
  if(this.running){ const f=Math.max(260,800*Math.pow(16,clamp(I,0,1))*(1-0.8*dip)); if(Math.abs(f-this.lpSet)/this.lpSet>0.03){ this.lpSet=f; this.glide(this.lp.frequency,f,t,0.06); } } }
 duckAt(t,len){ this.silences.push([t-len,t]); this.silences.sort((a,b)=>a[0]-b[0]); }
 stopMusic(){ this.running=false; const t=this.ctx.currentTime; this.glide(this.lp.frequency,160,t,0.4); this.lpSet=160; }
 get T(){ return this.ctx.currentTime; }
 chord(){ return PROG[((Math.max(0,this.step)>>2)>>2)%4]; }
 // --- SFX ---
 tapPop(n,tier,q){ const t=this.T, ch=this.chord(); const m=ch.n[n%4]+12+12*Math.min(2,tier>>1);
  const g=this.gain(this.sfx); this.env(g,t,0.002,0.26,0.09); const o=this.osc('sine',mtof(m-12)*0.7,t,0.12,g); o.frequency.exponentialRampToValueAtTime(mtof(m-12)*1.6,t+0.06);
  const g2=this.gain(this.sfx); this.env(g2,t,0.003,0.1,0.05); this.noise(t,0.07,this.filt('bandpass',900,2.5,g2));
  this.mar(t+0.008,m,q===2?0.17:q===1?0.12:0.07,q===2?0.6:0.35,this.sfx,0.3); if(q===2)this.mar(t+0.04,m+7,0.07,0.5,this.sfx,0.3); this.seal(); }
 wobble(big){ const t=this.T; const g=this.gain(this.sfx); this.env(g,t,0.01,big?0.32:0.2,big?0.55:0.35); const o=this.osc('triangle',big?330:280,t,0.6,g); o.frequency.exponentialRampToValueAtTime(big?120:170,t+(big?0.5:0.32));
  const lg=this.gain(o.frequency); lg.gain.value=big?28:16; this.osc('sine',11,t,0.6,lg);
  if(big){ const g2=this.gain(this.sfx); this.env(g2,t,0.004,0.4,0.25); this.osc('sine',90,t,0.3,g2).frequency.exponentialRampToValueAtTime(45,t+0.2); } this.seal(); }
 aquaSplash(pf){ const t=this.T,ch=this.chord(); const g=this.gain(this.sfx); this.env(g,t,0.003,0.6,0.35); const o=this.osc('sine',150,t,0.4,g); o.frequency.exponentialRampToValueAtTime(48,t+0.18);
  const ng=this.gain(this.sfx); this.env(ng,t,0.002,0.2,0.35); const nf=this.filt('bandpass',5200,1.6,ng); nf.frequency.setValueAtTime(5200,t); nf.frequency.exponentialRampToValueAtTime(1400,t+0.35); this.noise(t,0.4,nf);
  for(let i=0;i<4;i++)this.mar(t+i*0.022,ch.n[i]+24,0.08,0.55,this.sfx,0.4); if(pf)this.mar(t+0.1,ch.n[0]+36,0.06,0.7,this.sfx,0.5); this.seal(); }
 inflatePop(h){ const t=this.T,ch=this.chord(); const m=ch.n[(h-1)%4]+12+12*Math.floor((h-1)/4)+12; const f=mtof(m-12);
  const g=this.gain(this.sfx); this.env(g,t,0.002,0.3,0.14); const o=this.osc('sine',f*0.6,t,0.18,g); o.frequency.exponentialRampToValueAtTime(f*1.3,t+0.07);
  this.mar(t+0.01,m,0.12,0.3,this.sfx,0.3); this.seal(); }
 bloomPop(){ const t=this.T,ch=this.chord(); const g=this.gain(this.sfx); this.env(g,t,0.004,0.8,0.5); const o=this.osc('sine',180,t,0.55,g); o.frequency.exponentialRampToValueAtTime(40,t+0.3);
  const ng=this.gain(this.sfx); this.env(ng,t,0.003,0.3,0.45); const nf=this.filt('lowpass',3000,1,ng); nf.frequency.setValueAtTime(3000,t); nf.frequency.exponentialRampToValueAtTime(300,t+0.45); this.noise(t,0.5,nf);
  const sq=[0,1,2,3,0,1]; sq.forEach((k,i)=>this.mar(t+0.02+i*0.035,ch.n[k]+12+(i>3?24:12),0.09,0.6,this.sfx,0.4)); this.seal(); }
 swell(until){ const t=this.T, end=Math.max(t+0.12,until-0.19), ch=this.chord(); const g=this.gain(this.sfx); g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(0.15,end); g.gain.setValueAtTime(0,end);
  const f=this.filt('lowpass',280,5,g); f.frequency.setValueAtTime(280,t); f.frequency.exponentialRampToValueAtTime(5200,end); const os=[];
  for(const md of [[12,-8],[12,8],[19,0],[24,5]]){ const o=this.osc('sawtooth',mtof(ch.root+md[0]),t,end-t+0.05,f); o.detune.setValueAtTime(md[1],t); o.detune.linearRampToValueAtTime(md[1]+700,end); os.push(o); }
  const g2=this.gain(this.sfx); g2.gain.setValueAtTime(0.0001,t); g2.gain.exponentialRampToValueAtTime(0.08,end); g2.gain.setValueAtTime(0,end); const sh=this.osc('sine',mtof(ch.root+36),t,end-t+0.05,g2); sh.frequency.exponentialRampToValueAtTime(mtof(ch.root+48),end); os.push(sh);
  this.seal(); return {g,g2,os}; }
 swellStop(h){ if(!h)return; const t=this.T; try{ h.g.gain.cancelScheduledValues(t); h.g.gain.setTargetAtTime(0,t,0.03); h.g2.gain.cancelScheduledValues(t); h.g2.gain.setTargetAtTime(0,t,0.03); for(const o of h.os)o.stop(t+0.12);}catch(e){} }
 releaseDrop(pf){ const t=this.T, ch=this.chord();
  const g=this.gain(this.sfx); this.env(g,t,0.004,0.95,1.1); const o=this.osc('sine',120,t,1.2,g); o.frequency.exponentialRampToValueAtTime(32,t+0.7);
  const pg=this.gain(this.sfx); this.env(pg,t,0.02,0.11,1.6); const pf2=this.filt('lowpass',6000,0.8,pg); pf2.frequency.setValueAtTime(6500,t); pf2.frequency.exponentialRampToValueAtTime(900,t+1.6); this.send(pg,0.35,this.sIn);
  for(const n of ch.n){ for(const dc of [-10,10]){ const x=this.osc('sawtooth',mtof(n),t,1.7,pf2); x.detune.value=dc; } }
  ch.n.forEach((n,i)=>this.mar(t+0.03+i*0.045,n+24,0.085,0.7,this.sfx,0.4)); if(pf)this.mar(t+0.22,ch.n[0]+36,0.07,0.9,this.sfx,0.5);
  const ng=this.gain(this.sfx); this.env(ng,t,0.01,0.16,0.8); const nf=this.filt('bandpass',7000,1.2,ng); nf.frequency.setValueAtTime(7000,t); nf.frequency.exponentialRampToValueAtTime(900,t+0.8); this.noise(t,0.9,nf); this.seal(); }
 fanfare(){ const t=this.T,ch=this.chord(); [0,1,2,3,0].forEach((k,i)=>this.mar(t+i*0.05,ch.n[k]+24+(i===4?12:0),0.1,0.5,this.sfx,0.4)); this.seal(); }
 shimmer(){ const t=this.T,ch=this.chord(); for(let i=0;i<8;i++)this.mar(t+i*0.04,ch.n[i%4]+24+12*(i>>2),0.07,0.8,this.sfx,0.5);
  const ng=this.gain(this.sfx); ng.gain.setValueAtTime(0.18,t); ng.gain.exponentialRampToValueAtTime(0.0001,t+1.4); const nf=this.filt('bandpass',600,2,ng); nf.frequency.setValueAtTime(600,t); nf.frequency.exponentialRampToValueAtTime(8000,t+1.2); this.noise(t,1.4,nf); this.seal(); }
 fever(){ this.releaseDrop(true); this.shimmer(); }
 sigh(){ const t=this.T; const g=this.gain(this.sfx); this.env(g,t,0.02,0.3,1.1); const o=this.osc('triangle',440,t,1.2,this.filt('lowpass',1500,1,g)); o.frequency.exponentialRampToValueAtTime(110,t+1.0);
  const g2=this.gain(this.sfx); this.env(g2,t,0.01,0.6,0.8); this.osc('sine',100,t,0.9,g2).frequency.exponentialRampToValueAtTime(35,t+0.7); this.seal(); }
}
const engine=new Engine();

// ================= RENDERER =================
const canvas=$('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',stencil:false});
const DEV_DPR=Math.min(window.devicePixelRatio||1,1.5), DPR_STEPS=[1.5,1.25,1.0,0.85,0.72]; let dprIdx=0; while(dprIdx<DPR_STEPS.length-1&&DPR_STEPS[dprIdx]>DEV_DPR+0.01)dprIdx++;
let fxScale=1; const perf={frames:0,t0:performance.now(),fps:60,log:[],warm:performance.now()+3500};
renderer.setPixelRatio(DPR_STEPS[dprIdx]);
function perfTick(t){ if(LOCK_DPR)return; if(t<perf.warm){perf.frames=0; perf.t0=t; return;} perf.frames++; const el=t-perf.t0; if(el<2000)return; const fps=perf.frames*1000/el; perf.frames=0; perf.t0=t; if(el>4000)return; perf.fps=fps;
 if(fps<48){ if(dprIdx<DPR_STEPS.length-1){ dprIdx++; renderer.setPixelRatio(DPR_STEPS[dprIdx]); resize(); perf.log.push(DPR_STEPS[dprIdx]); perf.warm=t+1500; } else fxScale=0.6; } }
const scene=new THREE.Scene(); scene.fog=new THREE.FogExp2(0x1d1633,0.018);
const camera=new THREE.PerspectiveCamera(62,1,0.1,400); scene.add(camera);
const hemi=new THREE.HemisphereLight(0xf3e8ff,0x3a2450,0.8); scene.add(hemi);
const jLight=new THREE.PointLight(0xffffff,40,0,1.5); scene.add(jLight);
const ptsU={uScale:{value:500},uFog:{value:0.018}};
function resize(){const w=innerWidth,h=innerHeight; renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix();}
addEventListener('resize',resize); resize();
const tv=new THREE.Vector3(),tv2=new THREE.Vector3(),jw=new THREE.Vector3(),jOff=new THREE.Vector3(),fwd=new THREE.Vector3(),dummy=new THREE.Object3D(),col=new THREE.Color(),col2=new THREE.Color(),WHITE=new THREE.Color(1,1,1);
function cx(s){return 6*Math.sin(s*0.010)+2.6*Math.sin(s*0.024+1.3);} function cy(s){return 3.8*Math.sin(s*0.0075+0.7)+1.2*Math.sin(s*0.019);}
function center(s,v){return v.set(cx(s),cy(s),-s);}
function glowTex(){const c=document.createElement('canvas'); c.width=c.height=128; const g=c.getContext('2d'); const gr=g.createRadialGradient(64,64,0,64,64,64); gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(0.3,'rgba(255,255,255,.4)'); gr.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle=gr; g.fillRect(0,0,128,128); const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t;}
const GLOW=glowTex();

// ---- palettes ----
const hx=h=>new THREE.Color(h);
const PAL=[
 {name:'Pearl Dusk',fog:hx(0x1d1633),a:hx(0xd8b4fe),b:hx(0x7ef3d8),c:hx(0xfbcfe8),ja:hx(0xc4b5fd),jb:hx(0x7ef3d8),core:hx(0xf5f3ff)},
 {name:'Peach Aurora',fog:hx(0x28172b),a:hx(0xfda4af),b:hx(0xfcd34d),c:hx(0xc4b5fd),ja:hx(0xfda4af),jb:hx(0xfcd34d),core:hx(0xfff7ed)},
 {name:'Dreamy Lagoon',fog:hx(0x152038),a:hx(0x67e8f9),b:hx(0xf9a8d4),c:hx(0xe0f2fe),ja:hx(0x67e8f9),jb:hx(0xf9a8d4),core:hx(0xecfeff)}];
const PA=new THREE.Color(),PB=new THREE.Color(),PC=new THREE.Color(),PF=new THREE.Color(),JA=new THREE.Color(),JB=new THREE.Color(),JC=new THREE.Color(),fogC=new THREE.Color();
const ROSE=hx(0xfbbf77), LAVDIM=hx(0x8b7fb8);
function palette(ph,rainbow,t){ const i=Math.floor(ph)%3, j=(i+1)%3, k=smooth(0.7,1,ph-Math.floor(ph)); const p=PAL[i],q=PAL[j];
 PA.copy(p.a).lerp(q.a,k); PB.copy(p.b).lerp(q.b,k); PC.copy(p.c).lerp(q.c,k); PF.copy(p.fog).lerp(q.fog,k); JA.copy(p.ja).lerp(q.ja,k); JB.copy(p.jb).lerp(q.jb,k); JC.copy(p.core).lerp(q.core,k);
 if(rainbow>0){ col.setHSL((t*0.12)%1,0.85,0.78); PA.lerp(col,rainbow); col.setHSL((t*0.12+0.33)%1,0.85,0.8); PB.lerp(col,rainbow); col.setHSL((t*0.12+0.6)%1,0.7,0.88); PC.lerp(col,rainbow);
  col.setHSL((t*0.2)%1,0.8,0.8); JA.lerp(col,rainbow*0.8); col.setHSL((t*0.2+0.4)%1,0.8,0.82); JB.lerp(col,rainbow*0.8); PF.lerp(col2.setHSL((t*0.05)%1,0.45,0.13),rainbow*0.6); } }

// ================= TUNNEL (pillowy instanced torus rings) =================
const NR=40, SP=4.2, TR=6.3;
const ringGlowU={value:0.3};
const ringMat=new THREE.MeshPhongMaterial({color:0xffffff,shininess:36,specular:0x5b4b7a});
ringMat.onBeforeCompile=sh=>{ sh.uniforms.uGlow=ringGlowU; sh.fragmentShader='uniform float uGlow;\n'+sh.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*uGlow;'); };
ringMat.customProgramCacheKey=()=>'softring1';
const rings=new THREE.InstancedMesh(new THREE.TorusGeometry(TR,1.15,16,56),ringMat,NR);
const haloMat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.07,blending:THREE.AdditiveBlending,depthWrite:false});
const halos=new THREE.InstancedMesh(new THREE.TorusGeometry(TR-0.3,2.1,8,40),haloMat,NR);
for(const m of [rings,halos]){ m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled=false; for(let i=0;i<NR;i++)m.setColorAt(i,WHITE); scene.add(m); }
const farGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:GLOW,color:0xffffff,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false})); farGlow.scale.set(70,70,1); scene.add(farGlow);
function updateTunnel(camS,t,beatPh,I,rainbow,aur,aurAge){ const k0=Math.floor(camS/SP)-1; const spbS=engine.ctx?engine.spb(Math.max(0,G.beatSeen)):0.46; const waveD=beatPh*spbS*90;
 const bright=(0.42+0.3*I)*(1-0.45*G.dim);
 for(let i=0;i<NR;i++){ const k=k0+i, slot=((k%NR)+NR)%NR, s=k*SP, dr=s-camS;
  center(s,dummy.position); center(s+1,tv); dummy.up.set(0,1,0); dummy.lookAt(tv); dummy.rotateZ(k*0.37);
  const pulse=Math.exp(-Math.pow((dr-waveD)/10,2))*(0.25+0.6*I);
  const sc=1+0.045*Math.sin(t*1.7+k*0.55)+0.05*pulse; dummy.scale.set(sc,sc,1+0.15*Math.sin(t*1.3+k*0.8)); dummy.updateMatrix(); rings.setMatrixAt(slot,dummy.matrix); halos.setMatrixAt(slot,dummy.matrix);
  col.copy((k&1)?PB:PA).lerp(PC,clamp(pulse,0,1)*0.8);
  if(rainbow>0.01){ col2.setHSL((k*0.07+t*0.15)%1,0.75,0.76); col.lerp(col2,rainbow); }
  if(aur>0.01){ const front=6+aurAge*85; const w=Math.exp(-Math.pow((dr-front)/16,2))*aur+aur*0.3; col2.setHSL((dr*0.012+t*0.3)%1,0.9,0.78); col.lerp(col2,clamp(w,0,1)); }
  col.multiplyScalar(bright*(1+0.35*pulse)); rings.setColorAt(slot,col); halos.setColorAt(slot,col); }
 rings.instanceMatrix.needsUpdate=true; halos.instanceMatrix.needsUpdate=true; rings.instanceColor.needsUpdate=true; halos.instanceColor.needsUpdate=true; }

// ================= POINT SYSTEMS (bokeh / bubbles / droplets) =================
const PVS=['attribute vec4 pc;','attribute float ps;','attribute float pk;','uniform float uScale;','uniform float uFog;','varying vec4 vC;','varying float vK;',
 'void main(){','vec4 mv=modelViewMatrix*vec4(position,1.0);','gl_Position=projectionMatrix*mv;','float z=max(0.3,-mv.z);','gl_PointSize=min(ps*uScale/z,220.0);','vC=pc;','vC.a*=exp(-uFog*uFog*z*z*0.6);','vK=pk;','}'].join('\n');
const PFS=['varying vec4 vC;','varying float vK;','void main(){','vec2 p=gl_PointCoord-0.5;','float d=length(p)*2.0;','if(d>1.0||vC.a<0.003)discard;','float a;',
 'if(vK<0.5){ a=pow(1.0-d,1.8); }',
 'else if(vK<1.5){ a=smoothstep(1.0,0.86,d)*smoothstep(0.55,0.92,d)*0.85+(1.0-d)*0.07+smoothstep(0.28,0.0,length(p-vec2(-0.18,0.18))*2.0)*0.7; }',
 'else { a=smoothstep(1.0,0.6,d)*(0.7+0.3*(1.0-d))+smoothstep(0.3,0.0,length(p-vec2(-0.14,0.16))*2.0)*0.6; }',
 'gl_FragColor=vec4(vC.rgb,clamp(vC.a*a,0.0,1.0));','#include <colorspace_fragment>','}'].join('\n');
function makePoints(N){ const g=new THREE.BufferGeometry(); const P=new Float32Array(N*3), C=new Float32Array(N*4), S=new Float32Array(N), K=new Float32Array(N);
 g.setAttribute('position',new THREE.BufferAttribute(P,3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('pc',new THREE.BufferAttribute(C,4).setUsage(THREE.DynamicDrawUsage));
 g.setAttribute('ps',new THREE.BufferAttribute(S,1).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('pk',new THREE.BufferAttribute(K,1));
 const m=new THREE.ShaderMaterial({uniforms:ptsU,vertexShader:PVS,fragmentShader:PFS,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
 const pts=new THREE.Points(g,m); pts.frustumCulled=false; scene.add(pts); return {pts,g,P,C,S,K,N}; }
function flagPts(o){ const a=o.g.attributes; a.position.needsUpdate=true; a.pc.needsUpdate=true; a.ps.needsUpdate=true; }
// bokeh orbs + soap bubbles drifting toward the camera
const NBK=110, BK=makePoints(NBK), bk=[];
for(let i=0;i<NBK;i++){ const kind=Math.random()<0.35?1:0; bk.push({s:rand(5,150),a:rand(0,6.283),r:rand(0.6,5.2),sz:kind?rand(0.35,0.9):rand(0.5,1.6),k:kind,ph:rand(0,6.283),c:randInt(0,2)}); BK.K[i]=kind; }
BK.g.attributes.pk.needsUpdate=true;
function updateBokeh(camS,t,dt,I){ const P=BK.P,C=BK.C,S=BK.S; const cs=[PA,PB,PC];
 for(let i=0;i<NBK;i++){ const q=bk[i]; q.s-=dt*(2.5+q.r*0.4); if(q.s<camS+0.5){ q.s=camS+rand(70,150); q.a=rand(0,6.283); q.r=rand(0.6,5.2); }
  center(q.s,tv); const a=q.a+0.2*Math.sin(t*0.35+q.ph); P[3*i]=tv.x+q.r*Math.cos(a); P[3*i+1]=tv.y+q.r*Math.sin(a)+0.35*Math.sin(t*0.6+q.ph); P[3*i+2]=tv.z;
  const c=cs[q.c]; C[4*i]=c.r; C[4*i+1]=c.g; C[4*i+2]=c.b; C[4*i+3]=(q.k?0.45:0.22)*(0.6+0.4*I)*(1-0.6*G.hush)*smooth(camS+150,camS+110,q.s)*smooth(camS+0.5,camS+5,q.s); S[i]=q.sz; }
 flagPts(BK); }
// jelly droplets (pooled ring buffer)
const ND=720, DR=makePoints(ND), dv=new Float32Array(ND*3), dl=new Float32Array(ND), dm=new Float32Array(ND), dsz=new Float32Array(ND); let dIdx=0, dAlive=0, dWas=0;
DR.K.fill(2); DR.g.attributes.pk.needsUpdate=true;
function burst(pos,cols,n,power,carry,size){ n=Math.round(n*fxScale); size=size||1; const P=DR.P,C=DR.C;
 for(let j=0;j<n;j++){ const i=dIdx; dIdx=(dIdx+1)%ND; dl[i]=dm[i]=rand(0.55,1.3);
  const u=rand(-1,1), th=rand(0,6.283), sq=Math.sqrt(1-u*u), p=power*rand(0.35,1);
  P[3*i]=pos.x+rand(-0.25,0.25); P[3*i+1]=pos.y+rand(-0.25,0.25); P[3*i+2]=pos.z+rand(-0.25,0.25);
  dv[3*i]=sq*Math.cos(th)*p+fwd.x*G.speed*carry; dv[3*i+1]=sq*Math.sin(th)*p+fwd.y*G.speed*carry+p*0.25; dv[3*i+2]=u*p*0.6+fwd.z*G.speed*carry;
  col.setHex(cols[j%cols.length]); C[4*i]=col.r; C[4*i+1]=col.g; C[4*i+2]=col.b; dsz[i]=rand(0.1,0.3)*size; } }
function updateDroplets(dt){ let n=0; const P=DR.P,C=DR.C,S=DR.S; const drag=Math.pow(0.4,dt);
 for(let i=0;i<ND;i++){ if(dl[i]<=0){ if(S[i]!==0){S[i]=0; C[4*i+3]=0;} continue; } n++; dl[i]-=dt;
  dv[3*i]*=drag; dv[3*i+1]=dv[3*i+1]*drag-2.0*dt; dv[3*i+2]*=drag; P[3*i]+=dv[3*i]*dt; P[3*i+1]+=dv[3*i+1]*dt; P[3*i+2]+=dv[3*i+2]*dt;
  const k=clamp(dl[i]/dm[i],0,1); C[4*i+3]=Math.pow(k,0.7)*0.9; S[i]=dsz[i]*(0.55+0.45*k); }
 if(n||dWas)flagPts(DR); dWas=n; dAlive=n; }
// petals (instanced ellipsoids)
const NPT=90, petals=new THREE.InstancedMesh(new THREE.SphereGeometry(0.3,10,8),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}),NPT);
petals.instanceMatrix.setUsage(THREE.DynamicDrawUsage); petals.frustumCulled=false; scene.add(petals);
const pt=[]; for(let i=0;i<NPT;i++){ pt.push({p:new THREE.Vector3(),v:new THREE.Vector3(),r:new THREE.Euler(),w:new THREE.Vector3(),life:0,max:1,c:new THREE.Color()}); dummy.scale.set(0,0,0); dummy.updateMatrix(); petals.setMatrixAt(i,dummy.matrix); petals.setColorAt(i,WHITE); }
let ptIdx=0, ptAlive=0, ptWas=0;
function petalBurst(pos,cols,n,power,carry){ n=Math.round(n*fxScale); for(let j=0;j<n;j++){ const q=pt[ptIdx]; ptIdx=(ptIdx+1)%NPT; q.life=q.max=rand(1.0,2.0); q.p.copy(pos);
 const th=rand(0,6.283); const p=power*rand(0.4,1); q.v.set(Math.cos(th)*p,Math.sin(th)*p,rand(-1,1)).addScaledVector(fwd,G.speed*carry); q.r.set(rand(0,6),rand(0,6),rand(0,6)); q.w.set(rand(-5,5),rand(-5,5),rand(-5,5)); q.c.setHex(cols[j%cols.length]); } }
function updatePetals(dt){ let n=0; const drag=Math.pow(0.5,dt); for(let i=0;i<NPT;i++){ const q=pt[i]; if(q.life<=0)continue; n++; q.life-=dt; q.v.multiplyScalar(drag); q.v.y-=0.6*dt; q.p.addScaledVector(q.v,dt);
  q.r.x+=q.w.x*dt; q.r.y+=q.w.y*dt; q.r.z+=q.w.z*dt; const k=clamp(q.life/q.max,0,1); dummy.position.copy(q.p); dummy.rotation.copy(q.r); const s=q.life>0?1:0; dummy.scale.set(1.1*s,0.45*s,0.12*s); dummy.updateMatrix(); petals.setMatrixAt(i,dummy.matrix); col.copy(q.c).multiplyScalar(k); petals.setColorAt(i,col); }
 if(n||ptWas){ petals.instanceMatrix.needsUpdate=true; petals.instanceColor.needsUpdate=true; } ptWas=n; ptAlive=n; dummy.rotation.set(0,0,0); }
// translucent aura rings (follow the jelly)
const NW=12, waves=new THREE.InstancedMesh(new THREE.TorusGeometry(1,0.045,8,72),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}),NW);
waves.instanceMatrix.setUsage(THREE.DynamicDrawUsage); waves.frustumCulled=false; scene.add(waves); const wv=[]; for(let i=0;i<NW;i++){ wv.push({on:false,t:0,dur:1,max:1,c:new THREE.Color(),a:1}); dummy.scale.set(0,0,0); dummy.updateMatrix(); waves.setMatrixAt(i,dummy.matrix); waves.setColorAt(i,WHITE); }
let wIdx=0, wOn=0, wWas=0;
function wave(color,max,dur,a){ const w=wv[wIdx]; wIdx=(wIdx+1)%NW; w.on=true; w.t=0; w.dur=dur; w.max=max; w.c.setHex(color); w.a=a||1; }
function updateWaves(dt){ let n=0; for(let i=0;i<NW;i++){ const w=wv[i]; if(!w.on)continue; w.t+=dt; const k=w.t/w.dur; if(k>=1){ w.on=false; dummy.scale.set(0,0,0); dummy.updateMatrix(); waves.setMatrixAt(i,dummy.matrix); n++; continue; } n++;
  const sc=0.9+w.max*(1-Math.pow(1-k,3)); dummy.position.copy(jw); dummy.quaternion.copy(camera.quaternion); dummy.scale.set(sc,sc,sc); dummy.updateMatrix(); waves.setMatrixAt(i,dummy.matrix); col.copy(w.c).multiplyScalar(w.a*Math.pow(1-k,1.5)); waves.setColorAt(i,col); }
 if(n||wWas){ waves.instanceMatrix.needsUpdate=true; waves.instanceColor.needsUpdate=true; } wWas=n; wOn=n; dummy.quaternion.identity(); }

// ================= THE JELLY (soft-body) =================
const ZONE=5.6, JY=-1.05, JS=0.92;
function icoIndexed(detail){ const g=new THREE.IcosahedronGeometry(1,detail); const p=g.attributes.position; const map=new Map(); const verts=[]; const idx=[];
 for(let i=0;i<p.count;i++){ const x=p.getX(i),y=p.getY(i),z=p.getZ(i); const key=Math.round(x*1e4)+','+Math.round(y*1e4)+','+Math.round(z*1e4); let id=map.get(key); if(id===undefined){ id=verts.length/3; verts.push(x,y,z); map.set(key,id); } idx.push(id); }
 g.dispose(); const out=new THREE.BufferGeometry(); out.setAttribute('position',new THREE.BufferAttribute(new Float32Array(verts),3).setUsage(THREE.DynamicDrawUsage)); out.setIndex(idx); out.computeVertexNormals(); return out; }
const jGeo=icoIndexed(5), jPos=jGeo.attributes.position, NV=jPos.count, jBase=Float32Array.from(jPos.array);
const JVS=['varying vec3 vN;','varying vec3 vV;','varying vec3 vP;','void main(){','vec4 mv=modelViewMatrix*vec4(position,1.0);','vN=normalize(normalMatrix*normal);','vV=normalize(-mv.xyz);','vP=position;','gl_Position=projectionMatrix*mv;','}'].join('\n');
const JFS=['uniform vec3 uA;','uniform vec3 uB;','uniform vec3 uCore;','uniform float uT;','uniform float uGlow;','uniform float uDim;','uniform float uIri;','varying vec3 vN;','varying vec3 vV;','varying vec3 vP;',
 'void main(){','vec3 N=normalize(vN); vec3 V=normalize(vV);','float ndv=clamp(dot(N,V),0.0,1.0);','float fr=pow(1.0-ndv,2.2);',
 'vec3 base=mix(uA,uB,0.5+0.5*sin(vP.y*2.2+uT*0.9+vP.x*1.3));',
 'vec3 iri=0.55+0.45*cos(6.2831*(fr*1.2+uT*0.07+vP.y*0.25+vec3(0.0,0.33,0.67)));','iri=mix(vec3(1.0),iri,0.6);',
 'vec3 c=base*(0.32+0.3*ndv);','c+=uCore*min(uGlow,1.2)*pow(ndv,1.6)*0.45;','c=mix(c,iri*mix(base,vec3(1.0),0.45),fr*uIri);',
 'vec3 L1=normalize(vec3(-0.45,0.8,0.55));','float sp=pow(max(dot(N,normalize(L1+V)),0.0),80.0)*1.6;','vec3 L2=normalize(vec3(0.6,-0.25,0.7));','float sp2=pow(max(dot(N,normalize(L2+V)),0.0),22.0)*0.22;',
 'c+=vec3(sp+sp2);','c+=fr*mix(uB,vec3(1.0),0.35)*0.75;','c*=1.0-0.35*uDim;','float a=clamp(0.42+0.5*fr+sp+0.22*uGlow*ndv,0.0,0.97);','gl_FragColor=vec4(c,a);','#include <colorspace_fragment>','}'].join('\n');
const jU={uA:{value:new THREE.Color()},uB:{value:new THREE.Color()},uCore:{value:new THREE.Color()},uT:{value:0},uGlow:{value:0.5},uDim:{value:0},uIri:{value:0.8}};
const jellyG=new THREE.Group(); jellyG.position.set(0,JY,-ZONE); camera.add(jellyG);
const shellMesh=new THREE.Mesh(jGeo,new THREE.ShaderMaterial({uniforms:jU,vertexShader:JVS,fragmentShader:JFS,transparent:true,depthWrite:false})); shellMesh.frustumCulled=false; shellMesh.renderOrder=5; jellyG.add(shellMesh);
const coreSpr=new THREE.Sprite(new THREE.SpriteMaterial({map:GLOW,color:0xffffff,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false})); coreSpr.renderOrder=4; jellyG.add(coreSpr);
const eyes=new THREE.InstancedMesh(new THREE.SphereGeometry(1,16,12),new THREE.MeshBasicMaterial({color:0x1e1b4b,fog:false}),2); eyes.renderOrder=6; eyes.frustumCulled=false; jellyG.add(eyes);
const glints=new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,6),new THREE.MeshBasicMaterial({color:0xffffff,fog:false}),2); glints.renderOrder=7; glints.frustumCulled=false; jellyG.add(glints);
eyes.instanceMatrix.setUsage(THREE.DynamicDrawUsage); glints.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
const EYED=[new THREE.Vector3(-0.34,0.22,0.91).normalize(),new THREE.Vector3(0.34,0.22,0.91).normalize()];
const J={s:0,sv:0,f:0,fv:0,g:1,gv:0,z:0,zv:0,inflate:0,coral:false,heat:0,glow:0.4,lean:0,leanV:0,eye:1,squintT:0,wideT:0,blinkAt:2.5,blinkT:0,tremble:0,starAmp:0,starSpin:0,charge:0,deflate:0,breath:0,sx:1,sy:1,sz:1,trail:0,attractT:0};
const NRP=8, RIP=[]; for(let i=0;i<NRP;i++)RIP.push({x:0,y:0,z:1,amp:0,age:9,k:6,on:false});
function jRipple(x,y,z,amp,k){ let o=RIP[0]; for(const r of RIP){ if(!r.on){o=r;break;} if(r.age>o.age)o=r; } const l=Math.hypot(x,y,z)||1; o.x=x/l; o.y=y/l; o.z=z/l; o.amp=amp; o.k=k; o.age=0; o.on=true; }
function jTap(power){ J.sv-=2.4*power; J.gv+=1.0*power; jRipple(rand(-0.6,0.6),rand(-0.1,0.7),1,0.12*power,rand(5,7)); jRipple(rand(-1,1),rand(-1,1),rand(-1,1),0.06*power,rand(7,10)); J.squintT=Math.max(J.squintT,0.12); J.heat=Math.min(1,J.heat+0.07*power); }
function radiusAt(nx,ny,nz,t,i){ let r=1+0.03*Math.sin(3.1*nx+t*2.3)*Math.sin(2.6*ny+t*1.8)+0.025*Math.sin(4.2*nz+t*3.1+nx*2.0)+J.breath;
 for(let k=0;k<NRP;k++){ const R=RIP[k]; if(!R.on)continue; const d=1-(nx*R.x+ny*R.y+nz*R.z); r+=R.amp*Math.exp(-R.age*3.0)*Math.sin(d*R.k-R.age*24)*Math.exp(-d*0.5); }
 if(J.starAmp>0.002){ r+=J.starAmp*Math.sin(5*Math.atan2(ny,nx)+J.starSpin)*(1-nz*nz*0.7); }
 if(ny<0)r+=0.085*ny*ny*(0.5+0.5*Math.sin(3*Math.atan2(nz,nx)+t*2.2));
 if(J.tremble>0.01)r+=J.tremble*0.03*Math.sin(t*57+i*1.7);
 return r; }
function tierOf(){ return G.mult>=16?4:G.mult>=8?3:G.mult>=4?2:G.mult>=2?1:0; }
function updateJelly(dt,t,beatEnv,curv,fever){ const tier=tierOf(); const el=1+0.13*tier+(fever?0.4:0);
 const sT=J.charge>0.001?-(0.22+0.2*J.charge):0;
 J.sv+=(-150*(J.s-sT)-(8.5/el)*J.sv)*dt; J.s=clamp(J.s+J.sv*dt,-0.55,0.95);
 J.fv+=(-130*J.f-9*J.fv)*dt; J.f=clamp(J.f+J.fv*dt,-0.3,0.9);
 J.zv+=(-90*J.z-10*J.zv)*dt; J.z+=J.zv*dt;
 if(!J.coral)J.inflate*=Math.exp(-dt*2.5);
 J.deflate*=Math.exp(-dt*(G.state==='dying'||G.state==='over'?0.3:2.2));
 const gT=1+J.inflate*0.42-J.deflate*0.24-J.charge*0.2; J.gv+=(-110*(J.g-gT)-(8/el)*J.gv)*dt; J.g+=J.gv*dt;
 J.heat*=Math.exp(-dt*1.1); J.breath=0.035*beatEnv;
 const gl=0.3+0.12*tier+0.55*J.heat+0.7*J.charge+(fever?0.45:0)+0.2*J.inflate; J.glow+=(gl-J.glow)*(1-Math.exp(-dt*6));
 const lt=clamp(-curv*70,-0.45,0.45); J.leanV+=(-40*(J.lean-lt)-6*J.leanV)*dt; J.lean+=J.leanV*dt;
 J.tremble=J.charge>0.001?0.35+1.0*J.charge+(G.hush?0.6:0):J.tremble*Math.exp(-dt*6);
 J.starAmp*=Math.exp(-dt*2.2); J.starSpin+=dt*3;
 for(const R of RIP){ if(!R.on)continue; R.age+=dt; if(R.age>2.2)R.on=false; }
 // eyes
 J.squintT-=dt; J.wideT-=dt; if(t>J.blinkAt){ J.blinkT=0.13; J.blinkAt=t+rand(2.2,5.5); } J.blinkT-=dt;
 let et=1; if(J.wideT>0||J.charge>0.6)et=1.35; if(J.squintT>0)et=0.3; if(J.blinkT>0)et=0.08; if(G.state==='over')et=0.25; J.eye+=(et-J.eye)*(1-Math.exp(-dt*22));
 // deform
 const st=1+J.s, ff=1+J.f, isf=1/Math.sqrt(ff); const sy=st*isf, sx=isf/Math.sqrt(st), sz=ff/Math.sqrt(st); J.sx=sx; J.sy=sy; J.sz=sz;
 const A=jPos.array, sh=J.lean*0.3;
 for(let i=0;i<NV;i++){ const nx=jBase[3*i],ny=jBase[3*i+1],nz=jBase[3*i+2]; const r=radiusAt(nx,ny,nz,t,i); const y=ny*r*sy; A[3*i]=nx*r*sx+y*sh; A[3*i+1]=y; A[3*i+2]=nz*r*sz; }
 jPos.needsUpdate=true; jGeo.computeVertexNormals();
 for(let e=0;e<2;e++){ const d=EYED[e]; const r=radiusAt(d.x,d.y,d.z,t,e)*1.0; const y=d.y*r*sy; dummy.position.set(d.x*r*sx+y*sh,y,d.z*r*sz-0.02); dummy.scale.set(0.085,0.11*J.eye,0.05); dummy.updateMatrix(); eyes.setMatrixAt(e,dummy.matrix);
  const gs=J.eye>0.35?0.026:0; dummy.position.x+=0.025; dummy.position.y+=0.035*J.eye; dummy.position.z+=0.05; dummy.scale.set(gs,gs,gs); dummy.updateMatrix(); glints.setMatrixAt(e,dummy.matrix); }
 eyes.instanceMatrix.needsUpdate=true; glints.instanceMatrix.needsUpdate=true;
 const bob=0.07*Math.sin(t*2.1)+0.04*beatEnv; jellyG.position.set(J.lean*0.35,JY+bob,-ZONE+J.z); jellyG.rotation.set(-J.f*0.5,0,J.lean*0.45); jellyG.scale.setScalar(JS*Math.max(0.3,J.g));
 // colors
 jU.uA.value.copy(JA).lerp(LAVDIM,0.5*G.dim); jU.uB.value.copy(JB); col.copy(JC).lerp(ROSE,clamp(J.heat*1.2+J.inflate*0.6,0,1)); if(J.charge>0)col.lerp(PAL[0].a,J.charge*0.5); jU.uCore.value.copy(col);
 jU.uT.value=t; jU.uGlow.value=J.glow; jU.uDim.value=G.dim; jU.uIri.value=0.7+0.1*tier;
 coreSpr.material.color.copy(col).multiplyScalar(clamp(0.3+0.35*J.glow,0,0.95)); const cs=0.75+0.35*J.glow+0.08*beatEnv; coreSpr.scale.set(cs,cs,1); coreSpr.position.set(0.0,-0.05+0.02*Math.sin(t*3),0);
}

// ================= GATES =================
const GEO={aquaRing:new THREE.TorusGeometry(2.75,0.34,18,80),aquaHalo:new THREE.TorusGeometry(2.75,0.95,10,56),coralBlob:new THREE.SphereGeometry(0.62,18,14),pip:new THREE.SphereGeometry(0.17,12,10),
 irisRing:new THREE.TorusGeometry(2.95,0.3,16,80),irisBlade:new THREE.SphereGeometry(1,16,10),meter:new THREE.TorusGeometry(3.55,0.13,8,120)};
const MVS=['varying vec3 vP;','void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }'].join('\n');
const MFS=['uniform float uProg;','uniform float uOp;','uniform vec3 uCol;','varying vec3 vP;','void main(){','float a=atan(-vP.x,vP.y); a=a<0.0?a+6.28318:a; float f=a/6.28318;','bool on=f<=uProg;','gl_FragColor=vec4(on?uCol:uCol*0.25,(on?1.0:0.35)*uOp);','#include <colorspace_fragment>','}'].join('\n');
function softMat(color,emissive,op){ return new THREE.MeshPhongMaterial({color,emissive,shininess:90,specular:0xffffff,transparent:true,opacity:op}); }
function addMat(color,op){ return new THREE.MeshBasicMaterial({color,transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false}); }
function reg(group,mesh){ group.add(mesh); group.userData.mats.push([mesh.material,mesh.material.opacity]); return mesh; }
const CORALC=[0xfda4af,0xfdba74,0xfb7185,0xfecaca,0xfcd34d];
function buildGate(type){ const g=new THREE.Group(); g.userData.mats=[]; const U=g.userData; U.jig=0;
 if(type==='aqua'){ U.ring=reg(g,new THREE.Mesh(GEO.aquaRing,softMat(0x99f6e4,0x0d9488,0.95))); U.halo=reg(g,new THREE.Mesh(GEO.aquaHalo,addMat(0x5eead4,0.22))); }
 else if(type==='coral'){ U.blobs=new THREE.InstancedMesh(GEO.coralBlob,softMat(0xffffff,0x7f1d1d,0.95),12); U.ph=[]; for(let i=0;i<12;i++){ U.blobs.setColorAt(i,col.setHex(CORALC[i%5])); U.ph.push(rand(0,6.283)); } reg(g,U.blobs); U.blobs.frustumCulled=false;
  U.pips=new THREE.InstancedMesh(GEO.pip,new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:1}),5); for(let i=0;i<5;i++)U.pips.setColorAt(i,WHITE); reg(g,U.pips); U.pips.frustumCulled=false; }
 else { U.ring=reg(g,new THREE.Mesh(GEO.irisRing,softMat(0xd8b4fe,0x6d28d9,0.95))); U.blades=new THREE.InstancedMesh(GEO.irisBlade,softMat(0xc4b5fd,0x5b21b6,0.8),8); U.blades.frustumCulled=false; reg(g,U.blades);
  U.mm=new THREE.ShaderMaterial({uniforms:{uProg:{value:0},uOp:{value:1},uCol:{value:new THREE.Color(0xe9d5ff)}},vertexShader:MVS,fragmentShader:MFS,transparent:true,depthWrite:false}); U.meter=new THREE.Mesh(GEO.meter,U.mm); g.add(U.meter); }
 g.visible=false; scene.add(g); return g; }
const pools={aqua:[],coral:[],iris:[]};
function getGateMesh(type){ const p=pools[type]; const m=p.pop()||buildGate(type); m.visible=false; m.scale.set(1,1,1); m.userData.jig=0; return m; }
function freeGate(g){ if(g.mesh){ g.mesh.visible=false; pools[g.type].push(g.mesh); g.mesh=null; } }
for(const t of ['aqua','coral','iris'])for(let i=0;i<2;i++)pools[t].push(buildGate(t));

// ================= GAME =================
const G={state:'start',beatSeen:0,lastBeatT:0,best:+(lsGet(BEST_KEY)||0),visI:0.4,I:0.4,speed:10,camS:0,dip:0,dim:0,shake:0,punch:0,aurora:0,auroraT:0,hush:0,mult:1,combo:0,holding:false,tapN:0,feverUntil:0,gates:[]};
$('best').textContent=G.best;
const APPROACH=3.0;
function resetRun(){ Object.assign(G,{score:0,combo:0,mult:1,I:0.15,shields:3,invulnUntil:0,feverUntil:0,feverAt:null,nextFeverBar:randInt(12,24),gates:[],nextGateBeat:16,gateCount:0,lastType:'',lastType2:'',
 hit:new Set(),checkBeat:0,unhit:0,holding:false,beatSeen:-1,botStep:0,lastBeatT:0,tapN:0}); J.deflate=0; J.inflate=0; J.charge=0; updateShields(); }
function mult(c){return c<8?1:c<16?2:c<32?4:c<48?8:16;}
const fbEl=$('fb'); function feedback(txt,color){ fbEl.textContent=txt; fbEl.style.color=color; fbEl.style.textShadow='0 0 18px '+color+',0 0 40px '+color; fbEl.classList.remove('go'); void fbEl.offsetWidth; fbEl.classList.add('go'); }
function updateShields(){ const is=$('shields').children; for(let i=0;i<3;i++)is[i].classList.toggle('off',i>=G.shields); }
function addScore(base){ G.score+=Math.round(base*G.mult*(G.nowT<G.feverUntil?2:1)); }
function setCombo(){ const prev=G.mult; G.mult=mult(G.combo); if(G.mult===16&&prev!==16){ feedback('OVERDRIVE!','#f0abfc'); engine.fanfare(); haptic('impact'); wave(0xf0abfc,9,0.8,1); wave(0xffffff,6,0.5,0.8); J.wideT=0.6; } }
function perfect(){ G.combo++; setCombo(); G.I=Math.min(1,G.I+0.12); addScore(50); haptic('tick'); G.edgeHit=1; feedback('PERFECT','#a5f3fc'); }
function good(){ G.combo++; setCombo(); G.I=Math.min(1,G.I+0.05); addScore(20); haptic('tick'); G.edgeHit=1; feedback('GOOD','#fde68a'); }
function miss(){ G.combo=0; setCombo(); G.I=Math.max(0,G.I-0.18); G.dip=1; G.dim=Math.max(G.dim,0.6); engine.wobble(false); haptic('miss'); feedback('MISS','#c4b5fd'); J.deflate=Math.max(J.deflate,0.45); J.squintT=0.35; }
function nearestBeat(t){ let best=-1,bd=1e9; for(let b=Math.max(0,G.checkBeat-1);b<=G.checkBeat+2;b++){const d=Math.abs(t-engine.beatTime(b)); if(d<bd){bd=d;best=b;}} return [best,t-engine.beatTime(best)]; }
function rhythmTap(t,lenient){ const nb=nearestBeat(t), b=nb[0], ad=Math.abs(nb[1]); if(ad<=0.15){ if(G.hit.has(b))return 0; G.hit.add(b); G.unhit=0; if(ad<=0.075){perfect(); return 2;} good(); return 1; } if(!lenient)miss(); return 0; }
function activeGate(t){ for(const g of G.gates){ if(g.done)continue; if(t>=g.open-0.001&&t<=g.close)return g; } return null; }
function exempt(t){ for(const g of G.gates){ if(g.type!=='aqua'&&t>=g.open&&t<=g.close+0.05)return true;} return t<G.feverUntil; }
function spawnGate(){ let type; const n=G.gateCount; if(n===0)type='aqua'; else if(n===1)type='coral'; else if(n===2)type='iris'; else { const r=Math.random(); type=r<0.45?'aqua':r<0.75?'coral':'iris'; if(type===G.lastType&&G.lastType2===type)type=type==='aqua'?'coral':'aqua'; }
 let beat=G.nextGateBeat; if(type==='iris'&&beat%4)beat+=4-beat%4; const t=engine.beatTime(beat), spb=engine.spb(beat);
 const g={type,beat,t,spb,done:false,mesh:getGateMesh(type),hits:0,need:clamp(3+Math.floor((bpmForBar(beat>>2)-124)/6)+(G.I>0.7?1:0),3,5),press:null,swell:null};
 const gd=G.gateCount<3; g.guided=gd; if(gd&&type==='coral')g.need=3; if(type==='aqua'){const w=gd?0.22:0.15; g.open=t-w; g.close=t+w;} else if(type==='coral'){g.open=t-2.5*spb; g.close=t+0.08;} else {g.rw=gd?0.2:0.15; g.open=t-3.2*spb; g.close=t+g.rw; engine.duckAt(t,0.19);}
 G.gates.push(g); G.gateCount++; G.lastType2=G.lastType; G.lastType=type;
 const I=G.I; let gap=2*randInt(Math.round(lerp(5,3,I)),Math.round(lerp(8,5,I))); if(type==='iris')gap+=2; if(gd)gap+=2; G.nextGateBeat=beat+gap; }
function gatePos(g,now){ return (g.t-now)*G.speed+ZONE; }
function clearGate(g,kind,quality){ g.done=true; G.combo++; setCombo(); const tier=tierOf();
 if(kind==='aqua'){ addScore(250); G.I=Math.min(1,G.I+0.08); J.fv+=6.5; J.zv-=7; J.sv-=1.2; jRipple(0,0,-1,0.14,6); J.wideT=0.35;
  burst(jw,[0x67e8f9,0x99f6e4,0xffffff,0xa5f3fc,0x5eead4],100,10,0.55,1.2); wave(0x5eead4,6.5,0.55,1); wave(0xffffff,4,0.4,0.8); engine.aquaSplash(quality==='PERFECT SPLASH!'); haptic('impact'); feedback(quality,'#5eead4'); }
 else if(kind==='coral'){ addScore(350); G.I=Math.min(1,G.I+0.1); J.coral=false; J.inflate=0; J.gv-=5; J.sv+=3.5; J.starAmp=Math.max(J.starAmp,0.16); jRipple(0,1,0,0.15,5);
  const p=g.mesh?g.mesh.position:jw; petalBurst(p,CORALC,60,9,0.75); burst(jw,[0xfda4af,0xfdba74,0xfcd34d,0xffffff,0xfb7185],130,12,0.6,1.3); wave(0xfda4af,8,0.6,1); wave(0xfcd34d,5,0.45,0.9); engine.bloomPop(); haptic('explosion'); feedback('BLOOM POP!','#fdba74'); }
 else { addScore(500); G.I=Math.min(1,G.I+0.15); J.charge=0; J.sv+=7; J.gv+=6; J.starAmp=0.34; J.wideT=0.8; jRipple(0,1,0,0.16,5); jRipple(0,-1,0,0.12,6);
  G.aurora=1; G.auroraT=performance.now(); const a=$('aurora'); a.classList.remove('go'); void a.offsetWidth; a.classList.add('go');
  burst(jw,[0xc4b5fd,0xf0abfc,0x67e8f9,0xfcd34d,0xfda4af,0xffffff,0x7ef3d8],170,14,0.6,1.3); wave(0xc4b5fd,11,0.75,1); wave(0xffffff,7,0.5,0.9); wave(0x67e8f9,14,0.95,0.7);
  engine.releaseDrop(quality==='PERFECT'); haptic('explosion'); feedback(quality==='PERFECT'?'PERFECT RELEASE!':'RELEASE!','#e9d5ff'); G.punch=-5; }
 G.shake=Math.max(G.shake,0.18); G.punch+=2; G.edgeHit=1; freeGate(g); }
function failGate(g,now){ g.done=true; engine.swellStop(g.swell); if(g.type==='coral')J.coral=false; J.charge=0; freeGate(g);
 if(now<G.invulnUntil||now<G.feverUntil){ feedback('SHIELDED','#fde68a'); return; }
 G.shields--; updateShields(); G.shake=0.5; G.combo=0; setCombo(); G.I=Math.max(0,G.I-0.25); G.dip=1; G.dim=1; G.invulnUntil=now+1.4; J.deflate=1; J.sv-=2.5; J.squintT=0.6; jRipple(0,1,0.3,0.14,4);
 engine.wobble(true); haptic('miss'); feedback('SQUISH!','#c4b5fd'); burst(jw,[0xc4b5fd,0x8b7fb8,0xffffff],40,4,0.7,1);
 const f=$('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); if(G.shields<=0)die(); }
function tapFX(power,q){ jTap(power); const tier=tierOf(); const cs=tier>=3?[0xf0abfc,0x67e8f9,0xfcd34d,0xffffff,0x7ef3d8]:[jU.uA.value.getHex(),jU.uB.value.getHex(),0xffffff];
 burst(jw,cs,10+5*tier,3+1.1*tier,0.85,0.9); wave(tier>=3?0xf0abfc:0xe9d5ff,2.2+0.5*tier,0.45,0.85); engine.tapPop(G.tapN++,tier,q); }
function onPress(t){ G.holding=true; const g=activeGate(t);
 if(g&&g.type==='iris'){ if(g.press==null&&t<g.t-0.15){ g.press=t; g.swell=engine.swell(g.t); haptic('tick'); J.sv-=1.5; J.squintT=0.2; wave(0xc4b5fd,2.4,0.4,0.8); } else jTap(0.4); return; }
 if(g&&g.type==='coral'){ g.hits++; const k=g.hits/g.need; J.coral=true; J.inflate=0.25+0.75*k; J.heat=Math.min(1,J.heat+0.3); jTap(0.9+0.4*k); engine.inflatePop(g.hits); haptic('tick'); G.shake=Math.max(G.shake,0.1);
  burst(jw,[0xfda4af,0xfdba74,0xfcd34d,0xffffff],16,4+3*k,0.85,1); wave(0xfda4af,2.4+2*k,0.4,0.9); if(g.mesh)g.mesh.userData.jig=1;
  if(g.hits>=g.need)clearGate(g,'coral'); else feedback(String(g.need-g.hits),'#fdba74'); rhythmTap(t,true); return; }
 if(g&&g.type==='aqua'){ const d=Math.abs(t-g.t); const pf=d<=0.075; jTap(1.0); clearGate(g,'aqua',pf?'PERFECT SPLASH!':'SPLASH!'); G.hit.add(nearestBeat(t)[0]); G.unhit=0; addScore(pf?50:20); G.I=Math.min(1,G.I+(pf?0.12:0.05)); return; }
 const q=rhythmTap(t,exempt(t)); tapFX(q===2?1:q===1?0.85:0.6,q); }
function onRelease(t){ G.holding=false; for(const g of G.gates){ if(g.done||g.type!=='iris'||g.press==null)continue; const d=t-g.t;
  if(Math.abs(d)<=g.rw){ engine.swellStop(g.swell); clearGate(g,'iris',Math.abs(d)<=0.075?'PERFECT':'GOOD'); }
  else if(d<-g.rw){ engine.swellStop(g.swell); g.swell=null; g.press=null; J.charge=0; J.sv+=2; feedback('TOO EARLY','#e9d5ff'); } } }
function startRun(){ perf.warm=performance.now()+2500; engine.init(); engine.start(); for(const g of (G.gates||[]))freeGate(g); resetRun(); G.state='playing';
 $('start').classList.add('hidden'); $('over').classList.add('hidden'); $('hud').classList.add('on'); jTap(1.2); wave(0xe9d5ff,5,0.6,1); }
function die(){ G.state='dying'; G.dieAt=performance.now(); engine.stopMusic(); engine.sigh(); J.deflate=1.6; J.sv-=3; burst(jw,[0xc4b5fd,0xfda4af,0x7ef3d8,0xffffff],160,9,0.7,1.2); wave(0xc4b5fd,9,0.9,1);
 for(const g of G.gates){engine.swellStop(g.swell);}
 setTimeout(()=>{ G.state='over'; G.overAt=performance.now(); const nb=G.score>G.best; if(nb){G.best=G.score; lsSet(BEST_KEY,String(G.best)); $('best').textContent=G.best;}
  $('final').textContent=G.score; $('newbest').style.display=nb?'block':'none'; $('bestline').textContent='BEST '+G.best; $('over').classList.remove('hidden'); $('hud').classList.remove('on'); for(const g of G.gates)freeGate(g); G.gates=[]; },1100); }
function startFever(now){ G.feverAt=null; G.feverUntil=now+8; feedback('HYPER-FEVER!','#fde68a'); engine.fever(); haptic('explosion'); J.starAmp=0.25; J.sv+=4; J.wideT=0.8;
 G.aurora=1; G.auroraT=performance.now(); burst(jw,[0xfcd34d,0xf0abfc,0x67e8f9,0x7ef3d8,0xffffff],150,14,0.6,1.3); wave(0xfcd34d,12,0.8,1); wave(0xf0abfc,8,0.6,1);
 G.nextFeverBar=Math.floor(G.checkBeat/4)+5+randInt(12,24); }

// ---- input (iOS-safe audio unlock on first pointerdown) ----
let downs=0;
function press(stamp){ try{ engine.unlock(); }catch(e){}
 if(G.state==='start'){ startRun(); return; } if(G.state==='over'){ if(performance.now()-G.overAt>120)startRun(); return; }
 if(G.state==='paused'){ engine.ctx.resume(); G.state='playing'; $('pause').classList.add('hidden'); return; }
 if(G.state==='playing'&&!BOT)onPress(engine.evTime(stamp)); }
function release(stamp){ if(G.state==='playing'&&!BOT&&G.holding)onRelease(engine.evTime(stamp)); }
addEventListener('pointerdown',e=>{e.preventDefault(); downs++; press(e.timeStamp);},{passive:false});
addEventListener('pointerup',e=>{downs=Math.max(0,downs-1); if(!downs)release(e.timeStamp);});
addEventListener('pointercancel',()=>{downs=0; release(performance.now());});
addEventListener('touchend',()=>{ if(engine.ctx&&engine.ctx.state!=='running'&&G.state!=='paused')engine.ctx.resume(); },{passive:true});
addEventListener('keydown',e=>{if((e.code==='Space'||e.code==='Enter')&&!e.repeat){e.preventDefault(); downs++; press(e.timeStamp);}});
addEventListener('keyup',e=>{if(e.code==='Space'||e.code==='Enter'){downs=Math.max(0,downs-1); if(!downs)release(e.timeStamp);}});
addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('gesturestart',e=>e.preventDefault());
function pauseGame(){ if(G.state==='playing'&&engine.ctx){ engine.ctx.suspend(); G.state='paused'; $('pause').classList.remove('hidden'); } }
document.addEventListener('visibilitychange',()=>{ if(document.hidden)pauseGame(); }); window.__onNativePause=pauseGame;
setInterval(()=>engine.schedule(),25);

// ---- HUD refs ----
const edgeEl=$('edge'), actEl=$('act'), pipsEl=$('pips'), hintEl=$('hint'), blEl=$('bl'), brEl=$('br'), bcEl=$('bc'), scoreEl=$('score'), multEl=$('mult'), barEl=$('barfill'), comboEl=$('combo'), feverEl=$('fever'), shieldsEl=$('shields'), cmEl=$('cm'), cmF=$('cmF'), cmG=$('cmG');
function css(el,prop,val){ const k='_c_'+prop; if(el[k]!==val){ el[k]=val; el.style[prop]=val; } }
function txt(el,val){ if(el._t!==val){ el._t=val; el.textContent=val; } }
function tog(el,cls,on){ const k='_k_'+cls; if(el[k]!==on){ el[k]=on; el.classList.toggle(cls,on); } }
const TAPX=['','','','TAP ×3!','TAP ×4!','TAP ×5!'];
const PIPS=[...document.querySelectorAll('#pips span')], MULTS={1:'x1',2:'x2',4:'x4',8:'x8',16:'OVERDRIVE'};
const SX=[]; for(let i=0;i<=50;i++)SX.push('scaleX('+(i/50).toFixed(2)+')'); const OPS=[]; for(let i=0;i<=20;i++)OPS.push((i/20).toFixed(2)); const DASH=[]; for(let i=0;i<=50;i++)DASH.push((i*2)+' 100');
const PIPON=new THREE.Color(0xfff7ed), PIPOFF=new THREE.Color(0x7c3a4a);

// ================= LOOP =================
let last=performance.now(), attractT=0;
function update(now){
 while(engine.beatTime(G.nextGateBeat)-now<APPROACH+0.2)spawnGate();
 let b=G.beatSeen; while(engine.beatTime(b+1)<=now){ b++; G.lastBeatT=engine.beatTime(b); G.edgeBeat=1;
  if(b%4===0){ const bar=b/4; if(G.feverAt==null&&now>G.feverUntil&&bar>=G.nextFeverBar&&G.I>=0.75){ G.feverAt=engine.beatTime(b+4); engine.duckAt(G.feverAt,0.25);} }
  G.I=Math.max(0,G.I-0.04*G.I*G.I); }
 G.beatSeen=b;
 if(G.feverAt!=null&&now>=G.feverAt)startFever(now);
 while(now>engine.beatTime(G.checkBeat)+0.15){ const bt=engine.beatTime(G.checkBeat); if(G.checkBeat>=4&&!G.hit.has(G.checkBeat)&&!exempt(bt)){ G.unhit++; G.I=Math.max(0,G.I-0.03); if(G.unhit>=2&&G.combo>0){G.combo=0; setCombo(); feedback('MISS','#c4b5fd'); G.dip=Math.max(G.dip,0.5);} } G.hit.delete(G.checkBeat); G.checkBeat++; }
 for(const g of G.gates){ if(g.done)continue; if((g.type==='aqua'||g.type==='coral')&&now>g.close)failGate(g,now); else if(g.type==='iris'&&now>g.close){ feedback(g.press!=null?'TOO LATE':'MISSED IRIS','#c4b5fd'); failGate(g,now);} if(G.state!=='playing')break; }
 { let j=0; const A=G.gates; for(let i=0;i<A.length;i++){ if(!A[i].done)A[j++]=A[i]; } A.length=j; }
 if(BOT&&G.state==='playing'){ for(let guard=0;guard<8;guard++){ const sb=G.botStep>>2; const t=engine.beatTime(sb)+(G.botStep&3)*engine.spb(sb)/4; if(now<t)break;
  const cg=G.gates.find(g=>!g.done&&g.type==='iris'&&t>=g.open-0.01&&t<=g.t+0.01); const sg=G.gates.find(g=>!g.done&&g.type==='coral'&&t>=g.open&&t<=g.t);
  if(cg){ if(!G.holding&&cg.press==null&&t<cg.t-0.3)onPress(t); else if(G.holding&&Math.abs(t-cg.t)<0.01)onRelease(t); }
  else if(sg){ onPress(t); onRelease(t); } else if((G.botStep&3)===0){ onPress(t); onRelease(t); }
  G.botStep++; } }
}
function anyGuided(){ const A=G.gates; if(!A)return false; for(let i=0;i<A.length;i++){ if(A[i].guided&&!A[i].done)return true; } return false; }
function hudGate(now){ const A=G.gates; for(let i=0;i<A.length;i++){ const g=A[i]; if(!g.done&&g.t-now<2.6&&g.t-now>-0.25)return g; } return null; }
function render(now,dt,playing){
 const t=performance.now()/1000; const fever=playing&&now<G.feverUntil;
 G.dip*=Math.exp(-dt*3.5); G.dim*=Math.exp(-dt*3); G.shake*=Math.exp(-dt*6); G.punch*=Math.exp(-dt*8); G.aurora*=Math.exp(-dt*0.9);
 let targetI=G.I; if(G.state==='start'){attractT+=dt; targetI=0.45+0.25*Math.sin(attractT*0.5);} else if(G.state==='over')targetI=0.15;
 G.visI+=(targetI-G.visI)*(1-Math.exp(-dt*3)); const I=G.visI;
 const bpm=playing?60/engine.spb(G.beatSeen):124; const ts=G.state==='dying'?0.2:1;
 const vs=(11+22*I+(fever?12:0))*(bpm/124)*((playing&&G.state==='playing'&&anyGuided())?0.72:1); G.speed+=(vs-G.speed)*(1-Math.exp(-dt*2));
 G.camS+=G.speed*dt*ts;
 const spbNow=playing?engine.spb(Math.max(0,G.beatSeen)):0.48;
 const beatPh=playing?Math.max(0,(now-G.lastBeatT)/spbNow):(attractT/0.48)%1; const beatEnv=Math.exp(-beatPh*5);
 const rainbow=Math.max(fever?1:0,G.mult===16&&playing?0.75:0);
 const palPh=playing?Math.max(0,G.beatSeen)/32:attractT*0.06; palette(palPh,rainbow,t);
 // hush: final 190ms before an iris drop while holding
 G.hush=0; J.charge*=0.9; if(playing&&G.state==='playing'){ for(const g of G.gates){ if(g.done||g.type!=='iris'||g.press==null)continue; const m=clamp((now-g.press)/Math.max(0.25,g.t-0.19-g.press),0,1); J.charge=Math.max(J.charge,m); if(now>=g.t-0.19)G.hush=1; } }
 // camera
 center(G.camS,camera.position); const sxk=G.shake*0.4; camera.position.x+=rand(-sxk,sxk); camera.position.y+=rand(-sxk,sxk);
 const curv=(cx(G.camS+6)-2*cx(G.camS)+cx(G.camS-6))/36; const roll=-curv*(25+80*I)*(fever?1.3:1)+(G.state==='start'?0.06*Math.sin(attractT*0.7):0);
 camera.up.set(Math.sin(roll),Math.cos(roll),0); center(G.camS+14,tv); camera.lookAt(tv);
 let fov=60+9*I+G.punch+(fever?5:0)-(J.charge*6); camera.fov+=(fov-camera.fov)*(1-Math.exp(-dt*10)); camera.updateProjectionMatrix();
 center(G.camS+1,fwd); fwd.sub(center(G.camS,tv)).normalize();
 // jelly
 if(!playing){ J.attractT+=dt; if(J.attractT>0.96){ J.attractT=0; J.sv-=0.9; jRipple(rand(-1,1),1,rand(0,1),0.05,6); } }
 if(playing&&G.state==='playing'&&!BOT&&false){}
 updateJelly(dt,t,beatEnv,curv,fever);
 camera.updateMatrixWorld(true); jellyG.getWorldPosition(jw); center(G.camS+ZONE,jOff); jOff.subVectors(jw,jOff);
 jLight.position.copy(jw); jLight.color.copy(jU.uCore.value); jLight.intensity=6+16*J.glow;
 // combo trail of silky droplets
 if(playing&&G.state==='playing'){ const tier=tierOf(); const rate=[0,10,22,40,70][tier]*fxScale+(fever?40:0); J.trail+=rate*dt; while(J.trail>=1){ J.trail-=1; const i=dIdx; dIdx=(dIdx+1)%ND; dl[i]=dm[i]=rand(0.5,0.9);
   DR.P[3*i]=jw.x+rand(-0.5,0.5); DR.P[3*i+1]=jw.y+rand(-0.5,0.3); DR.P[3*i+2]=jw.z+rand(-0.2,0.4); dv[3*i]=rand(-0.6,0.6)+fwd.x*G.speed*0.2; dv[3*i+1]=rand(-0.3,0.5)+fwd.y*G.speed*0.2; dv[3*i+2]=fwd.z*G.speed*0.2;
   col.setHSL((t*0.25+Math.random()*0.3)%1,0.8,0.78); DR.C[4*i]=col.r; DR.C[4*i+1]=col.g; DR.C[4*i+2]=col.b; dsz[i]=rand(0.08,0.2); } }
 // fog / background
 fogC.copy(PF).lerp(PA,0.02+0.03*I+0.05*G.aurora); if(G.dim>0.01)fogC.lerp(LAVDIM,0.15*G.dim); scene.fog.color.copy(fogC); renderer.setClearColor(fogC); scene.fog.density=0.02-0.005*I; ptsU.uFog.value=scene.fog.density;
 hemi.color.copy(PC); hemi.groundColor.copy(PF).multiplyScalar(2.2); hemi.intensity=0.55+0.35*I;
 ringGlowU.value=0.1+0.14*I+0.14*beatEnv*I+0.22*G.aurora; haloMat.opacity=0.025+0.035*I;
 updateTunnel(G.camS,t,beatPh,I,rainbow,G.aurora,(performance.now()-G.auroraT)/1000);
 farGlow.material.color.copy(PC).multiplyScalar(0.6+0.4*I+0.3*beatEnv); center(G.camS+165,farGlow.position);
 updateBokeh(G.camS,t,dt,I);
 // gates
 if(G.gates)for(const g of G.gates){ if(g.done||!g.mesh)continue; const m=g.mesh; if(G.state!=='playing')continue; const d=gatePos(g,now); const tl=g.t-now;
  if(tl>APPROACH){m.visible=false; continue;} m.visible=true; const s=G.camS+d; center(s,m.position); m.position.add(jOff); center(s+1,tv); tv.add(jOff); m.up.set(0,1,0); m.lookAt(tv);
  const fade=smooth(APPROACH,APPROACH-0.9,tl); const ms=m.userData.mats; for(let q=0;q<ms.length;q++)ms[q][0].opacity=ms[q][1]*fade; const U=m.userData; U.jig*=Math.exp(-dt*7);
  const breathe=1+0.05*Math.sin(t*3+g.beat)+0.06*beatEnv;
  if(g.type==='aqua'){ const inW=Math.abs(tl)<0.15; U.ring.material.emissive.setHex(inW?0x5eead4:0x0d9488); m.scale.setScalar(breathe); U.halo.material.opacity=(0.18+0.25*beatEnv+(inW?0.3:0))*fade; }
  else if(g.type==='coral'){ const open=now>=g.open; for(let i=0;i<12;i++){ const a=i/12*6.283; const r=2.8+0.12*Math.sin(t*4+U.ph[i])+0.4*U.jig*Math.sin(i*2.1+t*30); dummy.position.set(r*Math.cos(a),r*Math.sin(a),0.15*Math.sin(i*1.7+t*2));
    const sc=(0.8+0.3*Math.sin(U.ph[i]))*(1+0.35*U.jig+(open?0.08*Math.sin(t*20+i):0)); dummy.scale.set(sc,sc,sc); dummy.updateMatrix(); U.blobs.setMatrixAt(i,dummy.matrix); } U.blobs.instanceMatrix.needsUpdate=true;
   U.blobs.material.emissive.setHex(open?0xbe3a4a:0x7f1d1d); U.pips.count=g.need; for(let i=0;i<g.need;i++){ const a=(i-(g.need-1)/2)*0.32; dummy.position.set(-Math.sin(a)*3.9,Math.cos(a)*3.9,0); const on=i<g.hits; dummy.scale.setScalar(on?1.4:1); dummy.updateMatrix(); U.pips.setMatrixAt(i,dummy.matrix); U.pips.setColorAt(i,on?PIPON:PIPOFF); }
   U.pips.instanceMatrix.needsUpdate=true; U.pips.instanceColor.needsUpdate=true; m.scale.setScalar(breathe); }
  else { const prog=clamp(1-tl/APPROACH,0,1); const held=g.press!=null; const ap=lerp(3.0,1.7,prog)*(held?0.85:1); const spin=t*(held?3:0.5);
   for(let j=0;j<8;j++){ const a=j*Math.PI/4+spin; dummy.position.set(ap*Math.cos(a),ap*Math.sin(a),0); dummy.rotation.set(0,0,a+0.6); dummy.scale.set(1.5,0.45,0.14); dummy.updateMatrix(); U.blades.setMatrixAt(j,dummy.matrix); } dummy.rotation.set(0,0,0); U.blades.instanceMatrix.needsUpdate=true;
   const hm=held?J.charge:0; U.blades.material.emissive.setHex(held?0x9333ea:0x5b21b6); U.mm.uniforms.uProg.value=hm; U.mm.uniforms.uOp.value=fade*(held?1:0.6); U.mm.uniforms.uCol.value.setHex(now>=g.t-g.rw?0xfef3c7:0xe9d5ff); m.scale.setScalar(breathe*(1-0.06*hm)); } }
 updateDroplets(dt*ts); updatePetals(dt*ts); updateWaves(dt*ts);
 renderer.render(scene,camera);
 // HUD (zero-alloc, writes only on change)
 G.edgeBeat=(G.edgeBeat||0)*Math.exp(-dt*7); G.edgeHit=(G.edgeHit||0)*Math.exp(-dt*6);
 if(playing&&G.state==='playing'){ const nb=G.beatSeen+1; const spb=engine.spb(nb); const ph=clamp((engine.beatTime(nb)-now)/spb,0,1);
  const sx=SX[Math.round(50*(1-ph))]; css(blEl,'transform',sx); css(brEl,'transform',sx);
  let ec=I<0.35?'#c4b5fd':I<0.7?'#7ef3d8':'#f0abfc', eo=0.1+0.4*G.edgeBeat+0.35*G.edgeHit, act='', ac='#ffffff', hint='', need=0, hits=0, meter=-1, mcol='#d8b4fe', rapid=false;
  const ag=hudGate(now);
  if(ag){
   if(ag.type==='aqua'){ ec='#5eead4'; ac='#99f6e4'; if(now>=ag.open-0.25){act='TAP!'; eo=0.9;} else if(ag.guided){act='AQUA GATE'; hint='TAP ONCE AS IT REACHES THE JELLY';} }
   else if(ag.type==='coral'){ ec='#fda4af'; ac='#fdba74'; need=ag.need; hits=ag.hits; if(now>=ag.open){ act=TAPX[ag.need]; rapid=true; eo=0.5+0.35*((now*10|0)&1); } else if(ag.guided){act='CORAL BLOOM'; hint='GET READY TO RAPID-TAP';} }
   else { ec='#c4b5fd'; ac='#e9d5ff'; const rw=ag.rw||0.15;
    if(ag.press!=null){ meter=clamp((now-ag.press)/Math.max(0.25,ag.t-rw-ag.press),0,1);
     if(now>=ag.t-rw){ act='RELEASE! ▲'; ac='#fde68a'; ec='#fde68a'; mcol='#fef3c7'; eo=1; meter=1; if(!ag.ticked){ag.ticked=true; haptic('tick');} } else { act='HOLD ▼'; hint=G.hush?'…':'KEEP HOLDING…'; eo=0.3+0.5*meter; } }
    else if(now>=ag.open){ act='HOLD ▼'; hint=ag.guided?'PRESS & HOLD ANYWHERE':''; meter=0; } else if(ag.guided){ act='LAVENDER IRIS'; hint='HOLD, THEN RELEASE ON THE DROP'; } } }
  if(fever&&!ag){ ec=(G.beatSeen&1)?'#fde68a':'#f0abfc'; hint='HYPER-FEVER ×2'; eo=Math.max(eo,0.45); }
  css(edgeEl,'color',ec); css(edgeEl,'opacity',OPS[Math.round(clamp(eo,0,1)*20)]);
  if(actEl._t!==act){ txt(actEl,act); actEl.classList.remove('pop'); void actEl.offsetWidth; if(act)actEl.classList.add('pop'); if(act&&window.__seenCues)window.__seenCues.add(act); }
  css(actEl,'color',ac); tog(actEl,'rapid',rapid);
  const pk=need*10+hits; if(pipsEl._pk!==pk){ pipsEl._pk=pk; for(let i=0;i<5;i++){ const sp=PIPS[i]; css(sp,'display',i<need?'inline-block':'none'); tog(sp,'on',i<hits); } } css(pipsEl,'color',ac);
  txt(hintEl,hint);
  if(meter>=0){ css(cmEl,'opacity','1'); tv.copy(jw).project(camera); const px=Math.round((tv.x*0.5+0.5)*innerWidth), py=Math.round((-tv.y*0.5+0.5)*innerHeight); css(cmEl,'transform','translate('+px+'px,'+py+'px)');
   const da=DASH[Math.round(meter*50)]; css(cmF,'strokeDasharray',da); css(cmG,'strokeDasharray',da); css(cmF,'stroke',mcol); css(cmG,'stroke',mcol); } else css(cmEl,'opacity','0');
  css(bcEl,'opacity',OPS[Math.round((0.25+0.75*G.edgeBeat)*20)]); css(bcEl,'background',ec); css(blEl,'background',ec); css(brEl,'background',ec);
  if(scoreEl._v!==G.score){ scoreEl._v=G.score; scoreEl.textContent=G.score; } txt(multEl,MULTS[G.mult]); tog(multEl,'od',G.mult===16); css(barEl,'transform',SX[Math.round(2+48*G.I)]);
  if(comboEl._v!==G.combo){ comboEl._v=G.combo; comboEl.textContent=G.combo>=4?G.combo+' COMBO':''; } tog(feverEl,'on',fever); tog(shieldsEl,'blink',now<G.invulnUntil);
 } else { tog(feverEl,'on',false); css(edgeEl,'opacity','0'); css(cmEl,'opacity','0'); if(actEl._t){ txt(actEl,''); txt(hintEl,''); pipsEl._pk=-1; for(let i=0;i<5;i++)css(PIPS[i],'display','none'); } }
 G.lastCalls=renderer.info.render.calls;
}
function loop(){ const t=performance.now(); const dt=Math.min(0.05,(t-last)/1000); last=t; perfTick(t);
 const playing=(G.state==='playing'||G.state==='dying')&&!!engine.ctx; let now=0;
 if(playing){ engine.schedule(); now=engine.now(); G.nowT=now; if(G.state==='playing'){ update(now); engine.update(G.I,G.dip);} }
 render(now,dt,playing);
 requestAnimationFrame(loop); }
requestAnimationFrame(loop);
window.__game={G,J,engine,renderer,scene,stats:()=>{ let w=0; for(const x of wv)if(x.on)w++;
 return {audioVoicesLive:engine.live||0,audioVoicesCreated:engine.made||0,silences:engine.silences?engine.silences.length:0,droplets:dAlive,petals:ptAlive,waves:w,jellyVerts:NV,jellyTris:jGeo.index.count/3,
  pools:{aqua:pools.aqua.length,coral:pools.coral.length,iris:pools.iris.length},gatesLive:(G.gates||[]).length,dpr:renderer.getPixelRatio(),fxScale,fps:+perf.fps.toFixed(1),dprLog:perf.log.slice(),calls:G.lastCalls,jelly:{s:+J.s.toFixed(3),g:+J.g.toFixed(3),glow:+J.glow.toFixed(2)}}; }};
