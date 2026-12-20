import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT = "C:\\Users\\Quaxy\\Samarinta-Roxette-First-Web-App\\EventSphere-WebApp\\docs\\screenshots";
const BASE = "http://127.0.0.1:5199";
const PORT = 9333;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-first-run", "--hide-scrollbars",
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${OUT}\\.profile-cdp`,
  "--window-size=1500,1000", "about:blank",
], { stdio: "ignore" });

let ws, seq = 0;
const pending = new Map();
const events = [];
function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evalJs(expression, awaitPromise = false) {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || "eval error");
  return r.result.value;
}
async function goto(url, settle = 3500) {
  await send("Page.navigate", { url });
  await wait(settle);
}
async function shot(name, full = false) {
  if (full) await send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 2400, deviceScaleFactor: 1, mobile: false });
  await wait(900);
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`${OUT}\\${name}`, Buffer.from(data, "base64"));
  console.log("captured", name);
  if (full) await send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 1000, deviceScaleFactor: 1, mobile: false });
}
async function typeInto(selector, value) {
  await evalJs(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) throw new Error("missing " + ${JSON.stringify(selector)});
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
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
  } else if (msg.method) events.push(msg.method);
};

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 1000, deviceScaleFactor: 1, mobile: false });

await goto(`${BASE}/`, 6000);
await shot("11-home-populated.png", true);

await goto(`${BASE}/login`);
await shot("05-login.png");
await typeInto('input[type="email"]', "organizer@eventsphere.demo");
await typeInto('input[type="password"]', "EventSphere123!");
await evalJs('document.querySelector("form button[type=submit]").click()');
await wait(6000);
console.log("after login at", await evalJs("location.pathname"));
await shot("06-attendee-dashboard.png");

await goto(`${BASE}/organizer`, 6000);
await shot("07-organizer-dashboard.png", true);

const eventId = await evalJs('(document.querySelector(\'a[href^="/events/"]\')||{}).href || ""');
console.log("event link:", eventId);
if (eventId) {
  await goto(eventId, 6500);
  await shot("08-event-details.png", true);
}

await goto(`${BASE}/organizer`, 5000);
const checkInUrl = await evalJs(`(() => {
  const a = [...document.querySelectorAll('a[href*="/check-in"]')][0];
  return a ? a.href : "";
})()`);
console.log("check-in link:", checkInUrl);
if (checkInUrl) {
  await goto(checkInUrl, 6000);
  await shot("09-check-in.png");
} else {
  const id = eventId.split("/events/")[1];
  if (id) { await goto(`${BASE}/organizer/events/${id}/check-in`, 6000); await shot("09-check-in.png"); }
}

await send("Storage.clearDataForOrigin", { origin: BASE, storageTypes: "all" });
await goto(`${BASE}/login`, 4000);
await typeInto('input[type="email"]', "admin@eventsphere.demo");
await typeInto('input[type="password"]', "EventSphere123!");
await evalJs('document.querySelector("form button[type=submit]").click()');
await wait(6000);
await goto(`${BASE}/admin`, 6000);
await shot("10-admin.png", true);

chrome.kill();
process.exit(0);
