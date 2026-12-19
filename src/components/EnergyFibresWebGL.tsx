import { useEffect, useRef } from 'react';
import { clamp01, createMonoTrack, scrollToTau } from '../lib/fibresMath';

export interface FibresFrameState {
  s: number;
  tau: number;
  introSec: number;
  isPortrait: boolean;
}

const GLSL_HDR = `#version 300 es
precision highp float;
const float PI=3.14159265;
const float FY=0.52359878;
const float CZ=6.0;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
vec4 s4(float i,float s){return vec4(h11(i*17.13+s*3.17),h11(i*31.71+s*7.41),h11(i*53.37+s*11.93),h11(i*79.19+s*19.31));}
vec2 s2w(float sx,float sy,float hw,float hh){return vec2((sx-.5)*2.*hw,(.5-sy)*2.*hh);}
vec4 prj(vec3 p,float a,float yw,float dl,out float wO){
float cy=cos(yw),sy=sin(yw);vec3 r=p-vec3(0.,0.,CZ-dl);
vec3 q=vec3(cy*r.x+sy*r.z,r.y,-sy*r.x+cy*r.z);
float z=max(.18,-q.z);float f=1./tan(FY*.5);wO=z;
return vec4(q.x*f/a,q.y*f,(z-.18)/30.*z,z);}`;

const GLSL_RIBBON_FS = `#version 300 es
precision highp float;
in float vS,vA,vC;
out vec4 fc;
void main(){
float x2=vS*vS,b=exp(-x2*2.4),c=exp(-x2*14.),i=(b*.52+c*.92)*vA;
vec3 h=vec3(.939,.814,.591),g=vec3(.821,.549,.154),d=vec3(.419,.186,.045);
vec3 col=mix(mix(h,g,smoothstep(0.,.55,vC)),d,smoothstep(.5,1.,vC));
col=mix(col,h,c*.65);fc=vec4(col*i,i);}`;

const STRAND_VS = `${GLSL_HDR}
layout(location=0) in vec2 aP;
uniform float uT,uA,uD,uHW,uHH,uY,uDl,uN,uOX,uOY,uL,uSp,uDr,uWa,uCu,uRv,uAl,uW,uFo,uDo,uWX,uWS,uWD,uDn,uM,uPo;
out float vS,vA,vC;
vec3 ev(float u,float id,vec4 p1,vec4 p2){
float rA=p1.x*2.-1.,ly=floor(p1.y*7.)/6.*2.-1.;
float an=mix(rA,ly+(p2.x-.5)*.12,uM<.5?.55:.35);
float tT=PI+an*(uSp*.52*(uM<.5?mix(1.,.85,uPo):1.));
float L=uL*mix(.76,1.08,p1.z)*(uM<.5?mix(1.,1.45,uPo):1.)*uHW;
float s=u*max(.001,uRv)*L,ds=s/20.;
vec2 pos=s2w(uOX,uOY,uHW,uHH);float z=step(.965,p2.w)*1.8;
float az=(p2.y-.5)*(uM<.5?1.4:1.05),s0=L*(uM<.5?mix(.24,.42,p2.x):.18);
float fq=mix(1.6,3.6,p2.z),spd=mix(.75,1.45,p1.w),ph=p2.w*6.2832;
float cu=uCu*(1.-p2.z)*(p1.w*2.-1.)*.55;
for(int i=0;i<20;i++){
float cs=(float(i)+.5)*ds,fr=cs/max(.001,L),q=cs/max(.05,s0);
float bd=mix(1.-exp(-q),1.-exp(-q*q),p2.x);
float sg=uM>.5?smoothstep(.08,.34,fr):1.;
float th=mix(PI,tT,bd*sg)+sin(fr*fq*3.+ph-uT*spd*1.4)*uWa*smoothstep(0.,.35,fr)*sg+cu*fr*fr;
float dp=uDr*fr*fr*sg;th=max(-1.62,th-dp*(th>0.?.85:.55));
pos+=vec2(cos(th),sin(th))*ds;z+=sin(az)*ds*.42*sg;}
return vec3(pos,z);}
void main(){
float id=float(gl_InstanceID);vec4 p1=s4(id,1.),p2=s4(id,2.);
if(id/max(1.,uN)>uDn){gl_Position=vec4(2.,2.,2.,1.);vA=0.;return;}
float u=aP.x,e=.014,wC,wP,wN;
vec4 cC=prj(ev(u,id,p1,p2),uA,uY,uDl,wC);
vec4 cP=prj(ev(max(0.,u-e),id,p1,p2),uA,uY,uDl,wP);
vec4 cN=prj(ev(min(1.,u+e),id,p1,p2),uA,uY,uDl,wN);
vec2 nC=cC.xy/max(.001,cC.w),tg=cN.xy/max(.001,cN.w)-cP.xy/max(.001,cP.w);
tg.x*=uA;vec2 nm=vec2(-tg.y,tg.x)/max(1e-5,length(tg));nm.x/=uA;
float bW=uW*uD*(6./wC)*(.55+.9*p1.z),tW=bW+abs(wC-uFo)*uDo*uD*18.;
gl_Position=vec4(cC.xy+nm*aP.y*(tW/900.)*cC.w*2.,cC.z,cC.w);
float sx=nC.x*.5+.5,jt=(p2.w-.5)*.035;
float wv=mix(uWD,1.,smoothstep(uWX+jt-uWS,uWX+jt+uWS,sx));
vS=aP.y;vC=clamp(u*.85+p2.y*.25,0.,1.);
vA=uAl*(bW/max(bW,tW))*smoothstep(0.,.06,1.-u)*smoothstep(0.,.04,u)*wv*mix(.65,1.,p1.x)*smoothstep(0.,.08,uRv);}`;

