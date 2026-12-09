import { uid } from "./model.mjs";
export const wait = (ms = 120) => new Promise((r) => setTimeout(r, ms));
export async function progress(steps, notify) {
  for (const s of steps) {
    notify(s);
    await wait();
  }
}
export async function knowledge() {
  await wait();
  const r = await fetch("../../estimation/data/knowledge.json");
  if (!r.ok) throw Error("Не загружена локальная база знаний");
  return r.json();
}
export async function analyzeFiles(files, notify) {
  await progress(
    [
      "Чтение исходных материалов",
      "Определение структуры документа",
      "Выделение функциональных требований",
      "Выделение нефункциональных требований",
      "Определение информационных систем",
      "Определение интеграционных взаимодействий",
      "Формирование перечня работ",
      "Подготовка результата анализа",
    ],
    notify,
  );
  return files.flatMap((f) => {
    const real = !!f.text;
    const titles = real
      ? f.text
          .split(/\r?\n/)
          .map((x) => x.trim())
          .filter((x) => x.length > 8)
          .slice(0, 30)
      : [
          "Авторизация пользователей",
          "Интеграция с 1С",
          "Передача заказов",
          "Обработка ошибок",
          "Гарантированная доставка",
          "Требования к производительности",
        ];
    return titles.map((title, i) => ({
      id: uid(),
      number: `3.${i + 1}`,
      name: title.slice(0, 160),
      description: real
        ? title
        : "Пример для демонстрации; содержимое файла не распознано.",
      type: /производ|безопас/i.test(title)
        ? "Нефункциональное"
        : "Функциональное",
      file: f.id,
      section: real ? `Строка ${i + 1}` : "Не определён",
      source: real
        ? "Локальный текст + демонстрационная классификация"
        : "Демонстрационный анализ ИИ",
      stage: "Проектирование",
      workType: "Разработка интеграции",
      comment: "",
      excluded: false,
    }));
  });
}
export async function jira(epic, notify) {
  if (!epic.trim()) throw Error("Укажите эпик или задачу");
  await progress(
    [
      "Получение информации об эпике",
      "Получение связанных задач",
      "Получение подзадач",
      "Анализ описаний и критериев приёмки",
      "Получение связанных коммитов",
      "Определение направлений работ",
      "Формирование предложений для оценки",
    ],
    notify,
  );
  const key = epic.match(/[A-Z][A-Z0-9]+-\d+/)?.[0] || "INTEGRA-1250";
  return ["Epic", "Story", "Task", "Sub-task", "Bug"].map((type, i) => ({
    id: key.replace(/\d+$/, (n) => String(Number(n) + i)),
    type,
    name: [
      "Обработка заказов ERP",
      "Приём заказов",
      "HTTP интеграция",
      "Валидация сообщения",
      "Повторная доставка",
    ][i],
    description: "Демонстрационные данные Jira: обмен заказами ERP ↔ CRM",
    acceptance: "Заказ доставляется один раз; ошибка доступна в журнале",
    status: i === 4 ? "В работе" : "Готово к оценке",
    assignee: "Анна Смирнова",
    direction: i === 1 ? "Frontend" : "Backend",
    related: [key],
    pullRequests: ["https://example.invalid/pull/42"],
    commits: ["a21bc" + i],
    estimate: 8 + i * 4,
    actual: i === 4 ? 3 : null,
  }));
}
export async function git() {
  await wait();
  return [
    {
      repository: "erp-connectors",
      branch: "feature/orders",
      hash: "a21bc09",
      message: "Идемпотентная доставка заказов",
      author: "Иван Петров",
      date: "2026-06-05",
      jira: "INTEGRA-1250",
      components: "API, очередь, тесты",
      pr: "https://example.invalid/pull/42",
      classification: "интеграция, Backend, тестирование",
    },
  ];
}
export async function documentation(links) {
  await wait();
  if (!links.length) throw Error("Добавьте ссылку на документацию");
  return [
    {
      id: uid(),
      title: "Проверить обработку ошибок интеграции",
      description:
        "Демонстрационное предложение по документации. Внешние страницы не загружались.",
      source: "Документация (mock)",
      reason: "Для обмена заказами нужен сценарий повторной доставки",
      action: "work",
      name: "Обработка ошибок и повторная доставка",
      hours: 16,
      selected: true,
    },
  ];
}
export async function assistant(action, e) {
  await wait();
  const unlinked = e.requirements.filter(
    (r) =>
      !r.excluded &&
      !e.stages.some((s) => s.works.some((w) => w.requirements.includes(r.id))),
  );
  const common = {
    id: uid(),
    title: action,
    source: "ИИ (mock)",
    reason:
      "Локальная демонстрационная база. Часы — пример, не норматив Excel.",
    selected: true,
  };
  if (action === "Сформировать состав работ")
    return [
      {
        ...common,
        action: "stage",
        name: "Интеграционное тестирование и приёмка",
        description:
          "Создать отдельный этап с работами проверки контрактов, обработки ошибок и приёмки. Часы не заполняются автоматически.",
      },
    ];
  if (action === "Объяснить расчёт")
    return [
      {
        ...common,
        action: "note",
        description: `Работы = сумма часов × ставки. Управление рассчитывается от направлений. Риски проекта и ГП — от стоимости работ с управлением. Кредит: ${e.type === "development" ? "ставка / 12 × (месяцы + 1) / 2 + комиссия" : "ставка / 12 × месяцы"}. Цена = себестоимость / (1 − рентабельность). НДС ${e.params.vat}% только на работы; лицензии добавлены отдельно.`,
      },
    ];
  if (action === "Найти похожие проекты")
    return [
      {
        ...common,
        action: "note",
        description:
          "Локальный аналог: обмен ERP ↔ CRM (HTTP, Kafka, валидация). Сопоставьте системы, SLA, объём данных и инфраструктуру. Нормативы применяются по каждой работе, итог аналога не копируется.",
      },
    ];
  if (action === "Найти неучтённые требования")
    return unlinked.length
      ? unlinked.map((r) => ({
          ...common,
          id: uid(),
          action: "work",
          name: r.name,
          description: `Требование ${r.number} пока не связано ни с одной работой. Создать работу с привязкой; часы необходимо оценить.`,
          hours: 0,
          requirement: r.id,
        }))
      : [
          {
            ...common,
            action: "note",
            description:
              "Все активные требования имеют хотя бы одну связь с работой.",
          },
        ];
  if (action === "Предложить риски")
    return [
      {
        ...common,
        action: "risk",
        description:
          "Демонстрационный риск: изменение контракта внешней системы. Добавить 8 дополнительных часов; проверить применимость к проекту.",
      },
    ];
  const target = e.stages.flatMap((s) => s.works).find((w) => !w.justification);
  return [
    {
      ...common,
      action: "work",
      name:
        action === "Проверить полноту оценки"
          ? "Проверка восстановления после сбоя"
          : target?.name || "Интеграционное тестирование",
      description:
        "Добавить демонстрационные 16 часов тестирования. Можно выбрать существующую работу либо создать новую. Проверьте объём перед применением.",
      hours: 16,
      targetWork: action === "Оценить трудозатраты" ? target?.id || "" : "",
    },
  ];
}
