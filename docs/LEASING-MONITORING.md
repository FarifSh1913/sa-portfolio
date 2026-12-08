# Мониторинг лизинговых клиентов

Изолированный раздел `/section/leasing-monitoring` внутри sa-portfolio. Использует общий sidebar fragment без его изменений, собственные CSS/JS и существующий `RestClient` из `IntegraConfiguration` (connect 5 с, read 35 с). Браузер вызывает только свой backend. Клиентский таймаут — 45 с; автоматических повторов нет.

## API и конфигурация

- `POST /api/integration/leasing-monitoring` — агрегированный запрос.
- `GET /api/leasing-monitoring/clients?q=...` — поиск корпоративных клиентов.
- `GET /api/leasing-monitoring/current-employee` — единственный демонстрационный набор данных: профиль сотрудника, явно помеченный `demo: true`.
- `LEASING_MONITORING_API_URL`: по умолчанию `${INTEGRA_BASE_URL}/rest/leasing-monitoring`; базовый URL по умолчанию `https://integra-preprod.7tech.cloud`.
- `LEASING_MONITORING_CLIENTS_URL`: по умолчанию `${integra.base-url}/rest/leasing-clients/search`, то есть `https://integra-preprod.7tech.cloud/rest/leasing-clients/search`. При пустом значении используется тот же fallback; локальной блокировки HTTP 501 больше нет. Никаких локальных клиентов нет.

Настройки можно передать при локальном запуске через environment. Docker Compose передает обе переменные и сохраняет fallback от INTEGRA_BASE_URL. Существующее имя LEASING_MONITORING_API_URL сохранено; дополнительная переменная LEASING_MONITORING_URL не вводилась. Проверены значения по умолчанию, общий базовый URL и индивидуальные переопределения.

Существующие `/rest/accaunt-details/all` и `/rest/accaunt-details/all2` используются кейсами Энерго. Их описанные контракты относятся к физическим лицам и лицевым счетам, не определяют название юрлица, ИНН и корпоративный поиск. Поэтому они не переиспользуются как выдуманный корпоративный справочник. Поиск подключен к отдельному GET /rest/leasing-clients/search. Известный Client ID также можно ввести вручную.

## Контракт приложения и адаптация Integra

Ниже описан стабильный JSON-контракт UI. Поиск подтвержден реальным HTTP 200 от Integra; его companyName/customerSince преобразуются в name/serviceSince. Агрегированный endpoint пока отвечает HTTP 404: Connector for /leasing-monitoring not found. Его успешный контракт проверен тестовыми HTTP-ответами, но пока не подтвержден сквозным вызовом preprod. Примеры ниже описывают схему и не являются runtime mock.

Браузер → sa-portfolio:

```json
{"clientId":"<выбранный Client ID>"}
```

sa-portfolio → `POST /rest/leasing-monitoring`, Content-Type application/json:

```json
{
  "clientId": "<выбранный Client ID>",
  "requestId": "<новый UUID, созданный backend>",
  "messageTypes": ["LEASING_PAYMENT", "CREDIT_ACTIVITY", "CLIENT_ACTIVITY"]
}
```

Внешний requestId, если возвращается, должен совпадать с отправленным. Локальный ответ всегда содержит сгенерированный backend requestId. Переданные браузером requestId/messageTypes не используются.

Минимальный корректный частичный ответ Integra:

```json
{
  "client": {"clientId": "<выбранный Client ID>"},
  "leasingPayments": [],
  "creditActivities": [],
  "clientActivity": null
}
```

Такой ответ не рисует успешную синхронизацию. Отсутствие блока отличается от пустого списка.

Структура полного ответа (строки в угловых скобках — обозначения полей; числовые поля показаны null, не являются бизнес-данными):