const POINT_VS = `${GLSL_HDR}
uniform float uT,uA,uD,uHW,uHH,uY,uDl,uK,uWX,uAl,uOY,uSS,uPo;
out float vA,vK;
void main(){
float id=float(gl_VertexID);vec4 p1=s4(id,uK>.5?9.:5.),p2=s4(id,uK>.5?12.:7.);float w;
if(uK>.5){
float sx=fract(p1.x-uT*(.006+p1.y*.01)+uSS*.018);
float sy=p1.z+sin(uT*(.28+p1.w*.22)+p2.x*6.28)*.045-uSS*.025;
gl_Position=prj(vec3(s2w(sx,sy,uHW,uHH),(p2.y-.5)*2.2),uA,uY*.35,uDl*.25,w);
gl_PointSize=clamp((10.+p2.z*p2.z*150.)*uD*mix(1.,.72,uPo)*(6./w),6.,170.*uD);
vA=uAl*(.14+.34*p2.w);vK=.15;return;}
bool bg=p2.z>.93;
float sx=uWX+(p2.w-.5)*.036+sin(uT*(.5+p1.y*.4)+p1.z*6.28)*.008+(p1.x>.62?(p2.x-.2)*.18:0.);
float sy=mix(.08,.92,p1.y)+(uOY-.55)*.5;
gl_Position=prj(vec3(s2w(sx,sy,uHW,uHH),(p2.y-.5)*1.4),uA,uY,uDl,w);
float bs=(3.+p2.x*p2.x*10.)*(6./w);
gl_PointSize=(bg?min(110.,bs*7.):min(13.,bs))*uD*mix(1.,.8,uPo);
vA=uAl*(bg?.16:mix(.7,1.9,p2.y)*.58)*(.72+.28*sin(uT*(1.8+p1.z*2.5)+p2.w*6.28));vK=bg?.2:.85;}`;

const POINT_FS = `#version 300 es
precision highp float;
in float vA,vK;out vec4 fc;
void main(){vec2 d=gl_PointCoord-.5;float r2=dot(d,d)*4.;if(r2>1.)discard;
float g=exp(-r2*mix(2.2,4.6,vK)),a=g*vA;
fc=vec4(mix(vec3(.821,.549,.154),vec3(.939,.814,.591),vK*g)*a,a);}`;

