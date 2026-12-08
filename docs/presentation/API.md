# Живая презентация: API и настройки

Страница: `GET /knowledge-base`. Все обращения браузера идут на `/api/presentation`. Backend использует копию существующего `integraHttpClient` с теми же multipart-конвертерами и потоковой фабрикой `SimpleClientHttpRequestFactory` (настраиваемые connect timeout 5 с, read timeout 35 с), адрес `integra.base-url` и новые относительные пути. Никакого локального хранения проектов или файлов нет. Описанные методы Интегры — предварительные контракты, потоки реализуются отдельно.

## Маршруты

| Метод | Монолит | Интегра по умолчанию |
|---|---|---|
| GET | `/api/presentation/media?mediaKey=...` | `/rest/knowledge-base/media?mediaKey=...` |
| POST | `/api/presentation/media` | `/rest/knowledge-base/media` |
| GET | `/api/presentation/projects` | `/rest/knowledge-base/projects` |
| GET | `/api/presentation/projects/{id}` | `/rest/knowledge-base/projects/{id}` |
| POST | `/api/presentation/projects` | `/rest/knowledge-base/projects` |
| PUT | `/api/presentation/projects/{id}` | `/rest/knowledge-base/projects/{id}` |
| DELETE | `/api/presentation/projects/{id}` | `/rest/knowledge-base/projects/{id}` |

Полный адрес медиа в preprod: `https://integra-preprod.7tech.cloud/rest/knowledge-base/media`.
Полный адрес проектов: `https://integra-preprod.7tech.cloud/rest/knowledge-base/projects`.

## GET media

Обязательный query `mediaKey` — стабильный технический ключ, не отображаемое название.

```http
GET /api/presentation/media?mediaKey=connector.kafka
Range: bytes=0-1048575
```

- `200`: бинарный файл, `Content-Type: video/mp4`, `video/webm` или `image/gif`.
- Для ключей `project.{id}.image`: `image/png`, `image/jpeg` или `image/webp`.
- `404`: файл отсутствует; пустая область UI, загрузка доступна.
- `206`: часть файла, передаются `Content-Range`, `Accept-Ranges`, `Content-Length`.
- `416`: диапазон недоступен, передаётся `Content-Range`, если он есть у Интегры.

Backend пересылает один `Range` и `If-Range`, `ETag`/`Last-Modified`, копирует ответ потоком внутри `RestClient.exchange`, не собирая всё видео в `byte[]`. URL задаёт сервер, произвольные внешние URL не принимаются. Ответ содержит `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `X-Correlation-ID`; correlation ID GET медиа также отправляется в Интегру.

UI сначала делает небольшой GET `Range: bytes=0-0`, чтобы отличить 404 от ошибки и определить MIME. После этого `<video>`/`<img>` получает тот же локальный URL. Если Интегра игнорирует Range и возвращает 200, показ файла возможен, но эффективная перемотка большого видео не гарантируется. Собственной нарезки видео нет. Поддержка Range реальной Интегрой пока не подтверждена.

## POST media

`multipart/form-data`, boundary формируется браузером и HTTP-клиентом автоматически.

| Поле | Тип | Требование |
|---|---|---|
| mediaKey | string | Обязательно; прежний ключ при замене |
| file | binary | MP4 / WebM / GIF, обязательно |

```bash
curl -X POST http://localhost:8115/api/presentation/media \
  -F 'mediaKey=connector.kafka' \
  -F 'file=@kafka-demo.mp4;type=video/mp4'
```

Успех `200`, JSON:

```json
{
  "mediaKey": "connector.kafka",
  "fileId": "file-123",
  "fileName": "kafka-demo.mp4",
  "contentType": "video/mp4"
}
```

Интегра сохраняет файл и заменяет маппинг `mediaKey → fileId`. Монолит проверяет совпадение ключа и наличие fileId. После успешного POST UI заново получает медиа. Ошибка POST не считается сохранением. Автоматического повторения мутаций нет. Изображения проектов изменяются через CRUD проекта, POST media с `project.*` отклоняется.

## Модель проекта

```json
{
  "id": 1,
  "title": "Название проекта",
  "description": "Описание проекта",
  "imageFileId": "file-123",
  "sortOrder": 1
}
```

- `id`: положительный integer/long. Для браузера используйте значения в безопасном диапазоне JavaScript, до 9007199254740991.
- `title`: непустая строка до 300 символов.
- `description`: строка до 10000 символов; допустима пустая строка.
- `imageFileId`: nullable string.
- `sortOrder`: integer (32-bit), обязателен.

## GET projects

Ответ `200` — JSON-массив объектов проекта, без пагинации и без обёртки `items`:

```json
[
  {
    "id": 1,
    "title": "Название проекта",
    "description": "Описание проекта",
    "imageFileId": "file-123",
    "sortOrder": 1
  }
]
```

Нет проектов — `[]`. Монолит упорядочивает ответ по `sortOrder`, затем `id`. Фронтенд не создаёт начальных записей.

## GET projects/{id}

Ответ `200` — один объект проекта выше. `404` — нет записи. UI выполняет этот GET перед просмотром и редактированием, даже если карточка уже загружена.

## POST projects

`multipart/form-data`:

- `title` — обязательная строка.
- `description` — строка, допускается пустая.
- `sortOrder` — целое число.
- `file` — обязательное изображение PNG/JPEG/WebP.

```bash
curl -X POST http://localhost:8115/api/presentation/projects \
  -F 'title=Название проекта' -F 'description=Описание проекта' \
  -F 'sortOrder=1' -F 'file=@project.png;type=image/png'