```json
{
  "requestId": "<UUID исходного запроса; необязательно во внешнем ответе>",
  "client": {
    "clientId": "<Client ID>",
    "name": "<название юридического лица>",
    "inn": "<ИНН строкой>",
    "industry": "<отрасль>",
    "status": "<статус клиента>",
    "segment": "<сегмент>",
    "serviceSince": "<ISO date или год YYYY>",
    "serviceUntil": "<ISO date или null>"
  },
  "summary": {"activeContracts": null, "totalDebt": null, "overdueAmount": null},
  "leasingPayments": [
    {
      "contractNumber": "<номер договора>",
      "paymentDate": "<ISO date>",
      "amount": null,
      "status": "<PAID | PENDING | PARTIALLY_PAID | OVERDUE>",
      "remainingDebt": null,
      "contractDate": "<ISO date>",
      "endDate": "<ISO date>",
      "subject": "<предмет лизинга>"
    }
  ],
  "creditActivities": [
    {
      "contractNumber": "<номер кредитного договора>",
      "activity": "<мероприятие>",
      "responsible": "<ответственный>",
      "dueDate": "<ISO date>",
      "status": "<COMPLETED | IN_PROGRESS | PLANNED | OVERDUE>"
    }
  ],
  "clientActivity": {
    "okved": "<ОКВЭД>",
    "activity": "<вид деятельности>",
    "annualRevenue": null,
    "employeeCount": null,
    "reportingPeriod": "<отчетный период>",
    "status": "<статус деятельности>",
    "revenueHistory": [{"period": "<период>", "amount": null}]
  },
  "integration": {
    "status": "<SYNCHRONIZED | IN_PROGRESS | ERROR | NO_DATA | PARTIAL>",
    "synchronizedAt": "<ISO timestamp с часовым поясом>",
    "messageTypes": {
      "LEASING_PAYMENT": "<статус из API>",
      "CREDIT_ACTIVITY": "<статус из API>",
      "CLIENT_ACTIVITY": "<статус из API>"
    }
  }
}
```

`client.clientId` обязателен и должен совпадать с запросом. Остальные поля и бизнес-блоки могут отсутствовать. Денежные поля — JSON number в рублях, DTO использует BigDecimal; счетчики — integer. `revenueHistory` — хронологически упорядоченный массив реальных периодов и чисел, без null-элементов. UI не рассчитывает сводку из платежей, чтобы не суммировать повторные остатки договора. Детали договора показываются из той же записи ответа, отдельного endpoint деталей нет.

Если `integration.messageTypes` содержит статусы по направлениям, UI показывает именно их; пропущенный статус помечает как непереданный. Если есть только `integration.status`, показывается один общий статус. Если нет integration, статус успеха не генерируется. Время синхронизации берется только из API.

Поиск — подключенный внешний контракт:

```http
GET /rest/leasing-clients/search?q=<URL-encoded ИНН, название или Client ID>
Accept: application/json
```

```json
[
  {"clientId":"<Client ID>","name":"<название юрлица>","inn":"<ИНН>"}
]
```

Фактический поиск Integra возвращает массив с полями clientId/companyName/inn/industry/status/segment/customerSince. Backend сохраняет принятые UI имена name/serviceSince. В записи обязательны непустые clientId и name (либо companyName).

На момент проверки поток Integra игнорирует q: запрос «тех» и заведомо отсутствующий клиент вернули один и тот же массив. Backend передает q и дополнительно фильтрует только полученные записи по подстроке в clientId/name/inn без учета регистра. Никакого локального справочника, кэша или выдуманных клиентов нет. Пустой результат — HTTP 200 с [] и сообщение «Клиенты не найдены». Ограничение: поиск видит только записи, возвращенные внешним API; при будущей пагинации необходимо согласовать фильтрацию и полноту результатов с Integra. Авторизация не добавлялась.

## Ошибки и изоляция

- Некорректный запрос: 400, без вызова Integra.
- HTTP 400/401/403/404/500/502/503 от Integra: локальный 502 с `upstreamStatus`, безопасное сообщение. Внешний 404 означает отсутствие клиента или маршрута: без отдельного кода внешнего API различить причины нельзя.
- Ошибка соединения/таймаут: 504.
- Пустой ответ, invalid JSON, неверные типы, чужой клиент, несовпадение requestId: 502.
- Частичные данные сохраняются; отсутствующие блоки и статусы не выдумываются.
- Все ответы API: Cache-Control no-store.
- В логах: source=integra, операция, endpoint (scheme/host/port/path, без userinfo/query/fragment), время начала, UUID мониторинга, upstreamStatus, durationMs, outcome и тип исключения/причины. Нет тел ответа/запроса, параметра q, токенов или сообщений исключений. Внешний 404 явно помечен source=integra upstreamStatus=404; локальный ответ — 502 с upstreamStatus=404.
- Повтор только пользователем. При новом Client ID старый запрос отменяется, монотонная версия блокирует устаревшие ответы, даже если транспорт не успел отмениться. Аналогичная защита для поиска.
- CSS ограничен `.leasing-monitoring-page`; root находится внутри content-area, sidebar не является его потомком. JS замкнут в IIFE и использует `lm-*` идентификаторы. Нет новых зависимостей, глобальных обработчиков, localStorage или изменений sidebar.
- Никаких бизнес-mock в runtime. Синтетические данные встречаются только в автоматических тестах контрактов.

