import { calculate } from "./calculation.mjs";
// Normalized, editable workbook: plain A1 references avoid stale structured-table ranges.
export function attachFormulas(wb, e, kb, workHours) {
  const result = calculate(e, kb),
    X = globalThis.XLSX,
    dev = e.type === "development",
    expert = dev ? "Экспертная оценка проекта" : "Экспертная оценка",
    summary = dev ? "Свод по проекту для продавца" : "Свод для продавца",
    ws = wb.Sheets[expert],
    fin = wb.Sheets[summary],
    inputs = wb.Sheets["Исходные данные"],
    count = dev ? 11 : 4,
    works = e.stages.flatMap((s) => s.works),
    last = works.length + 1;
  const cell = (s, a, v, f) => {
    s[a] = { t: typeof v === "number" ? "n" : "s", v, ...(f ? { f } : {}) };
  };
  const params = {};
  for (const row of X.utils.sheet_to_json(inputs, { header: 1 }).entries()) {
    const [i, v] = row;
    if (typeof v[0] === "string" && typeof e.params[v[0]] === "number")
      params[v[0]] = `'Исходные данные'!B${i + 1}`;
  }
  const sumDir = (i) =>
    last >= 2
      ? `SUM('${expert}'!${X.utils.encode_col(i + 3)}2:${X.utils.encode_col(i + 3)}${last})`
      : "0";
  const indices = { devops: 0, documentation: 1, analytics: 2, testing: 3 },
    sheetNames = {
      analytics: "Оценка_Аналитика",
      devops: "Оценка_ DevOps",
      documentation: "Оценка_Документирование",
      testing: "Оценка_НТ",
    },
    next = { analytics: 2, devops: 2, documentation: 2, testing: 2 };
  works.forEach((w, i) => {
    const r = i + 2;
    if (dev) {
      if (w.autoBug) ws["K" + r].f = `(I${r}+J${r})*${params.bug}`;
      if (w.autoRetest) ws["N" + r].f = `M${r}*${params.retest}`;
    } else {
      const name = sheetNames[w.kind],
        s = wb.Sheets[name],
        sr = next[w.kind]++,
        h = workHours(w, e, kb);
      cell(s, "J1", "Норматив / единичные часы");
      cell(s, "K1", "Ставка");
      cell(s, "L1", "Стоимость рисков");
      const norm = kb[w.kind].find((n) => n.id === w.normId);
      let base = w.manualHours;
      if (w.kind === "analytics" && norm?.levels.length)
        base = norm.levels[w.level].hours;
      if (w.kind === "devops" && norm) {
        base = norm[e.infrastructure.kind];
        if (e.infrastructure.os === "AstraLinux" && norm.row === 9) base *= 3;
        if (
          (norm.row === 26 && e.infrastructure.ci === false) ||
          ([16, 17, 18, 19, 20].includes(norm.row) &&
            e.infrastructure.monitoring === false)
        )
          base = 0;
      }
      cell(s, "J" + sr, base);
      cell(
        s,
        "K" + sr,
        e.params.rates[h.index],
        `'Исходные данные'!B${h.index + 2}`,
      );
      cell(s, "L" + sr, h.risk * e.params.rates[h.index], `H${sr}*K${sr}`);
      s["G" + sr].f = `J${sr}*E${sr}*F${sr}`;
      ws[X.utils.encode_col(indices[w.kind] + 3) + r].f = `'${name}'!G${sr}`;
      s["!ref"] = `A1:L${sr}`;
    }
  });
  let end = last;
  if (!dev) {
    end = last + 1;
    const support = works.reduce((s, w) => {
      const h = workHours(w, e, kb);
      return s + h.directions[2] + h.directions[3];
    }, 0);
    cell(ws, "A" + end, "Поддержка внедрения");
    cell(ws, "B" + end, "DevOps: аналитика + НТ × коэффициент");
    cell(ws, "C" + end, "");
    for (let i = 0; i < 4; i++) cell(ws, X.utils.encode_col(i + 3) + end, 0);
    cell(
      ws,
      "D" + end,
      support * e.params.support,
      `(${sumDir(2)}+${sumDir(3)})*${params.support}`,
    );
    cell(ws, "H" + end, support * e.params.support, `SUM(D${end}:G${end})`);
    cell(
      ws,
      "I" + end,
      support * e.params.support * e.params.rates[0],
      `D${end}*'Исходные данные'!B2`,
    );
    cell(ws, "J" + end, 0);
    ws["!ref"] = `A1:J${end}`;
  }
  const baseHours =
    end >= 2
      ? `SUM('${expert}'!${dev ? "O" : "H"}2:${dev ? "O" : "H"}${end})`
      : "0";
  const management = e.params.management,
    baseDev = `(${sumDir(5)}+${sumDir(6)}+${sumDir(7)})`;
  let mf;
  if (dev)
    mf = [
      `${sumDir(2)}*I2`,
      `${baseDev}*I3`,
      `${baseHours}*I4`,
      `(${sumDir(9)}+${sumDir(8)})*I5`,
      `${baseDev}*I6`,
      `${sumDir(0)}*I7`,
      `(${baseHours}+SUM(K2:K7))*I8`,
      `(${baseHours}+SUM(K2:K7))*I9`,
    ];
  else
    mf = [
      `${sumDir(2)}*I2`,
      `${sumDir(1)}*I3`,
      `${baseHours}*I4`,
      `(${baseHours}+SUM(K2:K3))*I5`,
    ];
  ["Управление", "Коэффициент", "Ставка", "Часы", "Стоимость"].forEach((v, i) =>
    cell(inputs, X.utils.encode_col(i + 7) + "1", v),
  );
  management.forEach((v, i) => {
    const r = i + 2;
    cell(inputs, "H" + r, i + 1);
    cell(inputs, "I" + r, v);
    cell(inputs, "J" + r, e.params.managementRates[i]);
    cell(inputs, "K" + r, result.managementDetail[i], mf[i]);
    cell(
      inputs,
      "L" + r,
      result.managementDetail[i] * e.params.managementRates[i],
      `J${r}*K${r}`,
    );
  });
  ["Лицензия", "Срок", "Количество", "Цена", "Итого без НДС"].forEach((v, i) =>
    cell(inputs, X.utils.encode_col(i + 14) + "1", v),
  );
  e.licenses.forEach((l, i) => {
    const r = i + 2;
    cell(inputs, "O" + r, l.type);
    cell(inputs, "P" + r, l.term);
    cell(inputs, "Q" + r, l.quantity);
    cell(inputs, "R" + r, l.price);
    cell(inputs, "S" + r, l.quantity * l.price, `Q${r}*R${r}`);
  });
  fin.B2.f =
    end >= 2
      ? `SUM('${expert}'!${dev ? "P" : "I"}2:${dev ? "P" : "I"}${end})`
      : "0";
  fin.B3.f = `SUM('Исходные данные'!L2:L${management.length + 1})`;
  fin.B4.f = `${params.extraHours}*${params.extraRate}`;
  fin.B6.f = dev
    ? "0"
    : Object.entries(sheetNames)
        .filter(([k]) => next[k] > 2)
        .map(([k, n]) => `SUM('${n}'!L2:L${next[k] - 1})`)
        .join("+") || "0";
  fin.B7.f = `B5*${params.risk}`;
  fin.B8.f = `B5*${params.gp}`;
  fin.B9.f = dev
    ? `B5*(${params.annual}/12*(${params.months}+1)/2+${params.bank})`
    : `B5*${params.annual}/12*${params.months}`;
  fin.B11.f = e.licenses.length
    ? `SUM('Исходные данные'!S2:S${e.licenses.length + 1})`
    : "0";
  fin.B12.f = params.margin;
  fin.B13.f = params.minMargin;
  fin.B14.f = params.vat;
  const riskHours = dev
    ? "0"
    : Object.entries(sheetNames)
        .filter(([k]) => next[k] > 2)
        .map(([k, n]) => `SUM('${n}'!H2:H${next[k] - 1})`)
        .join("+") || "0";
  fin.B20.f = `${baseHours}+SUM('Исходные данные'!K2:K${management.length + 1})+${params.extraHours}+${riskHours}`;
  const range = X.utils.decode_range(inputs["!ref"]);
  inputs["!ref"] =
    `A1:S${Math.max(range.e.r + 1, management.length + 1, e.licenses.length + 1)}`;
  for (const name of wb.SheetNames) {
    const s = wb.Sheets[name];
    s["!cols"] = [
      { wch: 35 },
      { wch: 42 },
      { wch: 25 },
      ...Array(16).fill({ wch: 18 }),
    ];
    for (const [a, c] of Object.entries(s)) {
      if (!a.startsWith("!") && c.t === "n") c.z = "#,##0.00";
    }
  }
}
