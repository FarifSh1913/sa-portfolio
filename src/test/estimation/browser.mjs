import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const base = process.env.APP_URL || "http://127.0.0.1:8137",
  tabs = await (await fetch("http://127.0.0.1:9248/json")).json(),
  ws = new WebSocket(tabs.find((x) => x.type === "page").webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0;
const pending = new Map(),
  errors = [],
  requests = [];
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    m.error ? p.reject(m.error) : p.resolve(m.result);
  } else if (m.method === "Runtime.exceptionThrown")
    errors.push(m.params.exceptionDetails);
  else if (m.method === "Network.requestWillBeSent")
    requests.push(m.params.request.url);
  else if (m.method === "Page.javascriptDialogOpening")
    cmd("Page.handleJavaScriptDialog", { accept: true });
});
function cmd(method, params = {}) {
  return new Promise((resolve, reject) => {
    const i = ++id;
    pending.set(i, { resolve, reject });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
}
async function run(expression) {
  const r = await cmd("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
}
async function wait(expr) {
  for (let i = 0; i < 150; i++) {
    if (await run(expr)) return;
    await new Promise((r) => setTimeout(r, 60));
  }
  throw Error(
    "Timeout " + expr + "\n" + (await run("document.body.innerText")),
  );
}
const click = async (a, id) => {
  await run(
    `document.querySelector('[data-action="${a}"]${id !== undefined ? '[data-id="' + id + '"]' : ""}').click()`,
  );
  await wait('document.body.getAttribute("aria-busy")!=="true"');
};
const change = (selector, value) =>
  run(
    `(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}));})()`,
  );
await cmd("Runtime.enable");
await cmd("Page.enable");
await cmd("Network.enable");
await cmd("Network.setCacheDisabled", { cacheDisabled: true });
await cmd("Emulation.setDeviceMetricsOverride", {
  width: 1440,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
});
await cmd("Page.navigate", { url: base + "/section/estimation/index.html" });
await new Promise((r) => setTimeout(r, 500));
await cmd("Page.navigate", { url: "about:blank" });
await new Promise((r) => setTimeout(r, 100));
await cmd("Storage.clearDataForOrigin", {
  origin: base,
  storageTypes: "local_storage",
});
await cmd("Page.navigate", { url: base + "/section/estimation/index.html" });
await new Promise((r) => setTimeout(r, 500));
await wait('document.querySelectorAll("tbody tr").length===2');
assert.equal(await run('document.querySelectorAll("tbody tr").length'), 2);
await click("demo");
await wait('document.querySelector("[data-action=add-stage]")');
await click("block", "0");
await change("[data-path=name]", "Контроль <img src=x>");
assert.equal(await run('document.querySelectorAll("#app img").length'), 0);
await click("type", "implementation");
await click("demo");
await click("type", "development");
assert.ok(
  await run(
    'document.querySelector("#app").textContent.includes("Контроль <img src=x>")',
  ),
);
await click("block", "1");
await click("analyze-files");
await wait(
  'document.querySelectorAll("[data-requirement]").length>0 && document.querySelector("#notice").textContent.includes("завершён")',
);
await run('document.querySelector("[data-requirement]").checked=true');
await click("link-requirements");
await click("confirm-requirements");
await click("block", "2");
await click("add-stage");
await change("#stage-name", "Контрольный этап");
await click("confirm-stage");
const stageId = await run(
  'JSON.parse(localStorage.getItem("sa.estimation.v1")).estimates.find(e=>e.name.startsWith("Контроль")).stages.at(-1).id',
);
await click("add-work", stageId);
await change("#work-name", "Проверка расчёта");
await click("confirm-work");
await click("calculate");
await wait(
  'document.querySelector("#notice").textContent==="Расчёт выполнен."',
);
assert.ok(
  await run(
    'document.body.textContent.includes("Откуда берётся себестоимость")',
  ),
);
await click("block", "2");
await change('[data-field="hours.5"]', "80");
assert.ok(
  await run('document.body.textContent.includes("Требуется пересчёт")'),
);
await click("calculate");
await wait(
  'document.querySelector("#notice").textContent==="Расчёт выполнен."',
);
assert.ok(
  await run('document.body.textContent.includes("Изменение к предыдущему")'),
);
await click("save");
await click("assistant");
await click("ai-action", "Предложить риски");
await wait('document.querySelector("[data-action=apply-proposal]")');
await click("apply-proposal");
assert.ok(
  await run(
    'document.querySelector("#assistant").textContent.includes("Применено")',
  ),
);
await run('document.querySelector("#assistant-close").click()');
await click("block", "0");
await change("#jira-key", "INTEGRA-1250");
await click("jira");
await wait(
  'document.querySelectorAll("[data-action=jira-propose]").length===5',
);
await click("jira-propose");
await run('document.querySelector("#assistant-close").click()');
await click("add-link", "estimate");
await change("#link-name", "Swagger");
await change("#link-url", "https://example.invalid/api");
await click("confirm-link");
await click("analyze-docs");
await wait(
  'document.querySelector("#assistant").textContent.includes("Документация (mock)")',
);
await run('document.querySelector("#assistant-close").click()');
await click("calculate");
await wait(
  'document.querySelector("#notice").textContent==="Расчёт выполнен."',
);
await click("save");
await cmd("Page.reload");
await new Promise((r) => setTimeout(r, 500));
await wait('document.querySelector("[data-action=calculate]")');
assert.ok(
  await run('document.body.textContent.includes("Контроль <img src=x>")'),
);
await click("type", "implementation");
await click("block", "2");
await change('[data-path="infrastructure.kind"]', "ha");
await click("calculate");
await wait(
  'document.querySelector("#notice").textContent==="Расчёт выполнен."',
);
// File ingestion, actual XLSX download, previewed import and quota handling.
await click("block", "1");
await run(
  `(()=>{const dt=new DataTransfer();dt.items.add(new File(['3.1. Обмен заказами по HTTP\\n4.1. Требования безопасности'], 'requirements.txt',{type:'text/plain'}));const el=document.querySelector('#source-files');el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}));})()`,
);
await wait('document.body.getAttribute("aria-busy")!=="true"');
assert.ok(await run('document.body.textContent.includes("requirements.txt")'));
await cmd("Browser.setDownloadBehavior", {
  behavior: "allow",
  downloadPath: "/private/tmp/estimation-downloads",
});
await click("export");
await click("confirm-export");
assert.ok(await run('document.body.textContent.includes("XLSX сформирован")'));
await run(
  `(async()=>{const {workbook}=await import('/estimation/excel.mjs');const state=JSON.parse(localStorage.getItem('sa.estimation.v1')),e=state.estimates.find(e=>e.id===state.open[state.type]);const kb=await(await fetch('/estimation/data/knowledge.json')).json(),raw=await(await fetch('/estimation/data/'+e.type+'.json')).json();const data=XLSX.write(workbook(e,kb,raw),{type:'array',bookType:'xlsx'});const dt=new DataTransfer();dt.items.add(new File([data],'import-test.xlsx'));const el=document.querySelector('#excel-file');el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}));})()`,
);
await wait('document.querySelector("[data-action=confirm-import]")');
await wait('document.body.getAttribute("aria-busy")!=="true"');
await click("confirm-import");
assert.ok(
  await run('document.body.textContent.includes("Требуется пересчёт")'),
);
await click("calculate");
await run(
  'window.originalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new DOMException("quota","QuotaExceededError")}',
);
await click("save");
assert.ok(
  await run(
    'document.querySelector("#notice").textContent.includes("переполнен")',
  ),
);
await run("Storage.prototype.setItem=window.originalSetItem");
await click("save");
await writeFile(
  "/private/tmp/estimation-desktop.png",
  Buffer.from(
    (await cmd("Page.captureScreenshot", { format: "png" })).data,
    "base64",
  ),
);
await cmd("Emulation.setDeviceMetricsOverride", {
  width: 390,
  height: 844,
  deviceScaleFactor: 1,
  mobile: true,
});
assert.ok(await run("document.documentElement.scrollWidth<=innerWidth"));
await click("block", "2");
assert.ok(await run("document.documentElement.scrollWidth<=innerWidth"));
await click("registry");
const before = await run(
  'JSON.parse(localStorage.getItem("sa.estimation.v1")).estimates.length',
);
await click("copy");
assert.equal(
  await run(
    'JSON.parse(localStorage.getItem("sa.estimation.v1")).estimates.length',
  ),
  before + 1,
);
const copied = await run(
  'JSON.parse(localStorage.getItem("sa.estimation.v1")).estimates.at(-1).id',
);
await click("delete", copied);
await wait(
  `JSON.parse(localStorage.getItem('sa.estimation.v1')).estimates.length===${before}`,
);
await run(
  `(()=>{const el=document.querySelector('#search');el.value='несуществующий проект';el.dispatchEvent(new Event('input',{bubbles:true}));})()`,
);
assert.ok(await run('document.body.textContent.includes("Оценок не найдено")'));
assert.equal(errors.length, 0, JSON.stringify(errors));
assert.equal(
  requests.filter((u) => /^https?:/.test(u) && !u.startsWith(base)).length,
  0,
  JSON.stringify(requests),
);
console.log(
  "PASS: registry, demos, tabs, requirements, stages, hours, calculations, stale result, history, save/reload, AI, Jira, documentation, implementation, mobile, XSS, upload, XLSX download/import, storage quota, copy/delete/search, no external calls",
);
ws.close();
