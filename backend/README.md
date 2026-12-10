# API «Элемент»

Требования — Node.js 22.18+ и PostgreSQL. Скопируйте `.env.example` в `.env`, укажите реквизиты БД и origin фронтенда, затем выполните:

```text
npm ci
npm run build
npm run db:migrate
npm start
```

Первый администратор создаётся командой `npm run db:admin`. Передайте ей `BOOTSTRAP_ADMIN_LOGIN` и `BOOTSTRAP_ADMIN_PASSWORD` через окружение процесса. Запустите фронтенд из `frontend` и откройте `/admin`. В разработке Vite проксирует `/api` на порт 3000. Настроенный `APP_ORIGIN` должен совпадать с адресом Vite в браузере. В production разместите API и фронтенд на одном сайте и включите HTTPS и `NODE_ENV=production`.

| Метод и путь | Назначение |
| --- | --- |
| `POST /api/session` | Вход по `login` и `password`. Сервер устанавливает HttpOnly cookie. |
| `GET /api/session` | Текущий пользователь и признак временного пароля. |
| `DELETE /api/session` | Завершение сессии. |
| `PUT /api/account/password` | Замена `password` на `newPassword` и завершение прошлых сессий. |
| `GET /api/admin/tutors` | Список репетиторов и статистика кабинетов. |
| `POST /api/admin/tutors` | Создание кабинета по `login`, `name` и необязательному `plan`. В ответе один раз возвращается `temporaryPassword`. |
| `PUT /api/admin/tutors/:id/plan` | Назначение тарифа `BASIC` или `PRO`. |
| `PUT /api/admin/tutors/:id/access` | Блокировка или восстановление доступа по полю `enabled`. |
| `POST /api/bug-reports` | Отправка заявки с `title` и `description` авторизованным пользователем. |
| `GET /api/admin/bug-reports` | Очередь баг-репортов. |
| `PUT /api/admin/bug-reports/:id` | Изменение `status` и заметки администратора `note`. |
| `GET /api/account/plan` | Тариф кабинета и доступность ИИ. |
| `GET /api/learning/import-prompts` | Промпты для курса, теста и исходного банка. |
| `POST /api/learning/test-import-preview` | Проверка JSON черновика по массиву `questions`. |
| `POST /api/learning/course-manifest-preview` | Проверка структуры `course.json`. |
| `POST /api/learning/ai/test-drafts` | Черновик теста по `source` и `instructions`. Только для репетитора на Pro. |

Ключ `OPENROUTER_API_KEY` и модель с поддержкой структурированного вывода `OPENROUTER_TEST_MODEL` задаются на сервере. Генерация возвращает черновик для проверки и учитывает токены. Ручная проверка JSON не требует доступа к OpenRouter. Структура форматов описана в [learning-formats.md](learning-formats.md), примеры лежат в [examples](examples).

Расписание и справочник учеников во фронтенде пока используют демонстрационные данные. Их записи не входят в серверную статистику.

