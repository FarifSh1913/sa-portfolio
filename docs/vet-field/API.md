# Полевой ветеринар: контракт Интегры v1

Это **не существующий подтверждённый API**: ниже полный контракт, под который реализован UI. Рабочих заглушек нет. Все записи, права, бизнес-правила, история, файлы, OCR и отправка писем принадлежат Интегре. PostgreSQL/JPA/JDBC и локальное бизнес-хранилище не добавлены.

## Подключение и транспорт

`VET_FIELD_INTEGRA_BASE_URL` — необязательное переопределение полного корня API без завершающего `/`. По умолчанию используется `${integra.base-url}/rest/vet-field`, то есть `https://integra-preprod.7tech.cloud/rest/vet-field` при стандартной конфигурации проекта. Явное пустое значение отключает интеграцию с ответом 503. Необязательный `VET_FIELD_INTEGRA_TOKEN` хранится на сервере, передаётся как Bearer. Клиент наследует существующий RestClient через mutate; текущая аутентификация приложения не меняется. Если Интегре нужен пользовательский контекст, существующая серверная интеграция должна устанавливать его в RestClient; браузерные токены/cookie произвольно не пересылаются. В данном проекте отдельная Spring Security конфигурация отсутствует. API Интегры обязан самостоятельно проверять права пользователя; скрытие кнопок не является контролем доступа.

Например, локальный `GET /api/vet-field/animals` проксируется в `GET https://integra-preprod.7tech.cloud/rest/vet-field/animals`. Дополнительный сегмент `/api` в адрес Интегры не добавляется.

Браузер вызывает только `/api/vet-field/**`; прокси вызывает перечисленные ниже относительные пути. Передаются `X-Correlation-ID`, `Idempotency-Key`, `If-Match`. Логи содержат только HTTP-код/тип транспортной ошибки и correlation ID, без URL, query, тела, ФИО и токенов. Ответы имеют `Cache-Control: no-store`. Тайм-ауты подключения/ответа: 5/35 секунд. GET повторяется один раз при сетевой ошибке или 502/503/504; изменения автоматически не повторяются.

Идентификаторы: строки `[A-Za-z0-9_-]{1,200}`. Реестры: `page` с 0, `size=20` (поиск выбора — 10), `q`. Ответ `{items,page,size,total}`; `total` — общее количество после фильтров, `items` — только текущая страница. Даты `YYYY-MM-DD`, время `HH:mm[:ss]`, метки времени — ISO 8601. Количества/дозы могут быть десятичными строками. Необязательные значения: null или отсутствующий ключ.

Все изменения требуют `Idempotency-Key`. Интегра должна атомарно сохранять ключ и результат операции, возвращать тот же результат для повторного идентичного запроса, 409 — при том же ключе с другим телом. `If-Match` содержит версию записи; при конфликте — 409/412. Идемпотентность проверяется **до версии**, чтобы повтор завершения с предыдущей версией возвращал первоначальный акт, а не создавал второй. Клиент при неизвестном исходе создания черновика повторяет прежние тело и ключ, получает ID и затем сохраняет более новые изменения.

## Полный перечень методов

