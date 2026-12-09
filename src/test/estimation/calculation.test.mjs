import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {
  create,
  stage,
  work,
} from "../../main/resources/static/estimation/model.mjs";
import {
  calculate,
  workHours,
} from "../../main/resources/static/estimation/calculation.mjs";
import { demo } from "../../main/resources/static/estimation/demo.mjs";
import {
  workbook,
  importExcel,
} from "../../main/resources/static/estimation/excel.mjs";
const kb = JSON.parse(
    fs.readFileSync("src/main/resources/static/estimation/data/knowledge.json"),
  ),
  raw = (t) =>
    JSON.parse(
      fs.readFileSync(
        "src/main/resources/static/estimation/data/" + t + ".json",
      ),
    );
vm.runInThisContext(
  fs.readFileSync(
    "src/main/resources/static/estimation/vendor/xlsx.full.min.js",
    "utf8",
  ),
);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);
test("development: automatic bugfix/retest and management dependencies", () => {
  let e = create("development", kb),
    s = stage("Разработка"),
    w = work("Контроль");
  w.hours[2] = 10;
  w.hours[5] = 20;
  w.hours[6] = 30;
  w.hours[9] = 10;
  s.works.push(w);
  e.stages.push(s);
  const r = calculate(e, kb);
  near(r.baseHours, 86);
  near(r.directions[7], 15);
  near(r.directions[10], 1);
  near(r.managementDetail[0], 1.5);
  near(r.managementDetail[1], 13);
  near(r.managementDetail[2], 12.9);
  near(r.managementDetail[3], 0.5);
  near(r.managementDetail[6], 5.695);
  near(r.creditFactor, (0.19 / 12) * 6.5 + 0.01);
  w.autoBug = false;
  w.hours[7] = 3;
  near(calculate(e, kb).directions[7], 3);
});
test("implementation: source cached expert example recalculated at 19%, no double risk", () => {
  const e = create("implementation", kb),
    s = stage("DevOps"),
    w = work("Контроль", "devops");
  w.manualHours = 91;
  s.works.push(w);
  e.stages.push(s);
  let r = calculate(e, kb);
  near(r.baseCost, 318227);
  near(r.managementCost, 43889.3);
  near(r.cost, 575764.917);
  near(r.recommended.sale, 1170721.9979);
  near(r.minimum.sale, 1003475.9982);
  w.risk = 10;
  r = calculate(e, kb);
  near(r.riskCost, 34970);
  near(r.cost, 575764.917 + 34970);
  near(r.managementCost, 43889.3);
});
test("DevOps mutually exclusive infrastructure and AstraLinux coefficient", () => {
  const e = create("implementation", kb),
    s = stage("DevOps");
  for (const norm of kb.devops) {
    const w = work(norm.name, "devops");
    w.normId = norm.id;
    s.works.push(w);
  }
  e.stages = [s];
  near(calculate(e, kb).baseHours, 41);
  e.infrastructure.kind = "ha";
  near(calculate(e, kb).baseHours, 50);
  e.infrastructure.os = "AstraLinux";
  near(calculate(e, kb).baseHours, 62);
});
test("license VAT exempt, deterministic, empty works finite", () => {
  const e = demo("implementation", kb),
    a = calculate(e, kb),
    b = calculate(e, kb);
  assert.deepEqual(a, b);
  near(a.recommended.sale, a.recommended.net * 1.22 + 2500000);
  near(a.recommended.vat, a.recommended.net * 0.22);
  const empty = calculate(create("development", kb), kb);
  assert.equal(empty.hours, 0);
  assert.equal(empty.cost, 0);
});
test("invalid inputs rejected", () => {
  for (const [k, v] of [
    ["months", 0],
    ["months", 19],
    ["margin", 1],
    ["extraHours", -1],
    ["annual", Infinity],
  ]) {
    const e = create("development", kb);
    e.params[k] = v;
    assert.throws(() => calculate(e, kb));
  }
  const e = demo("development", kb);
  e.stages[0].works[0].hours[0] = -3;
  assert.throws(() => calculate(e, kb));
});
test("all analytics tiers retain exact Excel normative cells", () => {
  const s = raw("implementation")["Оценка_Аналитика"];
  for (const n of kb.analytics)
    for (const l of n.levels) assert.equal(l.hours, s["F" + l.row].v);
});
for (const type of ["development", "implementation"])
  test("XLSX round trip " + type, async () => {
    const e = demo(type, kb),
      wb = workbook(e, kb, raw(type)),
      data = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    assert.ok(wb.Sheets["Связанные материалы"]);
    assert.ok(wb.Sheets["Кредитная таблица"]);
    const r = await importExcel(
      {
        name: "roundtrip.xlsx",
        size: data.length,
        arrayBuffer: async () => data,
      },
      kb,
    );
    assert.notEqual(r.estimate.id, e.id);
    assert.deepEqual(calculate(r.estimate, kb), calculate(e, kb));
    assert.ok(
      wb.Sheets[
        type === "development"
          ? "Свод по проекту для продавца"
          : "Свод для продавца"
      ].B17.f,
    );
  });
