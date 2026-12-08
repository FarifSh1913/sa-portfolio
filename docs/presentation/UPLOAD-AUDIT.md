# Проверка загрузки презентации — 2026-12-01

Проверена текущая рабочая копия sa-portfolio. Изменения, уже существовавшие до задачи, сохранены. Автоматический commit/push не выполнялся. Реальные потоки Интегры не вызывались, тестовые обращения не создавались.

## Вывод

Транспорт файлов уже был общим с рабочим «Энерго». Все три операции презентации используют `MultipartTransport.filePart(MultipartFile)`; менять формат передачи не потребовалось. JSON с `file.base64`, наблюдаемый на входе потока, не является исходящим телом монолита: монолит отправляет бинарный multipart. Выбор между Base64 и S3 следует проверять при обработке HTTP-входа в Интегре. Это направление диагностики, а не доказанная причина.

Сохранение в S3 НЕ подтверждено: фактический ответ/вход потока с `guid`, `url`, `storage` в рамках этой задачи не получен. Влияние размера и MIME на выбор хранилища самой Интегрой локальные тесты исключить не могут.

## Сравнение цепочек

| Уровень | «Энерго» | Презентация |
|---|---|---|
| Frontend | `new FormData()`, строки через append, исходный File в поле file | То же для POST media, POST/PUT projects |
| JSON Blob / Base64 | Не используется | Не используется; Blob для локальной демонстрационной PNG превращается в File с image/png, это не JSON Blob |
| Заголовок запроса браузера | Boundary задаёт браузер | То же; request() не задаёт Content-Type вручную |
| Backend | `@RequestParam` строк, `@RequestPart MultipartFile` | То же; при POST projects файл обязателен, при PUT необязателен |
| Части исходящего запроса | `LinkedMultiValueMap<String,Object>` | То же |
| Файловая часть | `MultipartTransport.filePart(file)` | Тот же helper во всех трёх операциях |
| Имя | `file.getResource().getFilename()` через Spring converter | То же, проверено кириллическое имя |
| MIME части | Из MultipartFile, fallback application/octet-stream | Тот же helper; предварительно разрешены только форматы презентации |
| Content-Disposition | Spring: form-data; name="file"; filename="…" | Идентичен при одном файле |
| Content-Type запроса | multipart/form-data;boundary=… | То же, boundary генерирует RestClient |
| Текстовые части | text/plain, поля clientId/personalAccount/subject/description | text/plain, mediaKey либо title/description/sortOrder |
| HTTP-клиент до изменения | integraHttpClient, RestClient + SimpleClientHttpRequestFactory | Копия того же клиента через mutate |
| HTTP-клиент после изменения | Не изменён | Копия с той же потоковой фабрикой и отдельно настраиваемыми connect/read timeout |
| Авторизация | Для создания обращения отдельный токен не добавляется | При непустом PRESENTATION_API_TOKEN добавляется Bearer |
| Дополнительные заголовки | Опциональный диагностический interceptor | Этот interceptor не подключается; X-Correlation-ID отправляется upstream только для GET media |
| Контроль размера до изменения | UI 10 МиБ + servlet | UI и backend: 10 МиБ медиа / 5 МиБ изображения + servlet |
| Контроль размера после изменения | Не изменён | Только общие настраиваемые servlet-лимиты; проверка непустого файла сохранена |
| Проверки формата | Своя существующая логика | MIME и первые 32 байта сигнатуры; список форматов не изменён |

Тестирование исходящего «Энерго» проводилось вызовом существующего сервиса с локальным URL, а не созданием обращения в реальном потоке. Большой файл сравнивался на уровне backend-транспорта; ограничение 10 МиБ в UI «Энерго» сохранено.

## Multipart до и после

Формат не изменился. Boundary ниже условный; CRLF обозначены переносами. В wire-тестах SimpleClientHttpRequestFactory использует `Transfer-Encoding: chunked`. Значение Content-Length отдельной файловой части рассчитывает Spring.

Одинаковая файловая часть «Энерго» и презентации:

```http
Content-Disposition: form-data; name="file"; filename="Интегра демо.mp4"
Content-Type: video/mp4
Content-Length: 2086638

<2086638 исходных бинарных байтов>
```