| Метод | Путь | Назначение / query |
|---|---|---|
| GET | `/context` | Пользователь, права, функции и правила обязательности |
| GET | `/home` | Последние акты, недавно открытые животные, число/ссылка черновиков |
| GET | `/lookups` | Поиск справочника: `type,q,page,size`; `speciesId` для пород |
| GET | `/animals` | Реестр: `q,speciesId,ownerId,page,size` |
| POST | `/animals` | Создать животное |
| GET | `/animals/{id}` | Карточка с владельцем и связанными актами |
| PUT | `/animals/{id}` | Изменить основные сведения |
| PUT | `/animals/{id}/owner` | Связать животное с владельцем: `{ownerId}` |
| DELETE | `/animals/{id}` | Удалить с проверкой прав и связей |
| POST | `/animals/{id}/viewed` | `{}`; запомнить открытие для главной, если функция включена |
| POST | `/passport/recognize` | Multipart `file`, JPEG/PNG до 10 МБ; распознать физический паспорт |
| GET | `/owners` | Реестр: `q,type,region,page,size` |
| GET | `/owners/duplicates` | `name,phone,email,excludeId`; возможные дубли |
| POST | `/owners` | Создать владельца |
| GET | `/owners/{id}` | Карточка, связанные животные/акты |
| PUT | `/owners/{id}` | Изменить владельца |
| DELETE | `/owners/{id}` | Удалить с проверкой прав и связей |
| GET | `/acts` | `q,dateFrom,dateTo,status,animalId,ownerId,page,size` |
| GET | `/acts/{id}` | Карточка завершённого акта или черновика |
| POST | `/acts/drafts` | Создать черновик, неполные данные разрешены |
| PUT | `/acts/{id}/draft` | Обновить только DRAFT, неполные данные разрешены |
| POST | `/acts/{id}/finalize` | `{}`; валидировать, присвоить номер и NEW, связать записи атомарно |
| PUT | `/acts/{id}` | Изменить акт, только если разрешены статусом и правами |
| DELETE | `/acts/{id}` | Удалить при наличии прав и отсутствии запрещающих связей |
| GET | `/acts/{id}/print` | PDF для просмотра и печати |
| POST | `/acts/{id}/email` | `{}`; отправить владельцу на e-mail из его записи |
| GET | `/vaccines` | Реестр: `q,manufacturerId,diseaseId,page,size` |
| POST | `/vaccines` | Создать, если справочник доступен для изменения |
| GET | `/vaccines/{id}` | Карточка с производителем, сроком годности, сертификатами |
| PUT | `/vaccines/{id}` | Изменить при наличии прав |
| DELETE | `/vaccines/{id}` | Удалить при наличии прав |
| GET | `/diseases` | Реестр: `q,status,page,size` |
| POST | `/diseases` | Создать при наличии прав |
| GET | `/diseases/{id}` | Карточка |
| PUT | `/diseases/{id}` | Изменить при наличии прав |
| DELETE | `/diseases/{id}` | Удалить при наличии прав |
| GET | `/manufacturers` | Реестр: `q,status,page,size` |
| POST | `/manufacturers` | Создать при наличии прав |
| GET | `/manufacturers/{id}` | Карточка |
| PUT | `/manufacturers/{id}` | Изменить при наличии прав |
| DELETE | `/manufacturers/{id}` | Удалить при наличии прав |
| GET | `/certificates/{id}/content` | PDF сертификата через Интегру |

Для POST/PUT записей возвращается полноценная запись с `id`, `version`, правами и актуальными отображаемыми полями; одного `204` недостаточно. DELETE и `/viewed` могут возвращать 204. Не отдавать браузеру подписанные URL сторонних хранилищ: документы возвращаются байтами через Интегру.

## Контекст и правила

```json
{
  "user": {"id":"u1","name":"Специалист","specialistId":"s1","departmentId":"dep1","departmentName":"Выездная группа"},
  "permissions": ["animals.create","owners.create","acts.create","vaccines.create","diseases.create","manufacturers.create"],
  "capabilities": {"passportOcr":true,"print":true,"email":true,"recentAnimals":true},
  "validation": {
    "animals":{"required":["speciesId"]},
    "owners":{"required":["type","name","phone"]},
    "vaccination":{"required":["diseaseId","vaccineId","date","time","specialistId"]},
    "vaccines":{"required":["name"]},
    "diseases":{"required":["name"]},
    "manufacturers":{"required":["name"]}
  }
}
```

Это пример правил, а не жёстко заданные требования UI. Только вид животного обязателен согласно ТЗ; остальные поля определяются `validation`. Номер паспорта не требуется в режиме «Нет паспорта». Межполевые правила, валидность дозировок, правомерность изменения и удаления проверяет Интегра и возвращает ошибки полей. В отсутствие контекста создание недоступно; функции OCR/печати/e-mail скрыты или явно недоступны.

Типы `/lookups`: `species`, `breeds`, `units`, `administrationRoutes`, `specialists`, `departments`, `vaccineStatuses`, `dictionaryStatuses`.

```json
{"items":[{"id":"species-1","name":"Крупный рогатый скот"}],"page":0,"size":10,"total":1}
```

## Главная

