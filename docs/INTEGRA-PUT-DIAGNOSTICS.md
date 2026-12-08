# Диагностика PUT обращений

## Вывод по локальному коду

POST и PUT используют один `IntegraService.applicationMultipart`, один RestClient и
`baseUrl + "/rest/crm-client/task"`. Конструктор удаляет только завершающие `/` базового адреса.
При стандартной конфигурации URL обоих методов —
`https://integra-preprod.7tech.cloud/rest/crm-client/task`.
`INTEGRA_BASE_URL` может переопределить окружение; фактический адрес развернутого приложения
нужно подтвердить диагностикой. Базовый адрес должен быть без `/rest`: код не удаляет
ошибочно указанный префикс из конфигурации.

Строка `Connector for /crm-client/task not found` в приложении не формируется.
Если это тело ответа Integra, сокращенный путь может отражать внутреннюю маршрутизацию
после удаления `/rest`. Это гипотеза, не основание менять URL.
Наиболее вероятна проблема регистрации/публикации маршрута PUT в обслуживающем preprod
runtime. Настройка активного коннектора в редакторе сама по себе не подтверждает
наличие маршрута в опубликованной версии. Доступа к runtime Integra при этой проверке нет.

## Сравнение запросов

| Свойство | POST | PUT |
|---|---|---|
| UI | `createMultipart`, `submit` | `updateMultipart`, `submit` |
| Контроллер | `createApplication` | `updateApplication` |
| DTO | `CreateApplication` | `UpdateApplication` |
| URL Integra | `/rest/crm-client/task` | `/rest/crm-client/task` |
| Метод клиента | POST | PUT |
| Текстовые части | clientId, personalAccount, subject, description | applicationId, employeeId, status; непустые reason/result |
| Файл | необязательный file | необязательный file |
| Формат | multipart/form-data | multipart/form-data |

`APPROVED` не требует описания, `REJECTED` требует reason, `PROCESSED` — result.
Файл добавляется только при `file != null && !file.isEmpty()`; передается Resource,
с исходным MIME-типом либо application/octet-stream. Base64 и JSON-part отсутствуют.
Браузер не задает Content-Type вручную; boundary создает браузер. При внешнем вызове
Spring создает свой boundary и Content-Disposition для каждой части.

Клиент: RestClient с SimpleClientHttpRequestFactory, connect timeout 5 секунд,
read timeout 35 секунд. Стандартный multipart-конвертер Spring сериализует текст и
Resource и поддерживает PUT. Транспортный тест проверяет это через настоящий
локальный HTTP-сервер с production-фабрикой, а не заменой фабрики MockRestServiceServer.
Проверены boundary, завершающий delimiter, Content-Disposition, MIME файла,
неизменность бинарных байтов, Content-Length либо chunked framing, полный путь и метод.
HTTP-клиент и конвертеры не заменялись. В исходном коде нет перехватчиков/фильтров,
переписывающих метод или путь этих запросов.

`retrieve()` читает объект Application (пустой ответ также поддержан); неизвестные поля
игнорируются DTO. Любая HTTP-ошибка Integra преобразуется контроллером в локальный 502,
ResourceAccessException — в 504, ошибка чтения ответа — в 502. Поэтому локальный 502
не доказывает, что upstream также вернул 502. Поведение ошибок сохранено.

## Изменения и включение диагностики

Добавлен ApplicationRequestDiagnostics, подключаемый только к отправке POST/PUT обращений
при `integra.diagnostics-enabled=true`. По умолчанию выключен.

Локальный запуск:

```bash
INTEGRA_DIAGNOSTICS_ENABLED=true mvn spring-boot:run
```

Docker Compose (переменная уже проброшена в app):

```bash
INTEGRA_DIAGNOSTICS_ENABLED=true docker compose up -d --build app
```

Логи содержат случайный id для связи запроса и ответа, HTTP-метод, полный адрес и путь,
фактический Content-Type с boundary, имена multipart-полей, наличие/размер файла,
исходный статус Integra, категорию HTTP-ошибки либо класс транспортной ошибки
(например SocketTimeoutException). User-info/query/fragment URL исключены из логов.
Значения полей, идентификаторы клиентов/обращений/сотрудников, имена файлов, бинарные данные,
тела ответов, сообщения исключений и секретные заголовки не логируются.
Диагностика не читает тело ответа и не подавляет исключения.

Ограничение: механизм ClientHttpRequestInterceptor Spring получает сериализованное тело
как byte[], поэтому в диагностическом режиме multipart дополнительно буферизуется
и транспорт может использовать Content-Length вместо chunked. Это временный режим;
обычная отправка при выключенной диагностике остается прежней. Лимит файла 10 МБ
и всего входящего запроса 11 МБ сохранен. Если поведение зависит от включения диагностики,
проверить поддержку chunked у внешнего gateway/Integra, а не менять контракт вслепую.
После проверки выключить флаг и пересоздать контейнер/перезапустить приложение.

## Проверка Chrome DevTools и Integra

1. Включить диагностику на нужном экземпляре SA Portfolio. Открыть Network в DevTools,
   включить Preserve log, открыть `/section/energo-applications`.
2. На согласованном тестовом обращении выполнить действие сотрудника. Это реальное
   изменение данных: использовать тестовые записи и не повторять запрос автоматически.
3. Для `/api/integration/applications` проверить Method PUT и multipart Content-Type с
   boundary. В Payload проверить applicationId, employeeId, status и соответствующее
   reason/result. Без вложения file должен отсутствовать; с вложением он бинарный.
4. Посмотреть Response: локальный 502 сопровождается безопасным сообщением с исходным
   HTTP-статусом Integra. При транспортной ошибке — 504. Не публиковать HAR с данными клиентов.
5. В логах backend найти method=PUT, сверить host и `/rest/crm-client/task`, затем ответ
   с тем же диагностическим id. DevTools показывает только браузер → портфолио,
   внешний URL проверяется в логах backend.
6. В Integra сверить именно preprod, обслуживающий host, опубликованную версию потока,
   активность и метод PUT в runtime, успешную публикацию и регистрацию пары метод+путь.
   Проверить дубликаты/конфликты PUT, обновление всех реплик, логи регистрации коннектора.
7. Сверить с рабочим POST соглашение о префиксе `/rest` в UI и runtime. Проверить gateway:
   маршрутизацию PUT, переписывание путей, redirects, разрешенные методы. По времени
   сопоставить входящий запрос в gateway/Integra с вызовом backend.
8. Если PUT дошел с правильным методом и путем, но runtime сообщает Connector not found,
   исправлять публикацию/маршрутизацию на стороне Integra. Если коннектор уже найден,
   но возникает следующая ошибка, проверять его multipart-разбор и бизнес-обработчик.

## Тесты

`ApplicationsIntegrationTest`: POST с файлом/без, все три PUT-статуса с файлом/без,
пропуск пустого file, ошибки upstream 404/500 и таймаут, безопасный ответ и логи.
`ApplicationTransportTest`: фактический сетевой вызов production HTTP-клиентом на loopback,
POST и все PUT-статусы с бинарным файлом/без, завершающие слеши base URL,
выключенная/включенная диагностика и отсутствие персональных данных в логах.
Внешняя Integra в тестах не вызывается; реальные данные не изменяются.

Запуск: `mvn test`. В sandbox Mockito может не подключить Java-агент;
в таком случае нужен разрешенный запуск вне sandbox, без изменения тестируемого кода.