## Проверка

```sh
mvn test
mvn -DskipTests package
node --check src/main/resources/static/js/leasing-monitoring.js
git diff --check
```

Тесты нового раздела проверяют новый маршрут, изолированные подключения ресурсов, UUID, три messageTypes, частичные ответы, HTTP-ошибки, таймаут, невалидный JSON, несовпадение клиента, поиск и демонстрационный профиль сотрудника. Результаты конкретного прогона приведены в итоговом отчете задачи.

## История: проверка первоначального раздела 15.10.2026 (до подключения поиска)

- Maven: 80 тестов, 0 failures/errors/skipped; `mvn -DskipTests package` — BUILD SUCCESS.
- `node --check` и `git diff --check` — без ошибок.
- Маршрут проверен MockMvc и в headless Chrome. Desktop 1440 px и mobile 390 px: нет горизонтального переполнения; существующий sidebar на desktop имеет ширину 290 px и цвет rgb(17,24,39), на mobile остается обычным блоком над контентом.
- Браузерные проверки на временных тестовых ответах (только в тестовом процессе): сортировка дат, фильтр мероприятий, dialog деталей, SVG по истории, безопасный вывод текста, частичный ответ, invalid JSON, доступность повторного запроса, игнорирование устаревшего ответа даже при неработающем abort. Ошибок JavaScript нет. Эти ответы отсутствуют в runtime-файлах приложения.
- Реальный POST через локальный backend к preprod `/rest/leasing-monitoring` для Client ID из задания вернул HTTP 404. UI показал реальную ошибку. Этот результат не позволяет отличить отсутствие endpoint от отсутствия клиента; успешный бизнес-контракт с Integra пока не подтвержден.
- Поиск с незаданным LEASING_MONITORING_CLIENTS_URL возвращает 501; требуется внешний корпоративный справочник по описанному контракту.

### Состав изменений

Созданы: `LeasingMonitoringController.java`, `LeasingMonitoringModels.java`, `leasing-monitoring.html`, `leasing-monitoring.css`, `leasing-monitoring.js`, `LeasingMonitoringIntegrationTest.java`, `LeasingMonitoringPageTest.java`, этот документ.

Изменены: `PortfolioController.java` (один пункт меню и MVC route), `IntegraService.java` (только новые методы/настройки раздела и импорт DTO), `application.yml` (новая группа настроек).

До начала задачи уже были изменены: `docker-compose.yml`, `IntegraService.java`, `application.yml`, `energo-applications.js`, `ApplicationsIntegrationTest.java`. Уже существовали новые незакоммиченные `docs/INTEGRA-PUT-DIAGNOSTICS.md`, `ApplicationRequestDiagnostics.java`, `integration/ApplicationTransportTest.java`. Эти изменения сохранены; добавления этой задачи в двух общих файлах не заменяют предыдущие изменения.

Существующие разделы, глобальные стили и sidebar визуально не изменялись, за исключением разрешенного добавления одного пункта меню существующими классами. Шаблон sidebar и его JavaScript не редактировались. Сохранность прежних CSS, шаблонов, JS и остальных исходных файлов проверена по SHA-256 относительно состояния на старте задачи.


## Подключение всех API — 15.10.2026

| Метод | Локальный endpoint | Внешний endpoint | Фактические статусы | Результат |
|---|---|---|---|---|
| Поиск | GET /api/leasing-monitoring/clients?q=тех | GET /rest/leasing-clients/search?q=тех | локально 200, Integra 200 | Название и реквизиты из Integra преобразованы в UI-контракт; отображается подходящий клиент |
| Мониторинг | POST /api/integration/leasing-monitoring | POST /rest/leasing-monitoring | локально 502 с upstreamStatus=404; прямой Integra 404 | Внешний блокер: Connector for /leasing-monitoring not found |
| Сотрудник | GET /api/leasing-monitoring/current-employee | Не вызывается | локально 200 | Прежний демонстрационный профиль, без изменений |

Backend отправляет новый UUID и ровно три messageTypes. POST использует Content-Type/Accept application/json; GET — Accept application/json, без тела. q кодируется UTF-8 ровно один раз; проверены кириллица, пробел, &, +. При обновлении клиента сохраняется защита от устаревшего ответа и отмена предыдущего запроса.

