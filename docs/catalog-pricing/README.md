# Товары и цены

Раздел `/section/catalog-pricing`: два представления с независимыми поиском и локальной пагинацией. Данные поступают только через HTTP. Записи, удаления, запросов к БД и подмены данных нет.

## HTTP

| Локальный GET | Внешний GET | Ответ |
| --- | --- | --- |
| `/api/catalog/products` | `/rest/catalog/products` | `Product[]` |
| `/api/catalog/products/{productId}/versions` | `/rest/catalog/products/{productId}/versions` | `{items: Product[]}` |
| `/api/catalog/prices` | `/rest/catalog/prices` | `Price[]` |
| `/api/catalog/prices/{productId}/{priceTypeId}/versions` | `/rest/catalog/prices/{productId}/{priceTypeId}/versions` | `{items: Price[]}` |

Списки запрашиваются без page/size/q. История — максимум две записи, сначала актуальная, затем предыдущая. Цена определяется парой productId + priceTypeId. Товарные контракты сохранены. Старые методы цен по одному ID с query-параметрами и публикации не используются интерфейсом и сохранены для совместимости.

Даты передаются строками: ISO 8601 или PostgreSQL `yyyy-MM-dd HH:mm:ss.SSSSS`. Неизвестная валюта не заменяется на рубли. Для отсутствующего названия товара используется уже загруженный каталог или короткий productId. Boolean null отображается как прочерк, false — как «Не проведён» / «Не включён».

Карточки показывают актуальные значения. Индикатор изменения доступен мышью, клавиатурой и касанием. Сравниваются исходные значения; null отличается от пустой строки. Метаданные version, changedAt, syncedAt, sourceDataVersion и идентификаторы записи не сравниваются. currencyId сравнивается как бизнес-реквизит валюты.

## Ожидаемые ответы цен

Ниже только документационные примеры согласованного контракта, не реальные данные и не фикстуры приложения. productName необязателен.

Список:

```json
[
  {
    "documentId": "c0be125a-d960-11f1-9253-0050568bd9f2",
    "documentNumber": "00-00000004",
    "documentDate": "2026-11-06T12:00:00",
    "posted": false,
    "productId": "2599399f-d37b-11f1-9252-0050568bd9f2",
    "amount": 450,
    "currencyId": "a8c61b74-cc0d-11e5-9653-3085a93ddca2",
    "priceTypeId": "9e1d8941-1dc5-11e6-a31d-14dae9b19a48",
    "priceTypeName": "Оптовые",
    "priceTypeCode": "00-000002",
    "vatIncluded": false,
    "responsibleId": "96be98ba-d3f0-11e5-982d-14dae9b19a48",
    "responsibleName": "Абрамов Геннадий Сергеевич",
    "sourceDataVersion": "AAAAAAAIBrs=",
    "version": 2,
    "changedAt": "2026-11-06T12:00:00Z",
    "syncedAt": null
  }
]
```

История:

```json
{
  "items": [
    {
      "documentId": "c0be125a-d960-11f1-9253-0050568bd9f2",
      "documentNumber": "00-00000004",
      "documentDate": "2026-11-06T12:00:00",
      "posted": false,
      "productId": "2599399f-d37b-11f1-9252-0050568bd9f2",
      "amount": 450,
      "currencyId": "a8c61b74-cc0d-11e5-9653-3085a93ddca2",
      "priceTypeId": "9e1d8941-1dc5-11e6-a31d-14dae9b19a48",
      "priceTypeName": "Оптовые",
      "priceTypeCode": "00-000002",
      "vatIncluded": false,
      "responsibleId": "96be98ba-d3f0-11e5-982d-14dae9b19a48",
      "responsibleName": "Абрамов Геннадий Сергеевич",
      "sourceDataVersion": "AAAAAAAIBrs=",
      "version": 2,
      "changedAt": "2026-11-06T12:00:00Z",
      "syncedAt": null
    },
    {
      "documentId": "c0be125a-d960-11f1-9253-0050568bd9f2",
      "documentNumber": "00-00000004",
      "documentDate": "2026-11-06T12:00:00",
      "posted": false,
      "productId": "2599399f-d37b-11f1-9252-0050568bd9f2",
      "amount": 400,
      "currencyId": "a8c61b74-cc0d-11e5-9653-3085a93ddca2",
      "priceTypeId": "9e1d8941-1dc5-11e6-a31d-14dae9b19a48",
      "priceTypeName": "Оптовые",
      "priceTypeCode": "00-000002",
      "vatIncluded": false,
      "responsibleId": "96be98ba-d3f0-11e5-982d-14dae9b19a48",
      "responsibleName": "Абрамов Геннадий Сергеевич",
      "sourceDataVersion": "AAAAAAAIBrs=",
      "version": 1,
      "changedAt": "2026-11-05T12:00:00Z",
      "syncedAt": null
    }
  ]
}
```

## Подключение Интегра

Нужно настроить GET списка цен и GET двух последних версий по паре идентификаторов с указанными форматами, порядком и полями. Источник и логика версионирования остаются в Интегра. Доступность цен здесь не проверяется и не требуется для сборки. Ошибки и отсутствие метода показываются в интерфейсе с повтором загрузки.

## Проверка

`mvn clean package` — локальная сборка и существующие тесты без реальной Интегра.
`node --check src/main/resources/static/js/catalog-pricing.js` — проверка синтаксиса.
Существующий браузерный тест `src/test/browser/catalog-pricing.mjs` использует перехват только в тестовой среде.