for (const [type, path] of [
  [
    "development",
    "/Users/user/Downloads/Шаблон оценки_разработка_05.06.2026.xlsx",
  ],
  [
    "implementation",
    "/Users/user/Downloads/Шаблон_оценки_внедрение_05.06.2026.xlsx",
  ],
])
  test(
    "original template import " + type,
    { skip: !fs.existsSync(path) },
    async () => {
      const data = fs.readFileSync(path),
        r = await importExcel(
          { name: path, size: data.length, arrayBuffer: async () => data },
          kb,
        );
      assert.equal(r.estimate.type, type);
      assert.ok(Number.isFinite(calculate(r.estimate, kb).cost));
      if (type === "implementation")
        assert.ok(r.warnings.some((w) => w.includes("оба варианта")));
    },
  );
// Independent evaluator for the small arithmetic/A1/SUM subset emitted by our exporter.
function evaluate(wb, sheet, address, stack = new Set()) {
  const key = sheet + "!" + address;
  if (stack.has(key)) throw Error("Circular formula: " + key);
  const c = wb.Sheets[sheet]?.[address];
  if (!c) return 0;
  if (!c.f) return typeof c.v === "number" ? c.v : 0;
  const next = new Set(stack).add(key);
  let f = c.f.replace(
    /SUM\((?:'([^']+)'!)?([A-Z]+\d+):([A-Z]+\d+)\)/g,
    (_, sn, a, b) => {
      const range = XLSX.utils.decode_range(a + ":" + b);
      let sum = 0;
      for (let r = range.s.r; r <= range.e.r; r++)
        for (let col = range.s.c; col <= range.e.c; col++)
          sum += evaluate(
            wb,
            sn || sheet,
            XLSX.utils.encode_cell({ r, c: col }),
            next,
          );
      return String(sum);
    },
  );
  f = f.replace(/(?:'([^']+)'!)?([A-Z]+\d+)/g, (_, sn, a) =>
    String(evaluate(wb, sn || sheet, a, next)),
  );
  assert.match(f, /^[\d.eE+*/()\s-]+$/);
  return Function("return (" + f + ")")();
}
for (const type of ["development", "implementation"])
  test(
    "exported formulas independently reproduce complete financial graph " +
      type,
    () => {
      const e = demo(type, kb);
      e.params.extraHours = 11;
      e.params.extraRate = 2222;
      e.stages[0].works[0].risk = 7;
      const r = calculate(e, kb),
        wb = workbook(e, kb, raw(type)),
        s =
          type === "development"
            ? "Свод по проекту для продавца"
            : "Свод для продавца";
      near(evaluate(wb, s, "B10"), r.cost);
      near(evaluate(wb, s, "B17"), r.recommended.sale);
      near(evaluate(wb, s, "B18"), r.minimum.sale);
      near(evaluate(wb, s, "B20"), r.hours);
    },
  );
test("visible workbook edits override snapshot on import", async () => {
  const e = demo("development", kb),
    wb = workbook(e, kb, raw("development"));
  wb.Sheets["Экспертная оценка проекта"].I2 = { t: "n", v: 120 };
  wb.Sheets["Исходные данные"].B2 = { t: "n", v: 100 };
  wb.Sheets["Исходные данные"].I2 = { t: "n", v: 0.3 };
  const data = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }),
    r = await importExcel(
      { name: "edited.xlsx", size: data.length, arrayBuffer: async () => data },
      kb,
    );
  assert.equal(r.estimate.stages[0].works[0].hours[5], 120);
  assert.equal(r.estimate.params.rates[0], 100);
  assert.equal(r.estimate.params.management[0], 0.3);
});
