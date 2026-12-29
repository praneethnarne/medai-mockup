// The whole site in a real Chrome: every page, a real scan, the photo's privacy, and offline use.
//
//   npm run check                 the build in dist/ (built like the published site, see package.json)
//   npm run check -- https://...  a site that is already published
//
// Ends with an error if anything is wrong. tests/*.test.js check the parts; this checks the whole.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { open, sleep } from "./chrome.mjs";
import { elsewhere, serve } from "./server.mjs";

const BASE = "/medai-mockup/";
const live = process.argv[2];
const failed = [];
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "ok    " : "FAILED"} ${name}${detail ? `: ${detail}` : ""}`);
  if (!ok) failed.push(name);
};
const PAGES = [["", "Worried about a spot"], ["detect", "Check a skin spot"], ["dashboard", "Your scans"], ["cases", ""], ["inside", ""], ["about", "How accurate"], ["present", ""]];
const LOOK = "return {h:document.querySelector('h1,h2')?.innerText??'',broken:[...document.images].filter(i=>i.src&&i.complete&&!i.naturalWidth).map(i=>i.src),wide:document.documentElement.scrollWidth-innerWidth,alert:[...document.querySelectorAll('[role=alert]')].map(a=>a.innerText).join(' ')}";
const scan = (setting = "") => `
  ${setting && "[...document.querySelectorAll('input[type=radio]')].find(r=>r.closest('label').innerText.includes('clinic')).click();"}
  [...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='Melanoma').click();
  for(let i=0;i<100;i++){const go=[...document.querySelectorAll('button')].find(b=>b.innerText.includes('Check this photo')&&b.offsetParent&&!b.disabled);if(go)break;await z(100)}
  ${setting && "[...document.querySelectorAll('input[type=radio]')].find(r=>r.closest('label').innerText.includes('clinic')).click();await z(100);"}
  [...document.querySelectorAll('button')].find(b=>b.innerText.includes('Check this photo')&&b.offsetParent).click();
  for(let i=0;i<450&&!location.pathname.includes('/result/');i++){const a=document.querySelector('[role=alert]')?.innerText;if(a)return{alert:a};await z(100)}
  await z(800);[...document.querySelectorAll('summary,button')].find(b=>b.innerText.trim()==='Technical details')?.click();await z(300);
  return{path:location.pathname,text:document.querySelector('main').innerText,all:document.body.textContent}`;
const SCAN = scan();
const CLINIC = scan("clinic"); // it changes the setting back and forth, so both models load at the same moment
/** Puts a wrong setting right with the button on the result. */
const RECHECK = `const b=[...document.querySelectorAll('button')].find(b=>/check it as a phone photo/.test(b.innerText));if(!b)return"no button";b.click();
  for(let i=0;i<200;i++){await z(100);const t=document.querySelector('main').textContent;if(t.includes('Model version '+version))return"ok";const a=document.querySelector('[role=alert]')?.innerText;if(a)return a}return"nothing happened"`;
/** Every step of the talk, by its arrow key. */
const TALK = `const seen=new Set();const next=()=>[...document.querySelectorAll('nav button')].find(b=>b.innerText==='Next');
  for(let i=0;i<60;i++){seen.add([...document.querySelectorAll('nav [aria-live]')].at(-1).innerText);if(next().disabled)break;dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));await z(150)}
  return{seen:seen.size,all:+[...seen][0].split(' of ')[1],broken:[...document.images].filter(i=>i.src&&i.complete&&!i.naturalWidth).length}`;

async function look(page, root, [path, heading], when = "") {
  page.problems.length = 0;
  await page.visit(root + path, "return document.querySelector('h1,h2')?.innerText");
  await sleep(1200);
  const v = await page.run(LOOK);
  const wrong = [!v.h.includes(heading) && `heading "${v.h}"`, v.broken.length && `broken pictures ${v.broken}`, v.wide > 0 && `${v.wide}px too wide`, v.alert && `alert "${v.alert}"`, ...page.problems].filter(Boolean);
  check(`page /${path}${when}`, !wrong.length, wrong.join("; "));
}

async function main(root, site) {
  const thief = await elsewhere();
  const page = await open();
  try {
    const version = await fetch(`${root}version.json`, { cache: "no-store" }).then((r) => r.json());
    console.log(`site ${version.site}, models ${Object.values(version.models).join(" ")}`);
    for (const p of PAGES) await look(page, root, p);

    page.problems.length = 0;
    await page.visit(`${root}detect`);
    const got = await page.run(SCAN);
    check("a melanoma photo is checked by the real model", got.text?.includes("Melanoma") && /urgent/i.test(got.text) && !/simulat/i.test(got.text), got.alert ?? got.path);
    check("the model proved itself on this device first", Boolean(got.text?.includes("scored a known picture correctly")));
    check("the result says which model and site made it", Boolean(got.text?.includes(`Model version ${version.models.pad_ft_effb0_phoneaug}, site version ${version.site}`)));
    check("so does the page for the doctor", (got.all?.split(`site version ${version.site}`).length ?? 0) > 2);
    await page.visit(`${root}detect`);
    const clinic = await page.run(CLINIC);
    check("the clinic model answers too, after proving itself", Boolean(clinic.text?.includes(`Model version ${version.models.ham_effb0_colab}`) && clinic.text.includes("scored a known picture correctly")), clinic.alert ?? clinic.path);
    const again = await page.run(`const version='${version.models.pad_ft_effb0_phoneaug}';${RECHECK}`);
    check("a wrong setting is noticed and put right", again === "ok", again);
    check("no errors during the scans", !page.problems.length, page.problems.join("; "));

    // With any caution the result opens small, and its advice must still be on the first screen of a small phone.
    await page.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 667, deviceScaleFactor: 2, mobile: true });
    for (const [name, change] of [["blurry", "{quality:{issues:['blurry']}}"], ["wrong setting", "{looksLike:'clinic',rechecked:false}"], ["not sure", "{triage:{benign:.5,indeterminate:0,malignant:.5},status:'unsure'}"]]) {
      await page.run(`const s=JSON.parse(sessionStorage.getItem('spotscope.session'));const r=s.scans.at(-1);sessionStorage.setItem('spotscope.session',JSON.stringify({...s,scans:[...s.scans.filter(x=>x.id!=='probe'),{...r,...${change},id:'probe'}]}));return 1`);
      await page.visit(`${root}result/probe`);
      const at = await page.until("const p=[...document.querySelectorAll('.result-hero p')].find(p=>/^(See a skin doctor urgently|Book a skin doctor)/.test(p.innerText));if(!p)return;scrollTo(0,0);return Math.round(p.getBoundingClientRect().bottom)");
      check(`the advice shows without scrolling, ${name} photo`, at > 0 && at <= 667, `${at || "nowhere"} px down`);
    }
    await page.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });

    // A photo from too far away, chosen from the gallery, so past the camera's advice.
    const told = {};
    for (const name of ["melanoma", "mole"]) {
      await page.visit(`${root}detect`);
      told[name] = await page.run(`const i=new Image();i.src='${BASE}samples/example_${name}.jpg';await i.decode();const S=900,far=${name === "melanoma"};
        const c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d');x.filter='blur(60px)';x.drawImage(i,-S,-S,3*S,3*S);x.filter='none';
        x.drawImage(i,0,0,24,24,0,0,S,S);const k=Math.min(i.width,i.height);x.drawImage(i,(i.width-k)/2,(i.height-k)/2,k,k,...(far?[S/4,S/4,S/2,S/2]:[0,0,S,S]));
        const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.95));const d=new DataTransfer();d.items.add(new File([b],'far.jpg',{type:'image/jpeg'}));
        const f=document.querySelector('input[type=file]:not([capture])');f.files=d.files;f.dispatchEvent(new Event('change',{bubbles:true}));
        for(let n=0;n<100;n++){const go=[...document.querySelectorAll('button')].find(b=>b.innerText.includes('Check this photo')&&b.offsetParent&&!b.disabled);if(go){go.click();break}await z(100)}
        for(let n=0;n<450&&!(location.pathname.includes('/result/')&&!/Checking your photo|Getting the model/.test(document.querySelector('main')?.innerText??'Checking your photo'));n++)await z(100);await z(800);return document.querySelector('main').innerText.replace(/\\s+/g,' ').slice(0,420)`);
    }
    check("a melanoma from too far away is not called harmless", /No answer|Melanoma|cancer/i.test(told.melanoma) && !/Ordinary mole|harmless growth/i.test(told.melanoma.slice(0, 120)), told.melanoma.slice(60, 260));
    check("an ordinary mole still gets its answer", /mole/i.test(told.mole) && !/No answer/i.test(told.mole), told.mole.slice(60, 160));

    page.problems.length = 0;
    await page.visit(`${root}present`, "return document.querySelector('[aria-live]')?.innerText");
    const talk = await page.run(TALK);
    check("every slide of the talk", talk.seen === talk.all && !talk.broken && !page.problems.length, `${talk.seen} of ${talk.all}${page.problems.length ? `, ${page.problems.join("; ")}` : ""}`);

    // The browser itself must refuse to send anything elsewhere, from the page and from the model's worker.
    const other = thief.url;
    check("(the other site does answer)", (await fetch(other).then((r) => r.ok)) && thief.hits() === 1);
    const tryAll = `const hits=[];addEventListener('securitypolicyviolation',e=>hits.push(e.blockedURI));
      await fetch('${other}').catch(()=>{});new Image().src='${other}x.png';navigator.sendBeacon('${other}b','x');await z(400);return hits.length`;
    check("the page can't send anything elsewhere", (await page.run(tryAll)) >= 3);
    const inWorker = `const code="addEventListener('securitypolicyviolation',e=>postMessage('blocked'));fetch('${other}').catch(()=>{});setTimeout(()=>postMessage('open'),1500)";
      const w=new Worker(URL.createObjectURL(new Blob([code],{type:'text/javascript'})),{type:'module'});return await new Promise(r=>{w.onmessage=e=>r(e.data)})`;
    check("neither can a worker started the way the model's is", (await page.run(inWorker)) === "blocked");
    check("and nothing reached the other site", thief.hits() === 1, `${thief.hits() - 1} requests`);
    const strangers = page.requests.filter((u) => /^(https?|wss?):/.test(u) && !u.startsWith(new URL(root).origin) && !u.startsWith(other));
    check("nothing was asked of any other site", !strangers.length, [...new Set(strangers)].join(" "));

    if (site) {
      const ready = await page.until("return navigator.serviceWorker.controller&&(await caches.keys()).some(k=>k.startsWith('spotscope-site-'))");
      check("the site is kept for offline use", Boolean(ready));
      await site.stop();
      const result = got.path?.slice(BASE.length);
      for (const p of [...PAGES, ...(result ? [[result, "Melanoma"]] : [])]) {
        if (p[0] === result) {
          await page.visit(root + result);
          check("the saved result, server off", (await page.run("await z(800);return document.querySelector('main').innerText")).includes("Melanoma"));
        } else await look(page, root, p, ", server off");
      }
      await page.visit(`${root}detect`);
      const offline = await page.run(SCAN);
      check("a new scan, server off", Boolean(offline.text?.includes("Melanoma")), offline.alert);
    }

    // A delete that the browser refuses must say so, and must not make the scan look gone.
    await page.visit(`${root}dashboard`);
    const refused = await page.run(`const click=(t)=>[...document.querySelectorAll('button')].find(b=>b.innerText.trim()===t).click();
      document.querySelector('input[type=checkbox]').click();await z(600);
      const clear=IDBObjectStore.prototype.clear;IDBObjectStore.prototype.clear=()=>{throw new Error('refused')};
      const cards=()=>document.querySelectorAll('a[href*="/result/"]').length,before=cards();
      click('Delete everything');await z(200);click('Delete everything');await z(500);
      const out={before,after:cards(),said:document.querySelector('[role=alert]')?.innerText??''};
      IDBObjectStore.prototype.clear=clear;click('Delete everything');await z(600);out.end=cards();
      document.querySelector('input[type=checkbox]').click();await z(300);return out`);
    check("a refused delete says so and hides nothing", refused.before > 0 && refused.after === refused.before && /couldn't be deleted/.test(refused.said), JSON.stringify(refused));
    check("and the next try deletes", refused.end === 0);
  } finally {
    thief.stop();
    await page.close();
  }
}

/** The labels follow a turning 3D body; on narrow phones they once ran off the screen. */
async function phones(root) {
  for (const [width, height] of [[320, 568], [375, 760]]) {
    const page = await open({ width, height, mobile: true });
    try {
      await page.visit(root);
      const labels = "const L=[...document.querySelectorAll('button')].filter(b=>/^(Carcinoma|Melanoma|Mole)$/.test(b.innerText.trim())&&b.parentElement.style.transform&&+b.parentElement.style.opacity>.5);";
      if (!(await page.until(`${labels}return L.length===3`, 15_000))) {
        console.log(`skipped the front page labels at ${width}: no 3D in this browser`);
        continue;
      }
      const over = await page.run(`let worst=-999;for(let i=0;i<120;i++){await new Promise(r=>requestAnimationFrame(r));${labels}for(const b of L){const r=b.getBoundingClientRect();worst=Math.max(worst,r.right-innerWidth,-r.left)}}return worst`);
      check(`front page labels fit a ${width} px phone`, over <= 0, `${Math.round(over)} px from the edge`);
    } finally {
      await page.close();
    }
  }
}

/** Short films for Chrome's camera, made from an example photo of a real spot. "far" is an imitation, like those in tools/distance. */
async function films(root, folder) {
  const page = await open();
  try {
    await page.visit(`${root}detect`);
    const made = await page.run(`const i=new Image();i.src='${BASE}samples/example_mole.jpg';await i.decode();
      const S=448,k=Math.min(i.width,i.height),out={};
      const film=(name,draw)=>{const c=document.createElement('canvas');c.width=c.height=S;draw(c.getContext('2d'));
        const f=document.createElement('canvas');f.width=f.height=640;const y=f.getContext('2d');y.drawImage(c,0,0,640,640);y.drawImage(c,(640-S)/2,(640-S)/2); // the camera keeps this middle part
        out[name]=f.toDataURL('image/jpeg',.92).split(',')[1]};
      const put=(x,at,s)=>x.drawImage(i,(i.width-k)/2,(i.height-k)/2,k,k,at,at,s,s);
      film('good',x=>put(x,0,S));
      film('dark',x=>{put(x,0,S);x.fillStyle='rgba(0,0,0,.75)';x.fillRect(0,0,S,S)});
      film('blurred',x=>{x.filter='blur(14px)';put(x,-20,S+40)});
      film('far',x=>{put(x,0,S);const [r,g,b]=x.getImageData(8,8,1,1).data;const p=x.createImageData(S,S);
        let n=7;for(let q=0;q<S*S;q++){n=n*16807%2147483647;const v=(n/2147483647-.5)*14+Math.sin(q%S/170)*12+Math.cos((q/S|0)/140)*10;p.data.set([r+v,g+v,b+v,255],q*4)}x.putImageData(p,0,0);
        put(x,S*.35,S*.3)});
      {const c=document.createElement('canvas');c.width=960;c.height=720;const x=c.getContext('2d'),p=x.createImageData(960,720);
        for(let q=0;q<960*720;q++){const u=q%960,v=q/960|0;p.data.set([u/960*255,v/720*255,((u>>3)+(v>>3))%2*255,255],q*4)}x.putImageData(p,0,0);out.map=c.toDataURL('image/jpeg',.98).split(',')[1]} // every place has its own red and green
      return out`);
    return Object.fromEntries(Object.entries(made).map(([name, jpeg]) => {
      const at = path.join(folder, `${name}.mjpeg`);
      fs.writeFileSync(at, Buffer.from(jpeg, "base64"));
      return [name, at];
    }));
  } finally {
    await page.close();
  }
}

/** Taking a photo: the camera waits until it is good, says what to change, and gives way in the end. */
async function camera(root) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "spotscope-films-"));
  const button = (name) => `[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='${name}'&&b.offsetParent)`;
  const press = (name) => `const b=${button(name)};if(!b||b.disabled)return false;b.click();return true`;
  const phone = async (flags, job) => {
    const page = await open({ width: 375, height: 760, mobile: true, flags });
    try {
      await page.visit(`${root}detect`);
      await page.run(press("Take a photo"));
      await job(page);
    } finally {
      await page.close();
    }
  };
  const taken = (page) => page.until("const i=document.querySelector('img[alt=\"The photo you chose\"]');return !document.querySelector('dialog')&&i?.naturalWidth");
  const says = "document.querySelector('dialog [aria-live]')?.innerText??''";
  try {
    const film = await films(root, folder);
    const feed = (name) => ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${film[name]}`];
    const wrong = [["dark", /light/i, "it asks for light"], ["blurred", /blurry/i], ["far", /closer/i, "it asks to move closer"]];
    await Promise.all([
      phone(feed("good"), async (page) => {
        const good = await page.until(`return /^Good/.test(${says})`, 30_000);
        const shot = good && (await page.run(press("Take photo"))) && (await taken(page));
        check("a good view: the photo can be taken", Boolean(shot), shot ? `${shot} px` : await page.run(`return ${says}`));
      }),
      (async () => {
        for (const [name, hint, only] of wrong) await phone(feed(name), async (page) => {
          const told = await page.until(`const t=${says};return ${hint}.test(t)&&${only ? "" : `${button("Take photo")}?.disabled&&`}t`, 30_000);
          check(`a ${name} view: ${only ?? "it says so and waits"}`, Boolean(told), told || (await page.run(`return ${says}`)));
          if (name !== "blurred") return;
          const anyway = await page.until(press("Take it anyway"), 15_000);
          check("after a while the photo can be taken anyway", Boolean(anyway && (await taken(page))));
        });
      })(),
      phone(feed("map"), async (page) => {
        // The camera's picture just inside the circle's four outermost points, and the photo's four edges, must have the same
        // colours. In this film every place has its own red and green: 1 step of either is about 3 pixels.
        const strips = (l, t, r, b) => `[[${l},${t},16,${b}-${t},0],[${l},${t},${r}-${l},16,1],[${r}-16,${t},16,${b}-${t},0],[${l},${b}-16,${r}-${l},16,1]].map(([l,t,w,h,ch])=>{const d=x.getImageData(l,t,w,h).data;let n=0;for(let q=ch;q<d.length;q+=4)n+=d[q];return n/(d.length/4)})`;
        const circle = await page.until(`const v=document.querySelector('dialog video'),c=document.querySelector('[data-photo]');if(!${button("Take photo")}||!v?.videoWidth)return;
          const a=v.getBoundingClientRect(),o=c.getBoundingClientRect(),k=a.height/v.videoHeight,left=a.left+(a.width-v.videoWidth*k)/2;
          const e=document.createElement('canvas');e.width=v.videoWidth;e.height=v.videoHeight;const x=e.getContext('2d');x.drawImage(v,0,0);
          const [l,t,r,b]=[(o.left-left)/k,(o.top-a.top)/k,(o.right-left)/k,(o.bottom-a.top)/k].map(Math.round);return ${strips("l", "t", "r", "b")}`, 30_000);
        await page.until(`return [...document.querySelectorAll('button')].some(b=>/^Take (photo|it)/.test(b.innerText)&&!b.disabled&&(b.click(),1))`, 30_000);
        await taken(page);
        const photo = await page.run(`const i=document.querySelector('img[alt="The photo you chose"]'),e=document.createElement('canvas'),s=e.width=e.height=i.naturalWidth,x=e.getContext('2d');x.drawImage(i,0,0);return ${strips(0, 0, "s", "s")}`);
        const show = (v) => v?.map(Math.round).join(" ");
        check("the photo ends where the circle ends", Boolean(circle && photo?.every((v, i) => Math.abs(v - circle[i]) < 3)), `circle ${show(circle)}, photo ${show(photo)}`);
      }),
      phone([], async (page) => {
        const why = await page.until("return document.querySelector('dialog [role=alert]')?.innerText");
        const app = await page.run(`let hit=false;document.querySelector('input[capture]').addEventListener('click',()=>{hit=!document.querySelector('dialog[open]')});${button("Open the camera app")}?.click();return hit`);
        check("without a camera, the phone's camera app is offered", Boolean(why && app), why || "no explanation");
      }),
    ]);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/** A device that calculates wrongly, imitated by a model description with a wrong setting. */
