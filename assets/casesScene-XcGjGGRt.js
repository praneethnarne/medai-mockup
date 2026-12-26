import{T as ct,W as ft,S as ut,L as dt,a as ht,P as pt,G as mt,o as vt,B as gt,p as wt,q as Mt,j as yt,I as xt,r as B,k as nt,h as bt,g as $,M as At,V as tt}from"./three.module-CgXmVnbm.js";import{g as kt}from"./gapView-4RlBIszB.js";const zt={malignant:"#f97066",indeterminate:"#fdb022",benign:"#2dd4bf",you:"#ffffff"},Lt=new nt("#05070a"),T=.062,et=2,Ct=7,Rt=`
  attribute vec3 at;
  attribute float cell;
  attribute vec3 ring;
  attribute float look; // 0 faded, 1 normal, 1.4 under the pointer, 2 picked
  uniform vec2 grid;
  uniform float size;
  varying vec2 vUv;
  varying vec2 vCorner;
  varying vec3 vRing;
  varying float vLook;
  varying float vDepth;
  void main() {
    vec4 p = modelViewMatrix * vec4(at, 1.0);
    vDepth = -p.z;
    float k = look < 0.5 ? 0.34 : look > 1.5 ? 1.9 : look > 1.2 ? 1.4 : 1.0;
    p.xy += position.xy * size * k;
    if (look > 1.5) p.z += 0.12;
    gl_Position = projectionMatrix * p;
    vCorner = uv * 2.0 - 1.0;
    vec2 inside = (uv - 0.5) * 0.98 + 0.5;
    vUv = vec2((mod(cell, grid.x) + inside.x) / grid.x, 1.0 - (floor(cell / grid.x) + 1.0 - inside.y) / grid.y);
    vRing = ring;
    vLook = look;
  }`,Ft=`
  uniform sampler2D map;
  uniform vec2 crop;
  uniform vec3 ground;
  uniform float haze; // how far away photos start to fade
  varying vec2 vUv;
  varying vec2 vCorner;
  varying vec3 vRing;
  varying float vLook;
  varying float vDepth;
  void main() {
    float r = length(vCorner);
    float soft = fwidth(r);
    float edge = 1.0 - smoothstep(1.0 - soft, 1.0, r);
    if (edge < 0.02) discard;
    vec3 c = mix(texture2D(map, (vUv - 0.5) * crop + 0.5).rgb, vRing, smoothstep(0.84 - soft, 0.84, r));
    c = mix(c, ground, vLook < 0.5 ? 0.78 : vLook > 1.5 ? 0.0 : clamp((vDepth - haze) * 0.3, 0.0, 0.62));
    gl_FragColor = vec4(c, edge);
    #include <colorspace_fragment>
  }`;function ot(i,D,P,s,l,g){const d=new yt(2,2),n=new xt;n.index=d.index,n.setAttribute("position",d.attributes.position),n.setAttribute("uv",d.attributes.uv),n.setAttribute("at",new B(new Float32Array(s.flat()),3)),n.setAttribute("cell",new B(new Float32Array(l),1)),n.setAttribute("ring",new B(new Float32Array(g.flatMap(L=>new nt(zt[L]).toArray())),3)),n.setAttribute("look",new B(new Float32Array(s.length).fill(1),1)),n.instanceCount=s.length;const U=new bt({vertexShader:Rt,fragmentShader:Ft,alphaToCoverage:!0,uniforms:{map:{value:i},grid:{value:new $(...D)},size:{value:P},ground:{value:Lt},haze:{value:2.6},crop:{value:new $(1,1)}}}),z=new At(n,U);return z.frustumCulled=!1,z}async function Gt(i,{sheet:D,columns:P,cases:s,you:l,still:g,full:d=!1,gap:n,onLost:U}){const z=new ct,[L,G]=await Promise.all([z.loadAsync(D),l&&z.loadAsync(l.photo)]),C=new ft({canvas:i,antialias:!0,alpha:!0,powerPreference:"low-power"});for(const t of[L,G].filter(Boolean))t.colorSpace=ut,t.minFilter=dt,t.anisotropy=4;const _=new ht,c=new pt(36,1,.1,20),w=new mt;_.add(w);const V=ot(L,[P,Math.ceil(s.length/P)],T,s.map(t=>t.at),s.map((t,e)=>e),s.map(t=>t.group));w.add(V);const y=V.geometry.attributes.look,N=[V];let r=.5,M=.25,h=3.4;if(l){const{width:t,height:e}=G.image,o=Math.min(t,e),a=ot(G,[1,1],T*1.9,[l.at],[0],["you"]);a.material.uniforms.crop.value.set(o/t,o/e);const v=new vt(new gt().setAttribute("position",new wt(l.near.flatMap(u=>[...l.at,...s[u].at]),3)),new Mt({color:16777215,transparent:!0,opacity:.75}));w.add(v,a),N.push(a,v);const[S,W,k]=l.at;r=-Math.atan2(S,k),M=Math.atan2(W,Math.hypot(S,k))}let p=h,f=null,R=d&&!g?0:1,x=null,F=null;const q=kt(i,c,n,1,3.4);let b=g;const at=r;let Z=0,j=!0,A=0,I=0;function H(){w.rotation.set(M,r,0,"XYZ"),w.scale.setScalar(Math.max(.001,1-(1-R)**3)),c.position.set(0,0,h),C.render(_,c)}function rt(t){A=0;const e=Math.min(.05,(t-(I||t))/1e3);if(I=t,b||(Z+=e,l&&d?r=at+Math.sin(Z*.5)*.16:r+=e*.12),h+=(p-h)*(g?1:Math.min(1,e*7)),Math.abs(p-h)<.003&&(h=p),R<1&&(R=Math.min(1,R+e/1.3)),f){const a=g?1:Math.min(1,e*5);r+=(f[0]-r)*a,M+=(f[1]-M)*a,Math.abs(f[0]-r)+Math.abs(f[1]-M)<.002&&(f=null)}const o=q.step(g?1:Math.min(1,e*7));H(),!b||h!==p||f||R<1||o?m():I=0}function m(){!A&&j&&(A=requestAnimationFrame(rt))}const X=()=>{const t=i.clientWidth,e=i.clientHeight;!t||!e||(C.setPixelRatio(Math.min(2,window.devicePixelRatio||1)),C.setSize(t,e,!1),c.aspect=t/e,c.fov=t<e?2*Math.atan(Math.tan(18*Math.PI/180)*1.12*(e/t))*(180/Math.PI):36,d&&c.setViewOffset(t,e,-t*.17,0,t,e),c.updateProjectionMatrix(),d&&q.measure(),H(),m())},E=new ResizeObserver(X);E.observe(i),n&&E.observe(n);const Y=new IntersectionObserver(([t])=>{if(j=t.isIntersecting,j)return m();cancelAnimationFrame(A),A=0,I=0});Y.observe(i);const J=t=>{t.preventDefault(),U?.()};i.addEventListener("webglcontextlost",J),X();function K(t,e){const o=i.getBoundingClientRect();w.updateMatrixWorld();const a=new tt;let v=null,S=1/0;return s.forEach((W,k)=>{if(y.array[k]===0)return;const u=w.localToWorld(new tt(...W.at)),O=h-u.z;if(O<.1)return;a.copy(u).setX(u.x+T*(y.array[k]===2?1.9:1)).project(c),u.project(c);const it=o.left+(u.x+1)/2*o.width,st=o.top+(1-u.y)/2*o.height,lt=Math.max(12,(a.x-u.x)/2*o.width);Math.hypot(it-t,st-e)<=lt&&O<S&&([v,S]=[k,O])}),v}function Q(){F||(F=Array.from(y.array)),y.array.set(F),x!==null&&F[x]===1&&(y.array[x]=1.4),y.needsUpdate=!0,m()}return{turn(t,e){b=!0,f=null,r+=t,M=Math.min(1.4,Math.max(-1.4,M+e)),m()},zoom(t){b=!0,p=Math.min(Ct,Math.max(et,p*t)),m()},show(t){F=Array.from(t),Q()},pick(t,e){return b=!0,K(t,e)},hover(t,e){const o=t===void 0?null:K(t,e);return o!==x&&(x=o,Q()),x},focus(t){if(t===null)return p=3.4,m();b=!0;const[e,o,a]=s[t].at,v=-Math.atan2(e,a);f=[r+Math.atan2(Math.sin(v-r),Math.cos(v-r)),Math.atan2(o,Math.hypot(e,a))],p=Math.max(et,Math.hypot(e,o,a)+1.9),m()},dispose(){cancelAnimationFrame(A),E.disconnect(),Y.disconnect(),i.removeEventListener("webglcontextlost",J);for(const t of N)t.geometry.dispose(),t.material.dispose();L.dispose(),G?.dispose(),C.dispose(),C.forceContextLoss()}}}export{Gt as createCases,ot as photos};
