import { numeric as n } from "./model.mjs";
export function workHours(w, e, kb) {
  if (e.type === "development") {
    let h = w.hours.map((x) => n(x, "Часы"));
    if (w.autoBug) h[7] = (h[5] + h[6]) * n(e.params.bug);
    if (w.autoRetest) h[10] = h[9] * n(e.params.retest);
    return { hours: h.reduce((a, b) => a + b, 0), directions: h, risk: 0 };
  }
  const index = { devops: 0, documentation: 1, analytics: 2, testing: 3 }[
    w.kind
  ];
  if (index === undefined) throw Error("Неизвестный калькулятор");
  let base = n(w.manualHours),
    norm = kb[w.kind]?.find((x) => x.id === w.normId);
  if (w.kind === "analytics" && norm?.levels.length)
    base = n(norm.levels[w.level]?.hours, "Норматив");
  if (w.kind === "devops" && norm) {
    base = n(norm[e.infrastructure.kind]);
    if (e.infrastructure.os === "AstraLinux" && norm.row === 9) base *= 3;
    if (
      (norm.row === 26 && e.infrastructure.ci === false) ||
      ([16, 17, 18, 19, 20].includes(norm.row) &&
        e.infrastructure.monitoring === false)
    )
      base = 0;
  }
  const hours = base * n(w.quantity) * n(w.factor),
    risk = n(w.risk),
    directions = [0, 0, 0, 0];
  directions[index] = hours;
  return { hours, directions, risk, index };
}
export function calculate(e, kb) {
  const p = e.params;
  Object.entries(p).forEach(([k, v]) => {
    if (typeof v === "number") n(v, k);
  });
  if (!e.name.trim()) throw Error("Введите наименование проекта");
  if (
    !Number.isInteger(p.months) ||
    p.months < 1 ||
    p.months > (e.type === "development" ? 18 : 12)
  )
    throw Error(
      "Срок по кредитной таблице: 1–" +
        (e.type === "development" ? 18 : 12) +
        " целых месяцев",
    );
  if (p.margin >= 1 || p.minMargin >= 1 || p.minMargin > p.margin)
    throw Error("Рентабельность: 0 ≤ минимальная ≤ рекомендуемая < 1");
  const count = e.type === "development" ? 11 : 4,
    dir = Array(count).fill(0),
    riskDir = Array(count).fill(0),
    stageTotals = [];
  for (const s of e.stages) {
    let hours = 0,
      cost = 0;
    for (const w of s.works) {
      const r = workHours(w, e, kb);
      hours += r.hours;
      for (let i = 0; i < count; i++) {
        dir[i] += r.directions[i];
        cost += r.directions[i] * n(p.rates[i], "Ставка");
      }
      if (r.index !== undefined) riskDir[r.index] += r.risk;
    }
    stageTotals.push({ name: s.name, hours, cost });
  }
  if (e.type === "implementation") dir[0] += (dir[2] + dir[3]) * n(p.support);
  const baseHours = dir.reduce((a, b) => a + b, 0),
    baseCost = dir.reduce((s, h, i) => s + h * n(p.rates[i]), 0),
    riskHours = riskDir.reduce((a, b) => a + b, 0),
    riskCost = riskDir.reduce((s, h, i) => s + h * n(p.rates[i]), 0);
  let mh = [];
  const c = p.management.map((x) => n(x));
  if (e.type === "development") {
    const dev = dir[5] + dir[6] + dir[7];
    mh = [
      dir[2] * c[0],
      dev * c[1],
      baseHours * c[2],
      (dir[9] + dir[8]) * c[3],
      dev * c[4],
      dir[0] * c[5],
    ];
    const b = baseHours + mh.reduce((a, b) => a + b, 0);
    mh.push(b * c[6], b * c[7]);
  } else
    mh = [
      dir[2] * c[0],
      dir[1] * c[1],
      baseHours * c[2],
      (baseHours + dir[2] * c[0] + dir[1] * c[1]) * c[3],
    ];
  const managementCost = mh.reduce(
      (s, h, i) => s + h * n(p.managementRates[i]),
      0,
    ),
    managementHours = mh.reduce((a, b) => a + b, 0),
    extraCost = n(p.extraHours) * n(p.extraRate),
    laborCost = baseCost + managementCost + extraCost;
  const projectRisk = laborCost * n(p.risk),
    gp = laborCost * n(p.gp),
    creditFactor =
      e.type === "development"
        ? ((n(p.annual) / 12) * (p.months + 1)) / 2 + n(p.bank)
        : (n(p.annual) / 12) * p.months,
    credit = laborCost * creditFactor,
    cost = laborCost + riskCost + projectRisk + gp + credit;
  const licenses = e.licenses.reduce(
    (s, l) => s + n(l.quantity) * n(l.price),
    0,
  );
  const scenario = (margin) => {
    const net = cost / (1 - margin),
      vat = (net * p.vat) / 100;
    return { net, vat, sale: net + vat + licenses, profit: net - cost, margin };
  };
  const recommended = scenario(p.margin),
    minimum = scenario(p.minMargin),
    offered = p.offered
      ? { net: (p.offered - licenses) / (1 + p.vat / 100) }
      : null;
  if (offered) {
    offered.profit = offered.net - cost;
    offered.margin = offered.net > 0 ? offered.profit / offered.net : 0;
  }
  const result = {
    baseHours,
    baseCost,
    managementCost,
    managementHours,
    managementDetail: mh,
    extraCost,
    riskHours,
    riskCost,
    projectRisk,
    gp,
    credit,
    creditFactor,
    laborCost,
    cost,
    licenses,
    hours: baseHours + managementHours + riskHours + p.extraHours,
    directions: dir,
    stages: stageTotals,
    recommended,
    minimum,
    offered,
    method: e.method,
  };
  function finite(o) {
    for (const v of Object.values(o)) {
      if (typeof v === "number" && !Number.isFinite(v))
        throw Error("Переполнение расчёта");
      if (v && typeof v === "object") finite(v);
    }
  }
  finite(result);
  return result;
}