### Совместимые имена внешнего ответа

Принятые поля UI не переименованы. Jackson JsonAlias применяется только на входе; наружу backend сериализует прежние имена:

| Integra (альтернативное имя) | UI-контракт |
|---|---|
| client.companyName | client.name |
| client.customerSince | client.serviceSince |
| leasingPayments[].contractId | leasingPayments[].contractNumber |
| leasingPayments[].outstandingAmount | leasingPayments[].remainingDebt |
| creditActivities[].creditContractId | creditActivities[].contractNumber |
| creditActivities[].description | creditActivities[].activity |
| creditActivities[].responsibleEmployee | creditActivities[].responsible |
| clientActivity.activityName | clientActivity.activity |
| clientActivity.reportingYear | clientActivity.reportingPeriod |
| clientActivity.businessStatus | clientActivity.status |
| revenueHistory[].year | revenueHistory[].period |
| revenueHistory[].revenue | revenueHistory[].amount |

Поиск использует те же aliases клиента. Поля year/reportingYear могут приходить числами: на выходе period/reportingPeriod — строки. Год обслуживания YYYY показывается как год, без выдуманной даты 1 января. Финансовый контракт UI остается рублевым; валюта иных типов не согласована. Дополнительные поля activityId/result/currency из примеров не заменяют действующие поля UI и игнорируются текущими DTO. Это не подтверждение успешного контракта отсутствующего потока мониторинга.

### Что нужно сделать в Integra

1. Опубликовать POST /rest/leasing-monitoring с агрегированным JSON по описанному контракту. Если возвращается requestId, он должен повторять UUID текущего запроса, а не фиксированное значение.
2. Передавать реальные для потока статусы integration и время synchronizedAt, если они поддерживаются. При отсутствии этих полей UI не генерирует успех.
3. Настроить фильтрацию q корпоративного поиска. Сейчас backend компенсирует нефильтрованный ответ на полученном наборе записей.
4. После публикации повторить сквозную проверку агрегированных данных и успешного обновления UI. Пока успешный E2E мониторинга с preprod не заявляется.

### Проверки подключения

- Maven: **107 тестов, 0 ошибок, 0 пропусков**. В том числе все прежние тесты, default/override конфигурация, GET/POST, UUID, JSON aliases, HTTP 400/401/403/404/500/502/503, невалидный JSON, пустой ответ, сетевые ошибки и таймауты.
- Отдельный тест использует настоящий существующий RestClient и временный HTTP-сервер: проверяет фактический UTF-8 query, заголовки и POST JSON. Другой транспортный тест проверяет внешнее происхождение 404 и отсутствие секретов в логах.
- `mvn -DskipTests package` — BUILD SUCCESS; `node --check` и `git diff --check` — без ошибок; `docker compose config` корректно разрешает оба URL.
- Выполнены прямые curl к двум Integra endpoints и curl ко всем трем локальным API собранного JAR на localhost:8080; результаты в таблице выше.
- Профиль сотрудника, глобальные стили/sidebar, другие разделы и несвязанные методы IntegraService не изменялись. Предыдущие незакоммиченные изменения сохранены.
- Браузерная проверка реального приложения: поиск «тех» показал ООО ТехПром, поиск по Client ID и ИНН выбрал соответствующие записи Integra; выбор клиента передал его ID в мониторинг; повтор сохранил реальный HTTP 404, фиктивного успеха нет. Отсутствующий клиент показывает «Клиенты не найдены». Профиль сотрудника загружается с backend. Ошибок JavaScript нет.
- На изолированных тестовых ответах в браузере повторно проверены успешное отображение текущего UI-контракта, год обслуживания без фиктивной даты, сортировка, фильтры, dialog деталей, график, частичные ответы, invalid JSON и игнорирование запоздавшего ответа. Это проверка frontend-контракта, не успешный сквозной мониторинг preprod.

Изменения этапа подключения: application.yml, docker-compose.yml, только leasing-методы IntegraService.java, LeasingMonitoringController.java (удален локальный 501), LeasingMonitoringModels.java (входные aliases), leasing-monitoring.js (пустой поиск и год), LeasingMonitoringIntegrationTest.java и этот документ. Добавлены LeasingMonitoringConfigurationTest.java и integration/LeasingMonitoringTransportTest.java. Исходное состояние файлов сохранено для сравнения; несвязанные незакоммиченные изменения не откатывались и не переформатировались.
