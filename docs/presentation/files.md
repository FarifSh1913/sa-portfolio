# Файлы презентации

## Новые файлы последней доработки

- `static/presentation/refinements.css`
- `static/presentation/scene-refinements.js`
- `static/presentation/architecture-logos.js`
- `static/presentation/logos/*`
- `static/presentation/gazprom-media.png`
- `docs/presentation/REFINEMENTS.md`

## Изменённые существующие компоненты презентации

- `main.js`, `diagrams.js`, `projects.js`, `media.js`
- `templates/presentation/index.html`, `slides/05.html`, `10.html`, `12.html`, `13.html`, `14.html`
- `PresentationPageTest.java`, `src/test/presentation/browser.mjs`
- `docs/presentation/README.md`

## Полный набор файлов раздела в текущем рабочем дереве

- `docs/presentation/API.md`
- `docs/presentation/README.md`
- `docs/presentation/REFINEMENTS.md`
- `docs/presentation/media-keys.json`
- `docs/presentation/source-text.md`
- `src/main/java/ru/portfolio/sa/presentation/PresentationApiController.java`
- `src/main/java/ru/portfolio/sa/presentation/PresentationClient.java`
- `src/main/java/ru/portfolio/sa/presentation/PresentationFiles.java`
- `src/main/java/ru/portfolio/sa/presentation/PresentationModels.java`
- `src/main/java/ru/portfolio/sa/presentation/PresentationPageController.java`
- `src/main/resources/static/presentation/api.js`
- `src/main/resources/static/presentation/architecture-logos.js`
- `src/main/resources/static/presentation/background.png`
- `src/main/resources/static/presentation/diagrams.js`
- `src/main/resources/static/presentation/gazprom-media.png`
- `src/main/resources/static/presentation/integra-logo.png`
- `src/main/resources/static/presentation/logos/24.png`
- `src/main/resources/static/presentation/logos/66.png`
- `src/main/resources/static/presentation/logos/68.png`
- `src/main/resources/static/presentation/logos/69.png`
- `src/main/resources/static/presentation/logos/71.png`
- `src/main/resources/static/presentation/logos/72.png`
- `src/main/resources/static/presentation/logos/74.png`
- `src/main/resources/static/presentation/logos/75.png`
- `src/main/resources/static/presentation/logos/77.png`
- `src/main/resources/static/presentation/logos/79.png`
- `src/main/resources/static/presentation/logos/80.png`
- `src/main/resources/static/presentation/logos/84.png`
- `src/main/resources/static/presentation/logos/85.png`
- `src/main/resources/static/presentation/logos/87.png`
- `src/main/resources/static/presentation/logos/89.png`
- `src/main/resources/static/presentation/logos/91.png`
- `src/main/resources/static/presentation/logos/93.png`
- `src/main/resources/static/presentation/logos/95.png`
- `src/main/resources/static/presentation/logos/97.png`
- `src/main/resources/static/presentation/logos/activemq.svg`
- `src/main/resources/static/presentation/logos/opensearch.svg`
- `src/main/resources/static/presentation/logos/oracle.png`
- `src/main/resources/static/presentation/logos/postgresql.png`
- `src/main/resources/static/presentation/logos/storage.png`
- `src/main/resources/static/presentation/main.js`
- `src/main/resources/static/presentation/media.js`
- `src/main/resources/static/presentation/presentation.css`
- `src/main/resources/static/presentation/projects.js`
- `src/main/resources/static/presentation/refinements.css`
- `src/main/resources/static/presentation/scene-refinements.js`
- `src/main/resources/templates/presentation/index.html`
- `src/main/resources/templates/presentation/slides/01.html`
- `src/main/resources/templates/presentation/slides/02.html`
- `src/main/resources/templates/presentation/slides/03.html`
- `src/main/resources/templates/presentation/slides/04.html`
- `src/main/resources/templates/presentation/slides/05.html`
- `src/main/resources/templates/presentation/slides/06.html`
- `src/main/resources/templates/presentation/slides/07.html`
- `src/main/resources/templates/presentation/slides/08.html`
- `src/main/resources/templates/presentation/slides/09.html`
- `src/main/resources/templates/presentation/slides/10.html`
- `src/main/resources/templates/presentation/slides/11.html`
- `src/main/resources/templates/presentation/slides/12.html`
- `src/main/resources/templates/presentation/slides/13.html`
- `src/main/resources/templates/presentation/slides/14.html`
- `src/test/java/ru/portfolio/sa/presentation/PresentationPageTest.java`
- `src/test/java/ru/portfolio/sa/presentation/PresentationProxyTest.java`
- `src/test/presentation/browser.mjs`
- `src/test/presentation/fixtures/playback.mp4`

## Общие точки подключения первоначальной реализации

- `src/main/java/ru/portfolio/sa/integration/MultipartTransport.java` — общий транспорт файлов.
- `src/main/java/ru/portfolio/sa/integration/IntegraService.java` — переиспользование файловой части без изменения API обращений.
- `src/main/java/ru/portfolio/sa/showcase/ShowcasePages.java` — маршрут knowledge-base передан контроллеру презентации.
- `src/main/resources/application.yml`, `docker-compose.yml` — конфигурация.
- Тесты каталога и документация каталога — переход на живую презентацию.

Другие изменения dirty working tree не относятся к этой доработке и сохранены.
