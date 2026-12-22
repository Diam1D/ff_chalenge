# Модель данных

Первичный контракт реализован в [model.ts](../../app/src/model.ts). Полная запись имеет schema version 1 и ключ localStorage `family-relay:demo:v1`.

| Сущность | Поля и связи |
| --- | --- |
| User | id, name. В демо псевдоним, в серверном режиме id связан с Auth |
| Family | id, name. В Stage 2 создаётся одна семья |
| FamilyMember | id, familyId → Family, userId → User, role owner/member. Действия идут от членства, а не имени |
| Task | id, familyId, creatorId → FamilyMember, assigneeId → FamilyMember или null, title, dueAt, place, notes, status |
| TaskHistory | id, taskId, memberId, event, at, assigneeId — снимок назначенного исполнителя на момент события |
| Notification | id, taskId, recipientId → FamilyMember, event, at, read |

Срок и время событий хранятся в ISO. Просрочка вычисляется из срока и статуса. Некорректный или недоступный снимок блокирует операции до восстановления доступа. Данные для стартового примера заданы в [demo-data.json](demo-data.json), сроки создаются относительно момента загрузки примера.

## Многопользовательский вариант

Кандидат — Supabase с PostgreSQL, Auth и Realtime. Сервер проверяет действующее членство, роль и разрешённый переход, а запись состояния, истории и уведомления проводит в одной транзакции. Для повторов и параллельных ответов нужен ключ идемпотентности или проверка версии записи. Изоляция по familyId должна действовать и на чтение, и на запись, включая Realtime. Потребуются тесты с двумя семьями, отдельными аккаунтами и подписками. Это проектное решение для проверки, сервис пока не подключён.
