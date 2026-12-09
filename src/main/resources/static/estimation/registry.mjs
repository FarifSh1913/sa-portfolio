import { esc, fmt, money, date, btn, options } from "./ui.mjs";
export function registry(state, filter) {
  const all = state.estimates.filter((e) => e.type === state.type),
    sum = (k) => all.reduce((s, e) => s + (e.result?.[k] || 0), 0);
  let rows = all.filter(
    (e) =>
      (e.name + " " + e.customer + " " + e.id + " " + e.author)
        .toLowerCase()
        .includes(filter.search.toLowerCase()) &&
      (!filter.status || e.status === filter.status),
  );
  rows.sort((a, b) => {
    let av =
        filter.sort === "sale"
          ? a.result?.recommended.sale || 0
          : a[filter.sort],
      bv =
        filter.sort === "sale"
          ? b.result?.recommended.sale || 0
          : b[filter.sort];
    return (
      (typeof av === "number"
        ? av - bv
        : String(av).localeCompare(String(bv), "ru")) * (filter.desc ? -1 : 1)
    );
  });
  const total = rows.length;
  filter.page = Math.max(0, Math.min(filter.page, Math.ceil(total / 10) - 1));
  rows = rows.slice(filter.page * 10, filter.page * 10 + 10);
  return `<div class="stats">${[
    ["Всего оценок", all.length],
    ["Черновики", all.filter((e) => e.status === "Черновик").length],
    [
      "Рассчитаны / сохранены",
      all.filter((e) => ["Рассчитана", "Сохранена"].includes(e.status)).length,
    ],
    ["Трудозатраты, ч", fmt(sum("hours"))],
    [
      "Рекомендуемая стоимость",
      money(all.reduce((s, e) => s + (e.result?.recommended.sale || 0), 0)),
    ],
  ]
    .map(
      ([l, v]) =>
        `<div class="stat"><small>${l}</small><strong>${v}</strong></div>`,
    )
    .join(
      "",
    )}</div><p class="muted">Статистика включает последние расчёты; оценки со статусом «Требуется пересчёт» содержат неактуальные итоги.</p><div class="toolbar"><div class="row-actions">${btn("create", "Создать оценку", "", "primary")}${btn("import", "Импортировать Excel")}${btn("demo", "Загрузить демо-кейс")}</div><div class="row-actions"><input id="search" placeholder="Поиск проекта, заказчика, ID" value="${esc(filter.search)}"><select id="status-filter">${options(
    ["", "Черновик", "Требуется пересчёт", "Рассчитана", "Сохранена"].map(
      (x) => [x, x || "Все статусы"],
    ),
    filter.status,
  )}</select><select id="sort">${options(
    [
      ["updated", "По изменению"],
      ["name", "По названию"],
      ["sale", "По стоимости"],
    ],
    filter.sort,
  )}</select>${btn("sort-direction", filter.desc ? "По убыванию" : "По возрастанию")}</div></div><section class="panel"><div class="table-wrap"><table><thead><tr>${["ID / Проект", "Заказчик / Автор", "Тип", "Создана", "Изменена", "Версия", "Статус", "Часы", "Себестоимость", "Рекомендуемая цена", "Минимальная цена", "Рентабельность", "Действия"].map((t) => `<th>${t}</th>`).join("")}</tr></thead><tbody>${rows.map((e) => `<tr><td>${btn("open", esc(e.name), e.id)}<br><small title="${e.id}">${e.id.slice(0, 8)}</small></td><td>${esc(e.customer)}<br><small>${esc(e.author)}</small></td><td>${e.type === "development" ? "Разработка" : "Внедрение"}</td><td>${date(e.created)}</td><td>${date(e.updated)}</td><td>${e.version}</td><td><span class="badge">${e.status}</span></td><td>${e.result ? fmt(e.result.hours) : "—"}</td><td>${e.result ? money(e.result.cost) : "—"}</td><td>${e.result ? money(e.result.recommended.sale) : "—"}</td><td>${e.result ? money(e.result.minimum.sale) : "—"}</td><td>${e.result ? fmt(e.result.recommended.margin * 100) + "%" : "—"}</td><td><div class="row-actions">${btn("open", "Редактировать", e.id)}${btn("copy", "Копия", e.id)}${btn("export", "Excel", e.id)}${btn("delete", "Удалить", e.id, "danger")}</div></td></tr>`).join("")}</tbody></table></div>${!rows.length ? '<p class="empty">Оценок не найдено. Создайте оценку или загрузите демо-кейс.</p>' : ""}<nav class="pagination">${btn("prev", "Назад")}<span>${filter.page + 1} / ${Math.max(1, Math.ceil(total / 10))} · ${total} записей</span>${btn("next", "Вперёд")}</nav></section>`;
}