POST media — до и после:

```http
POST /rest/knowledge-base/media HTTP/1.1
Content-Type: multipart/form-data; boundary=BOUNDARY

--BOUNDARY
Content-Disposition: form-data; name="mediaKey"
Content-Type: text/plain;charset=UTF-8

slide.advantages
--BOUNDARY
Content-Disposition: form-data; name="file"; filename="demo.mp4"
Content-Type: video/mp4

<бинарные байты MP4>
--BOUNDARY--
```

POST projects / PUT projects/{id} — до и после (для PUT меняется строка метода/URL):

```http
POST /rest/knowledge-base/projects HTTP/1.1
Content-Type: multipart/form-data; boundary=BOUNDARY

--BOUNDARY
Content-Disposition: form-data; name="title"
Content-Type: text/plain;charset=UTF-8

Название проекта
--BOUNDARY
Content-Disposition: form-data; name="description"
Content-Type: text/plain;charset=UTF-8

Описание
--BOUNDARY
Content-Disposition: form-data; name="sortOrder"
Content-Type: text/plain;charset=UTF-8

1
--BOUNDARY
Content-Disposition: form-data; name="file"; filename="project.png"
Content-Type: image/png

<бинарные байты PNG>
--BOUNDARY--
```

При PUT без нового изображения вся файловая часть отсутствует. Ни поле fileId, ни guid, ни storage монолит не добавляет: их создаёт Интегра. Ответ POST media по прежнему контракту содержит mediaKey/fileId/fileName/contentType. Преобразование guid в fileId при формировании этого ответа — задача потока Интегры; ожидаемый входной объект file с S3-метаданными и ответ API — разные структуры.

## Размер и память

Удалены `presentation.media-max-bytes`, `presentation.image-max-bytes`, env `PRESENTATION_MEDIA_MAX_BYTES`, `PRESENTATION_IMAGE_MAX_BYTES`, передача этих лимитов в HTML и проверки размера в JS/Java презентации.

Общие защитные значения servlet сохранены: `MULTIPART_MAX_FILE_SIZE=10MB`, `MULTIPART_MAX_REQUEST_SIZE=11MB`. Это настраиваемые инфраструктурные пределы, а не бизнес-лимиты презентации. Без изменения env видео более 10 MB по-прежнему отклоняется сервером.

Пример конфигурации больших видео (подобрать под окружение):

```dotenv
MULTIPART_MAX_FILE_SIZE=256MB
MULTIPART_MAX_REQUEST_SIZE=257MB
MULTIPART_FILE_SIZE_THRESHOLD=0B
PRESENTATION_CONNECT_TIMEOUT=5s
PRESENTATION_READ_TIMEOUT=120s
PRESENTATION_UPLOAD_TIMEOUT_MS=600000
```

Порог `0B` явно задаёт запись multipart на временный диск, а не накопление файла в Java heap. Для исходящего файла используется Resource и потоковая фабрика Spring, для проверки формата читаются только 32 байта. В production-пути презентации не используются getBytes/readAllBytes/Base64. Локальные HTTP-тесты намеренно собирают запросы в память для побайтного сравнения; это не production-код. Измерения пикового RSS и нагрузочного теста параллельных загрузок не выполнялись.

В Caddyfile репозитория нет max_size, request_buffers или заданных тайм-аутов передачи тела. Dockerfile не задаёт ограничения файлов. Compose передаёт env для размера/порога и тайм-аутов; требуется достаточное место для временных файлов контейнера. Конфигурация внешнего прокси, ресурсы контейнера в реальном развёртывании и ограничения Интегры локально не установлены.

Browser timeout загрузки теперь 300000 мс по умолчанию вместо фиксированных 40000. Для остальных запросов JS остаётся 40000 мс. Read timeout HTTP-клиента по умолчанию 35s и connect timeout 5s сохранены, теперь независимо настраиваются для презентации; клиент «Энерго» не изменён. Read timeout не ограничивает полную длительность отправки и не является write timeout.

## Проверки

Успешны 50 Java-проверок и 2 Node-проверки:

