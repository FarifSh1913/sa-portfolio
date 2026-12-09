import { create, stage, work, stages, uid, now, types } from "./model.mjs";
import { calculate } from "./calculation.mjs";
import * as storage from "./storage.mjs";
import * as mock from "./mocks.mjs";
import * as excel from "./excel.mjs";
import { demo } from "./demo.mjs";
import { registry } from "./registry.mjs";
import { editor } from "./editor.mjs";
import { esc, btn, input, area, select, options, linksHTML } from "./ui.mjs";
const $ = (id) => document.getElementById(id);
let kb,
  state,
  block = 0,
  busy = false,
  imported = null,
  scope = null,
  modalWork = null,
  raw = {},
  filter = { search: "", status: "", sort: "updated", desc: true, page: 0 };
const current = () =>
  state.estimates.find((e) => e.id === state.open[state.type]);
const findWork = (id) =>
  current()
    .stages.flatMap((s) => s.works)
    .find((w) => w.id === id);
function notice(text, error = false) {
  $("notice").textContent = text;
  $("notice").className = error ? "error" : text ? "warning" : "";
  if (error && $("modal").open) {
    let n = $("modal-error");
    if (!n) {
      n = document.createElement("p");
      n.id = "modal-error";
      n.className = "error";
      n.setAttribute("role", "alert");
      $("modal-body").prepend(n);
    }
    n.textContent = text;
  }
}
function persist() {
  try {
    storage.save(state);
    return true;
  } catch (e) {
    notice(e.message, true);
    return false;
  }
}
function touch(message = "Изменение данных") {
  const e = current();
  if (e) {
    e.updated = now();
    e.status = e.result ? "Требуется пересчёт" : "Черновик";
    e.changes.push({ date: e.updated, message });
    if (e.changes.length > 200) e.changes.shift();
  }
  persist();
}
function render() {
  if (!state) return;
  $("types").innerHTML = Object.entries(types)
    .map(([t, n]) =>
      btn(
        "type",
        "Оценка " + (t === "development" ? "разработки" : "внедрения"),
        t,
        state.type === t ? "active" : "",
      ),
    )
    .join("");
  const e = current();
  $("app").innerHTML = e ? editor(e, block, kb) : registry(state, filter);
  $("actions").innerHTML = e
    ? `<span class="muted">Методика ${esc(e.method)} · автосохранение черновика</span>${btn("calculate", busy ? "Расчёт…" : "Рассчитать", "", "primary")}${btn("save", "Сохранить оценку")}${btn("export", "Выгрузить Excel", e.id)}`
    : "";
  if (!e) $("assistant").hidden = true;
  else if (!$("assistant").hidden) proposals();
}
function modal(title, html) {
  $("modal-title").textContent = title;
  $("modal-body").innerHTML = html;
  if (!$("modal").open) $("modal").showModal();
}
function close() {
  $("modal").close();
  modalWork = null;
}
function set(obj, path, value) {
  const parts = path.split(".");
  if (parts.some((x) => ["__proto__", "prototype", "constructor"].includes(x)))
    throw Error("Некорректное поле");
  let target = obj;
  for (const p of parts.slice(0, -1)) {
    if (target[p] === undefined) target[p] = {};
    target = target[p];
  }
  target[parts.at(-1)] = value;
}
function getLinks(id) {
  const e = current();
  return id === "estimate"
    ? e
    : e.stages.find((s) => s.id === id) || findWork(id);
}
async function run(task) {
  if (busy) return;
  busy = true;
  document.body.setAttribute("aria-busy", "true");
  try {
    await task();
  } catch (e) {
    notice(e.message, true);
  } finally {
    busy = false;
    document.body.setAttribute("aria-busy", "false");
    render();
  }
}
function proposals() {
  const e = current();
  $("assistant-body").innerHTML =
    `<div class="row-actions">${["Сформировать состав работ", "Оценить трудозатраты", "Найти похожие проекты", "Проверить полноту оценки", "Найти неучтённые требования", "Предложить риски", "Объяснить расчёт"].map((a) => btn("ai-action", a, a)).join("")}</div><p>${btn("apply-selected", "Применить выбранные")}</p>${
      e.suggestions
        .map(
          (p) =>
            `<article class="proposal"><label class="check"><input type="checkbox" data-proposal="${p.id}" ${p.selected ? "checked" : ""} ${p.applied || p.rejected ? "disabled" : ""}>${esc(p.title)}</label><p>${esc(p.description)}</p><p><small>Источник: ${esc(p.source)}<br>Обоснование: ${esc(p.reason)}</small></p><p>Изменение: ${p.action === "work" ? esc(p.name) + " · " + p.hours + " ч (демо)" : p.action === "stage" ? "Новый этап и три работы без часов" : p.action === "risk" ? "Добавить 8 дополнительных часов рисков (демо)" : "Добавить заметку в историю оценки"}</p>${
              p.action === "work" && !p.applied && !p.rejected
                ? `<label>Куда применить<select data-proposal-target="${p.id}">${options([["", "Создать новую работу"], ...e.stages.flatMap((s) => s.works.map((w) => [w.id, s.name + " · " + w.name]))], p.targetWork || "")}</select></label><label>Этап для новой работы<select data-proposal-stage="${p.id}">${options(
                    e.stages.map((s) => [s.id, s.name]),
                    p.stage || e.stages[0]?.id,
                  )}</select></label>`
                : ""
            }${p.applied ? "Применено" : p.rejected ? "Отклонено" : btn("apply-proposal", "Применить", p.id) + btn("reject-proposal", "Отклонить", p.id)}</article>`,
        )
        .join("") || "<p>Выберите действие.</p>"
    }`;
}
function apply(p) {
  if (p.applied || p.rejected) return;
  const e = current();
  if (p.action === "work") {
    if (!e.stages.length) e.stages.push(stage(stages[2]));
    const w = p.targetWork
      ? findWork(p.targetWork)
      : work(p.name, e.type === "development" ? "development" : "analytics");
    if (e.type === "development")
      w.hours[
        p.direction === "Frontend" ? 5 : p.direction === "Backend" ? 6 : 9
      ] += p.hours;
    else {
      if (w.normId)
        throw Error(
          "Для применения часов к нормативной работе сначала переключите её на ручной ввод.",
        );
      w.manualHours += p.hours;
    }
    w.source = p.source;
    w.justification = p.reason;
    if (p.requirement && !w.requirements.includes(p.requirement))
      w.requirements.push(p.requirement);
    if (p.jira && !w.jira.some((j) => j.id === p.jira.id)) w.jira.push(p.jira);
    if (!p.targetWork)
      (e.stages.find((s) => s.id === p.stage) || e.stages[0]).works.push(w);
  } else if (p.action === "stage") {
    const s = stage(p.name);
    s.works = [
      "Проверка контрактов интеграции",
      "Обработка ошибок и восстановление",
      "Приёмочные испытания",
    ].map((n) => {
      const w = work(n, e.type === "development" ? "development" : "analytics");
      w.source = p.source;
      w.justification = p.reason;
      return w;
    });
    e.stages.push(s);
  } else if (p.action === "risk") {
    if (e.type === "implementation") {
      const w = e.stages.flatMap((s) => s.works)[0];
      if (w) w.risk += 8;
      else throw Error("Добавьте работу для рисков");
    } else e.params.extraHours += 8;
  } else
    e.changes.push({ date: now(), message: p.title + ": " + p.description });
  p.applied = true;
  touch("Применено предложение: " + p.title);
}
async function analyze(files) {
  const owner = current();
  const requirements = await mock.analyzeFiles(files, notice);
  for (const f of files) {
    const existing = owner.requirements.filter((r) => r.file === f.id);
    const linked = existing.some((r) =>
      owner.stages.some((s) =>
        s.works.some((w) => w.requirements.includes(r.id)),
      ),
    );
    if (linked) {
      notice(
        "Повторный анализ: существующие связанные требования сохранены. Новые совпадения не добавлены.",
      );
    }
    const names = new Set(existing.map((r) => r.name));
    owner.requirements.push(
      ...requirements.filter((r) => r.file === f.id && !names.has(r.name)),
    );
    f.status = "Обработан (демо)";
  }
  touch("Анализ материалов");
  notice(
    "Демонстрационный анализ завершён. Проверьте требования перед применением.",
  );
  render();
}
async function addFiles(files) {
  const e = current();
  for (const f of files) {
    if (f.size > 20 * 1024 * 1024) {
      notice("Файл " + f.name + " превышает 20 МБ", true);
      continue;
    }
    let text = "";
    if (/\.(txt|md|csv|json)$/i.test(f.name))
      text = (await f.text()).slice(0, 100000);
    if (/\.xlsx?$/i.test(f.name)) {
      const wb = XLSX.read(await f.arrayBuffer());
      text = wb.SheetNames.map(
        (n) => n + "\n" + XLSX.utils.sheet_to_csv(wb.Sheets[n]),
      )
        .join("\n")
        .slice(0, 100000);
    }
    e.files.push({
      id: uid(),
      name: f.name,
      type: f.type || "Неизвестный",
      size: f.size,
      uploaded: now(),
      status: text
        ? "Локальный текст извлечён"
        : "Демо-анализ доступен; текст не извлечён",
      text,
    });
  }
  touch("Добавлены материалы");
  render();
}
function workDetails(w) {
  modalWork = w.id;
  modal(
    "Работа: " + w.name,
    `<div class="grid">${area("Описание", "description", w.description)}${area("Комментарий", "comment", w.comment)}${area("Обоснование трудозатрат", "justification", w.justification)}${input("Источник оценки", "source", w.source)}${select(
      "Этап",
      "stageId",
      current().stages.find((s) => s.works.includes(w)).id,
      current().stages.map((s) => [s.id, s.name]),
    )}${current().type === "implementation" ? select("Интеграционный сценарий", "scenario", w.scenario, [["", "Не выбран"], ...current().scenarios.map((s) => [s.id, s.name])]) : ""}</div>${current().type === "development" ? `<p>${btn("auto-hours", "Восстановить авторасчёт багофикса и ретеста", w.id)}</p>` : ""}<h3>Пункты ТЗ (несколько связей)</h3>${current()
      .requirements.filter((r) => !r.excluded)
      .map(
        (r) =>
          `<label class="check"><input type="checkbox" data-work-requirement="${r.id}" ${w.requirements.includes(r.id) ? "checked" : ""}>${esc(r.number)} ${esc(r.name)}</label>`,
      )
      .join(
        "",
      )}${linksHTML(w.links, w.id)}${btn("analyze-docs", "Проанализировать документацию", w.id)}<h3>Jira и изменения кода</h3>${btn("manual-work-jira", "Добавить задачу Jira", w.id)}${btn("git", "Получить и проанализировать Git (mock)", w.id)}${btn("manual-git", "Добавить коммит вручную", w.id)}${[...w.jira, ...w.commits].map((x) => `<pre>${esc(JSON.stringify(x, null, 2))}</pre>`).join("")}<p class="muted">Классификация изменений — демонстрационная. Количество коммитов не используется для расчёта часов.</p>`,
  );
}
const actions = {
  type(id) {
    if (busy) return;
    persist();
    state.type = id;
    block = 0;
    persist();
    render();
  },
  registry() {
    state.open[state.type] = null;
    persist();
    render();
  },
  block(id) {
    block = Number(id);
    render();
  },
  create() {
    const e = create(state.type, kb);
    state.estimates.push(e);
    state.open[state.type] = e.id;
    block = 0;
    persist();
    render();
  },
  demo() {
    const e = demo(state.type, kb);
    state.estimates.push(e);
    state.open[state.type] = e.id;
    block = 2;
    persist();
    render();
  },
  open(id) {
    state.open[state.type] = id;
    block = 0;
    persist();
    render();
  },
  copy(id) {
    const e = structuredClone(state.estimates.find((x) => x.id === id));
    e.id = uid();
    e.name += " (копия)";
    e.created = now();
    e.updated = now();
    e.version = 1;
    e.status = "Черновик";
    state.estimates.push(e);
    persist();
    render();
  },
  delete(id) {
    if (confirm("Удалить оценку из локального хранилища?")) {
      state.estimates = state.estimates.filter((e) => e.id !== id);
      persist();
      render();
    }
  },
  prev() {
    filter.page = Math.max(0, filter.page - 1);
    render();
  },
  next() {
    filter.page++;
    render();
  },
  "sort-direction"() {
    filter.desc = !filter.desc;
    render();
  },
  save() {
    const e = current();
    if (e.result && e.status !== "Требуется пересчёт") e.status = "Сохранена";
    e.updated = now();
    if (persist()) notice("Оценка сохранена в этом браузере.");
    render();
  },
  async calculate() {
    await run(async () => {
      const e = current();
      await mock.progress(
        [
          "Проверка исходных данных",
          "Получение локальных нормативов и ставок",
          "Расчёт трудозатрат и управления",
          "Расчёт рисков и кредитования",
          "Лицензии и финансовые сценарии",
        ],
        notice,
      );
      const r = calculate(e, kb);
      e.result = r;
      e.history.push({ date: now(), result: structuredClone(r) });
      e.status = "Рассчитана";
      e.updated = now();
      persist();
      block = 4;
      notice("Расчёт выполнен.");
      render();
    });
  },
  export(id) {
    const e = state.estimates.find((x) => x.id === id) || current();
    modal(
      "Выгрузка Excel",
      `<p class="warning">${esc(excel.exportWarning)}</p>${e.status === "Требуется пересчёт" ? "<p>Для выгрузки будут вычислены актуальные значения. Сохранённый результат карточки не изменится.</p>" : ""}${btn("confirm-export", "Скачать XLSX", e.id, "primary")}`,
    );
  },
  "confirm-export"(id) {
    excel.download(
      state.estimates.find((x) => x.id === id),
      kb,
      raw[state.estimates.find((x) => x.id === id).type],
    );
    close();
    notice("XLSX сформирован локально.");
  },
  import() {
    $("excel-file").click();
  },
  "confirm-import"() {
    const e = imported.estimate;
    state.estimates.push(e);
    state.type = e.type;
    state.open[e.type] = e.id;
    imported = null;
    persist();
    close();
    block = 2;
    render();
  },
  "add-stage"() {
    modal(
      "Добавить этап",
      `<label>Этап<input id="stage-name" list="stage-list" value="${stages[0]}"><datalist id="stage-list">${stages.map((s) => `<option>${esc(s)}</option>`).join("")}</datalist></label>${btn("confirm-stage", "Добавить", "", "primary")}`,
    );
  },
  "confirm-stage"() {
    const name = $("stage-name").value.trim();
    if (!name) throw Error("Введите название этапа");
    current().stages.push(stage(name));
    touch();
    close();
    render();
  },
  "rename-stage"(id) {
    const s = current().stages.find((s) => s.id === id),
      name = prompt("Название этапа", s.name);
    if (name?.trim()) {
      s.name = name.trim();
      touch();
      render();
    }
  },
  collapse(id) {
    const s = current().stages.find((s) => s.id === id);
    s.collapsed = !s.collapsed;
    persist();
    render();
  },
  "up-stage"(id) {
    moveStage(id, -1);
  },
  "down-stage"(id) {
    moveStage(id, 1);
  },
  "delete-stage"(id) {
    if (confirm("Удалить этап и все его работы?")) {
      current().stages = current().stages.filter((s) => s.id !== id);
      touch();
      render();
    }
  },
  "copy-stage"(id) {
    const s = structuredClone(current().stages.find((s) => s.id === id));
    s.id = uid();
    s.name += " (копия)";
    s.works.forEach((w) => (w.id = uid()));
    current().stages.push(s);
    touch();
    render();
  },
  "add-work"(id) {
    scope = id;
    modal(
      "Добавить работу",
      `${
        current().type === "implementation"
          ? `<label>Калькулятор<select id="new-kind">${options(
              [
                ["analytics", "Аналитика"],
                ["devops", "DevOps"],
                ["documentation", "Документирование"],
                ["testing", "НТ"],
              ],
              "analytics",
            )}</select></label>`
          : ""
      }<label>Типовая работа или собственное название<input id="work-name" list="work-list"><datalist id="work-list">${(current().type === "development" ? [...kb.development, "Разработка пользовательского интерфейса", "Разработка backend", "Разработка бизнес-процесса", "Разработка интеграции", "Интеграционное тестирование"] : kb.analytics.map((x) => x.name)).map((n) => `<option>${esc(n)}</option>`).join("")}</datalist></label>${btn("confirm-work", "Добавить", "", "primary")}`,
    );
  },
  "confirm-work"() {
    const name = $("work-name").value.trim();
    if (!name) throw Error("Введите название работы");
    const kind = $("new-kind")?.value || "development",
      w = work(name, kind),
      norm = kb[kind]?.find((n) => n.name === name);
    if (norm) w.normId = norm.id;
    current()
      .stages.find((s) => s.id === scope)
      .works.push(w);
    touch();
    close();
    render();
  },
  "delete-work"(id) {
    if (confirm("Удалить работу?")) {
      for (const s of current().stages)
        s.works = s.works.filter((w) => w.id !== id);
      touch();
      render();
    }
  },
  "work-detail"(id) {
    workDetails(findWork(id));
  },
  "auto-hours"(id) {
    const w = findWork(id);
    w.autoBug = true;
    w.autoRetest = true;
    touch();
    render();
    workDetails(w);
  },
  norm(id) {
    const w = findWork(id);
    scope = id;
    modal(
      "Норматив из Excel",
      `<label>Поиск<input id="norm-search" placeholder="HTTP, Kafka, документация…"></label><label>Работа<select id="norm-select">${options([["", "Ручной ввод"], ...kb[w.kind].map((n) => [n.id, n.name])], w.normId)}</select></label><div id="norm-levels"></div>${btn("confirm-norm", "Применить норматив", "", "primary")}`,
    );
    normLevels(w);
  },
  "confirm-norm"() {
    const w = findWork(scope);
    w.normId = $("norm-select").value;
    w.level = Number($("norm-level")?.value || 0);
    w.source = w.normId ? "База знаний " + kb.version : "Введено вручную";
    touch();
    close();
    render();
  },
  "stage-links"(id) {
    scope = id;
    modal(
      "Материалы этапа",
      linksHTML(getLinks(id).links, id) +
        btn("analyze-docs", "Проанализировать документацию", id),
    );
  },
  "add-link"(id) {
    scope = id;
    modalWork = null;
    modal(
      "Связанный материал",
      `<div class="grid"><label>Название<input id="link-name"></label><label>URL<input id="link-url" type="url" placeholder="https://"></label><label>Тип<select id="link-type">${options(["Confluence", "Техническая документация", "API", "Swagger", "Архитектурная схема", "Figma", "Бизнес-процесс", "Интеграционная спецификация", "Произвольная ссылка"], "Confluence")}</select></label><label>Описание<textarea id="link-description"></textarea></label></div>${btn("confirm-link", "Добавить", "", "primary")}`,
    );
  },
  "confirm-link"() {
    const url = $("link-url").value;
    const u = new URL(url);
    if (!["https:", "http:"].includes(u.protocol))
      throw Error("Допустимы ссылки http и https");
    getLinks(scope).links.push({
      id: uid(),
      name: $("link-name").value || url,
      url,
      type: $("link-type").value,
      description: $("link-description").value,
      date: now(),
    });
    touch();
    close();
    render();
  },
  "delete-link"(id) {
    const [s, i] = id.split(":");
    getLinks(s).links.splice(Number(i), 1);
    touch();
    close();
    render();
  },
  "add-license"() {
    current().licenses.push({
      type: "Стандарт",
      term: "1 год",
      price: 2500000,
      quantity: 1,
    });
    touch();
    render();
  },
  "delete-license"(i) {
    current().licenses.splice(Number(i), 1);
    touch();
    render();
  },
  "license-default"(i) {
    const l = current().licenses[i];
    l.price = {
      Стандарт: [7400000, 2500000],
      Кластер: [13000000, 4300000],
      Узел: [4000000, 1300000],
    }[l.type][l.term === "1 год" ? 1 : 0];
    touch();
    render();
  },
  "analyze-files"() {
    if (!current().files.length) throw Error("Добавьте исходные материалы");
    return run(() => analyze(current().files));
  },
  reanalyze(id) {
    return run(() => analyze(current().files.filter((f) => f.id === id)));
  },
  "remove-file"(id) {
    if (
      confirm(
        "Удалить файл? Извлечённые требования и их связи будут сохранены.",
      )
    ) {
      current().files = current().files.filter((f) => f.id !== id);
      touch();
      render();
    }
  },
  "manual-requirement"() {
    requirementForm();
  },
  "edit-requirement"(id) {
    requirementForm(current().requirements.find((r) => r.id === id));
  },
  "confirm-requirement"(id) {
    const e = current(),
      r = e.requirements.find((r) => r.id === id) || {
        id: uid(),
        source: "Введено вручную",
        file: "",
        excluded: false,
      };
    for (const k of [
      "number",
      "name",
      "description",
      "type",
      "section",
      "stage",
      "workType",
      "comment",
    ])
      r[k] = $("req-" + k).value;
    if (!r.name.trim()) throw Error("Введите название требования");
    if (!id) e.requirements.push(r);
    touch();
    close();
    render();
  },
  "exclude-requirement"(id) {
    const r = current().requirements.find((r) => r.id === id);
    r.excluded = !r.excluded;
    if (r.excluded)
      for (const s of current().stages)
        for (const w of s.works)
          w.requirements = w.requirements.filter((x) => x !== id);
    touch();
    render();
  },
  "link-requirements"() {
    const ids = [
      ...document.querySelectorAll("[data-requirement]:checked"),
    ].map((x) => x.dataset.requirement);
    if (!ids.length) throw Error("Выберите требования");
    scope = ids;
    modal(
      "Привязка требований",
      `<label>Этап<select id="target-stage">${options(
        current().stages.map((s) => [s.id, s.name]),
        "",
      )}</select></label><label>Работа<select id="target-work"><option value="">Создать отдельную работу для каждого требования</option>${current()
        .stages.flatMap((s) =>
          s.works.map(
            (w) =>
              `<option value="${w.id}">${esc(s.name + " · " + w.name)}</option>`,
          ),
        )
        .join(
          "",
        )}</select></label>${btn("confirm-requirements", "Добавить выбранные", "", "primary")}`,
    );
  },
  "confirm-requirements"() {
    const e = current(),
      wid = $("target-work").value;
    let s = e.stages.find((s) => s.id === $("target-stage").value);
    if (!s) {
      s = stage(stages[1]);
      e.stages.push(s);
    }
    for (const id of scope) {
      let w = wid
        ? findWork(wid)
        : work(
            e.requirements.find((r) => r.id === id).name,
            e.type === "development" ? "development" : "analytics",
          );
      if (!wid) s.works.push(w);
      if (!w.requirements.includes(id)) w.requirements.push(id);
    }
    touch();
    close();
    render();
  },
  "add-scenario"() {
    scenarioForm();
  },
  "edit-scenario"(id) {
    scenarioForm(current().scenarios.find((s) => s.id === id));
  },
  "delete-scenario"(id) {
    current().scenarios = current().scenarios.filter((s) => s.id !== id);
    current()
      .stages.flatMap((s) => s.works)
      .forEach((w) => {
        if (w.scenario === id) w.scenario = "";
      });
    touch();
    render();
  },
  "confirm-scenario"(id) {
    const s = current().scenarios.find((s) => s.id === id) || { id: uid() };
    for (const k of [
      "name",
      "source",
      "target",
      "description",
      "protocols",
      "format",
      "connectors",
      "handlers",
      "comment",
    ])
      s[k] = $("scenario-" + k).value;
    if (!s.name.trim()) throw Error("Введите имя сценария");
    if (!id) current().scenarios.push(s);
    touch();
    close();
    render();
  },
  assistant() {
    $("assistant").hidden = false;
    proposals();
  },
  "ai-action"(action) {
    return run(async () => {
      current().suggestions.push(...(await mock.assistant(action, current())));
      persist();
      proposals();
    });
  },
  "apply-proposal"(id) {
    apply(current().suggestions.find((p) => p.id === id));
    proposals();
    render();
  },
  "reject-proposal"(id) {
    current().suggestions.find((p) => p.id === id).rejected = true;
    persist();
    proposals();
  },
  "apply-selected"() {
    current()
      .suggestions.filter((p) => p.selected)
      .forEach(apply);
    proposals();
    render();
  },
  jira() {
    const key = $("jira-key").value;
    return run(async () => {
      const e = current();
      e.jiraKey = key;
      const data = await mock.jira(key, notice);
      e.jira = [
        ...e.jira.filter((j) => !data.some((d) => d.id === j.id)),
        ...data,
      ];
      e.commits = await mock.git();
      touch("Получены mock-задачи Jira");
      render();
      notice("Задачи получены. Выберите предложения для применения.");
    });
  },
  "jira-propose"(id) {
    const j = current().jira.find((j) => j.id === id);
    current().suggestions.push({
      id: uid(),
      title: j.id + " · " + j.name,
      description: j.description,
      source: "Jira (mock)",
      reason: "Демо-оценка задачи " + j.id,
      action: "work",
      name: j.name,
      hours: j.estimate || 0,
      direction: j.direction,
      jira: j,
      selected: true,
    });
    actions.assistant();
    persist();
  },
  "manual-jira"() {
    manualJira();
  },
  "manual-work-jira"(id) {
    manualJira(id);
  },
  "confirm-jira"(id) {
    const j = {
      id: $("manual-jira-id").value,
      name: $("manual-jira-name").value,
      type: "Task",
      description: "Добавлено вручную",
      estimate: Number($("manual-jira-hours").value) || 0,
      source: "Ручной ввод",
    };
    if (!j.id.trim()) throw Error("Укажите ID задачи");
    (id ? findWork(id).jira : current().jira).push(j);
    touch();
    close();
    render();
  },
  git(id) {
    return run(async () => {
      const w = findWork(id);
      w.commits = await mock.git();
      touch();
      workDetails(w);
    });
  },
  "manual-git"(id) {
    scope = id;
    modalWork = null;
    modal(
      "Добавить коммит вручную",
      `<div class="grid">${["repository", "branch", "hash", "message", "author", "date", "jira", "components", "pr"].map((k) => `<label>${esc(k)}<input id="git-${k}"></label>`).join("")}</div>${btn("confirm-git", "Добавить")}`,
    );
  },
  "confirm-git"() {
    const c = {};
    for (const k of [
      "repository",
      "branch",
      "hash",
      "message",
      "author",
      "date",
      "jira",
      "components",
      "pr",
    ])
      c[k] = $("git-" + k).value;
    if (!c.hash) throw Error("Укажите идентификатор коммита");
    findWork(scope).commits.push(c);
    touch();
    close();
    render();
  },
  "analyze-docs"(id) {
    return run(async () => {
      current().suggestions.push(
        ...(await mock.documentation(getLinks(id || "estimate").links)),
      );
      persist();
      actions.assistant();
    });
  },
};
function moveStage(id, d) {
  const a = current().stages,
    i = a.findIndex((s) => s.id === id),
    j = i + d;
  if (j >= 0 && j < a.length) {
    [a[i], a[j]] = [a[j], a[i]];
    touch();
    render();
  }
}
function normLevels(w) {
  const norm = kb[w.kind].find((n) => n.id === $("norm-select").value);
  $("norm-levels").innerHTML = norm?.levels?.length
    ? `<label>Сложность<select id="norm-level">${options(
        norm.levels.map((l, i) => [i, l.label + " · " + l.hours + " ч"]),
        w.level,
      )}</select></label><p>${esc(norm.description)}</p><p>Единица: ${esc(norm.unit)}. Количество означает число таких единиц, а не число объектов внутри диапазона сложности.</p>`
    : norm && w.kind === "devops"
      ? `<p>Неотказоустойчивая: ${norm.single} ч; отказоустойчивая: ${norm.ha} ч. ${esc(norm.description)}</p>`
      : '<p class="warning">Норматив отсутствует. Укажите часы вручную; автоматическая оценка не подставляется.</p>';
}
function requirementForm(r = {}) {
  modalWork = null;
  modal(
    "Требование",
    `<div class="grid">${[
      ["number", "Пункт ТЗ"],
      ["name", "Название"],
      ["description", "Описание"],
      ["type", "Тип требования"],
      ["section", "Страница / раздел"],
      ["stage", "Предполагаемый этап"],
      ["workType", "Предлагаемый вид работы"],
      ["comment", "Комментарий"],
    ]
      .map(
        ([k, l]) =>
          `<label>${l}<textarea id="req-${k}">${esc(r[k] || "")}</textarea></label>`,
      )
      .join(
        "",
      )}</div>${btn("confirm-requirement", "Сохранить", r.id || "", "primary")}`,
  );
}
function scenarioForm(s = {}) {
  modal(
    "Интеграционный сценарий",
    `<div class="grid">${[
      ["name", "Название"],
      ["source", "Система-источник"],
      ["target", "Система-получатель"],
      ["description", "Описание"],
      ["protocols", "Протоколы"],
      ["format", "Формат данных"],
      ["connectors", "Коннекторы"],
      ["handlers", "Обработчики"],
      ["comment", "Комментарий"],
    ]
      .map(
        ([k, l]) =>
          `<label>${l}<input id="scenario-${k}" value="${esc(s[k] || "")}"></label>`,
      )
      .join(
        "",
      )}</div>${btn("confirm-scenario", "Сохранить", s.id || "", "primary")}`,
  );
}
function manualJira(id = "") {
  modalWork = null;
  modal(
    "Задача Jira · ручной ввод",
    `<label>ID<input id="manual-jira-id" placeholder="INTEGRA-1250"></label><label>Название<input id="manual-jira-name"></label><label>Оценка, ч<input id="manual-jira-hours" type="number" min="0" value="0"></label>${btn("confirm-jira", "Добавить", id)}`,
  );
}
document.addEventListener("click", async (event) => {
  const b = event.target.closest("[data-action]");
  if (!b || busy) return;
  try {
    await actions[b.dataset.action]?.(b.dataset.id);
  } catch (e) {
    notice(e.message, true);
  }
});
document.addEventListener("change", async (event) => {
  const el = event.target;
  try {
    if (el.dataset.path) {
      const target =
        modalWork && el.closest("#modal") ? findWork(modalWork) : current();
      if (
        el.type === "number" &&
        (!Number.isFinite(Number(el.value)) || Number(el.value) < 0)
      ) {
        notice("Введите неотрицательное число", true);
        render();
        return;
      }
      if (el.dataset.path === "stageId") {
        const w = findWork(modalWork);
        for (const s of current().stages)
          s.works = s.works.filter((x) => x.id !== w.id);
        current()
          .stages.find((s) => s.id === el.value)
          .works.push(w);
      } else
        set(
          target,
          el.dataset.path,
          el.type === "number"
            ? Number(el.value)
            : ["infrastructure.ci", "infrastructure.monitoring"].includes(
                  el.dataset.path,
                )
              ? el.value === "true"
              : el.value,
        );
      touch();
      if (!el.closest("#modal")) render();
    }
    if (el.dataset.work) {
      const w = findWork(el.dataset.work),
        k = el.dataset.field,
        v =
          el.type === "number"
            ? Number(el.value)
            : ["infrastructure.ci", "infrastructure.monitoring"].includes(
                  el.dataset.path,
                )
              ? el.value === "true"
              : el.value;
      if (typeof v === "number" && (!Number.isFinite(v) || v < 0))
        throw Error("Часы не могут быть отрицательными");
      set(w, k, v);
      if (k === "hours.7") w.autoBug = false;
      if (k === "hours.10") w.autoRetest = false;
      touch();
      render();
    }
    if (el.dataset.roleIndex !== undefined && el.value !== "") {
      const i = Number(el.dataset.roleIndex),
        r = kb.roles[Number(el.value)];
      current().params.rates[i] = r.rate;
      current().params.grades[i] = r.name;
      touch();
      render();
    }
    if (el.dataset.workRequirement) {
      const w = findWork(modalWork),
        id = el.dataset.workRequirement;
      w.requirements = el.checked
        ? [...new Set([...w.requirements, id])]
        : w.requirements.filter((x) => x !== id);
      touch();
    }
    if (el.dataset.proposalTarget) {
      current().suggestions.find(
        (p) => p.id === el.dataset.proposalTarget,
      ).targetWork = el.value;
      persist();
    }
    if (el.dataset.proposalStage) {
      current().suggestions.find(
        (p) => p.id === el.dataset.proposalStage,
      ).stage = el.value;
      persist();
    }
    if (el.dataset.proposal) {
      current().suggestions.find((p) => p.id === el.dataset.proposal).selected =
        el.checked;
      persist();
    }
    if (el.id === "norm-select") normLevels(findWork(scope));
    if (el.id === "status-filter") {
      filter.status = el.value;
      filter.page = 0;
      render();
    }
    if (el.id === "sort") {
      filter.sort = el.value;
      render();
    }
    if (el.id === "new-kind")
      $("work-list").innerHTML = kb[el.value]
        .map((n) => `<option>${esc(n.name)}</option>`)
        .join("");
    if (el.id === "source-files") await run(() => addFiles([...el.files]));
    if (el.id === "excel-file" && el.files[0])
      await run(async () => {
        imported = await excel.importExcel(el.files[0], kb);
        modal(
          "Предварительный просмотр импорта",
          `<p><strong>${esc(imported.estimate.name)}</strong> · ${types[imported.estimate.type]}</p><p>Этапов: ${imported.estimate.stages.length}, работ: ${imported.estimate.stages.reduce((s, x) => s + x.works.length, 0)}</p><p>Листы: ${esc(imported.sheets.join(", "))}</p>${imported.warnings.map((w) => `<p class="warning">${esc(w)}</p>`).join("")}<p>Будет создана новая оценка. Существующие данные не заменяются.</p>${btn("confirm-import", "Создать оценку из Excel", "", "primary")}`,
        );
        el.value = "";
      });
  } catch (e) {
    notice(e.message, true);
  }
});
document.addEventListener("input", (event) => {
  const el = event.target;
  if (
    el.dataset.path &&
    el.dataset.path !== "stageId" &&
    (!el.type ||
      el.type !== "number" ||
      (Number.isFinite(Number(el.value)) && Number(el.value) >= 0))
  ) {
    const target =
      modalWork && el.closest("#modal") ? findWork(modalWork) : current();
    if (target) {
      set(
        target,
        el.dataset.path,
        el.type === "number"
          ? Number(el.value)
          : ["infrastructure.ci", "infrastructure.monitoring"].includes(
                el.dataset.path,
              )
            ? el.value === "true"
            : el.value,
      );
      touch();
    }
  }
  if (el.dataset.work) {
    const w = findWork(el.dataset.work),
      k = el.dataset.field,
      v = el.type === "number" ? Number(el.value) : el.value;
    if (w && (typeof v !== "number" || (Number.isFinite(v) && v >= 0))) {
      set(w, k, v);
      if (k === "hours.7") w.autoBug = false;
      if (k === "hours.10") w.autoRetest = false;
      touch();
    }
  }
  if (el.id === "search") {
    filter.search = el.value;
    filter.page = 0;
    const pos = el.selectionStart;
    render();
    $("search").focus();
    $("search").setSelectionRange(pos, pos);
  }
  if (el.id === "kb-search")
    document
      .querySelectorAll("[data-kb]")
      .forEach(
        (n) =>
          (n.hidden = !n.textContent
            .toLowerCase()
            .includes(el.value.toLowerCase())),
      );
  if (el.id === "norm-search") {
    const w = findWork(scope),
      q = el.value.toLowerCase();
    $("norm-select").innerHTML = options(
      [
        ["", "Ручной ввод"],
        ...kb[w.kind]
          .filter((n) =>
            (n.name + " " + n.description).toLowerCase().includes(q),
          )
          .map((n) => [n.id, n.name]),
      ],
      "",
    );
    normLevels(w);
  }
});
document.addEventListener("dragover", (e) => {
  if (e.target.closest("#drop")) {
    e.preventDefault();
    $("drop").classList.add("over");
  }
});
document.addEventListener("drop", (e) => {
  if (e.target.closest("#drop")) {
    e.preventDefault();
    run(() => addFiles([...e.dataTransfer.files]));
  }
});
$("modal-close").onclick = close;
$("modal").addEventListener("close", () => {
  modalWork = null;
});
$("assistant-close").onclick = () => {
  $("assistant").hidden = true;
};
window.addEventListener("beforeunload", (e) => {
  if (state && !persist()) {
    e.preventDefault();
    e.returnValue = "";
  }
});
try {
  kb = await mock.knowledge();
  raw = Object.fromEntries(
    await Promise.all(
      ["development", "implementation"].map(async (t) => {
        const r = await fetch("../../estimation/data/" + t + ".json");
        if (!r.ok) throw Error("Не загружены исходные справочники");
        return [t, await r.json()];
      }),
    ),
  );
  state = storage.read();
  if (!state) {
    state = {
      schema: 1,
      type: "development",
      open: { development: null, implementation: null },
      estimates: [demo("development", kb), demo("implementation", kb)],
    };
    const third = demo("development", kb);
    third.name = "Личный кабинет партнёра 1С";
    third.status = "Черновик";
    third.result = null;
    third.history = [];
    state.estimates.push(third);
    persist();
  }
  render();
} catch (e) {
  notice(e.message, true);
  $("app").innerHTML =
    "<p>Раздел не запущен, существующее хранилище не перезаписано. Проверьте доступ к локальным файлам и перезагрузите страницу.</p>";
}
