export const directions = [
  "Документирование",
  "Дизайн",
  "Аналитика",
  "Архитектура",
  "ИБ",
  "Разработка Front",
  "Разработка Back и процесса",
  "Багофикс",
  "НТ АТ",
  "Тестирование",
  "Ретест",
];
export const stages = [
  "Этап 0. Предпроектная подготовка",
  "Этап 1. Проектирование",
  "Этап 2. Разработка",
  "Этап 3. Пусконаладочные работы",
  "Этап 4. Предварительные испытания",
  "Этап 5. Опытная эксплуатация",
  "Этап 6. Приёмка",
  "Организационные работы",
];
export const types = { development: "Разработка", implementation: "Внедрение" };
export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export function defaults(type) {
  return {
    months: 12,
    risk: type === "development" ? 0.2 : 0.3,
    gp: 0.1,
    vat: 22,
    annual: 0.19,
    bank: 0.01,
    margin: 0.4,
    minMargin: 0.3,
    bug: 0.3,
    retest: 0.1,
    support: 0.05,
    extraHours: 0,
    extraRate: 2773,
    offered: 0,
    rates:
      type === "development"
        ? [2532, 1688, 3738, 7235, 4220, 4220, 4220, 4220, 3497, 2532, 2532]
        : [3497, 2532, 2773, 3497],
    grades:
      type === "development"
        ? [
            "Senior",
            "Junior",
            "Senior",
            "Архитектор",
            "Senior",
            "Senior",
            "Senior",
            "Senior",
            "Senior",
            "Senior",
            "Senior",
          ]
        : ["Senior", "Senior", "Middle", "Senior"],
    management:
      type === "development"
        ? [0.15, 0.2, 0.15, 0.05, 0, 0.1, 0.05, 0.1]
        : [0.1, 0.05, 0.05, 0.1],
    managementRates:
      type === "development"
        ? [4582, 8561, 5848, 2773, 6993, 3617, 2170, 3738]
        : [4582, 3617, 2170, 3738],
  };
}
export function create(type, kb) {
  return {
    id: uid(),
    name: "Новая оценка",
    customer: "",
    description: "",
    author: "Пресейл",
    type,
    created: now(),
    updated: now(),
    version: 1,
    status: "Черновик",
    method: kb.version,
    stages: [],
    requirements: [],
    files: [],
    links: [],
    jira: [],
    commits: [],
    suggestions: [],
    history: [],
    changes: [],
    params: defaults(type),
    licenses: [],
    infrastructure: {
      kind: "single",
      os: "Ubuntu",
      vms: 1,
      nodes: 1,
      environments: 1,
      cluster: "",
      ci: true,
      monitoring: true,
    },
    scenarios: [],
    result: null,
  };
}
export function stage(name) {
  return { id: uid(), name, works: [], links: [], collapsed: false };
}
export function work(name, kind = "development") {
  return {
    id: uid(),
    name,
    kind,
    hours: Array(11).fill(0),
    risk: 0,
    quantity: 1,
    factor: 1,
    manualHours: 0,
    normId: "",
    level: 0,
    scenario: "",
    requirements: [],
    description: "",
    comment: "",
    justification: "",
    source: "Введено вручную",
    links: [],
    commits: [],
    jira: [],
    autoBug: true,
    autoRetest: true,
  };
}
export function numeric(v, label = "Число") {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0)
    throw Error(label + ": требуется конечное неотрицательное число");
  return n;
}
export const managementLabels = {
  development: [
    "Аналитика / Lead",
    "Архитектурный надзор",
    "Техническое руководство",
    "Тестирование / Lead",
    "DevOps / Lead",
    "Документирование / Lead",
    "Администрирование",
    "Управление проектом",
  ],
  implementation: [
    "Аналитика / Lead",
    "Документирование / Lead",
    "Администрирование",
    "Управление проектом",
  ],
};
