import { directions, managementLabels } from "./model.mjs";
import { workHours } from "./calculation.mjs";
import {
  esc,
  fmt,
  money,
  date,
  btn,
  input,
  area,
  select,
  linksHTML,
} from "./ui.mjs";
export const blocks = [
  "Общая информация",
  "Материалы и требования",
  "Этапы и состав работ",
  "Исходные данные",
  "Итоговый расчёт",
];
export function editor(e, block, kb) {
  return `<div class="toolbar"><div>${btn("registry", "К реестру")} <strong>${esc(e.name)}</strong> <span class="badge">${e.status}</span> <span class="muted">v${e.version} · ${date(e.updated)}</span></div>${btn("assistant", "ИИ-ассистент")}</div><nav class="steps">${blocks.map((b, i) => btn("block", b, i, i === block ? "active" : "")).join("")}</nav>${e.result && e.status === "Требуется пересчёт" ? '<p class="warning">Исходные данные изменены. Предыдущие результаты неактуальны — выполните пересчёт.</p>' : ""}${[general, materials, composition, settings, results][block](e, kb)}`;
}
function general(e) {
  return `<section class="panel grid">${input("Наименование проекта", "name", e.name)}${input("Заказчик", "customer", e.customer)}${input("Ответственный", "author", e.author)}${input("Длительность, месяцев", "params.months", e.params.months, "number")}${input("Версия", "version", e.version, "number")}${area("Описание проекта", "description", e.description)}${area("Ограничения проекта", "constraints", e.constraints || "")}</section><section class="panel">${linksHTML(e.links, "estimate")}${btn("analyze-docs", "Проанализировать документацию")}</section>${e.type === "development" ? `<section class="panel"><h3>Задачи Jira <span class="badge">mock</span></h3><div class="row-actions"><input id="jira-key" placeholder="INTEGRA-1250 или ссылка" value="${esc(e.jiraKey || "")}">${btn("jira", "Получить данные из Jira")}${btn("manual-jira", "Добавить задачу вручную")}</div>${e.jira.map((j) => `<details><summary>${esc(j.id)} · ${esc(j.type)} · ${esc(j.name)}</summary><pre>${esc(JSON.stringify(j, null, 2))}</pre>${btn("jira-propose", "Предложить работу", j.id)}</details>`).join("")}</section>` : ""}`;
}
function materials(e) {
  return `<section class="panel"><h3>Исходные материалы</h3><div class="drop" id="drop">Перетащите файлы сюда или <label>Выберите файлы<input id="source-files" type="file" multiple></label><small>Текст и Excel читаются локально. Для PDF, DOCX и изображений — только демонстрационный анализ. Бинарные файлы не сохраняются.</small></div><div class="toolbar">${btn("analyze-files", "Проанализировать с помощью ИИ", "", "primary")}${btn("manual-requirement", "Добавить требование вручную")}</div><div class="table-wrap"><table><thead><tr><th>Файл</th><th>Тип / Размер</th><th>Дата</th><th>Статус</th><th>Требований</th><th>Действия</th></tr></thead><tbody>${e.files.map((f) => `<tr><td>${esc(f.name)}</td><td>${esc(f.type)} · ${fmt(f.size)} байт</td><td>${date(f.uploaded)}</td><td>${esc(f.status)}</td><td>${e.requirements.filter((r) => r.file === f.id).length}</td><td>${btn("reanalyze", "Повторить анализ", f.id)}${btn("remove-file", "Удалить", f.id)}</td></tr>`).join("")}</tbody></table></div></section><section class="panel"><div class="toolbar"><h3>Требования · ${e.requirements.length}</h3>${btn("link-requirements", "Добавить выбранные в оценку")}</div><p class="muted">Демонстрационный анализ ИИ. Локально извлечённый текст отмечен отдельно; классификация и предложения требуют проверки.</p>${e.requirements
    .map((r) => {
      const linked = e.stages
        .flatMap((s) => s.works)
        .filter((w) => w.requirements.includes(r.id));
      return `<article class="proposal"><div class="row-actions"><input type="checkbox" data-requirement="${r.id}" aria-label="Выбрать требование ${esc(r.number)}" ${r.excluded ? "disabled" : ""}><strong>${esc(r.number)}. ${esc(r.name)}</strong><span class="badge">${r.excluded ? "Исключено" : linked.length ? "Учтено: " + linked.length + " работ" : "Не привязано"}</span></div><p>${esc(r.description)}</p><small>${esc(r.type)} · ${esc(e.files.find((f) => f.id === r.file)?.name || "Ручной ввод")} · ${esc(r.section)} · ${esc(r.source)}<br>Этап: ${esc(r.stage || "не выбран")} · Работа: ${esc(r.workType || "не выбрана")}</small><p>${linked.map((w) => esc(w.name)).join(", ")}</p>${btn("edit-requirement", "Изменить", r.id)} ${btn("exclude-requirement", r.excluded ? "Вернуть" : "Исключить", r.id)}</article>`;
    })
    .join("")}</section>`;
}
function composition(e, kb) {
  return `${
    e.type === "implementation"
      ? `<section class="panel"><h3>Инфраструктура</h3><div class="grid">${select(
          "Тип",
          "infrastructure.kind",
          e.infrastructure.kind,
          [
            ["single", "Неотказоустойчивая"],
            ["ha", "Отказоустойчивая"],
          ],
        )}${select("ОС", "infrastructure.os", e.infrastructure.os, ["Ubuntu", "AstraLinux", "Другая"])}${input("Виртуальных машин (справочно)", "infrastructure.vms", e.infrastructure.vms, "number")}${input("Узлов (справочно)", "infrastructure.nodes", e.infrastructure.nodes, "number")}${input("Окружений (справочно)", "infrastructure.environments", e.infrastructure.environments, "number")}${input("Параметры кластера", "infrastructure.cluster", e.infrastructure.cluster)}${select(
          "Настройка CI/CD",
          "infrastructure.ci",
          e.infrastructure.ci,
          [
            ["true", "Нужна"],
            ["false", "Не нужна"],
          ],
        )}${select(
          "Настройка мониторинга",
          "infrastructure.monitoring",
          e.infrastructure.monitoring,
          [
            ["true", "Нужна"],
            ["false", "Не нужна"],
          ],
        )}</div><p class="muted">Количество ВМ и окружений фиксируется для контекста. Множитель каждой работы задаётся явно, чтобы избежать двойного учёта. AstraLinux: установка Kubernetes ×3 по примечанию Excel.</p><h3>Интеграционные сценарии</h3>${e.scenarios.map((s) => `<p>${esc(s.name)} · ${esc(s.source)} → ${esc(s.target)} · ${esc(s.protocols)} ${btn("edit-scenario", "Изменить", s.id)}${btn("delete-scenario", "Удалить", s.id)}</p>`).join("")}${btn("add-scenario", "Добавить сценарий")}</section>`
      : ""
  }<div class="toolbar">${btn("add-stage", "Добавить этап", "", "primary")}<span class="muted">${e.type === "development" ? "Редактируйте часы в ячейках. Багофикс и ретест рассчитываются автоматически, пока не переопределены." : "Четыре калькулятора: Аналитика, DevOps, Документирование, НТ. Норматив × количество × множитель; риски отдельно."}</span></div>${
    e.stages
      .map((s) => {
        let rr;
        try {
          rr = s.works.map((w) => workHours(w, e, kb));
        } catch {
          rr = s.works.map(() => ({ hours: 0, directions: [] }));
        }
        return `<section class="panel stage"><div class="stage-head">${btn("collapse", s.collapsed ? "＋" : "−", s.id)}<h3>${esc(s.name)}</h3><small>${s.works.length} работ · ${fmt(rr.reduce((a, r) => a + r.hours, 0))} ч · ${money(rr.reduce((a, r) => a + r.directions.reduce((b, h, i) => b + h * e.params.rates[i], 0), 0))}</small>${btn("rename-stage", "Название", s.id)}${btn("up-stage", "Выше", s.id)}${btn("down-stage", "Ниже", s.id)}${btn("copy-stage", "Копия", s.id)}${btn("delete-stage", "Удалить", s.id)}</div>${s.collapsed ? "" : `<div class="table-wrap"><table><thead><tr><th>Работа</th>${(e.type === "development" ? directions : ["Калькулятор", "Сложность / норматив", "Количество", "Множитель", "Часы вручную", "Риски, ч"]).map((t) => `<th>${t}</th>`).join("")}<th>Итого, ч</th><th>Стоимость</th><th>Связи</th><th></th></tr></thead><tbody>${s.works.map((w, wi) => `<tr><td class="sticky-name"><input class="work-name" data-work="${w.id}" data-field="name" value="${esc(w.name)}"><br><small>${esc(w.source)}</small></td>${e.type === "development" ? rr[wi].directions.map((h, i) => `<td><input class="hours" aria-label="${esc(directions[i])}" type="number" min="0" step="any" data-work="${w.id}" data-field="hours.${i}" value="${h}">${(i === 7 && w.autoBug) || (i === 10 && w.autoRetest) ? "<small>авто</small>" : ""}</td>`).join("") : `<td>${esc({ analytics: "Аналитика", devops: "DevOps", documentation: "Документирование", testing: "НТ" }[w.kind])}</td><td>${esc(kb[w.kind]?.find((n) => n.id === w.normId)?.levels?.[w.level]?.label || "Ручной ввод / DevOps")}${btn("norm", "Выбрать", w.id)}</td>${["quantity", "factor", "manualHours", "risk"].map((k) => `<td><input class="hours" type="number" min="0" step="any" data-work="${w.id}" data-field="${k}" value="${w[k]}" ${k === "manualHours" && ((w.kind === "devops" && w.normId) || kb[w.kind]?.find((n) => n.id === w.normId)?.levels?.length) ? "disabled" : ""}></td>`).join("")}`}<td>${fmt(rr[wi].hours)}</td><td>${money(rr[wi].directions.reduce((a, h, i) => a + h * e.params.rates[i], 0))}</td><td>${w.requirements.length ? '<span class="pill">ТЗ ' + w.requirements.length + "</span>" : "Нет ТЗ"}<br>${w.justification ? "Обосновано" : "Нет обоснования"}</td><td>${btn("work-detail", "Подробнее", w.id)}${btn("delete-work", "Удалить", w.id)}</td></tr>`).join("")}</tbody></table></div><div class="toolbar">${btn("add-work", "Добавить работу", s.id)}${btn("stage-links", "Материалы этапа", s.id)}</div>`}</section>`;
      })
      .join("") ||
    '<div class="empty">Добавьте первый этап и состав работ.</div>'
  }`;
}
function settings(e, kb) {
  const p = e.params,
    dirs =
      e.type === "development"
        ? directions
        : ["DevOps", "Документирование", "Аналитика", "НТ"];
  return `<section class="panel"><h3>Методика ${esc(e.method)} · ставки от ${kb.ratesDate}</h3><details><summary>Замечания к исходным шаблонам и принятые исправления</summary>${kb.warnings.map((w) => `<p class="warning">${esc(w)}</p>`).join("")}</details><div class="grid">${Object.entries(
    {
      months: "Длительность, месяцев",
      risk: "Риски проекта, доля",
      gp: "ГП, доля",
      vat: "НДС, %",
      annual: "Годовая кредитная ставка, доля",
      bank: "Комиссия банка (разработка), доля",
      margin: "Рекомендуемая рентабельность, доля",
      minMargin: "Минимальная рентабельность, доля",
      extraHours: "Дополнительные часы",
      extraRate: "Ставка дополнительных работ",
      ...(e.type === "development"
        ? {
            bug: "Багофикс / Front + Back, доля",
            retest: "Ретест / тестирование, доля",
          }
        : { support: "Поддержка DevOps / аналитика + НТ, доля" }),
    },
  )
    .map(([k, l]) => input(l, "params." + k, p[k], "number"))
    .join(
      "",
    )}</div></section><section class="panel"><h3>Ставки и грейды</h3><div class="table-wrap"><table><thead><tr><th>Направление</th><th>Грейд</th><th>Себестоимость, ₽/ч</th><th>Из справочника</th></tr></thead><tbody>${dirs.map((d, i) => `<tr><td>${d}</td><td>${input("", "params.grades." + i, p.grades[i])}</td><td>${input("", "params.rates." + i, p.rates[i], "number")}</td><td><select data-role-index="${i}"><option value="">Выбрать роль / грейд</option>${kb.roles.map((r, j) => `<option value="${j}">${esc(r.name)} · ${r.rate}</option>`).join("")}</select></td></tr>`).join("")}</tbody></table></div><h3>Управление процессами</h3><div class="grid">${managementLabels[e.type].map((l, i) => `<div>${input(l + " · доля", "params.management." + i, p.management[i], "number")}${input("Ставка, ₽/ч", "params.managementRates." + i, p.managementRates[i], "number")}</div>`).join("")}</div></section><section class="panel"><h3>Лицензии · НДС не облагаются</h3>${e.licenses.map((l, i) => `<div class="toolbar">${select("Тип", `licenses.${i}.type`, l.type, ["Стандарт", "Кластер", "Узел"])}${select("Срок", `licenses.${i}.term`, l.term, ["Бессрочная", "1 год"])}${input("Количество", `licenses.${i}.quantity`, l.quantity, "number")}${input("Цена за единицу", `licenses.${i}.price`, l.price, "number")}${btn("license-default", "Цена из шаблона", i)}${btn("delete-license", "Удалить", i)}</div>`).join("")}${btn("add-license", "Добавить лицензию")}</section><details class="panel"><summary>Локальная база знаний: нормативы и справка</summary><input id="kb-search" placeholder="Поиск по справочнику"><div id="kb-items">${kb.analytics.map((n) => `<p data-kb>${esc(n.name)}: ${n.levels.map((l) => esc(l.label) + " — " + l.hours + " ч").join("; ") || "Норматив отсутствует — ручной ввод"}</p>`).join("")}</div></details>`;
}
function results(e) {
  const r = e.result;
  if (!r)
    return '<section class="panel empty">Нажмите «Рассчитать», чтобы получить финансовый результат.</section>';
  const prev = e.history.length > 1 ? e.history.at(-2).result : null;
  return `<div class="stats">${[
    ["Общие трудозатраты", fmt(r.hours) + " ч"],
    ["Полная себестоимость", money(r.cost)],
    ["Лицензии", money(r.licenses)],
    ["Рекомендуемая цена", money(r.recommended.sale)],
    ["Минимальная цена", money(r.minimum.sale)],
  ]
    .map(
      ([l, v]) =>
        `<div class="stat"><small>${l}</small><strong>${v}</strong></div>`,
    )
    .join(
      "",
    )}</div>${prev ? `<p class="warning">Изменение к предыдущему расчёту: часы ${fmt(r.hours - prev.hours)}; себестоимость ${money(r.cost - prev.cost)}; рентабельность ${fmt((r.recommended.margin - prev.recommended.margin) * 100)} п.п.</p>` : ""}<div class="result-grid">${[
    ["Рекомендуемый", r.recommended],
    ["Минимальный", r.minimum],
  ]
    .map(
      ([name, s]) =>
        `<section class="panel"><h3>${name} сценарий</h3><p>Цена работ без НДС: <strong>${money(s.net)}</strong></p><p>НДС: ${money(s.vat)}</p><p>Лицензии без НДС: ${money(r.licenses)}</p><p>Итого: <strong>${money(s.sale)}</strong></p><p>Прибыль от работ: ${money(s.profit)} · Рентабельность работ: ${fmt(s.margin * 100)}%</p></section>`,
    )
    .join(
      "",
    )}</div><section class="panel">${input("Предлагаемая стоимость договора с НДС и лицензиями (0 — не задана)", "params.offered", e.params.offered, "number")}${r.offered ? `<p>Прибыль: ${money(r.offered.profit)} · Рентабельность работ: ${fmt(r.offered.margin * 100)}%</p>` : ""}<p class="muted">После изменения цены нажмите «Рассчитать». Лицензии исключаются из базы расчёта рентабельности работ.</p></section><section class="panel"><details open><summary>Откуда берётся себестоимость</summary><p>Базовые часы: ${fmt(r.baseHours)} · Управление: ${fmt(r.managementHours)} · Риски: ${fmt(r.riskHours)} · Дополнительные: ${fmt(e.params.extraHours)}</p><table><tbody>${Object.entries(
    {
      baseCost: "Работы: часы × ставки",
      managementCost: "Управление процессами",
      extraCost: "Дополнительные часы × ставка",
      riskCost: "Дополнительные часы рисков × ставки",
      projectRisk: "Риски проекта: себестоимость работ × доля",
      gp: "ГП: себестоимость работ × доля",
      credit: "Кредит: себестоимость работ × коэффициент",
      cost: "Полная себестоимость",
    },
  )
    .map(([k, l]) => `<tr><td>${l}</td><td>${money(r[k])}</td></tr>`)
    .join(
      "",
    )}</tbody></table><p>Кредитный коэффициент: ${fmt(r.creditFactor * 100)}%. ${e.type === "development" ? "Годовая ставка / 12 × (месяцы + 1) / 2 + комиссия банка." : "Годовая ставка / 12 × месяцы (колонка D кредитной таблицы внедрения)."}</p><p>Цена без НДС = полная себестоимость / (1 − целевая рентабельность). НДС применяется только к работам.</p></details></section><section class="panel"><h3>Базовые часы работ по этапам</h3><p class="muted">Без управления, дополнительных часов, рисков и поддержки DevOps.</p>${bars(r.stages.map((s) => [s.name, s.hours]))}<h3>Трудозатраты по направлениям</h3>${bars(r.directions.map((h, i) => [(e.type === "development" ? directions : ["DevOps", "Документирование", "Аналитика", "НТ"])[i], h]))}<h3>Структура себестоимости</h3>${bars(
    [
      ["Работы", r.baseCost],
      ["Управление", r.managementCost],
      ["Риски", r.riskCost + r.projectRisk],
      ["Кредит", r.credit],
      ["ГП", r.gp],
      ["Доп. работы", r.extraCost],
    ],
  )}</section><section class="panel"><h3>История расчётов</h3>${e.history.map((h, i) => `<details><summary>Расчёт ${i + 1} · ${date(h.date)} · ${money(h.result.recommended.sale)}</summary><pre>${esc(JSON.stringify(h.result, null, 2))}</pre></details>`).join("")}</section>`;
}
function bars(items) {
  const max = Math.max(1, ...items.map((x) => x[1]));
  return items
    .filter((x) => x[1])
    .map(
      ([l, v]) =>
        `<div class="bar-row"><span>${esc(l)}</span><div><div class="bar" style="width:${(v / max) * 100}%"></div></div><span>${fmt(v)}</span></div>`,
    )
    .join("");
}
