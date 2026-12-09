const KEY = "sa.estimation.v1";
export function read() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return null;
  let x;
  try {
    x = JSON.parse(raw);
  } catch {
    throw Error(
      "Локальные данные повреждены. Экспортируйте резервную копию хранилища; автоматическая перезапись отключена.",
    );
  }
  if (x.schema !== 1 || !Array.isArray(x.estimates))
    throw Error("Неподдерживаемая версия локальных данных");
  return x;
}
export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...state, schema: 1 }));
    return true;
  } catch {
    throw Error(
      "Не удалось сохранить: localStorage недоступен или переполнен. Данные остаются на экране. Выгрузите Excel перед закрытием страницы.",
    );
  }
}