const TUBE_VS = `${GLSL_HDR}
layout(location=0) in vec2 aP;
uniform float uT,uA,uD,uHW,uHH,uAl,uW,uFo,uDo,uAX,uRv,uRl,uHg,uTb,uRR,uTw,uTS,uTZ,uTX,uSX,uPo;
out float vS,vA,vC;
vec3 cp(int i){
vec3 p[16];
p[0]=vec3(-2.8,-1.65,-.8);p[1]=vec3(-2.1,-1.15,-.4);p[2]=vec3(-1.35,-.45,.1);p[3]=vec3(-.75,.45,.45);
p[4]=vec3(-.15,1.05,.55);p[5]=vec3(.55,1.12,.35);p[6]=vec3(1.05,.65,-.05);p[7]=vec3(.92,-.15,-.45);
p[8]=vec3(.28,-.68,-.55);p[9]=vec3(-.42,-.55,-.25);p[10]=vec3(-.72,.05,.25);p[11]=vec3(-.35,.58,.62);
p[12]=vec3(.45,.52,.72);p[13]=vec3(1.25,-.05,.45);p[14]=vec3(2.05,-.68,.15);p[15]=vec3(2.95,-.95,-.25);
return p[clamp(i,0,15)];}
vec3 cr(float u){float f=clamp(u,0.,.9999)*15.;int i=int(floor(f));float t=fract(f),t2=t*t,t3=t2*t;
return .5*(2.*cp(i)+(-cp(i-1)+cp(i+1))*t+(2.*cp(i-1)-5.*cp(i)+4.*cp(i+1)-cp(i+2))*t2+(-cp(i-1)+3.*cp(i)-3.*cp(i+1)+cp(i+2))*t3);}
vec3 ev(float u,float id,vec4 p1,vec4 p2,out float rm){
float ph=mix(mod(id,72.)/72.*6.2832,p1.x*6.2832,.22),sc=mix(1.,.72,uPo);
float hR=mix(.04,mix(.4,.09,u),smoothstep(0.,.45,u))+p2.y*.06;
vec3 hn=vec3(s2w(uAX,.5,uHW,uHH).x-u*uRv*uHW*2.15*mix(1.,.76,uPo),cos(ph+uT*.12)*hR*sc,sin(ph+uT*.12)*hR);
vec3 hg=mix(vec3(cos(ph)*uRR,-1.45,sin(ph)*uRR)*sc,vec3(cos(ph+uTw)*uRR,1.45,sin(ph+uTw)*uRR)*sc,u);
hg.y=mix(-1.45,1.45,u)*sc+sin(u*6.2832+p1.w*6.28-uT*.8)*.025;
float c=cos(uRl),s=sin(uRl);vec3 md=mix(hn,hg,uHg);md=vec3(c*md.x-s*md.y,s*md.x+c*md.y,md.z);
vec3 sp=cr(u),tg=normalize(cr(min(1.,u+.015))-sp);
vec3 b1=normalize(cross(tg,abs(tg.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.))),b2=normalize(cross(tg,b1));
vec3 tb=sp+(b1*cos(ph+u*8.)+b2*sin(ph+u*8.))*mix(.045,.085,p1.y);
rm=mix(1.,mix(.12,1.5,pow(abs(cos(ph+u*6.)),2.)),uTb);
float cx=cos(uTX),sx=sin(uTX);tb=vec3(tb.x,cx*tb.y-sx*tb.z,sx*tb.y+cx*tb.z)*uTS*sc+vec3(-uSX,0.,uTZ);
return mix(md,tb,uTb);}
void main(){
float id=float(gl_InstanceID);vec4 p1=s4(id,21.),p2=s4(id,23.);float u=aP.x,e=.012,rC,rD,wC,wP,wN;
vec4 cC=prj(ev(u,id,p1,p2,rC),uA,0.,0.,wC);
vec4 cP=prj(ev(max(0.,u-e),id,p1,p2,rD),uA,0.,0.,wP);
vec4 cN=prj(ev(min(1.,u+e),id,p1,p2,rD),uA,0.,0.,wN);
vec2 tg=cN.xy/max(.001,cN.w)-cP.xy/max(.001,cP.w);tg.x*=uA;
vec2 nm=vec2(-tg.y,tg.x)/max(1e-5,length(tg));nm.x/=uA;
float bW=uW*uD*(6./wC)*(.6+.75*p2.z),tW=bW+abs(wC-uFo)*uDo*uD*18.;
gl_Position=vec4(cC.xy+nm*aP.y*(tW/900.)*cC.w*2.,cC.z,cC.w);
vS=aP.y;vC=clamp(abs(u-.5)*1.6,0.,1.);
vA=uAl*(bW/max(bW,tW))*smoothstep(0.,.05,u)*smoothstep(0.,.06,1.-u)*rC;}`;

