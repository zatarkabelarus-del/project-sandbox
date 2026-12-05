# Реестр реализованных возможностей (FEATURES)

## Сессия 1: Frontend SPA (UI-First, контур DEV_MOCK) — [ГОТОВО]
- [x] **CatalogManager**: очередь задач, фильтрация по статусам FSM, 3 канала онбординга (CMS REST API, Excel/CSV, прямая загрузка фото), пакетный запуск серии.
- [x] **PilotEditor**: двухслойный Canvas-редактор (`react-konva`) с разделением растрового фона и векторного JSON-слоя инфографики, экспорт в WebP и утверждение эталона.
- [x] **StorefrontPreview**: симулятор витрины («Карточка товара До/После» и «Сетка категории»).
- [x] **RichSeoWorkspace**: генерация и редактирование SEO-метаданных (товары, медиафайлы, категории) и изолированного HTML рич-контента.
- [x] **SettingsPanel**: выбор адаптера CMS, маскирование ключей (Zero-Frontend Secrets), финансовый лимитер бюджета и управление ИИ-агентами.
- [x] **i18n**: мгновенное переключение языков интерфейса (`RU` / `EN`).

## Сессия 2: Системное ядро Backend (FastAPI) и контур DEV_MOCK — [ГОТОВО]
- [x] **Инвариантная точка входа** (`backend/main.py`): управление режимами через `APP_MODE` (`DEV_MOCK` по умолчанию), настройка CORS и локализованный обработчик ошибок.
- [x] **Системное ядро** (`backend/core/`): `config.py` (строго абсолютные пути), `exceptions.py` (кастомная иерархия ошибок), `security.py` (AES-256 через Fernet и маскирование ключей), `fsm.py` (конечный автомат с циклом «Пилот ➔ Серия»), `budget_limiter.py` (дневной финансовый предохранитель), `i18n.py`.
- [x] **Локализация и SEO-шаблоны** (`backend/locales/`): `ru.json`, `en.json`, `seo_templates.json`.
- [x] **Слой ИИ-провайдеров** (`backend/agents/providers/`): абстрактный интерфейс `AIProviderAdapter`, мгновенный `MockAIProvider` и фабрика `factory.py`.
- [x] **Верификация** (`tests/test_session1_core.py`): 4/4 автотеста успешно пройдены в контуре `DEV_MOCK`.

## Сессия 3: Слой БД (SQLAlchemy), Графический движок, Оркестратор агентов и Коннекторы CMS — [ГОТОВО]
- [x] **Асинхронные модели БД** (`backend/database/models.py`, `session.py`): модели `Store`, `Product`, `VisualStyle`, `PilotTemplate`, `GenerationTask`, `AuditLog` с поддержкой SQLite (`aiosqlite`) и PostgreSQL (`asyncpg`).
- [x] **Фоновый обработчик серий** (`backend/workers/batch_processor.py`): чекпоинты шагов, изоляция сбоев отдельных товаров и Retry Policy (2, 4, 8 сек).
- [x] **Мультиагентный ИИ-оркестр** (`backend/agents/`): `vision_analyst.py` (тумблер `enable_vision`), `marketer.py`, `scene_designer.py`, `layout_engine.py`, `critic.py`, `style_factory.py` и внешние конфиги `backend/configs/`.
- [x] **Графический движок** (`backend/graphics/image_utils.py`): нормализация холста `1080x1440`, контроль WCAG 2.1 (`>= 4.5`) и BBox (`<= 0.05`), контроль RAM (`del + gc.collect()`).
- [x] **Коннекторы и связка с UI**: `base_connector.py`, `woocommerce.py`, `excel_csv_importer.py`, `frontend/src/api/client.ts` и тест `tests/test_session3_pipeline.py`.

## Сессия 4: Боевые шлюзы CLOUD_API, GPU_SERVER с автостопом и WP Bridge — [ГОТОВО]
- [x] **Облачный провайдер** (`backend/agents/providers/cloud_provider.py`): универсальный OpenAI-совместимый клиент (`httpx`) с расшифровкой ключей из `SecretVault` (AES-256) и контролем бюджета `BudgetLimiter`.
- [x] **Выделенный GPU-сервер** (`backend/agents/providers/gpu_server_provider.py`): инференс Open-Source моделей (Flux, Qwen-VL, RMBG-2.0) и фоновый watchdog-таймер автостопа.
- [x] **WordPress Bridge и публикация** (`wordpress_bridge/ai-catalog-bridge.php`, `backend/routes_publish.py`): гибридная авторизация (Application Passwords + `X-Bridge-Auth`), загрузка медиа с SEO-атрибутами и тест `tests/test_session4_integration.py`.

