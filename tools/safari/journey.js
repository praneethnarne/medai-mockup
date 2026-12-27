window.w=ms=>new Promise(r=>setTimeout(r,ms));
window.ck=async(t,tag='button,a')=>{const e=[...document.querySelectorAll(tag)].find(b=>b.innerText.trim()===t); if(!e) throw new Error('missing: '+t); e.click(); await w(900)};
window.done=async()=>{for(let i=0;i<160&&!location.pathname.startsWith('/result');i++) await w(250); await w(1200)};
document.querySelector('a[href="/detect"]').click(); await w(1200);
await ck('Melanoma','button');
const s=[...document.querySelectorAll('select')].find(s=>[...s.options].some(x=>x.text==='Left upper arm'));
Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,[...s.options].find(x=>x.text==='Left upper arm').value);
s.dispatchEvent(new Event('change',{bubbles:true})); await w(1500);
return JSON.stringify([location.pathname, errs]);
// SHOT detect
const t=performance.now(); await ck('Check this photo'); await done();
const r=JSON.parse(sessionStorage.getItem('spotscope.session')).scans[0];
return JSON.stringify([location.pathname, Math.round(performance.now()-t)+' ms', r.predicted, r.confidence, r.triage, r.inferenceMs, r.place?.at?.length, r.photoUrl?.slice(0,22), [...document.querySelectorAll('section')].find(s=>s.innerText.startsWith('The closest'))?.innerText.slice(-150), errs]);
// SHOT result
await ck('See your photo among all 243'); await w(2500);
return JSON.stringify([location.pathname, !!document.querySelector('canvas'), document.querySelector('canvas')?.className.includes('opacity-0'), errs]);
// SHOT map
await ck('Your result: Melanoma'); await ck('Track this spot over time'); await ck('Your scans'); await w(1500);
return JSON.stringify([document.querySelector('main').innerText.slice(0,160), errs]);
// SHOT scans
await ck('Accuracy'); await ck('See how it works, step by step in 3D'); await w(1500); await ck('Next'); await ck('Next'); await w(1500);
return JSON.stringify([location.pathname, document.querySelector('[aria-live]').innerText.slice(0,40), document.querySelector('canvas')?.className.includes('opacity-0'), errs]);
// SHOT inside
