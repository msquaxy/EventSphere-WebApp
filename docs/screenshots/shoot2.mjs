import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT = "C:\\Users\\Quaxy\\Samarinta-Roxette-First-Web-App\\EventSphere-WebApp\\docs\\screenshots";
const BASE = "http://127.0.0.1:5199";
const PORT = 9334;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-first-run", "--hide-scrollbars",
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${OUT}\\.profile-cdp2`,
  "--window-size=1500,1000", "about:blank",
], { stdio: "ignore" });

let ws, seq = 0;
const pending = new Map();
function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evalJs(expression) {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || "eval error");
  return r.result.value;
}
async function goto(url, settle = 4000) {
  await send("Page.navigate", { url });
  await wait(settle);
}
async function shot(name) {
  await wait(1200);
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`${OUT}\\${name}`, Buffer.from(data, "base64"));
  console.log("captured", name);
}
async function scrollToText(text, offset = -90) {
  return evalJs(`(() => {
    const node = [...document.querySelectorAll("h1,h2,h3,p,span,small")].find(e => e.childElementCount === 0 && e.textContent.trim().startsWith(${JSON.stringify(text)}));
    if (!node) return false;
    const y = node.getBoundingClientRect().top + window.scrollY + ${offset};
    window.scrollTo({ top: y, behavior: "instant" });
    return true;
  })()`);
}
async function typeInto(selector, value) {
  await evalJs(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event("input", { bubbles: true }));
  })()`);
}

for (let attempt = 0; attempt < 40; attempt += 1) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
    ws = new WebSocket(list.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    break;
  } catch { await wait(500); }
}
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
  }
};

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 1000, deviceScaleFactor: 1, mobile: false });

await goto(`${BASE}/`, 7000);
console.log("grid found:", await scrollToText("Happening around you", -40));
await shot("s1-discover.png");

await goto(`${BASE}/login`, 4000);
await typeInto('input[type="email"]', "organizer@eventsphere.demo");
await typeInto('input[type="password"]', "EventSphere123!");
await evalJs('document.querySelector("form button[type=submit]").click()');
await wait(7000);

await goto(`${BASE}/organizer`, 7000);
console.log("events table found:", await scrollToText("Your events", -60));
await shot("s2-studio.png");

await goto(`${BASE}/events/sunday-social-market`, 7000);
console.log("map found:", await scrollToText("Where you'll be", -330));
await shot("s3-event.png");

await goto(`${BASE}/dashboard`, 6000);
await shot("s4-wallet.png");

chrome.kill();
process.exit(0);