## Сессия 5: Store CRUD API, Синхронизация каталога, Защита шорткодов/видео и SEO категорий — [ГОТОВО]
- [x] **Store CRUD API** (`backend/routes_store_seo.py`, `backend/connectors/store_service.py`): хранение кредов магазинов в зашифрованном виде AES-256, частичное обновление без затирания секретов.
- [x] **Гибридная защита встраиваемых блоков** (`backend/connectors/content_protector.py`, `SeoDashboard.tsx`): 4 правила размещения вокруг существующих шорткодов и видео, суффикс магазина и `video_url`.
- [x] **Синхронизация каталога и SEO категорий**: массовая выгрузка товаров, генерация и публикация SEO-текстов категорий и тест `tests/test_session5_sync.py`.

## Сессия 6: Мультиформатный экспорт изображений и Финализация Релиза v1.0 — [ГОТОВО]
- [x] **Мультиформатный рендеринг** (`backend/graphics/image_utils.py`): поддержка WebP (`method=6`), прогрессивного JPEG (`subsampling="4:2:0"`), AVIF (с авто-откатом на WebP при отсутствии `libavif`) и PNG (`compress_level=9`) с выбором качества (40–100%).
- [x] **Плагин WP Bridge v1.1.0**: расширена поддержка `upload_mimes` для WebP, JPEG, AVIF и PNG.
- [x] **Верификация Релиза v1.0**: сквозной тест `tests/test_session6_release.py` (15/15 автотестов) и протокол безопасной проверки на скрытом товаре-черновике.

## Сессия 7: Активация WP Bridge, Неблокирующая фоновая очередь и Production Docker — [ГОТОВО]
- [x] **Активация WP Bridge на боевом сайте**: плагин `ai-catalog-bridge.php` v1.1.0 установлен и проверен на полигоне WordPress / WooCommerce (`zatarka.by`).
- [x] **Неблокирующая фоновая очередь задач** (`BatchJob` в `models.py`, `run_batch_job_background` в `batch_processor.py`, эндпоинты `/api/batch/run`, `/api/batch/status/{job_id}`, `/api/batch/active`, `/api/batch/cancel/{job_id}`): поллинг прогресса каждые 1.5 сек и живой прогресс-бар в `CatalogManager.tsx` с возможностью остановки.
- [x] **Production Docker-сборка**: `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`, `.dockerignore`, обновлённый `docker-compose.yml` (PostgreSQL, Redis, Backend, Frontend Nginx) и тест `tests/test_session7_queue.py` (16/16 автотестов).

## Сессия 8: Локальная доработка дизайн-студии, лендинг товара и SaaS-модуль (Auth + Токен-биллинг) — [ПЛАН]
- [ ] **Регистрация пользователей и токен-биллинг**: регистрация/вход (JWT), изоляция данных по `user_id`, приветственный пакет бесплатных тестовых токенов, журнал транзакций, экран «Баланс и тарифы» и базовая админ-панель.
- [ ] **Локальные графические утилиты (`backend/graphics/bg_remover.py`)**: удаление фона на CPU (`rembg` / `U2Net`), нарезка и умный ресайз.
- [ ] **Расширенный редактор слоев (`PilotEditor`)**: стандартные и ручные размеры слайдов, библиотека собственных фонов, загрузка и позиционирование логотипа бренда, выбор шрифтов и начертаний.
- [ ] **Конструктор лендинг-страницы товара (`LandingBuilder`)**: отдельная вкладка генерации и сборки мини-лендинга товара с экспортом в изолированный HTML или серию слайдов.
- [ ] **UI/UX улучшения** по результатам живого тестирования программы на локальном ПК.

