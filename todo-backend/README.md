# Todo Backend

Todo Backend is a Node.js HTTP service that stores tasks in memory. Restarting the process clears the list.

| Request | Result |
| --- | --- |
| `GET /todos` | `200 OK` with a JSON array of tasks. A fresh process returns `[]`. |
| `POST /todos` | Accepts a JSON object with a `text` field. Returns `201 Created` with the task's generated `id` and `text`. |

Task text is trimmed and must contain 1 to 140 characters. Invalid JSON or text returns `400 Bad Request`.

## Run locally

Run from the repository root with Node.js 24. Use `PORT` to change the default port of `3000`.

```bash
node todo-backend/index.js
```

In a second terminal, fetch the list, add a task and fetch it again.

```bash
curl -fsS http://localhost:3000/todos
curl -i http://localhost:3000/todos \
  -H 'Content-Type: application/json' \
  -d '{"text":"Buy coffee"}'
curl -fsS http://localhost:3000/todos
```

The final response should contain the task with the same `id` as the POST response.

## Run on k3d

Follow the [Todo App k3d guide](../todo-app/README.md#run-on-k3d) to deploy both services and test task creation in the browser. The Ingress routes `/todos` to `todo-backend-svc:80`. The Service forwards requests to port `3000` on the backend pod.