async function wrongDevice() {
  const site = await serve("dist", BASE, (at, bytes) => (/models\/.*\.json$/.test(at) ? Buffer.from(bytes.toString().replace("0.485", "0.785")) : bytes));
  const page = await open();
  try {
    await page.visit(`${site.origin}${BASE}detect`);
    const got = await page.run(SCAN);
    check("a device that calculates wrongly gets no answer", Boolean(got.alert?.includes("wrong scores")), got.alert ?? got.path);
  } finally {
    await page.close();
    await site.stop();
  }
}

/** The published site without its model files, as a failed release would leave it. */
async function noModel() {
  const files = path.join(os.tmpdir(), `spotscope-no-model-${process.pid}`);
  fs.cpSync("dist", files, { recursive: true, filter: (from) => !from.endsWith(".onnx") });
  const site = await serve(files, BASE);
  const page = await open();
  try {
    await page.visit(`${site.origin}${BASE}detect`);
    const got = await page.run(SCAN);
    check("without its model the site says so and makes nothing up", Boolean(got.alert) && !/Simulat/i.test(await page.run("return document.body.innerText")), got.alert ?? got.path);
  } finally {
    await page.close();
    await site.stop();
    fs.rmSync(files, { recursive: true, force: true });
  }
}

if (live) await Promise.all([main(live), phones(live).then(() => camera(live))]);
else {
  if (!fs.existsSync("dist/version.json") || !fs.existsSync("dist/404.html")) throw new Error("Build it first, the way it is published: npm run build:pages");
  const [first, second] = [await serve("dist", BASE), await serve("dist", BASE)];
  await Promise.all([main(first.origin + BASE, first), phones(second.origin + BASE).then(() => camera(second.origin + BASE)).then(wrongDevice).then(noModel)]);
  await second.stop();
}
console.log(failed.length ? `\n${failed.length} failed` : "\nAll good");
process.exit(failed.length ? 1 : 0);