## Сессия 8: Студийная графика, фиксация эталона Пилота и Конструктор лендинга — [ГОТОВО]
- [x] **Фиксация фонов и эластичных плашек** (`batch_processor.py`, `PilotEditor.tsx`): режимы `lock_backgrounds` и `lock_plate_style` с автоподгонкой плашек под текст (BBox `<= 0.05`, WCAG `>= 4.5`) и автосохранением в «Мои фоны» (`UserAsset`) и «Мои плашки» (`VisualStyle`).
- [x] **Локальная студийная графика** (`backend/graphics/bg_remover.py`): CPU-удаление фона (`rembg` / `U2Net` с фоллбэком в `DEV_MOCK`), умный ресайз холста (`1:1`, `3:4`, `9:16`, `16:9` и ручные `px`), логотип бренда и выбор шрифтов.
- [x] **Конструктор мини-лендинга товара** (`LandingBuilder.tsx`, `POST /api/landing/generate`): генерация структурированного лендинга с десктоп/мобильным предпросмотром и экспортом изолированного HTML без вмешательства в стили CMS.

## Сессия 9: Регистрация пользователей, JWT, Антиабьюз-защита и Токен-биллинг — [ГОТОВО]
- [x] **Авторизация и мультитенантность** (`routes_auth_billing.py`, `security.py`, `models.py`): регистрация/вход (PBKDF2-HMAC-SHA256 + JWT HS256), изоляция магазинов, пилотов, очередей и ассетов по `owner_user_id`.
- [x] **Токен-биллинг и антиабьюз** (`token_billing.py`, `billing_tariffs.json`, `AuthModal.tsx`, `BillingPanel.tsx`): приветственный бонус 100 токенов строго 1 раз на устройство (`X-Device-Fingerprint`) и канонический e-mail, безлимит админа с суточным предохранителем и админ-панель управления балансами.

## Сессия 10: Автономный пакетный режим и ZIP-экспорт без подключения к CMS — [ГОТОВО]
- [x] **Потоковый ZIP-экспортёр** (`backend/graphics/batch_exporter.py`, `POST /api/export/zip-package`): сборка в `SpooledTemporaryFile` с очисткой RAM (`gc.collect()`), папки слайдов `images/<SKU>/slide_*.webp` (и JPEG/AVIF/PNG) и сводные таблицы `catalog_ready.xlsx` + `catalog_ready.csv`.
- [x] **Ручной ввод локальных товаров с ПК** (`POST /api/products/manual`, `CatalogManager.tsx`): форма добавления локального фото с артикулом, категорией, кратким и полным описанием + кнопка «Скачать ZIP-пакет».
- [x] **Верификация Релиза v1.1**: сквозной тест `tests/test_session10_offline_export.py` (23/23 автотеста) и актуализация релизной документации.
## Сессия 11: Монетизация, контроль резерва API ИИ и встроенный чат поддержки (Релиз v1.2 — Сессия 11)
- [x] **Гибкие пакеты токенов и динамический редактор тарифов:** Стартовые пакеты (`Start` 200 ток. / $10, `Pro` 1000 ток. / $45, `Business` 5000 ток. / $200) в `backend/configs/billing_tariffs.json` с возможностью редактирования цен, объёмов токенов, активности пакетов и себестоимости токена (`cost_per_token_usd`) администратором без перезапуска сервера (`BillingConfigOverride`).
- [x] **Платёжный шлюз по паттерну «Стратегия» и идемпотентный Webhook:** Модели `PaymentOrder`, адаптеры `DevMockPaymentProvider` (для контура `DEV_MOCK`) и `HmacGatewayPaymentProvider` (`HMAC-SHA256`), эндпоинты `POST /api/billing/orders`, `GET /api/billing/orders` и `POST /api/billing/webhook/{provider}` с защитой от повторного начисления при дублировании Webhook.
- [x] **Финансовый контроль резерва API ИИ (`SolvencyGuard`):** Учёт фактического баланса средств на счетах ИИ-провайдеров (`ProviderWallet`, `ProviderLedgerEntry`), автоматическая сверка с обязательствами перед клиентами (`required_reserve_usd = client_tokens * cost_per_token_usd`), расчёт суммы рекомендованного пополнения и статусы здоровья (`HEALTHY` / `WARNING` / `CRITICAL`).
- [x] **Встроенный чат поддержки с бейджем непрочитанных:** Модель `SupportMessage`, плавающий виджет `SupportWidget.tsx` с индикатором непрочитанных ответов (`unread_count`), раздел входящих обращений клиентов в админ-панели (`AdminFinanceAndSupport.tsx`) и опциональная пересылка уведомлений на `ADMIN_EMAIL` (SMTP) и/или в Telegram.

