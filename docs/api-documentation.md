# API

Base: the web origin (`/api/*` is forwarded) or the API directly. JSON. Errors: `{"error":{"message":"..."}}`.

## Evaluation endpoints (need `EVAL_ENABLED=true`, otherwise 404)

**POST /api/eval/conversations** `{"awb":"DLV...","tms_api_key":"..."}` → `200 {"conversation_id":"uuid","messages":[{"text":"..."}]}`

**POST /api/eval/conversations/{id}/messages** `{"text":"..."}` → `200 {"messages":[{"text":"..."}]}`. Returns after the TMS write is settled. After STOP, `messages` is `[]`.

Errors: 400 invalid body, 401 key refused by the TMS, 404 unknown AWB or conversation, 502 TMS unreachable after all retries.

## Public
| Method and path | Use |
|---|---|
| GET /api/health | Database, Redis, mode |
| GET /api/chat/{token}, POST /api/chat/{token}/messages | Customer chat. The random token is the credential |
| POST /api/webhooks/tms/{secret} | `ndr.created`. The body is only a hint; the event is re-read from the TMS |

## Console (session cookie)
| Method and path | Role |
|---|---|
| POST /api/auth/login, /logout, GET /api/auth/me | |
| GET /api/dashboard, /api/analytics `?source=` live, test, eval or all | Agent |
| GET /api/ndr `?q&reason&status&brand&language&source&from&to&page&perPage`, GET /api/ndr/{id}, /api/ndr/meta | Agent |
| POST /api/ndr/{id}/start, POST /api/ndr/test | Agent |
| POST /api/ndr/sync | Supervisor |
| GET /api/conversations `?status&language&reason&brand&source&assignee&q&page`, GET /api/conversations/{id} | Agent |
| POST /api/conversations/{id}/takeover, /release, /close, /read, /messages, /actions | Agent |
| POST /api/conversations/{id}/assign | Supervisor |
| GET /api/settings, /api/users | Supervisor |
| PUT /api/settings/tunables, /settings/tms-key, /brands/{id}; POST /settings/webhook, /users; PATCH /users/{id} | Admin |