```json
{
  "recentActs":[{"id":"act-1","number":"АКТ-001","status":"NEW","animalName":"Животное 1"}],
  "recentAnimals":[{"id":"animal-1","name":"Животное 1","identifier":"000123"}],
  "draftCount":1,
  "resumeDraft":{"id":"draft-1","status":"DRAFT"}
}
```

Недавно открытые и черновики — данные текущего пользователя, хранятся в Интегре. Клиент не использует localStorage, IndexedDB или cookies для бизнес-данных.

## Животное

POST/PUT:

```json
{
  "speciesId":"species-1","name":"Животное 1","breedId":"breed-1","sex":"FEMALE",
  "birthDate":"2023-05-10","approximateAge":null,"color":"Чёрно-белый",
  "identifier":"000123","passportNumber":null,"comment":""
}
```

Ответ (и GET карточки):

```json
{
  "id":"animal-1","version":1,
  "speciesId":"species-1","speciesName":"Крупный рогатый скот",
  "name":"Животное 1","breedId":"breed-1","breedName":"Порода 1","sex":"FEMALE",
  "birthDate":"2023-05-10","approximateAge":null,"color":"Чёрно-белый",
  "identifier":"000123","passportNumber":null,"comment":"",
  "ownerId":"owner-1","ownerName":"Владелец 1","lastVaccinationDate":"2026-11-24",
  "permissions":{"edit":true,"delete":false},
  "acts":[{"id":"act-1","number":"АКТ-001","status":"NEW"}]
}
```

`PUT /animals/animal-1/owner` принимает `{"ownerId":"owner-1"}`, возвращает обновлённое животное с новой версией. Привязка выполняется при переходе со второго шага; создание владельца само по себе не меняет животное. Связь также должна проверяться/фиксироваться атомарно при завершении акта.

OCR ответ:

```json
{
  "fields":{"speciesId":"species-1","speciesName":"Крупный рогатый скот","name":"Животное 1","identifier":"000123","passportNumber":"VP-0123","birthDate":"2023-05-10"},
  "warnings":[]
}
```

OCR не сохраняет/не изменяет животное автоматически. Пользователь подтверждает перенос распознанных значений в форму, затем сохраняет. Фото не хранятся локально. Если API отсутствует — `capabilities.passportOcr=false` или HTTP 404/501.

## Владелец

POST/PUT:

```json
{"type":"PERSON","name":"Владелец 1","phone":"+70000000000","email":"owner@example.org","address":"Адрес проведения","region":"Регион","locality":"Населённый пункт"}
```

Типы: `PERSON`, `LEGAL_ENTITY`, `FARM`. Ответ содержит эти поля плюс:

```json
{"id":"owner-1","version":1,"typeName":"Физическое лицо","permissions":{"edit":true,"delete":false},"animals":[{"id":"animal-1","name":"Животное 1"}],"acts":[{"id":"act-1","number":"АКТ-001","status":"NEW"}]}
```

`/owners/duplicates` возвращает `{items,page,size,total}` с кандидатами `id,name,phone,email`. UI предлагает выбрать существующего владельца либо подтвердить, что это другой человек/организация. При недоступности проверки создание владельца не выполняется. Интегра обязана проверять уникальность и связи независимо от предварительного поиска.

## Черновик и акт

POST `/acts/drafts`, PUT `/acts/{id}/draft`:

```json
{
  "data": {
    "animalId":"animal-1",
    "ownerId":"owner-1",
    "vaccination": {
      "diseaseId":"disease-1","diseaseName":"Заболевание 1",
      "vaccineId":"vaccine-1","vaccineName":"Вакцина 1",
      "batch":"SER-001","date":"2026-11-24","time":"10:30",
      "dose":"2.5","unit":"unit-ml","unitName":"мл",
      "administrationRoute":"route-sc","animalCount":"1",
      "specialistId":"s1","specialistName":"Специалист",
      "departmentId":"dep1","departmentName":"Выездная группа",
      "address":"Адрес проведения",
      "location":{"latitude":55.75,"longitude":37.61,"accuracy":25},
      "comment":""
    }
  }
}
```

`location` необязательна; появляется только после явного запроса пользователя и разрешения браузера. Отображаемые `*Name` могут присутствовать в черновике для восстановления формы, но авторитетные названия и права Интегра должна определять по ID. Вид мероприятия для этих актов всегда вакцинация, дополнительных бизнес-статусов UI не добавляет.

