export const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const fmt = (v) =>
  Number(v || 0).toLocaleString("ru-RU", { maximumFractionDigits: 2 });
export const money = (v) => fmt(v) + " ₽";
export const date = (v) => (v ? new Date(v).toLocaleString("ru-RU") : "—");
export const btn = (a, t, id = "", cls = "") =>
  `<button type="button" data-action="${a}" data-id="${esc(id)}" class="${cls}">${t}</button>`;
export const input = (label, path, value, type = "text", extra = "") =>
  `<label>${label}<input data-path="${path}" type="${type}" value="${esc(value)}" ${type === "number" ? 'min="0" step="any"' : ""} ${extra}></label>`;
export const area = (label, path, value) =>
  `<label>${label}<textarea data-path="${path}">${esc(value)}</textarea></label>`;
export const options = (items, value) =>
  items
    .map((x) => {
      const [v, l] = Array.isArray(x) ? x : [x, x];
      return `<option value="${esc(v)}" ${String(v) === String(value) ? "selected" : ""}>${esc(l)}</option>`;
    })
    .join("");
export const select = (label, path, value, items) =>
  `<label>${label}<select data-path="${path}">${options(items, value)}</select></label>`;
export function linksHTML(links, scope) {
  return `<div class="toolbar"><h3>Связанные материалы</h3>${btn("add-link", "Добавить ссылку", scope)}</div>${links.map((l, i) => `<p class="list-link"><span class="badge">${esc(l.type)}</span> ${esc(l.name)} · ${esc(l.url)} · ${esc(l.description)} · ${date(l.date)} ${btn("delete-link", "Удалить", scope + ":" + i)}</p>`).join("")}`;
}
