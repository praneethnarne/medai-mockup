import{B as W,b as S,h as I,W as R,a as q,P as E,c as L}from"./three.module-CgXmVnbm.js";const _=o=>new Promise((m,d)=>{const i=new Image;i.onload=()=>m(i),i.onerror=()=>d(new Error("image")),i.src=o});async function H(o,{photo:m,onLost:d}){const i=await _(m),t=window.innerWidth<640?150:230,u=document.createElement("canvas");u.width=t,u.height=t;const w=u.getContext("2d",{willReadFrequently:!0}),s=Math.min(i.naturalWidth,i.naturalHeight);w.drawImage(i,(i.naturalWidth-s)/2,(i.naturalHeight-s)/2,s,s,0,0,t,t);const f=w.getImageData(0,0,t,t).data,p=t*t,x=new Float32Array(p*3),M=new Float32Array(p*3);for(let e=0;e<p;e+=1)x.set([e%t/(t-1)*2-1,1-Math.floor(e/t)/(t-1)*2,Math.random()],e*3),M.set([f[e*4]/255,f[e*4+1]/255,f[e*4+2]/255],e*3);const c=new W;c.setAttribute("position",new S(x,3)),c.setAttribute("tint",new S(M,3));const l=new I({transparent:!0,uniforms:{time:{value:0},px:{value:1}},vertexShader:`
      attribute vec3 tint;
      uniform float time, px;
      varying vec3 vColour;
      void main() {
        float dice = position.z;
        float gather = 1.0 - pow(1.0 - clamp(time / 0.9 - dice * 0.35, 0.0, 1.0), 3.0);
        float line = 1.15 - 2.3 * abs(fract(time * 0.32) * 2.0 - 1.0);
        float d = position.y - line;
        float lift = exp(-d * d * 55.0);
        vec3 p = vec3(position.xy, lift * (0.10 + 0.16 * dice));
        p = mix(p + vec3(sin(dice * 91.0) * 1.6, cos(dice * 57.0) * 1.6, 1.0 + dice * 2.2), p, gather);
        vec4 seen = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * seen;
        gl_PointSize = max(1.0, (${(2.3/t).toFixed(5)} + lift * 0.004) * px / max(0.2, -seen.z));
        vColour = mix(tint, vec3(0.37, 0.92, 0.83), lift * 0.75);
      }`,fragmentShader:`
      varying vec3 vColour;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5) discard;
        gl_FragColor = vec4(vColour, 1.0 - smoothstep(0.36, 0.5, r));
      }`}),a=new R({canvas:o,antialias:!1,alpha:!0}),b=new q,r=new E(32,1,.1,30),h=new L(c,l);h.frustumCulled=!1,b.add(h);let g=0,y=0,v=0;function C(e){g=requestAnimationFrame(C),v+=Math.min(.05,(e-(y||e))/1e3),y=e,l.uniforms.time.value=v,h.rotation.set(-.62,0,-.35+Math.sin(v*.5)*.16),a.render(b,r)}const P=()=>{const e=o.clientWidth,n=o.clientHeight;if(!e||!n)return;const F=Math.min(1.5,window.devicePixelRatio||1);a.setPixelRatio(F),a.setSize(e,n,!1),r.aspect=e/n,r.position.z=5.4*Math.max(1,.86/r.aspect),r.setViewOffset(e,n,0,n*.11,e,n),l.uniforms.px.value=n*F/(2*Math.tan(16*Math.PI/180))},z=new ResizeObserver(P);z.observe(o);const A=e=>{e.preventDefault(),d?.()};return o.addEventListener("webglcontextlost",A),P(),g=requestAnimationFrame(C),{dispose(){cancelAnimationFrame(g),z.disconnect(),o.removeEventListener("webglcontextlost",A),c.dispose(),l.dispose(),a.dispose(),a.forceContextLoss()}}}export{H as createScan};