## Сессия 12–14: Выбор моделей ИИ, воронка 1..8 слайдов, Vision-распознавание и чистый 1-й слайд — [ГОТОВО]
- [x] **Каталог графических моделей ИИ и мультипликатор стоимости** (`backend/configs/models_catalog.json`, `GET /api/models/catalog`, `PilotEditor.tsx`): поддержка `gemini-nano-banana-2.1`, `gemini-3-pro-image`, `flux-2-pro`, `flux-1-kontext-pro`, `gpt-image-2.5-flare`, настройка длины фотоворонки (1..8 слайдов) и запрет дублирования названия товара (`avoid_title_duplication`).
- [x] **Мультимодальный Vision-анализ и параллельный пайплайн** (`cloud_provider.py`, `batch_processor.py`, `critic.py`): распознавание реального товара по фото через `gemini-2.5-flash`, опциональные поля контекста в Студии Пилота, параллельная генерация слайдов через `asyncio.gather` и изолированный тестовый контур `tests/conftest.py`.
- [x] **Режим «Первый слайд без инфографики (дубль фона на 2-м слайде)»** (`clean_first_slide`): чистый заглавный слайд для витрины и попиксельно идентичный базовый кадр на Слайде #2.

## Сессия 15: Гибридный 3-шаговый пайплайн инфографики, адаптивный арт-директор, защита баланса и управление ассетами — [ГОТОВО]
- [x] **3-шаговый студийный конвейер без сдвига и искажения товара** (`batch_processor.py`, `cloud_provider.py`):
  1. Генерация чистого фона (`pure_background_url`) по пожеланию пользователя из поля *«Что бы вы хотели сделать в качестве фона...»* или по теме товара;
  2. Локальный Python-композитинг (`_composite_product_onto_saved_bg` с `rembg` U2Net, контактной и рассеянной тенью, а также световым рефлексом по контуру);
  3. Наложение только дизайнерской инфографики ИИ со строгим запретом на сдвиг и цветокоррекцию товара/фона (`STRICT IN-PLACE EDIT`) и адаптивным промптом арт-директора под категорию товара.
- [x] **Защита баланса и строгий лимит 1 слайд = 1 вызов API** (`cloud_provider.py`, `main.py`): исключение каскадных дублей запросов и автоматический возврат токенов (`refund`) на баланс пользователя при пустом ответе модели.
- [x] **Сохранение и удаление чистых фонов** (`POST /api/assets/save-background`, `DELETE /api/assets/{asset_id}`, `PilotEditor.tsx`): отдельная кнопка *«Сохранить фон»* для чистого фона без товара/текста, фильтрация тестовых записей и кнопка удаления в «Моих фонах».

## Сессия 16: Переключатель площадки «Свой сайт (CMS) / Маркетплейсы (Ozon/WB)», маркеры `--reveal1/--reveal2` и нише-независимый OCR — [ГОТОВО]
- [x] **Переключатель стиля подачи** (`presentation_style`: `'cms_clean'` | `'marketplace_bold'`, `PilotEditor.tsx`, `batch_processor.py`, `cloud_provider.py`): автоматическая синхронизация `clean_first_slide` и наследование настроек в `PilotTemplate`.
- [x] **Маркеры `--reveal1` и `--reveal2` для витрин WordPress** (`batch_processor.py`, `routes_publish.py`): автоматическое присвоение суффиксов `--reveal1` / `--reveal2` именам файлов 1-го и 2-го слайдов при активном `clean_first_slide` и передача в WooCommerce.
- [x] **Универсальный нише-независимый OCR упаковки и маркировок с фото** (`cloud_provider.py`, `test_session16_ocr_styles_reveal.py`): считывание бренда, модели, объёмов/характеристик, артикула и фирменных цветов с фото товара/упаковки (`detected_brand`, `detected_model_or_specs`, `detected_category_title`, `detected_sku`, `brand_colors`).

