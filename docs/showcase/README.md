# Каталог кейсов Интегры

Главная `/` теперь открывает каталог с вкладками «Кейсы» и «Сферы деятельности». Добавлены `/industries/{id}` и `/knowledge-base`. Существующие `/section/...` сохранены. Play ведёт в архитектуру, книга — в базу знаний; чат пока декоративный. Страница `/knowledge-base` заменена живой презентацией: см. [документацию](../presentation/README.md).

## Интеграция и маршруты

- [API, JSON-примеры, настройки подключения и справочник иконок](API.md).
- [Фактические маршруты всех 12 кейсов для наполнения Интегры](case-routes.json).

Для работы нужны три GET-метода Интегры под `/rest/knowledge-base`: `/cases`, `/industries`, `/industries/{id}`. Фильтрация, поиск, сортировка и связи many-to-many выполняются там. Монолит только проксирует и проверяет контракт. База знаний пока пустая, отдельного API для неё нет.

В браузере сохраняются только параметры навигации: вкладка, поиск, фильтры и прокрутка. Данные каталога не сохраняются локально. Состояния загрузки, отсутствия результатов и ошибки реализованы без рабочих заглушек. Поиск имеет debounce 350 мс и отмену устаревших запросов.

## Файлы этой задачи

Новые:

- `src/main/java/ru/portfolio/sa/showcase/CaseRoutes.java`
- `src/main/java/ru/portfolio/sa/showcase/ShowcasePages.java`
- `src/main/java/ru/portfolio/sa/showcase/ShowcaseApi.java`
- `src/main/java/ru/portfolio/sa/showcase/ShowcaseClient.java`
- `src/main/resources/templates/showcase/catalog.html`
- `src/main/resources/templates/showcase/knowledge-base.html`
- `src/main/resources/templates/showcase/mark.html`
- `src/main/resources/static/showcase/catalog.css`
- `src/main/resources/static/showcase/catalog.js`
- `src/main/resources/static/showcase/return.js`
- `src/main/resources/static/showcase/vendor/bootstrap-icons/bootstrap-icons.min.css`
- `src/main/resources/static/showcase/vendor/bootstrap-icons/fonts/bootstrap-icons.woff`
- `src/main/resources/static/showcase/vendor/bootstrap-icons/fonts/bootstrap-icons.woff2`
- `src/main/resources/static/showcase/vendor/bootstrap-icons/LICENSE`
- `src/test/java/ru/portfolio/sa/showcase/ShowcaseApiTest.java`
- `src/test/java/ru/portfolio/sa/showcase/ShowcasePagesTest.java`
- `src/test/showcase/browser.mjs`
- `docs/showcase/API.md`
- `docs/showcase/case-routes.json`
- `docs/showcase/README.md`

Изменены в рамках этой задачи:

- `src/main/java/ru/portfolio/sa/controller/PortfolioController.java` — только модель главной страницы, разрешённые маршруты карточек.
- `src/main/resources/templates/home.html` — новый каталог вместо персональной страницы.
- `src/main/resources/templates/fragments/sidebar.html` — подключён скрипт восстановления ссылки возврата.
- `src/main/resources/templates/vet-field/index.html` — то же подключение для изолированного ветеринарного раздела.
- `src/main/resources/application.yml` — конфигурация каталога.
- `docker-compose.yml` — передача переменных каталога.

Остальные имеющиеся изменения рабочего дерева относятся к предыдущим задачам. Бизнес-логика и интеграционные контракты кейсов этой задачей не изменялись. Новая функциональность изолирована в пакете `showcase`, собственных шаблонах и статических ресурсах; используется общий существующий HTTP-клиент. Массового переноса старых кейсов или новых зависимостей Spring не было.

## Проверки

- Запуск монолита на порту 8114 и открытие каталога в Chrome проверены.
- `mvn -q -Dtest=ShowcaseApiTest,ShowcasePagesTest,PortfolioRoutesTest test`: 20 тестов, успешно. Проверены проксирование, фильтры, контракты, безопасные маршруты, ошибки, локальные ресурсы и рендеринг всех 12 существующих кейсов.
- `mvn -q -Dtest=ShowcaseApiTest,ShowcasePagesTest,PortfolioRoutesTest package`: успешно, JAR собран. Запуск вне песочницы необходим для подключения тестового агента Mockito к JVM.
- `src/test/showcase/browser.mjs`: успешно. Проверены вкладки, debounce, устаревшие ответы, параметры фильтров, ограничение текущей сферой при сбросе, возврат с восстановлением поиска/фильтров/прокрутки, пустые результаты, ошибки и повтор, база знаний, защита от внешних ссылок и HTML-инъекций, мобильная ширина 390 px.
- Браузерные проверки используют перехват тестовых ответов только в тесте; рабочего mock-режима нет. Эти проверки не подтверждают серверную семантику фильтров в реальной Интегре.
- Реальный GET `/api/catalog/cases` через запущенный монолит завершился 504 (тайм-аут Интегры). Сквозная работа с реальными данными требует доступности внешнего API; не подтверждена.
- `docker compose config --quiet`: успешно.
- `docker build -t sa-portfolio:showcase .`: попытка выполнена, сборка заблокирована DNS Docker при скачивании базовых образов (`production.cloudfront.docker.com: no such host`). Dockerfile сохранён, успешная сборка образа не подтверждена.

Для повторения браузерной проверки запустить приложение и Chrome с remote debugging; затем `APP_URL=http://127.0.0.1:8114 CDP_URL=http://127.0.0.1:9248 node src/test/showcase/browser.mjs` (Node с глобальным WebSocket). Скриншоты записываются в `/private/tmp/showcase-*.png`.

В `mark.html` используется предоставленный логотип `static/showcase/integra-logo.png`. Кнопка чата — круглая фиолетовая, с локальной Bootstrap Icons `bi-chat-dots-fill`; бизнес-логика чата пока отсутствует. Git push не выполнялся.
