import { create, stage, work, stages, uid } from "./model.mjs";
import { calculate } from "./calculation.mjs";
export function demo(type, kb) {
  const e = create(type, kb);
  e.name =
    type === "development"
      ? "Обработка заказов и интеграция с ERP"
      : "Интегра: 1С ERP ↔ CRM";
  e.customer =
    type === "development"
      ? "Северная торговая компания"
      : "Промышленная группа «Вектор»";
  e.description =
    "Демонстрационный проект. Данные, ссылки и трудозатраты являются примерами.";
  e.params.months = 6;
  e.files = [
    {
      id: uid(),
      name: "Демо-ТЗ.md",
      type: "text/markdown",
      size: 280,
      uploaded: new Date().toISOString(),
      status: "Обработан",
      text: "3.1. Приём заказов по HTTP\n3.2. Синхронизация номенклатуры 1С OData\n3.3. Публикация событий Kafka\n3.4. Гарантированная доставка\n4.1. Обработка ошибок и мониторинг",
    },
  ];
  e.requirements = e.files[0].text
    .split("\n")
    .map((x, i) => ({
      id: uid(),
      number: `3.${i + 1}`,
      name: x,
      description: x,
      type: "Функциональное",
      file: e.files[0].id,
      section: "Демо-ТЗ",
      source: "Демо-кейс",
      comment: "",
      excluded: false,
    }));
  e.links = [
    {
      id: uid(),
      name: "Архитектура обмена",
      url: "https://example.invalid/confluence/orders",
      type: "Confluence",
      description: "Демонстрационная ссылка",
      date: new Date().toISOString(),
    },
  ];
  if (type === "development") {
    for (const [idx, names] of [
      [1, ["Разработка и согласование ТЗ"]],
      [
        2,
        [
          "Интерфейс обработки заказов",
          "Интеграция ERP",
          "Мониторинг и ошибки",
        ],
      ],
      [4, ["Интеграционное тестирование"]],
    ]) {
      const s = stage(stages[idx]);
      for (const name of names) {
        const w = work(name);
        w.hours = [
          8,
          4,
          12,
          4,
          0,
          name.includes("Интерфейс") ? 40 : 0,
          name.includes("Интеграция") ? 64 : 16,
          0,
          8,
          16,
          0,
        ];
        w.justification = "Экспертная демонстрационная оценка, не норматив";
        w.requirements = [e.requirements[Math.min(e.stages.length, 4)].id];
        s.works.push(w);
      }
      e.stages.push(s);
    }
    e.jira = [
      {
        id: "INTEGRA-1250",
        type: "Epic",
        name: "Обработка заказов",
        description: "Демо",
        acceptance: "Заказы доставлены в ERP",
        status: "В работе",
        assignee: "Анна Смирнова",
        direction: "Backend",
        estimate: 64,
        actual: 24,
        commits: ["a21bc09"],
        related: [],
        pullRequests: [],
      },
    ];
    e.commits = [
      {
        repository: "orders",
        branch: "feature/erp",
        hash: "a21bc09",
        message: "Доставка заказов",
        author: "Иван Петров",
        date: "2026-06-05",
        jira: "INTEGRA-1250",
        components: "API, очередь",
        pr: "https://example.invalid/pull/42",
      },
    ];
  } else {
    e.scenarios = [
      {
        id: uid(),
        name: "Заказы ERP → CRM",
        source: "1С ERP",
        target: "CRM",
        description: "Заказы и статусы",
        protocols: "HTTP, 1С OData, Kafka",
        format: "JSON",
        connectors: 3,
        handlers: 4,
        comment: "",
      },
    ];
    for (const kind of ["analytics", "devops", "documentation", "testing"]) {
      const s = stage(
        {
          analytics: "Интеграционные сценарии",
          devops: "Инфраструктура",
          documentation: "Документация",
          testing: "Нагрузочное тестирование",
        }[kind],
      );
      let norms =
        kind === "analytics"
          ? kb.analytics.filter((x) =>
              [23, 26, 32, 39, 92, 98, 101].includes(x.row),
            )
          : kb[kind].slice(0, kind === "devops" ? 14 : 3);
      for (const norm of norms) {
        const w = work(norm.name, kind);
        w.normId = norm.id;
        w.manualHours =
          kind === "documentation" ? 16 : kind === "testing" ? 24 : 0;
        w.scenario = e.scenarios[0].id;
        w.requirements = [e.requirements[0].id];
        w.justification =
          norm.levels?.length || kind === "devops"
            ? "Норматив исходного Excel"
            : "Демонстрационная экспертная оценка";
        s.works.push(w);
      }
      e.stages.push(s);
    }
    e.licenses = [
      { type: "Стандарт", term: "1 год", price: 2500000, quantity: 1 },
    ];
  }
  e.result = calculate(e, kb);
  e.status = "Рассчитана";
  e.history = [{ date: e.updated, result: structuredClone(e.result) }];
  return e;
}