const IRIS_VS = `${GLSL_HDR}
layout(location=0) in vec2 aP;
uniform float uT,uA,uD,uHH,uIn,uOu,uTl,uCY,uAl,uPo;
out float vS,vA,vC;
void main(){
float id=float(gl_InstanceID);vec4 p=s4(id,41.);
float an=id/720.*6.2832+sin(uT*.3+p.x*6.28)*.02;
float r=mix(uIn,uOu*mix(.86,1.1,p.y),aP.x)*mix(1.,.75,uPo)*uHH*1.45;
vec3 lc=vec3(cos(an)*r,sin(an)*r,-aP.x*.25);float ct=cos(uTl),st=sin(uTl);
vec3 wd=vec3(lc.x,ct*lc.y-st*lc.z+(.5-uCY)*uHH*2.,st*lc.y+ct*lc.z);
float wC;vec4 cl=prj(wd,uA,0.,0.,wC);
vec2 of=vec2(-sin(an)*ct,cos(an))*aP.y*((1.1+p.z*1.35)*uD*(6./wC)/900.)*cl.w*2.;of.x/=uA;
gl_Position=vec4(cl.xy+of,cl.z,cl.w);vS=aP.y;vC=aP.x;
vA=uAl*mix(1.1,.65,aP.x)*smoothstep(0.,.1,aP.x)*smoothstep(0.,.14,1.-aP.x);}`;