Ответ сохранения и GET черновика:

```json
{
  "id":"draft-1","status":"DRAFT","version":3,"number":null,
  "data":{"animalId":"animal-1","ownerId":"owner-1","vaccination":{"date":"2026-11-24","time":"10:30"}},
  "permissions":{"edit":true,"delete":true,"print":false,"email":false}
}
```

`data` в ответе GET должна содержать **все последние сохранённые значения**. Неполные черновики разрешены. Автосохранение: 800 мс после изменения и перед контролируемым выходом. Для перезагрузки применяется предупреждение при несохранённых изменениях; гарантируется восстановление последней подтверждённой сервером версии, не последнего нажатия клавиши. После первого сохранения URL получает `?draft={id}`. Одновременное редактирование защищается версией.

POST `/acts/draft-1/finalize`, тело `{}`, возвращает:

```json
{
  "id":"draft-1","number":"АКТ-001","status":"NEW","version":4,
  "animalName":"Животное 1","ownerName":"Владелец 1","ownerEmail":"owner@example.org",
  "diseaseName":"Заболевание 1","vaccineName":"Вакцина 1","vaccinationDate":"2026-11-24",
  "data":{"animalId":"animal-1","ownerId":"owner-1","vaccination":{"date":"2026-11-24","time":"10:30","batch":"SER-001","dose":"2.5"}},
  "vaccination":{"specialistName":"Специалист","departmentName":"Выездная группа","diseaseName":"Заболевание 1","vaccineName":"Вакцина 1"},
  "permissions":{"edit":false,"delete":false,"print":true,"email":true}
}
```

GET `/acts/{id}` возвращает такую же полную структуру; список `/acts` — отображаемые верхнеуровневые поля в `items`. PUT акта принимает `{data:{animalId,ownerId,vaccination}}`; UI редактирует сведения вакцинации только при `permissions.edit=true`. Сервер решает, для каких статусов это допустимо.

Email POST `{}` возвращает `{"deliveryId":"mail-1","status":"SENT"}` либо `{"deliveryId":"mail-1","status":"QUEUED"}`. UI различает фактическую отправку и приём в очередь. Адрес берётся сервером из владельца; при отсутствии e-mail операция недоступна.

Печать и сертификат: `200`, `Content-Type: application/pdf`, тело — байты PDF; желательно `Content-Disposition: inline; filename="act.pdf"`. Браузер открывает просмотрщик PDF с печатью и видимой ссылкой на случай блокировки всплывающего окна.

## Справочники

Вакцина POST/PUT:

```json
{"name":"Вакцина 1","manufacturerId":"manufacturer-1","diseaseId":"disease-1","dosage":"2.5","unit":"мл","administrationRoute":"Подкожно","batch":"SER-001","expiryDate":"2027-05-01","status":"ACTIVE"}
```

Ответ дополнен `id,version,manufacturerName,diseaseName,permissions` и:

```json
{"certificates":[{"id":"certificate-1","name":"Сертификат качества"}],"permissions":{"edit":false,"delete":false}}
```

Заболевание POST/PUT: `{"name":"Заболевание 1","code":"D-001","description":"Назначение","status":"ACTIVE"}`.
Производитель POST/PUT: `{"name":"Производитель 1","country":"Страна","address":"Адрес","status":"ACTIVE"}`.
Ответ каждой записи дополняется `id,version,permissions`. Значения статусов справочников приходят из `/lookups`; они не являются статусами актов. Нет прав создания/изменения — только просмотр. Загрузку сертификатов UI не реализует: документы управляются Интегрой.

## Ошибки

```json
{"message":"Проверьте заполнение полей.","fieldErrors":{"dose":"Укажите положительную дозу","vaccineId":"Препарат недоступен"},"correlationId":"trace-123456"}
```

400/422 — ошибки полей; 401 — истёк сеанс; 403 — нет прав; 404/501 — запись/функция отсутствует; 409/412 — конфликт версии, дубликат или запрещающие связи; 429 — ограничение частоты; 5xx — недоступность/неизвестный результат операции. Произвольный текст ошибок upstream не передаётся, только сообщения интерфейса и `fieldErrors` для 400/422. Никаких фиктивных успешных сохранений.
