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

Follow the [Todo App k3d guide](../todo-app/README.md#run-on-k3d) to create the `project` namespace and deploy both applications. The backend Deployment and Service specify `namespace: project`. The shared Ingress routes `/todos` to `todo-backend-svc:80`. The Service forwards requests to port `3000` on the backend pod.

Check the backend in the same k3d cluster.

```bash
kubectl --context k3d-k3s-default -n project rollout status deployment/todo-backend --timeout=90s
kubectl --context k3d-k3s-default -n project get service todo-backend-svc
kubectl --context k3d-k3s-default -n project logs deployment/todo-backend --tail=10
```

With the Traefik port-forward from the Todo App guide running, fetch the task list in a second terminal.

```bash
curl -fsS http://localhost:8081/todos
```

Add a task in the browser and repeat the request. The JSON array should include the new task.
