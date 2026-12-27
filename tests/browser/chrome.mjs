// A throwaway Chrome, driven over its debugging port. No packages needed.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PLACES = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"];
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// However this ends, no Chrome stays behind.
const running = new Set();
process.on("exit", () => running.forEach((c) => c.kill("SIGKILL")));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(1));

export async function open({ width = 1200, height = 800, mobile = false, flags = [] } = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "spotscope-check-"));
  const bin = process.env.CHROME ?? PLACES.find((p) => fs.existsSync(p));
  if (!bin) throw new Error("Chrome not found. Set CHROME to its path.");
  const args = ["--headless=new", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "--no-first-run", "--enable-unsafe-swiftshader", ...(process.env.CI ? ["--no-sandbox"] : []), ...flags, "about:blank"];
  const chrome = spawn(bin, args, { stdio: "ignore" });
  running.add(chrome);
  const ended = new Promise((r) => chrome.on("exit", r)).then(() => running.delete(chrome));
  let ask = () => {};
  const close = async () => {
    ask("Browser.close"); // killed, it leaves helpers behind that go on writing to the profile
    if (!(await Promise.race([ended.then(() => true), sleep(4000)]))) chrome.kill("SIGKILL");
    await sleep(300);
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      console.log(`left a temporary folder behind: ${profile}`);
    }
  };
  try {
    let target;
    for (let i = 0; i < 300 && !target; i += 1) {
      await sleep(200);
      const port = fs.existsSync(`${profile}/DevToolsActivePort`) && fs.readFileSync(`${profile}/DevToolsActivePort`, "utf8").split("\n")[0];
      target = port && (await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => [])).find((x) => x.type === "page");
    }
    if (!target) throw new Error("Chrome did not start.");
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    let id = 0;
    const waiting = new Map();
    const problems = [];
    const requests = [];
    ws.onmessage = ({ data }) => {
      const { id: done, result, error, method, params } = JSON.parse(data);
      if (done) {
        waiting.get(done)?.(result ?? { error });
        waiting.delete(done);
      } else if (method === "Runtime.exceptionThrown") problems.push(params.exceptionDetails.exception?.description?.split("\n")[0] ?? params.exceptionDetails.text);
      else if (method === "Runtime.consoleAPICalled" && params.type === "error") problems.push(params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300));
      else if (method === "Log.entryAdded" && params.entry.level === "error") problems.push(`${params.entry.text} ${params.entry.url ?? ""}`);
      else if (method === "Network.requestWillBeSent") requests.push(params.request.url);
    };
    const send = (method, params = {}) => new Promise((r) => { waiting.set((id += 1), r); ws.send(JSON.stringify({ id, method, params })); });
    ask = send;
    const run = async (code, limit = 60_000) => {
      let timer;
      const late = new Promise((_, stop) => { timer = setTimeout(() => stop(new Error(`The page took more than ${limit / 1000} s: ${code.trim().slice(0, 80)}`)), limit); });
      const r = await Promise.race([late, send("Runtime.evaluate", { expression: `(async()=>{const z=ms=>new Promise(r=>setTimeout(r,ms));${code}})()`, awaitPromise: true, returnByValue: true })]).finally(() => clearTimeout(timer));
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result?.value;
    };
    for (const domain of ["Page", "Runtime", "Log", "Network"]) await send(`${domain}.enable`);
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    if (mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true });
    /** Waits until code returns something true, and gives it back. False after `limit` ms. */
    const until = async (code, limit = 20_000) => {
      for (const end = Date.now() + limit; Date.now() < end; await sleep(150)) {
        const v = await Promise.race([run(code).catch(() => null), sleep(3000)]);
        if (v) return v;
      }
      return false;
    };
    const visit = async (url, ready = "return document.querySelector('h1')?.innerText", limit) => {
      await send("Page.navigate", { url });
      return until(`if(document.readyState!=='complete')return;${ready}`, limit);
    };
    return { run, until, visit, send, problems, requests, close };
  } catch (e) {
    await close();
    throw e;
  }
}
