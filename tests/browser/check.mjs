// The whole site in a real Chrome: every page, a real scan, the photo's privacy, and offline use.
//
//   npm run check                 the build in dist/ (built like the published site, see package.json)
//   npm run check -- https://...  a site that is already published
//
// Ends with an error if anything is wrong. tests/*.test.js check the parts; this checks the whole.
import fs from "node:fs";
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

/** Taking a photo: with a camera (Chrome's test picture), and with none, where the phone's camera app must be offered. */
async function camera(root) {
  const press = (name) => `const b=[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='${name}'&&b.offsetParent);if(!b)return false;b.click();`;
  for (const works of [true, false]) {
    const page = await open({ width: 375, height: 760, mobile: true, flags: works ? ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] : [] });
    try {
      await page.visit(`${root}detect`);
      const opened = await page.run(`${press("Take a photo")}return true`);
      if (works) {
        const taken = opened && (await page.until(`${press("Take photo")}return true`));
        const shown = taken && (await page.until("const i=document.querySelector('img[alt=\"The photo you chose\"]');return !document.querySelector('dialog')&&i?.naturalWidth"));
        check("Take a photo opens the camera and takes one", Boolean(shown), shown ? `${shown} px` : `opened ${opened}, taken ${Boolean(taken)}`);
      } else {
        const why = await page.until("return document.querySelector('dialog [role=alert]')?.innerText");
        const app = await page.run(`let hit=false;document.querySelector('input[capture]').addEventListener('click',()=>{hit=!document.querySelector('dialog[open]')});${press("Open the camera app")}return hit`);
        check("without a camera, the phone's camera app is offered", Boolean(why && app), why || "no explanation");
      }
    } finally {
      await page.close();
    }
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

if (live) await Promise.all([main(live), phones(live).then(() => camera(live))]);
else {
  if (!fs.existsSync("dist/version.json") || !fs.existsSync("dist/404.html")) throw new Error("Build it first, the way it is published: npm run build:pages");
  const [first, second] = [await serve("dist", BASE), await serve("dist", BASE)];
  await Promise.all([main(first.origin + BASE, first), phones(second.origin + BASE).then(() => camera(second.origin + BASE)).then(wrongDevice)]);
  await second.stop();
}
console.log(failed.length ? `\n${failed.length} failed` : "\nAll good");
process.exit(failed.length ? 1 : 0);
