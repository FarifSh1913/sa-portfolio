import { attachFormulas } from "./excel-formulas.mjs";
import { create, stage, work, uid, now, types } from "./model.mjs";
import { calculate, workHours } from "./calculation.mjs";
const X = () => globalThis.XLSX;
const val = (s, a) => s?.[a]?.v;
export const exportWarning =
  "Совместимая XLSX-выгрузка: сохраняются названия листов, справочники, значения и формулы расчётных таблиц. Макет пересобран; исходные стили, объединения, структурированные таблицы и проверки ввода не сохраняются. Полная модель включена для обратного импорта.";
function validateModel(e) {
  if (
    !e ||
    !["development", "implementation"].includes(e.type) ||
    typeof e.name !== "string" ||
    !Array.isArray(e.stages) ||
    !Array.isArray(e.requirements) ||
    !e.params
  )
    throw Error("Некорректная модель оценки");
  for (const key of [
    "files",
    "links",
    "jira",
    "commits",
    "suggestions",
    "history",
    "changes",
    "licenses",
    "scenarios",
  ])
    if (!Array.isArray(e[key]))
      throw Error("В модели отсутствует массив " + key);
  for (const item of [
    ...e.stages,
    ...e.requirements,
    ...e.files,
    ...e.scenarios,
    ...e.suggestions,
    ...e.stages.flatMap((s) => (Array.isArray(s.works) ? s.works : [])),
  ])
    if (typeof item.id !== "string" || !/^[A-Za-z0-9_-]{1,200}$/.test(item.id))
      throw Error("Некорректный идентификатор в модели");
  for (const st of e.stages) {
    if (
      typeof st.name !== "string" ||
      !Array.isArray(st.works) ||
      !Array.isArray(st.links)
    )
      throw Error("Некорректный этап");
    for (const w of st.works)
      if (
        typeof w.name !== "string" ||
        !Array.isArray(w.hours) ||
        w.hours.length !== 11 ||
        !Array.isArray(w.requirements) ||
        !Array.isArray(w.links) ||
        !Array.isArray(w.commits) ||
        !Array.isArray(w.jira)
      )
        throw Error("Некорректная работа");
  }
  return e;
}
export function workbook(e, kb, raw) {
  const x = X(),
    wb = x.utils.book_new(),
    r = calculate(e, kb),
    dev = e.type === "development",
    expert = dev ? "Экспертная оценка проекта" : "Экспертная оценка",
    summary = dev ? "Свод по проекту для продавца" : "Свод для продавца";
  const rows = [
    [
      "Этап",
      "Работа",
      "Пункты ТЗ",
      ...(dev
        ? [
            "Документирование",
            "Дизайн",
            "Аналитика",
            "Архитектура",
            "ИБ",
            "Front",
            "Back",
            "Багофикс",
            "НТ АТ",
            "Тестирование",
            "Ретест",
          ]
        : ["DevOps", "Документирование", "Аналитика", "НТ"]),
      "Часы",
      "Стоимость без НДС",
      "Риски, ч",
    ],
  ];
  for (const s of e.stages)
    for (const w of s.works) {
      const h = workHours(w, e, kb);
      rows.push([
        s.name,
        w.name,
        w.requirements
          .map((id) => e.requirements.find((q) => q.id === id)?.number || "")
          .join(", "),
        ...h.directions,
        h.hours,
        h.directions.reduce((a, v, i) => a + v * e.params.rates[i], 0),
        h.risk,
      ]);
    }
  const ws = x.utils.aoa_to_sheet(rows),
    n = dev ? 11 : 4;
  for (let i = 2; i <= rows.length; i++) {
    ws[x.utils.encode_cell({ r: i - 1, c: 3 + n })].f =
      `SUM(D${i}:${x.utils.encode_col(2 + n)}${i})`;
    ws[x.utils.encode_cell({ r: i - 1, c: 4 + n })].f = Array.from(
      { length: n },
      (_, k) => `${x.utils.encode_col(k + 3)}${i}*'Исходные данные'!B${k + 2}`,
    ).join("+");
  }
  x.utils.book_append_sheet(wb, ws, expert);
  const fin = [
    ["Показатель", "Значение"],
    ["Базовые работы", r.baseCost],
    ["Управление процессами", r.managementCost],
    ["Дополнительные работы", r.extraCost],
    ["Себестоимость работ", r.laborCost],
    ["Риски по работам", r.riskCost],
    ["Риски проекта", r.projectRisk],
    ["ГП", r.gp],
    ["Кредит", r.credit],
    ["Полная себестоимость", r.cost],
    ["Лицензии без НДС", r.licenses],
    ["Рентабельность рекомендуемая", e.params.margin],
    ["Рентабельность минимальная", e.params.minMargin],
    ["НДС, %", e.params.vat],
    ["Рекомендуемая цена без НДС", r.recommended.net],
    ["Минимальная цена без НДС", r.minimum.net],
    ["Рекомендуемая цена с НДС + лицензии", r.recommended.sale],
    ["Минимальная цена с НДС + лицензии", r.minimum.sale],
    ["Прибыль рекомендуемая", r.recommended.profit],
    ["Часы всего", r.hours],
    ["Проект", e.name],
    ["Методика", e.method],
  ];
  const fs = x.utils.aoa_to_sheet(fin);
  for (const [a, f] of Object.entries({
    B5: "SUM(B2:B4)",
    B10: "SUM(B5:B9)",
    B15: "B10/(1-B12)",
    B16: "B10/(1-B13)",
    B17: "B15*(1+B14/100)+B11",
    B18: "B16*(1+B14/100)+B11",
    B19: "B15-B10",
  }))
    fs[a].f = f;
  x.utils.book_append_sheet(wb, fs, summary);
  const inputs = [
    ["Направление", "Ставка", "Грейд"],
    ...e.params.rates.map((v, i) => [i + 1, v, e.params.grades[i]]),
    [],
    ["Параметр", "Значение"],
    ...Object.entries(e.params).filter(([, v]) => typeof v === "number"),
  ];
  x.utils.book_append_sheet(
    wb,
    x.utils.aoa_to_sheet(inputs),
    "Исходные данные",
  );
  if (!dev)
    for (const [kind, name] of [
      ["analytics", "Оценка_Аналитика"],
      ["devops", "Оценка_ DevOps"],
      ["testing", "Оценка_НТ"],
      ["documentation", "Оценка_Документирование"],
    ]) {
      const data = [
        [
          "Этап",
          "Работа",
          "Норматив",
          "Сложность",
          "Количество",
          "Множитель",
          "Часы",
          "Риски",
          "Комментарий",
        ],
        ...e.stages.flatMap((s) =>
          s.works
            .filter((w) => w.kind === kind)
            .map((w) => [
              s.name,
              w.name,
              w.normId,
              w.level,
              w.quantity,
              w.factor,
              workHours(w, e, kb).hours,
              w.risk,
              w.comment,
            ]),
        ),
      ];
      x.utils.book_append_sheet(wb, x.utils.aoa_to_sheet(data), name);
    }
  for (const name of [
    "Ставки и роли 7тек пресейл",
    "Справка по шаблону оценки",
  ]) {
    const s = {};
    for (const [a, c] of Object.entries(raw[name] || {})) {
      if (c.v !== null)
        s[a] = { v: c.v, t: typeof c.v === "number" ? "n" : "s" };
    }
    s["!ref"] = "A1:L100";
    x.utils.book_append_sheet(wb, s, name);
  }
  const credit = [
    ["Месяцы", "Коэффициент", "Стоимость кредита"],
    ...Array.from({ length: dev ? 18 : 12 }, (_, i) => {
      const m = i + 1,
        f = dev
          ? ((e.params.annual / 12) * (m + 1)) / 2 + e.params.bank
          : (e.params.annual / 12) * m;
      return [m, f, f * r.laborCost];
    }),
  ];
  x.utils.book_append_sheet(
    wb,
    x.utils.aoa_to_sheet(credit),
    "Кредитная таблица",
  );
  const materials = [
    ["Тип", "Объект", "Содержание"],
    ["Ограничения экспорта", "", exportWarning],
    ...e.requirements.map((q) => ["ТЗ", q.number, JSON.stringify(q)]),
    ...e.stages.flatMap((s) =>
      s.works.map((w) => ["Работа", w.name, JSON.stringify(w)]),
    ),
    ...e.links.map((l) => ["Документация", l.name, JSON.stringify(l)]),
    ...e.jira.map((j) => ["Jira", j.id, JSON.stringify(j)]),
    ...e.commits.map((c) => ["Git", c.hash, JSON.stringify(c)]),
  ];
  x.utils.book_append_sheet(
    wb,
    x.utils.aoa_to_sheet(materials),
    "Связанные материалы",
  );
  const text = JSON.stringify(e),
    chunks = [];
  for (let i = 0; i < text.length; i += 24000)
    chunks.push([text.slice(i, i + 24000)]);
  x.utils.book_append_sheet(
    wb,
    x.utils.aoa_to_sheet([["SA_ESTIMATION_V1"], ...chunks]),
    "Модель SA Portfolio",
  );
  attachFormulas(wb, e, kb, workHours);
  return wb;
}
export function download(e, kb, raw) {
  const wb = workbook(e, kb, raw);
  X().writeFile(
    wb,
    `Оценка_${types[e.type]}_${e.name.replace(/[\\/:*?"<>|]/g, "_")}_${now().slice(0, 10)}_v${e.version}.xlsx`,
  );
}
export async function importExcel(file, kb) {
  if (file.size > 20 * 1024 * 1024) throw Error("Лимит Excel: 20 МБ");
  const x = X(),
    wb = x.read(await file.arrayBuffer(), { type: "array", cellDates: false });
  const model = wb.Sheets["Модель SA Portfolio"];
  let e,
    warnings = [];
  if (model) {
    if (val(model, "A1") !== "SA_ESTIMATION_V1")
      throw Error("Неизвестная версия модели");
    const text = x.utils
      .sheet_to_json(model, { header: 1 })
      .slice(1)
      .map((r) => r[0] || "")
      .join("");
    e = validateModel(JSON.parse(text));
    const expert =
      wb.Sheets[
        e.type === "development"
          ? "Экспертная оценка проекта"
          : "Экспертная оценка"
      ];
    let row = 2;
    for (const st of e.stages)
      for (const w of st.works) {
        if (expert?.["B" + row]) w.name = String(val(expert, "B" + row));
        if (e.type === "development")
          for (let i = 0; i < 11; i++) {
            const c = expert?.[x.utils.encode_col(i + 3) + row];
            if (c && typeof c.v === "number") {
              if (i === 7 && !c.f && c.v !== workHours(w, e, kb).directions[7])
                w.autoBug = false;
              if (
                i === 10 &&
                !c.f &&
                c.v !== workHours(w, e, kb).directions[10]
              )
                w.autoRetest = false;
              w.hours[i] = c.v;
            }
          }
        row++;
      }
    const inputs = wb.Sheets["Исходные данные"];
    if (inputs) {
      e.params.rates = e.params.rates.map((r, i) =>
        typeof val(inputs, "B" + (i + 2)) === "number"
          ? val(inputs, "B" + (i + 2))
          : r,
      );
      for (const row of x.utils.sheet_to_json(inputs, { header: 1 })) {
        if (
          typeof row[0] === "string" &&
          Object.hasOwn(e.params, row[0]) &&
          typeof e.params[row[0]] === "number" &&
          typeof row[1] === "number"
        )
          e.params[row[0]] = row[1];
      }
    }
    if (inputs?.I1) {
      e.params.management = e.params.management.map((v, i) =>
        Number(val(inputs, "I" + (i + 2)) ?? v),
      );
      e.params.managementRates = e.params.managementRates.map((v, i) =>
        Number(val(inputs, "J" + (i + 2)) ?? v),
      );
      e.licenses = e.licenses.map((l, i) => ({
        ...l,
        type: String(val(inputs, "O" + (i + 2)) || l.type),
        term: String(val(inputs, "P" + (i + 2)) || l.term),
        quantity: Number(val(inputs, "Q" + (i + 2)) ?? l.quantity),
        price: Number(val(inputs, "R" + (i + 2)) ?? l.price),
      }));
    }
    if (e.type === "implementation") {
      for (const [kind, name] of [
        ["analytics", "Оценка_Аналитика"],
        ["devops", "Оценка_ DevOps"],
        ["testing", "Оценка_НТ"],
        ["documentation", "Оценка_Документирование"],
      ]) {
        const sheet = wb.Sheets[name];
        let row = 2;
        for (const st of e.stages)
          for (const w of st.works.filter((w) => w.kind === kind)) {
            if (sheet?.["B" + row]) {
              w.name = String(val(sheet, "B" + row));
              w.normId = String(val(sheet, "C" + row) || "");
              w.level = Number(val(sheet, "D" + row) || 0);
              w.quantity = Number(val(sheet, "E" + row) ?? 1);
              w.factor = Number(val(sheet, "F" + row) ?? 1);
              w.risk = Number(val(sheet, "H" + row) || 0);
              w.comment = String(val(sheet, "I" + row) || "");
              const norm = kb[kind].find((n) => n.id === w.normId);
              let expected =
                kind === "analytics"
                  ? norm?.levels?.[w.level]?.hours
                  : kind === "devops"
                    ? norm?.[e.infrastructure.kind]
                    : undefined;
              if (
                kind === "devops" &&
                norm?.row === 9 &&
                e.infrastructure.os === "AstraLinux"
              )
                expected *= 3;
              if (
                kind === "devops" &&
                ((norm?.row === 26 && e.infrastructure.ci === false) ||
                  ([16, 17, 18, 19, 20].includes(norm?.row) &&
                    e.infrastructure.monitoring === false))
              )
                expected = 0;
              const edited = val(sheet, "J" + row);
              if (
                typeof edited === "number" &&
                (expected === undefined || edited !== expected)
              ) {
                w.normId = "";
                w.manualHours = edited;
              } else if (!w.normId) {
                const total = Number(val(sheet, "G" + row) || 0);
                w.manualHours =
                  w.quantity * w.factor ? total / (w.quantity * w.factor) : 0;
              }
            }
            row++;
          }
      }
    }
    calculate(e, kb);
    warnings.push(
      "Модель восстановлена; часы разработки, ставки, финансовые параметры и строки калькуляторов прочитаны из видимых листов. Итоги будут пересчитаны.",
    );
  } else {
    const type = wb.SheetNames.some(
      (n) => n.trim() === "Экспертная оценка проекта",
    )
      ? "development"
      : wb.SheetNames.includes("Оценка_Аналитика")
        ? "implementation"
        : null;
    if (!type)
      throw Error("Файл не соответствует шаблонам разработки или внедрения");
    e = create(type, kb);
    e.name = file.name.replace(/\.xlsx?$/i, "");
    const dev = type === "development",
      s =
        wb.Sheets[
          wb.SheetNames.find(
            (n) =>
              n.trim() ===
              (dev ? "Экспертная оценка проекта" : "Экспертная оценка"),
          )
        ],
      input = wb.Sheets["Исходные данные"];
    if (dev) {
      let st = stage("Импортированные работы");
      for (let r = 2; r <= 67; r++) {
        const name = val(s, "A" + r);
        if (!name) continue;
        if (/^Этап|^Организационные/i.test(name)) {
          st = stage(name);
          e.stages.push(st);
          continue;
        }
        if (!e.stages.includes(st)) e.stages.push(st);
        const w = work(String(name));
        w.hours = Array.from(
          { length: 11 },
          (_, i) => Number(val(s, x.utils.encode_col(i + 3) + r)) || 0,
        );
        w.autoBug = !!s["K" + r]?.f;
        w.autoRetest = !!s["N" + r]?.f;
        w.comment = String(val(s, "C" + r) || "");
        w.source = "Импорт Excel";
        st.works.push(w);
      }
      e.params.rates = Array.from({ length: 11 }, (_, i) =>
        Number(
          val(input, x.utils.encode_col(i + 1) + "30") ?? e.params.rates[i],
        ),
      );
      e.params.bug = Number(val(s, "K69") ?? 0.3);
      e.params.retest = Number(val(s, "N69") ?? 0.1);
    } else {
      for (const [kind, name] of [
        ["analytics", "Оценка_Аналитика"],
        ["devops", "Оценка_ DevOps"],
        ["testing", "Оценка_НТ"],
        ["documentation", "Оценка_Документирование"],
      ]) {
        const sheet = wb.Sheets[name],
          st = stage(name);
        if (!sheet) {
          warnings.push("Отсутствует лист " + name);
          continue;
        }
        if (kind === "analytics") {
          for (const norm of kb.analytics) {
            if (norm.levels.length) {
              for (let l = 0; l < norm.levels.length; l++) {
                const row = norm.levels[l].row;
                const qty =
                  (Number(val(sheet, "G" + row)) || 0) +
                  (Number(val(sheet, "H" + row)) || 0);
                if (qty) {
                  const w = work(norm.name, kind);
                  Object.assign(w, {
                    normId: norm.id,
                    level: l,
                    quantity: qty,
                    risk: Number(val(sheet, "J" + row)) || 0,
                  });
                  if (
                    typeof val(sheet, "F" + row) === "number" &&
                    val(sheet, "F" + row) !== norm.levels[l].hours
                  ) {
                    w.normId = "";
                    w.manualHours = val(sheet, "F" + row);
                    w.source = "Норматив изменён в импортированном Excel";
                  }
                  st.works.push(w);
                }
              }
            } else {
              const h = ["F", "G", "H"].reduce(
                (s, c) => s + (Number(val(sheet, c + norm.row)) || 0),
                0,
              );
              if (h) {
                const w = work(norm.name, kind);
                w.manualHours = h;
                w.risk = Number(val(sheet, "J" + norm.row)) || 0;
                st.works.push(w);
              }
            }
          }
        } else if (kind === "devops") {
          const single = kb.devops.some(
              (n) =>
                Number(val(sheet, "B" + n.row)) *
                  Number(val(sheet, "C" + n.row)) >
                0,
            ),
            ha = kb.devops.some(
              (n) =>
                Number(val(sheet, "D" + n.row)) *
                  Number(val(sheet, "E" + n.row)) >
                0,
            );
          e.infrastructure.kind = ha && !single ? "ha" : "single";
          if (single && ha)
            warnings.push(
              "В Excel заполнены оба варианта DevOps. Выбран неотказоустойчивый; измените тип инфраструктуры при необходимости.",
            );
          for (const norm of kb.devops) {
            const w = work(norm.name, kind);
            w.normId = norm.id;
            w.quantity =
              Number(
                val(
                  sheet,
                  (e.infrastructure.kind === "ha" ? "E" : "C") + norm.row,
                ),
              ) || 0;
            st.works.push(w);
          }
          e.params.support = Number(val(sheet, "F27") ?? 0.05);
        } else
          for (const norm of kb[kind]) {
            const w = work(norm.name, kind);
            w.manualHours = Number(val(sheet, "D" + norm.row)) || 0;
            w.risk = Number(val(sheet, "E" + norm.row)) || 0;
            w.comment = String(val(sheet, "C" + norm.row) || "");
            st.works.push(w);
          }
        if (kind === "analytics") {
          st.works.forEach((w) => (w.risk = 0));
          for (let row = 2; row < 140; row++) {
            const c = sheet["J" + row];
            if (typeof c?.v === "number" && c.v !== 0 && !c.f) {
              const w = work("Риски аналитики · строка " + row, "analytics");
              w.risk = c.v;
              w.source = "Импорт Excel";
              st.works.push(w);
            }
          }
        }
        if (
          kind === "devops" &&
          typeof val(sheet, "F30") === "number" &&
          val(sheet, "F30") !== 0
        ) {
          const w = work("Риски DevOps", "devops");
          w.risk = val(sheet, "F30");
          st.works.push(w);
        }
        e.stages.push(st);
      }
      e.params.rates = Array.from({ length: 4 }, (_, i) =>
        Number(
          val(input, x.utils.encode_col(i + 2) + "28") ?? e.params.rates[i],
        ),
      );
    }
    const map = dev
      ? {
          months: "K72",
          risk: "K73",
          gp: "K74",
          vat: "K75",
          annual: "K76",
          margin: "H88",
          minMargin: "M88",
        }
      : {
          months: "J9",
          risk: "J10",
          gp: "J11",
          vat: "J13",
          annual: "J14",
          margin: "H21",
          minMargin: "L21",
        };
    for (const [k, a] of Object.entries(map))
      if (typeof val(s, a) === "number") e.params[k] = val(s, a);
    const start = dev ? 72 : 9;
    for (let j = 0; j < e.params.management.length; j++) {
      e.params.management[j] = Number(
        val(s, "C" + (start + j)) ?? e.params.management[j],
      );
      e.params.managementRates[j] = Number(
        val(s, "B" + (start + j)) ?? e.params.managementRates[j],
      );
    }
    if (!dev && typeof val(s, "H33") === "number" && val(s, "H33") > 0)
      e.licenses = [
        {
          type: "Стандарт",
          term: "Бессрочная",
          quantity: 1,
          price: val(s, "H33"),
        },
      ];
    warnings.push(
      "Импорт исходного шаблона: кэш итогов не используется; формулы пересчитаны. Проверьте лицензии, риски аналитики и нестандартные добавленные строки.",
    );
  }
  e.id = uid();
  e.created = now();
  e.updated = now();
  e.status = "Требуется пересчёт";
  e.version = 1;
  e.result = null;
  e.history = [];
  return {
    estimate: e,
    warnings: [...warnings, ...kb.warnings],
    sheets: wb.SheetNames,
  };
}
