# API «Элемент»

Требования — Node.js 22.18+ и PostgreSQL. Скопируйте `.env.example` в `.env`, укажите реквизиты локальной БД и origin фронтенда, затем выполните:

```text
npm ci
npm run build
npm run db:migrate
npm start
```

Первый администратор создаётся командой `npm run db:admin`. Передайте ей `BOOTSTRAP_ADMIN_LOGIN` и `BOOTSTRAP_ADMIN_PASSWORD` через окружение процесса. В production используйте HTTPS, `NODE_ENV=production` и одинаковый сайт для фронтенда и API.

| Метод и путь | Назначение |
| --- | --- |
| `POST /api/session` | Вход по `login` и `password`. Сервер устанавливает HttpOnly cookie. |
| `GET /api/session` | Текущий пользователь и признак временного пароля. |
| `DELETE /api/session` | Завершение сессии. |
| `PUT /api/account/password` | Замена `password` на `newPassword` и завершение прошлых сессий. |
| `POST /api/admin/tutors` | Администратор создаёт кабинет и аккаунт по `login` и `name`. В ответе один раз возвращается `temporaryPassword`. |

С клиентской стороны запросы к API отправляются с `credentials: 'include'`. Для изменяющих запросов с другого origin используйте настроенный `APP_ORIGIN`. Текущий фронтенд использует демонстрационные данные и пока не подключён к этому API.

