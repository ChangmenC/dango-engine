let ac, out, noise, rainG, windG, muted=false;
export function initAudio(){
  if(ac){ if(ac.state==='suspended') ac.resume(); return; }
  const C=window.AudioContext||window.webkitAudioContext; if(!C) return;
  ac=new C(); const comp=ac.createDynamicsCompressor(); out=ac.createGain(); out.gain.value=muted?0:.8; out.connect(comp).connect(ac.destination);
  noise=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate); const d=noise.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
  const loop=(type,f,q)=>{const s=ac.createBufferSource();s.buffer=noise;s.loop=true;const b=ac.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;const g=ac.createGain();g.gain.value=0;s.connect(b).connect(g).connect(out);s.start();return g;};
  rainG=loop('highpass',2400,.3); windG=loop('lowpass',320,.6);
}
export function setMute(m){ muted=m; if(ac) out.gain.setTargetAtTime(m?0:.8,ac.currentTime,.02); }
export function ambience(rain){ if(!ac) return; rainG.gain.setTargetAtTime(rain?.085:0,ac.currentTime,.6); windG.gain.setTargetAtTime(rain?.09:.05,ac.currentTime,.6); }
function env(g,t,a,v,d){ g.gain.setValueAtTime(0.0001,t); g.gain.linearRampToValueAtTime(v,t+a); g.gain.exponentialRampToValueAtTime(.0001,t+a+d); }
function tone(f0,f1,d,v,type='sine',at=0,a=.002){ const t=ac.currentTime+at,o=ac.createOscillator(),g=ac.createGain(); o.type=type; o.frequency.setValueAtTime(f0,t); o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t+d); env(g,t,a,v,d); o.connect(g).connect(out); o.start(t); o.stop(t+a+d+.05); }
function hiss(type,f0,f1,d,v,q=.7,at=0){ const t=ac.currentTime+at,s=ac.createBufferSource(),b=ac.createBiquadFilter(),g=ac.createGain(); s.buffer=noise; b.type=type; b.Q.value=q; b.frequency.setValueAtTime(f0,t); b.frequency.exponentialRampToValueAtTime(f1,t+d); env(g,t,.001,v,d); s.connect(b).connect(g).connect(out); s.start(t,Math.random()); s.stop(t+d+.05); }
export const counts={};
const fx={
  shot(){ hiss('lowpass',7000,500,.2,.55); hiss('bandpass',1800,300,.5,.12,.5,.03); tone(190,45,.16,.6); tone(900,200,.03,.2,'square'); },
  hit(){ tone(320,110,.09,.4,'triangle'); hiss('bandpass',2600,900,.08,.4,1.2); },
  kill(){ tone(240,50,.4,.4,'sawtooth'); hiss('bandpass',1200,200,.7,.35,.8); tone(1200,1800,.12,.12,'sine',.03); },
  wall(){ hiss('bandpass',3200,1200,.07,.18,1.5); },
  hurt(){ tone(140,60,.25,.6,'sawtooth'); hiss('lowpass',900,150,.25,.6); },
  step(){ hiss('lowpass',500,160,.07,.1); },
  jump(){ hiss('bandpass',500,900,.12,.08); },
  gong(){ [1,1.48,2.1,2.76,3.9].forEach((k,i)=>tone(98*k,97*k,2.4/(1+i*.5),.2/(1+i*.7),'sine',0,.01)); hiss('lowpass',1400,200,.3,.1); },
  win(){ [523,587,659,784,880,1047].forEach((f,i)=>{tone(f,f,.7,.22,'triangle',i*.11);tone(f*2,f*2,.4,.07,'sine',i*.11);}); },
  lose(){ [330,294,247,196].forEach((f,i)=>tone(f,f*.97,.9,.22,'triangle',i*.22)); },
  thunder(){ hiss('lowpass',260,60,2.6,.8,.5); hiss('lowpass',120,40,3.5,.7,.5,.4); }
};
export function play(n){ counts[n]=(counts[n]||0)+1; if(ac&&ac.state==='running') fx[n](); }
