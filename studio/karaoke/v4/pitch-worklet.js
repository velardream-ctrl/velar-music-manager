/* Velar Dream: streaming spectral transposition. No music is synthesized:
   the processor only transforms the input signal. 2048 samples, 75% overlap. */
const N=2048,H=N/4,HALF=N/2,TAU=2*Math.PI;
class PitchShift extends AudioWorkletProcessor{
 static get parameterDescriptors(){return[{name:'semitones',defaultValue:0,minValue:-6,maxValue:6,automationRate:'k-rate'}]}
 constructor(){super();this.fftRev=new Uint16Array(N);this.cos=new Float64Array(HALF);this.sin=new Float64Array(HALF);this.win=new Float64Array(N);
 for(let i=0;i<N;i++){let x=i,r=0;for(let j=0;j<11;j++){r=(r<<1)|(x&1);x>>=1}this.fftRev[i]=r;this.win[i]=.5-.5*Math.cos(TAU*i/N)}
 for(let i=0;i<HALF;i++){this.cos[i]=Math.cos(TAU*i/N);this.sin[i]=Math.sin(TAU*i/N)}
 this.channels=[this.channel(),this.channel()];this.clock=0;this.pitch=0;this.port.onmessage=e=>{if(e.data==='reset'){this.channels=[this.channel(),this.channel()];this.clock=0}}}
 channel(){return{input:new Float32Array(N),out:new Float64Array(N*4),re:new Float64Array(N),im:new Float64Array(N),last:new Float64Array(HALF+1),phase:new Float64Array(HALF+1),mag:new Float64Array(HALF+1),freq:new Float64Array(HALF+1),seed:new Float64Array(HALF+1),strong:new Float64Array(HALF+1),seen:false,dryEnergy:0,wetEnergy:0,gain:1}}
 fft(re,im,inverse){for(let i=0;i<N;i++){let j=this.fftRev[i];if(j>i){let r=re[i],q=im[i];re[i]=re[j];im[i]=im[j];re[j]=r;im[j]=q}}for(let width=2;width<=N;width*=2){let half=width/2,stride=N/width;for(let i=0;i<N;i+=width){for(let j=0;j<half;j++){let k=j*stride,c=this.cos[k],s=this.sin[k]*(inverse?1:-1),u=i+j,v=u+half,r=re[v]*c-im[v]*s,q=re[v]*s+im[v]*c,ur=re[u],ui=im[u];re[u]=ur+r;im[u]=ui+q;re[v]=ur-r;im[v]=ui-q}}}if(inverse){for(let i=0;i<N;i++){re[i]/=N;im[i]/=N}}}
 block(ch,start,outputStart,ratio){let {input,out,re,im,last,phase,mag,freq,seed,strong}=ch;for(let i=0;i<N;i++){re[i]=input[(start+i)%N]*this.win[i];im[i]=0}this.fft(re,im,false);mag.fill(0);freq.fill(0);strong.fill(0);let unity=Math.abs(ratio-1)<.00001;
 // Phase-lock each spectral neighborhood to its strongest local peak.
 for(let k=0;k<=HALF;k++){let angle=Math.atan2(im[k],re[k]),m=Math.hypot(re[k],im[k]),wanted=TAU*k*H/N,delta=angle-last[k]-wanted;delta-=TAU*Math.round(delta/TAU);let omega=TAU*k/N+(ch.seen?delta/H:0);last[k]=angle;mag[k]=m;seed[k]=angle;
 if(unity||!ch.seen)phase[k]=angle;else phase[k]=(phase[k]+omega*ratio*H)%TAU;
 }
 if(!unity){let peaks=[];for(let k=1;k<HALF;k++)if(mag[k]>=mag[k-1]&&mag[k]>mag[k+1])peaks.push(k);if(!peaks.length)peaks.push(0);let q=0;
 for(let j=0;j<=HALF;j++){let u=j/ratio;if(u>HALF){re[j]=0;im[j]=0;continue}let k=Math.round(u),lo=Math.floor(u),hi=Math.min(HALF,lo+1),f=u-lo;while(q+1<peaks.length&&Math.abs(peaks[q+1]-u)<Math.abs(peaks[q]-u))q++;
 let peak=peaks[q],m=(mag[lo]*(1-f)+mag[hi]*f)/Math.sqrt(ratio);let angle=phase[peak]+seed[k]-seed[peak];re[j]=m*Math.cos(angle);im[j]=m*Math.sin(angle)}
 im[0]=0;im[HALF]=0;for(let k=1;k<HALF;k++){re[N-k]=re[k];im[N-k]=-im[k]}this.fft(re,im,true)}

 // WOLA normalization for periodic Hann at hop N/4.
 for(let i=0;i<N;i++){let n=(outputStart+i)%out.length;out[n]+=(unity?input[(start+i)%N]*this.win[i]:re[i])*this.win[i]*(2/3)}
 ch.seen=true;
 }
 process(inputs,outputs,params){let ins=inputs[0]||[],outs=outputs[0];if(!outs?.length)return true;let target=params.semitones[0]||0;for(let i=0;i<outs[0].length;i++){let t=this.clock;
 for(let k=0;k<outs.length;k++){let ch=this.channels[k]||this.channels[0],x=(ins[k]||ins[0]);let dry=ch.input[t%N];ch.input[t%N]=x?.[i]||0;let j=t%ch.out.length,wet=ch.out[j];ch.out[j]=0;
 let alpha=1/(sampleRate*.20);ch.dryEnergy+=(dry*dry-ch.dryEnergy)*alpha;ch.wetEnergy+=(wet*wet-ch.wetEnergy)*alpha;
 let shifted=Math.abs(this.pitch)>.00001,goal=shifted&&ch.dryEnergy>1e-6&&ch.wetEnergy>1e-7?Math.max(.7,Math.min(2.4,Math.sqrt(ch.dryEnergy/ch.wetEnergy))):1;ch.gain+=(goal-ch.gain)*alpha*2;
 let v=wet*ch.gain;if(shifted&&Math.abs(v)>.9)v=Math.sign(v)*(.9+.1*Math.tanh((Math.abs(v)-.9)/.1));outs[k][i]=v}
 if(t>=N-1&&(t-(N-1))%H===0){this.pitch+=Math.max(-1,Math.min(1,target-this.pitch));if(Math.abs(target-this.pitch)<.00001)this.pitch=target;let ratio=2**(this.pitch/12);for(let k=0;k<outs.length;k++)this.block(this.channels[k]||this.channels[0],t-N+1,t+1,ratio)}
 this.clock++}return true}
}
registerProcessor('velar-pitch',PitchShift);