## Сессия 17: Автоудаление фона при загрузке, пропорциональный логотип, плоский 2D-дизайн и защита контекста 128k — [ГОТОВО]
- [x] **Автоудаление фона при загрузке фото и автоформаты площадок** (`PilotEditor.tsx`, `bg_remover.py`): сжатие фото до `1280px` и мгновенный бесплатный запуск CPU-удаления фона (`u2net`) при выборе файла, автопереключение холста `1:1` (`1080×1080`) для CMS и `3:4` (`1080×1440`) для маркетплейсов, пропорциональный логотип (`40–360px`, прозрачность `10–100%`) с передачей процентной зоны (`corner:WxH`).
- [x] **Плоский 2D-дизайнерский фон, анатомические выноски и подсветка `--reveal2`** (`batch_processor.py`, `cloud_provider.py`, `marketer.py`): резервирование верхнего «воздуха» `22%` и потолка масштаба `62%`, повышение яркости `+7%` и насыщенности `+8%` товара на `--reveal2`, зеркальное смещение заголовков от логотипа, выносные линии-указатели (`callout_pointers`), консервативная расшифровка каталожных кодов и фильтрация `data:image/` перед текстовыми LLM (`128k`).
- [x] **Автовозврат токенов и диагностика сбоев** (`token_billing.py`, `main.py`): гарантированный возврат токенов (`TokenBillingService.credit_user`) при сбое или пустом ответе графической модели.

## Сессия 18: Каталог 15 ахроматических плашек, квантование цвета на Pillow (WCAG >= 4.5) и стартовая библиотека 2D-фонов — [ГОТОВО]
- [x] **Открытые расширяемые JSON-реестры дизайн-системы** (`backend/configs/plates_library.json`, `color_harmonies.json`, `semantic_fallbacks.json`): каталог 15 ахроматических геометрических плашек 5 семейств с матрицей совместимости (`compatible_with`, `slide_presets`), библиотека цветовых гармоний и реестр тематических ценностных бейджей.
- [x] **Движок квантования палитры и умной семантической замены** (`backend/graphics/color_harmony.py`): квантование фона и прозрачного PNG товара на Pillow (`MEDIANCUT`), математический контроль контраста **WCAG 2.1 >= 4.5**, контроль безопасной зоны вокруг BBox товара и замена пустых слотов `brand`/`sku`/`category_tag` на тематически релевантные ценностные бейджи.
- [x] **Генератор стартовой библиотеки 16 чистых 2D-фонов** (`template_asset_generator.py`, `POST /api/assets/seed-library`, `GET /api/assets/plates-library`, `POST /api/assets/harmonize-plates`, `test_session18_library.py`): генерация 16 универсальных фонов `1:1` и `3:4` без 3D-объектов и текста (27/27 автотестов).

## Сессия 19: Движок «Адаптивных Эластичных Плашек» (Shrink-Wrap Auto-Fit + 5 геометрических семейств) — [ГОТОВО]
- [x] **Серверный рендерер эластичных плашек** (`backend/graphics/elastic_plate_renderer.py`, `test_session19_elastic_plates.py`): плотное облегание многострочного текста (`compute_shrink_wrap_box`), рендер всех 15 плашек 5 семейств (`pill_badge`, `angled_corner_block`, `glass_card`, `callout_pointer`, `icon_bullet` / `metric_badge`), выносные линии-указатели с точкой/кольцом, защита от перекрытий и обязательная очистка RAM (`del` + `gc.collect()`).
- [x] **Серийное наследование стиля плашек** (`backend/workers/batch_processor.py`): автоматическая отрисовка утверждённых в Пилоте плашек (`selected_plate_ids`) на слайдах серии с индивидуальным квантованием цветов и заменой пустых мета-слотов.
- [x] **Синхронизация с браузерным Canvas-редактором** (`PilotEditor.tsx`, `client.ts`, `schema.ts`): живой Shrink-Wrap при вводе текста, скрытие плашки (`visible: false`) при очистке слота, панель готовых связок и 15 плашек, кнопка «Наполнить библиотеку (16 фонов)» и авто-гармонизация цветов (29/29 автотестов).