const QUAD_VS = `#version 300 es
precision highp float;out vec2 vU;
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vU=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;

const BLUR_FS = `#version 300 es
precision highp float;in vec2 vU;uniform sampler2D uX;uniform vec2 uD;out vec4 fc;
void main(){vec3 s=texture(uX,vU).rgb*.227027;
s+=(texture(uX,vU+uD*1.384615).rgb+texture(uX,vU-uD*1.384615).rgb)*.316216;
s+=(texture(uX,vU+uD*3.230769).rgb+texture(uX,vU-uD*3.230769).rgb)*.07027;fc=vec4(s,1.);}`;

const COMP_FS = `#version 300 es
precision highp float;in vec2 vU;uniform sampler2D uS,uQ,uE;out vec4 fc;
void main(){
vec3 c=texture(uS,vU).rgb+texture(uQ,vU).rgb*.26+texture(uE,vU).rgb*.34;
vec3 m=pow(max(vec3(0.),1.-exp(-c*.95)),vec3(1./2.2)),bg=vec3(.0549,.0353,.0157);
fc=vec4(clamp(bg+m*(1.-bg*.5),0.,1.),1.);}`;

interface Prog {
  p: WebGLProgram;
  u: (name: string) => WebGLUniformLocation | null;
}

function makeProg(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): Prog | null {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  if (!vs || !fs) return null;
  gl.shaderSource(vs, vsSrc);
  gl.compileShader(vs);
  gl.shaderSource(fs, fsSrc);
  gl.compileShader(fs);
  const p = gl.createProgram();
  if (!p || !gl.getShaderParameter(vs, gl.COMPILE_STATUS) || !gl.getShaderParameter(fs, gl.COMPILE_STATUS)) return null;
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  const cache: Record<string, WebGLUniformLocation | null> = {};
  return { p, u: (n) => (n in cache ? cache[n]! : (cache[n] = gl.getUniformLocation(p, n))) };
}

interface RT { fbo: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }

function makeRT(gl: WebGL2RenderingContext, w: number, h: number, hf: boolean): RT | null {
  const tex = gl.createTexture();
  const fbo = gl.createFramebuffer();
  if (!tex || !fbo) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, hf ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, hf ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { fbo, tex, w, h };
}

const m = createMonoTrack;
const TK = {
  iL: m([[0.2, 0], [0.4, 0.26], [0.6, 0.43], [1.0, 0.72], [1.5, 0.9], [2.1, 1]]),
  iD: m([[0.3, 0.3], [2.0, 1.0]]),
  bI: m([[0.9, 0], [1.8, 1]]),
  bO: m([[3.3, 1], [4.6, 0]]),
  dl: m([[3.2, 0], [3.6, 0.5], [4.0, 2.4], [4.4, 3.2], [5.4, 3.5], [8.8, 2.2], [10.6, 0]]),
  yw: m([[3.2, 0], [4.6, 0.18], [8.5, 0.04], [10.0, 0]]),
  hY: m([[3.2, 0.55], [4.6, 0.3], [7.8, 0.35], [10.8, 0.48]]),
  hW: m([[3.2, 0.012], [4.4, 0.23], [7.0, 0.18], [9.0, 0.08]]),
  hC: m([[3.2, 0], [4.6, 0.35], [8.5, 0.15]]),
  wX: m([[3.2, 0.47], [3.6, 0.48], [4.6, 0.53], [7.0, 0.55]]),
  wB: m([[3.0, 0], [3.4, 1], [7.2, 1], [8.2, 0]]),
  hA: m([[3.2, 1], [7.0, 1], [8.4, 0.75], [9.4, 0.65], [11.6, 0]]),
  hX: m([[9.2, 1.0], [11.6, 1.38]]),
  hD: m([[7.0, 1.0], [8.4, 0.3]]),
  hS: m([[7.0, 2.05], [8.4, 0.85]]),
  brR: m([[4.15, 0], [4.6, 0.14], [4.7, 0.22], [4.85, 0.38], [5.0, 0.52], [5.2, 0.68], [5.5, 0.86], [5.9, 1]]),
  brA: m([[4.1, 0], [4.4, 1], [10.6, 1], [12.0, 0]]),
  brD: m([[4.6, 2.2], [7.0, 2.0], [7.6, 0.9], [8.2, 0.2], [9.2, 0.1]]),
  brS: m([[4.6, 1.0], [7.0, 1.1], [8.4, 1.8], [9.8, 2.2]]),
  brX: m([[4.6, 0.62], [7.0, 0.62], [9.8, 1.08]]),
  brY: m([[4.6, 0.5], [7.0, 0.5], [9.8, 0.18]]),
  brW: m([[4.6, 2.8], [7.0, 2.8], [8.2, 1.9]]),
  w2X: m([[8.5, 0.38], [9.1, 0.49], [9.25, 0.52], [9.8, 0.58], [10.5, 0.62], [11.5, 0.7]]),
  w2B: m([[8.55, 0], [9.0, 1], [10.4, 1], [11.2, 0]]),
  bmR: m([[9.0, 0], [9.3, 0.2], [9.6, 0.45], [10.0, 0.8], [10.4, 1]]),
  bmA: m([[8.9, 0], [9.2, 0.95], [18.1, 0.95], [18.6, 0]]),
  bmX: m([[9.0, 0.52], [9.8, 0.58], [10.5, 0.62], [11.4, 0.66], [12.4, 0.5]]),
  rl: m([[9.0, 0], [12.0, -0.35], [12.4, -0.52], [12.8, -0.7], [13.1, -1.15], [13.4, -1.8], [13.7, -2.62], [14.0, -3.1], [14.5, -Math.PI]]),
  hg: m([[12.8, 0], [14.1, 1]]),
  rR: m([[12.8, 0.62], [13.6, 1.0], [14.6, 1.35], [15.7, 1.35], [16.4, 0.03]]),
  tw: m([[12.8, 0.6], [14.6, 2.75]]),
  tb: m([[15.75, 0], [16.55, 1]]),
  tS: m([[16.0, 0.7], [16.5, 0.82], [16.9, 0.98], [17.3, 1.08], [17.7, 1.22], [18.1, 1.5], [18.4, 1.9]]),
  tZ: m([[16.0, 0], [16.5, 0.6], [16.9, 0.9], [17.3, 1.4], [17.9, 3.0], [18.4, 4.4]]),
  tX: m([[16.0, 0], [18.4, 0.9]]),
  tSX: m([[16.0, 0], [18.4, 0.7]]),
  tD: m([[12.0, 0.14], [13.35, 0.55], [14.3, 0.12]]),
  irA: m([[18.5, 0], [18.85, 0.95], [22.6, 0.68]]),
  irI: m([[18.6, 0.03], [18.8, 0.04], [19.2, 0.09], [19.6, 0.16], [20.2, 0.32]]),
  irO: m([[18.6, 0.05], [18.8, 0.09], [19.2, 0.19], [19.6, 0.45], [20.2, 0.95]]),
  irT: m([[18.6, 0.8], [20.2, 0.5]]),
  irY: m([[18.6, 0.5], [20.2, 0.4]]),
};

export function EnergyFibresWebGL({ onFrame }: { onFrame: (state: FibresFrameState) => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    const rm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let raf = 0;
    let last = performance.now();
    const t0 = last;
    let sSm = 0;

    if (!gl) {
      const fb = (now: number) => {
        const dt = now - last; last = now;
        const K = Math.max(120, 0.22 * window.innerHeight);
        const tg = clamp01(window.scrollY / (18 * K)) * 18;
        sSm = rm ? tg : tg + (sSm - tg) * Math.exp(-dt / 150);
        onFrameRef.current({ s: sSm, tau: scrollToTau(sSm), introSec: rm ? 10 : (now - t0) * 0.001, isPortrait: window.innerWidth <= 820 || window.innerWidth < window.innerHeight });
        raf = requestAnimationFrame(fb);
      };
      raf = requestAnimationFrame(fb);
      return () => cancelAnimationFrame(raf);
    }

    const hf = Boolean(gl.getExtension('EXT_color_buffer_float'));
    const pS = makeProg(gl, STRAND_VS, GLSL_RIBBON_FS);
    const pP = makeProg(gl, POINT_VS, POINT_FS);
    const pT = makeProg(gl, TUBE_VS, GLSL_RIBBON_FS);
    const pI = makeProg(gl, IRIS_VS, GLSL_RIBBON_FS);
    const pB = makeProg(gl, QUAD_VS, BLUR_FS);
    const pC = makeProg(gl, QUAD_VS, COMP_FS);
    if (!pS || !pP || !pT || !pI || !pB || !pC) return;

    const SEG = 96;
    const vs = new Float32Array((SEG + 1) * 4);
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG;
      vs[i * 4] = u; vs[i * 4 + 1] = -1; vs[i * 4 + 2] = u; vs[i * 4 + 3] = 1;
    }
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, vs, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    const eVao = gl.createVertexArray();

    let rS: RT | null = null, rQ1: RT | null = null, rQ2: RT | null = null, rE1: RT | null = null, rE2: RT | null = null;
    let vw = 1, vh = 1, dpr = 1;
    const delRT = (r: RT | null) => { if (r) { gl.deleteFramebuffer(r.fbo); gl.deleteTexture(r.tex); } };
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.6);
      vw = Math.max(1, Math.floor(window.innerWidth * dpr));
      vh = Math.max(1, Math.floor(window.innerHeight * dpr));
      cv.width = vw; cv.height = vh;
      delRT(rS); delRT(rQ1); delRT(rQ2); delRT(rE1); delRT(rE2);
      rS = makeRT(gl, vw, vh, hf);
      rQ1 = makeRT(gl, Math.max(1, vw >> 2), Math.max(1, vh >> 2), hf);
      rQ2 = makeRT(gl, Math.max(1, vw >> 2), Math.max(1, vh >> 2), hf);
      rE1 = makeRT(gl, Math.max(1, vw >> 3), Math.max(1, vh >> 3), hf);
      rE2 = makeRT(gl, Math.max(1, vw >> 3), Math.max(1, vh >> 3), hf);
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const blur = (src: RT, d1: RT, d2: RT) => {
      gl.useProgram(pB.p); gl.bindVertexArray(eVao); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(pB.u('uX'), 0);
      for (let i = 0; i < 2; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, d1.fbo); gl.viewport(0, 0, d1.w, d1.h);
        gl.bindTexture(gl.TEXTURE_2D, i === 0 ? src.tex : d2.tex); gl.uniform2f(pB.u('uD'), 1 / d1.w, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, d2.fbo); gl.viewport(0, 0, d2.w, d2.h);
        gl.bindTexture(gl.TEXTURE_2D, d1.tex); gl.uniform2f(pB.u('uD'), 0, 1 / d2.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    };

    const draw = (now: number) => {
      const dt = Math.min(64, Math.max(1, now - last)); last = now;
      const tm = rm ? 2.4 : (now - t0) * 0.001;
      const isP = window.innerWidth <= 820 || window.innerWidth < window.innerHeight;
      const K = Math.max(120, 0.22 * window.innerHeight);
      const tg = clamp01(window.scrollY / (18 * K)) * 18;
      sSm = rm ? tg : tg + (sSm - tg) * Math.exp(-dt / 150);
      const tau = scrollToTau(sSm);
      onFrameRef.current({ s: sSm, tau, introSec: rm ? 10 : tm, isPortrait: isP });

      if (rS && rQ1 && rQ2 && rE1 && rE2) {
        const asp = vw / vh, hh = 6 * Math.tan((30 * Math.PI) / 360), hw = hh * asp;
        const dl = TK.dl.sample(tau), yw = TK.yw.sample(tau), pF = isP ? 1 : 0;

        gl.bindFramebuffer(gl.FRAMEBUFFER, rS.fbo); gl.viewport(0, 0, rS.w, rS.h);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);

        const hA = TK.hA.sample(tau), bA = TK.brA.sample(tau);
        const setU = (pr: Prog, obj: Record<string, number>) => {
          for (const k in obj) gl.uniform1f(pr.u(k), obj[k]!);
        };
        if (hA > 0.005 || bA > 0.005) {
          gl.useProgram(pS.p); gl.bindVertexArray(vao);
          setU(pS, { uT: tm, uA: asp, uD: dpr, uHW: hw, uHH: hh, uY: yw, uDl: dl, uPo: pF });
          if (hA > 0.005) {
            setU(pS, {
              uN: 300, uOX: TK.hX.sample(tau), uOY: isP ? 0.36 : TK.hY.sample(tau), uL: 2.1,
              uSp: TK.hS.sample(tau), uDr: 0.25, uWa: TK.hW.sample(tau), uCu: TK.hC.sample(tau),
              uRv: TK.iL.sample(rm ? 10 : tm), uAl: hA * 0.44, uW: 1.85, uFo: 6 - dl * 0.9, uDo: 0.14,
              uWX: TK.wX.sample(tau), uWS: 0.055, uWD: 0.3, uDn: TK.iD.sample(rm ? 10 : tm) * TK.hD.sample(tau), uM: 0,
            });
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEG + 1) * 2, 300);
          }
          if (bA > 0.005) {
            setU(pS, {
              uN: 460, uOX: TK.brX.sample(tau), uOY: isP ? 0.36 : TK.brY.sample(tau), uL: 1.3,
              uSp: TK.brS.sample(tau), uDr: TK.brD.sample(tau), uWa: 0.14, uCu: 0.12,
              uRv: TK.brR.sample(tau), uAl: bA * 0.36, uW: TK.brW.sample(tau), uFo: 6 + (1 - clamp01(tau - 7)) * 2.8,
              uDo: 0.18, uWX: TK.w2X.sample(tau), uWS: 0.045, uWD: tau > 8.5 ? 0.25 : 1, uDn: 1, uM: 1,
            });
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEG + 1) * 2, 460);
          }
        }

        const tA = TK.bmA.sample(tau);
        if (tA > 0.005) {
          const hg = TK.hg.sample(tau);
          gl.useProgram(pT.p); gl.bindVertexArray(vao);
          setU(pT, {
            uT: tm, uA: asp, uD: dpr, uHW: hw, uHH: hh, uAl: tA * 0.42, uW: 2.1 + hg * 0.9, uFo: 6,
            uDo: TK.tD.sample(tau), uAX: TK.bmX.sample(tau), uRv: TK.bmR.sample(tau), uRl: TK.rl.sample(tau),
            uHg: hg, uTb: TK.tb.sample(tau), uRR: TK.rR.sample(tau), uTw: TK.tw.sample(tau),
            uTS: TK.tS.sample(tau), uTZ: TK.tZ.sample(tau), uTX: TK.tX.sample(tau), uSX: TK.tSX.sample(tau), uPo: pF,
          });
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEG + 1) * 2, 250);
        }

        const iA = TK.irA.sample(tau);
        if (iA > 0.005) {
          gl.useProgram(pI.p); gl.bindVertexArray(vao);
          setU(pI, {
            uT: tm, uA: asp, uD: dpr, uHH: hh, uIn: TK.irI.sample(tau), uOu: TK.irO.sample(tau),
            uTl: TK.irT.sample(tau), uCY: isP ? 0.34 : TK.irY.sample(tau), uAl: iA * 0.42, uPo: pF,
          });
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEG + 1) * 2, 720);
        }

        gl.useProgram(pP.p); gl.bindVertexArray(eVao);
        setU(pP, { uT: tm, uA: asp, uD: dpr, uHW: hw, uHH: hh, uY: yw, uDl: dl, uOY: isP ? 0.36 : TK.hY.sample(tau), uSS: sSm, uPo: pF });
        const w1 = TK.wB.sample(tau), w2 = TK.w2B.sample(tau), bk = TK.bI.sample(rm ? 10 : tm) * TK.bO.sample(tau);
        if (w1 > 0.01) { setU(pP, { uK: 0, uWX: TK.wX.sample(tau), uAl: w1 * 0.72 }); gl.drawArrays(gl.POINTS, 0, 300); }
        if (w2 > 0.01) { setU(pP, { uK: 0, uWX: TK.w2X.sample(tau), uAl: w2 * 0.85 }); gl.drawArrays(gl.POINTS, 0, 260); }
        if (bk > 0.01) { setU(pP, { uK: 1, uAl: bk * 0.42 }); gl.drawArrays(gl.POINTS, 0, 30); }

        gl.disable(gl.BLEND); blur(rS, rQ1, rQ2); blur(rQ2, rE1, rE2);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, vw, vh);
        gl.useProgram(pC.p); gl.bindVertexArray(eVao);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rS.tex); gl.uniform1i(pC.u('uS'), 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, rQ2.tex); gl.uniform1i(pC.u('uQ'), 1);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, rE2.tex); gl.uniform1i(pC.u('uE'), 2);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      window.removeEventListener('resize', resize); cancelAnimationFrame(raf);
      delRT(rS); delRT(rQ1); delRT(rQ2); delRT(rE1); delRT(rE2);
      gl.deleteBuffer(vbo); gl.deleteVertexArray(vao); gl.deleteVertexArray(eVao);
      [pS, pP, pT, pI, pB, pC].forEach((x) => gl.deleteProgram(x.p));
    };
  }, []);

  return <canvas ref={canvasRef} className="fixed inset-0 h-full w-full" style={{ background: '#0e0904' }} aria-hidden="true" />;
}