```

Успех `201` — объект созданного проекта. Интегра создаёт запись, сохраняет изображение и маппинг `project.{id}.image`. Монолит ничего не сохраняет самостоятельно.

## PUT projects/{id}

Те же поля, но `file` необязателен:

```bash
curl -X PUT http://localhost:8115/api/presentation/projects/1 \
  -F 'title=Обновлённое название' -F 'description=Описание проекта' -F 'sortOrder=2'
```

Без `file` Интегра сохраняет прежнее изображение. С `file` — заменяет его и маппинг. Успех `200` — полный обновлённый объект проекта. `404/409/422` — ошибка, UI не имитирует сохранение.

## DELETE projects/{id}

Без тела. Успех `204` без тела. Только после успеха UI обновляет список. При `403/409/5xx` карточка остаётся. Удаление самого файла и связанного маппинга — ответственность Интегры.

Изображение для карточки:

```http
GET /api/presentation/media?mediaKey=project.1.image
```

## Ошибки

```json
{"status":413,"message":"Файл превышает допустимый размер."}
```

Сохраняются коды upstream `400, 401, 403, 404, 409, 413, 415, 422, 429, 503`; прочие ошибки upstream становятся `502`. Тайм-аут/сетевая недоступность — `504`. Неподдерживаемый бинарный ответ — `502`. Некорректные параметры — `400`. Исходный текст ошибки Интегры, её токены и содержимое файлов не выводятся клиенту и не логируются кодом презентации.

404 GET media отличается от 404 проектов: отсутствие медиа не является системной ошибкой. Если не создан сам endpoint медиа, его 404 также неотличим от отсутствия файла; для недоступного сервиса предпочтителен 503.

## Конфигурация

| Env | Spring property | По умолчанию |
|---|---|---|
| INTEGRA_BASE_URL | integra.base-url | https://integra-preprod.7tech.cloud |
| PRESENTATION_MEDIA_PATH | presentation.media-path | /rest/knowledge-base/media |
| PRESENTATION_PROJECTS_PATH | presentation.projects-path | /rest/knowledge-base/projects |
| PRESENTATION_API_TOKEN | presentation.api-token | пусто; необязательный серверный Bearer |
| PRESENTATION_CONNECT_TIMEOUT | presentation.connect-timeout | 5s |
| PRESENTATION_READ_TIMEOUT | presentation.read-timeout | 35s |
| PRESENTATION_UPLOAD_TIMEOUT_MS | presentation.upload-timeout-ms | 300000 (5 минут) |
| MULTIPART_MAX_FILE_SIZE | spring.servlet.multipart.max-file-size | 10MB |
| MULTIPART_MAX_REQUEST_SIZE | spring.servlet.multipart.max-request-size | 11MB |
| MULTIPART_FILE_SIZE_THRESHOLD | spring.servlet.multipart.file-size-threshold | 0B (файл сразу на временный диск) |

Отдельные бизнес-лимиты презентации 10/5 МиБ удалены на frontend и backend; переменные `PRESENTATION_MEDIA_MAX_BYTES` и `PRESENTATION_IMAGE_MAX_BYTES` больше не используются. Сохранены общие защитные servlet-лимиты 10/11 MB по умолчанию, конфигурируемые через env. Для больших видео увеличьте их, например `MULTIPART_MAX_FILE_SIZE=256MB`, `MULTIPART_MAX_REQUEST_SIZE=257MB`. Эти значения действуют на весь монолит, но собственная проверка размера в UI «Энерго» не изменена.

Все перечисленные env передаются в Compose. Порог `0B` сохраняет входящий multipart на временном диске; нужен свободный диск контейнера для параллельных загрузок. Исходящая файловая часть использует `MultipartFile.getResource()` и потоковый HTTP-клиент, без `getBytes()`/Base64/JSON Blob. Проверка сигнатуры читает только первые 32 байта. Постоянного файлового хранилища в монолите нет.

В Caddyfile репозитория только `reverse_proxy`, отдельного ограничения размера или буферизации тела не задано. Настройки внешних ingress/proxy и самой Интегры требуют отдельной проверки. При медленных загрузках согласуйте `PRESENTATION_UPLOAD_TIMEOUT_MS` (полный браузерный запрос) и `PRESENTATION_READ_TIMEOUT` (ожидание ответа upstream, не общий срок загрузки). Тайм-аут подключения задаётся `PRESENTATION_CONNECT_TIMEOUT`. Тайм-ауты должны быть положительными. GET/воспроизведение сохранили браузерный тайм-аут 40 с. HTTP-клиент не вводит отдельный лимит размера и не задаёт отдельный write timeout.

На frontend и backend проверяются непустой файл, MIME и сигнатура; размер ограничивает servlet-контейнер. MP4 проверяется по `ftyp`, WebM по EBML, GIF/PNG/JPEG/WebP по сигнатурам. Это проверка формата, не антивирус и не полноценное декодирование файла. Только указанные медиаформаты возвращаются браузеру. Новые зависимости не добавлялись.

В текущем проекте нет Spring Security / локальной модели пользователей и ролей. Новые методы наследуют существующую доступность монолита; проверки пользовательских ролей не выдуманы. Ответы Интегры 401/403 обрабатываются, браузерные cross-site мутации отклоняются по Sec-Fetch-Site. Перед внешней публикацией права записи должны обеспечиваться принятым контуром доступа / Интегрой; сервисный Bearer сам по себе не разделяет права пользователей.

Полный список ключей: [media-keys.json](media-keys.json).

Сравнение с «Энерго», wire-примеры и ограничения проверки S3: [UPLOAD-AUDIT.md](UPLOAD-AUDIT.md).
