/* Post-mixer audio-thread probe. Only spectral measurements leave the processor.
 * Its output is always silence, so it cannot change the audible DJ mix.
 * Render-frame delays never skip actual audio onsets. */
import {createShowSignal} from './show-motion.mjs?v=226-lights';
class VelarLightProbe extends AudioWorkletProcessor{
 constructor(){super();this.n=1024;this.hop=Math.max(256,Math.round(sampleRate*.02));this.ring=new Float32Array(this.n);this.re=new Float32Array(this.n);this.im=new Float32Array(this.n);this.window=new Float32Array(this.n);this.order=new Uint16Array(this.n);this.db=new Float32Array(this.n/2);this.index=0;this.samples=0;this.next=this.n;this.signal=createShowSignal();this.enabled=false;this.epoch=0;this.hitOffset=0;this.lastHits=0;this.port.onmessage=e=>{let v=!!e.data?.enabled;this.epoch=Number(e.data?.epoch)||0;if(v===this.enabled)return;this.enabled=v;this.ring.fill(0);this.index=0;this.next=this.samples+this.n;if(v){this.hitOffset=this.lastHits;this.signal=createShowSignal()}};this.sine=new Float32Array(this.n/2);this.cosine=new Float32Array(this.n/2);
  for(let i=0;i<this.n;i++){this.window[i]=.42-.5*Math.cos(2*Math.PI*i/(this.n-1))+.08*Math.cos(4*Math.PI*i/(this.n-1));let v=i,r=0;for(let j=0;j<10;j++){r=(r<<1)|(v&1);v>>=1}this.order[i]=r;if(i<this.n/2){this.cosine[i]=Math.cos(-2*Math.PI*i/this.n);this.sine[i]=Math.sin(-2*Math.PI*i/this.n)}}
 }
 analyse(){let {n,re,im,ring,window,order,cosine,sine,db}=this;for(let i=0;i<n;i++){let k=order[i];re[k]=ring[(this.index+i)%n]*window[i];im[k]=0}
  for(let len=2;len<=n;len*=2){let half=len/2,pace=n/len;for(let start=0;start<n;start+=len)for(let j=0;j<half;j++){let a=start+j,b=a+half,c=cosine[j*pace],s=sine[j*pace],vr=re[b]*c-im[b]*s,vi=re[b]*s+im[b]*c;re[b]=re[a]-vr;im[b]=im[a]-vi;re[a]+=vr;im[a]+=vi}}
  for(let i=0;i<db.length;i++)db[i]=20*Math.log10(Math.max(1e-8,Math.hypot(re[i],im[i])/(n/2)));
  let q=this.signal(this.samples/sampleRate,db,sampleRate,true,128,1,false);this.lastHits=this.hitOffset+q.hits;this.port.postMessage({low:q.low,mid:q.mid,high:q.high,energy:q.energy,pulse:q.pulse,active:q.active,hits:this.lastHits,flux:q.flux,threshold:q.threshold,audioClock:this.samples/sampleRate,epoch:this.epoch})
 }
 process(inputs,outputs){const output=outputs[0]||[];for(const channel of output)channel.fill(0);const input=inputs[0]||[],n=output[0]?.length||input[0]?.length||128;
  if(!this.enabled){this.samples+=n;return true}for(let i=0;i<n;i++){let value=0;for(let c=0;c<input.length;c++)value+=input[c][i]||0;this.ring[this.index]=value/Math.max(1,input.length);this.index=(this.index+1)%this.n;this.samples++;if(this.samples>=this.next){this.next+=this.hop;this.analyse()}}
  return true
 }
}
registerProcessor('velar-light-probe',VelarLightProbe);