- PresentationTransportTest: 8 сценариев, все 6 MIME, MP4 11 МиБ + 1 байт, PNG 6 МиБ + 1 байт. Проверены POST media, POST projects, PUT projects с файлами. Файловая часть побайтно совпадает с «Энерго»; извлечённые байты совпадают с исходными; кириллическое имя, MIME, boundary, chunked и текстовые части корректны. Тестовый getBytes() запрещён и не вызывался.
- PresentationMultipartLimitTest: настоящий embedded Tomcat с пределами 12/13 MB принимает 11 МиБ, возвращает 413 для 12 МиБ + 1 байт; отклонённый файл до клиента Интегры не доходит. Upstream подменён. Проверяются реальные servlet-лимиты, не предварительно разобранный MockMvc multipart.
- PresentationProxyTest: 12 проверок контрактов, ошибок, MIME, Range, CRUD, PUT без файла.
- PresentationPageTest: 2 проверки страницы и ресурсов, успешный запуск Spring-контекста с отдельным HTTP-клиентом презентации.
- ApplicationTransportTest: 10 регрессионных сценариев существующего транспорта «Энерго».
- ApplicationsIntegrationTest: 17 существующих проверок «Энерго».
- upload.mjs: приём больших файлов на frontend, сохранение проверки MIME/сигнатуры, передача исходного FormData без вручную заданного Content-Type, применение настроенного timeout.

Первый запуск Java-тестов был ограничен sandbox (loopback bind и Mockito attach); повтор вне sandbox прошёл успешно. Wire-тесты используют синтетические байты с правильными сигнатурами: они проверяют транспорт, а не декодирование/воспроизведение. Видеоплеер, GIF, автозапуск, визуальный дизайн и логика показа изображений не изменялись; браузерный визуальный прогон в этой задаче не выполнялся.

## Что проверить в Интегре

1. Сопоставить настройки HTTP-входа `/crm-client/task` и `/knowledge-base/media`, а также POST/PUT projects: режим обработки multipart-файла, сохранение в хранилище, storage/store и подключение S3. Названия настроек зависят от платформы, здесь не предполагаются.
2. Установить, на каком этапе создаётся file.base64 и почему этот endpoint не отдаёт guid/url/storage. Проверить логи входного обработчика и обращения к S3, а не только содержимое одного бакета.
3. Проверить, не выбирается ли другое хранилище/бакет/префикс, и права учётной записи, включая влияние необязательного Bearer-токена.
4. В согласованном тестовом потоке сравнить один и тот же PNG и MP4 на обоих endpoint. Для каждого MIME повторить малый и большой размер, удерживая неизменными настройки и авторизацию. Так можно отделить влияние endpoint, размера и формата. В этой задаче такой эксперимент не проводился.
5. При необходимости сравнить chunked-передачу с Content-Length: текущие реальные локальные запросы обоих механизмов одинаково используют chunked, поэтому различие на стороне монолита не обнаружено.
6. Убедиться, что после сохранения на входе потока есть guid, url, storage=S3_STORAGE; только затем считать сохранение подтверждённым и сохранять привязку guid в PostgreSQL.

## Изменённые файлы в рамках задачи

- `src/main/java/ru/portfolio/sa/presentation/PresentationClient.java`
- `src/main/java/ru/portfolio/sa/presentation/PresentationFiles.java`
- `src/main/java/ru/portfolio/sa/presentation/PresentationPageController.java`
- `src/main/java/ru/portfolio/sa/presentation/PresentationConfiguration.java` (новый)
- `src/main/resources/static/presentation/api.js`
- `src/main/resources/templates/presentation/index.html` (только служебные data-атрибуты)
- `src/main/resources/application.yml`
- `docker-compose.yml`
- `src/test/java/ru/portfolio/sa/presentation/PresentationProxyTest.java`
- `src/test/java/ru/portfolio/sa/presentation/PresentationTransportTest.java` (новый)
- `src/test/java/ru/portfolio/sa/presentation/PresentationMultipartLimitTest.java` (новый)
- `src/test/presentation/upload.mjs` (новый)
- `docs/presentation/API.md`
- `docs/presentation/README.md`
- `docs/presentation/UPLOAD-AUDIT.md` (этот отчёт)

`MultipartTransport`, frontend/backend «Энерго», существующая IntegraConfiguration, URL, названия полей и модели ответов не изменялись.
