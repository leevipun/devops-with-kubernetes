# Todo Backend

Todo Backend is a Node.js HTTP service that stores tasks in PostgreSQL 17. The [StatefulSet](manifests/postgres.yaml) runs one replica per environment. The headless Service `todo-db` provides the database hostname. The claim `data-todo-db-0` uses the default StorageClass and retains tasks across pod replacements.

| Request | Result |
| --- | --- |
| `GET /` | `200 OK` with the body `OK` when called directly on the backend. |
| `GET /todos` | `200 OK` with a JSON array of tasks. An empty database returns `[]`. |
| `POST /todos` | Accepts a JSON object with a `text` field. Returns `201 Created` with the task's generated `id`, `text` and `done: false`. |
| `PUT /todos/:id` | Send `{"done":true}` to complete a task or `{"done":false}` to reopen it. Returns the updated task or `404` if it does not exist. |

Task text is trimmed and must contain 1 to 140 characters. Invalid JSON or text returns `400 Bad Request`.

## Check the backend on GKE

Follow the [GitHub Actions deployment guide](../todo-app/README.md#deploy-to-gke-with-github-actions). Kustomize uses the same commit-tagged backend image for the Deployment and the Wikipedia CronJob. Each job sends requests to `todo-backend-svc` in its own namespace.

The workflow creates a `todo-db` Secret with a random password from OpenSSL on the first deployment to a namespace. Later deployments reuse it. Keep the Secret with its database volume. Generating a new password will not change the password stored in an existing PostgreSQL database.

Check the test environment after pushing `testing`. Substitute `project` to inspect `main`.

```bash
kubectl -n testing get secret todo-db -o name
kubectl -n testing get statefulset todo-db
kubectl -n testing get pvc data-todo-db-0
kubectl -n testing get cronjob wikipedia-todo
```

Expect `secret/todo-db`, one ready database replica and a `Bound` claim. To check that tasks stay separate, follow the [branch isolation test](../todo-app/README.md#test-separate-branch-environments-exercise-37).

The Ingress sends public `/` requests to the frontend and `/todos` requests to the backend. GKE checks the backend's own `/` directly. To test that response separately, confirm the GKE context and forward the [backend Service](manifests/service.yml) to a local port.

```bash
kubectl config current-context
kubectl -n testing port-forward svc/todo-backend-svc 3000:80
```

In another terminal, check the HTTP status and query the database through the API.

```bash
curl -i http://localhost:3000/
curl -fsS http://localhost:3000/todos
kubectl -n testing logs deployment/todo-backend --tail=20
```

Expect HTTP 200 and `OK` from the first request and a JSON array from the second. Stop port forwarding with `Ctrl+C`. The remaining Kubernetes examples on this page target local k3d.

## Configuration

The [Deployment](manifests/deployment.yml) reads its settings from [todo-backend-config](manifests/configmap.yml) in the same namespace.

| Variable | Configured value | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port matching the Service's `targetPort` |
| `MAX_TODO_LENGTH` | `140` | Maximum length of the trimmed task text |
| `MAX_BODY_BYTES` | `8192` | Maximum size of the entire request body in bytes. Larger requests return `413`. |
| `PGHOST` | `todo-db` | PostgreSQL Service |
| `PGDATABASE` | `todos` | Database created on first startup |
| `PGUSER` | `postgres` | Database user for this exercise |

The backend reads `PGPASSWORD` and PostgreSQL reads `POSTGRES_PASSWORD` from the same `password` key in the `todo-db` Secret. The backend creates the table if missing and retries startup every three seconds while the database is unavailable.

The frontend reads the same `MAX_TODO_LENGTH` key for the form. See [how to check and change the shared limit](../todo-app/README.md#check-the-shared-task-limit).

## Run locally

From the repository root, use Node.js 24 and an existing local PostgreSQL database. Set `PGPASSWORD` in your shell if required. Adjust the connection settings to match your local database.

```bash
cd todo-backend
npm ci
PGHOST=localhost PGUSER=postgres PGDATABASE=todos \
  PORT=3000 MAX_TODO_LENGTH=140 MAX_BODY_BYTES=8192 node index.js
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

With the Traefik port-forward from the Todo App guide running, fetch the task list in a second terminal. If you applied the optional hostname, use `http://todo.localhost:8081/todos` instead.

```bash
curl -fsS http://localhost:8081/todos
```

Add a task in the browser and repeat the request. The JSON array should include the new task.

## Verify request logging

Deploy the [Todo App](../todo-app/README.md#run-on-k3d) and set up [monitoring](../monitoring/README.md) before sending the test requests. The browser limits input to 140 characters, so use curl to test the backend directly. Use sample text because the backend logs task contents.

```bash
kubectl --context k3d-k3s-default -n project port-forward svc/todo-backend-svc 3000:80
```

In a second terminal, submit one task at the configured limit and one just over it. The first request saves a task in PostgreSQL.

```bash
for length in 140 141; do
  text=$(printf '%0*d' "$length" 0)
  curl -i http://localhost:3000/todos \
    -H 'Content-Type: application/json' \
    -d "{\"text\":\"$text\"}"
  echo
done

kubectl --context k3d-k3s-default -n project logs deployment/todo-backend --since=5m
```

| Length | HTTP response | Expected log after `INFO: New todo received` |
| --- | --- | --- |
| 140 | `201 Created` | `INFO: Todo ... saved successfully` |
| 141 | `400 Bad Request` | `WARN: Todo rejected: length 141 exceeds limit 140. Content: ...` |

In [Grafana Explore](http://localhost:3001/explore), select **Loki**, switch to **Code**, and run this query over the last 15 minutes.

```logql
{namespace="project", pod=~"todo-backend-.*"} |= "Todo rejected"
```

Check that the warning includes the rejected text. Remove the `|= "Todo rejected"` filter to see both requests and the successful save.

## Verify persistence

Create a task through the form and note its ID from `GET /todos`. On a test cluster, check the stored rows and restart both workloads.

```bash
kubectl --context k3d-k3s-default -n project exec todo-db-0 -- psql -U postgres -d todos -c 'SELECT id, text FROM todos ORDER BY position'
kubectl --context k3d-k3s-default -n project rollout restart statefulset/todo-db
kubectl --context k3d-k3s-default -n project rollout status statefulset/todo-db --timeout=120s
kubectl --context k3d-k3s-default -n project rollout restart deployment/todo-backend
kubectl --context k3d-k3s-default -n project rollout status deployment/todo-backend --timeout=90s
```

Repeat the GET request after the backend reconnects. The same task ID and text should still appear. Keep the database PVC and Secret.

## Hourly Wikipedia todo

The [wikipedia-todo CronJob](manifests/cronjob.yml) runs at the start of every hour in each deployed namespace. It reads the `Location` header from Wikipedia's `Special:Random` redirect and sends `Read <URL>` to `POST http://todo-backend-svc/todos`. If the URL makes the task longer than `MAX_TODO_LENGTH`, the job tries another article. The Deployment runs `node index.js` and the CronJob runs [`node cronjob.js`](cronjob.js) from the same backend image. The job needs no database credentials.

For an existing installation, run the following from the repository root. Skip this step if you used the full Todo App setup, which deploys both workloads with the same timestamped tag.

```bash
tag="todos-$(date +%Y%m%d%H%M%S)"
docker build -t "todo-backend:$tag" ./todo-backend
k3d image import "todo-backend:$tag" -c k3s-default
kubectl set image --local -f todo-backend/manifests/deployment.yml "todo-backend=todo-backend:$tag" -o yaml |
  kubectl --context k3d-k3s-default apply -f -
kubectl set image --local -f todo-backend/manifests/cronjob.yml "wikipedia-todo=todo-backend:$tag" -o yaml |
  kubectl --context k3d-k3s-default apply -f -
kubectl --context k3d-k3s-default -n project rollout status deployment/todo-backend --timeout=90s
kubectl --context k3d-k3s-default -n project get cronjob wikipedia-todo
```

To test immediately, wait until the backend is serving requests, then run one job. Each successful test adds a real task.

```bash
job="wiki-test-$(date +%s)"
kubectl --context k3d-k3s-default -n project create job "$job" --from=cronjob/wikipedia-todo
kubectl --context k3d-k3s-default -n project wait --for=condition=complete "job/$job" --timeout=180s
kubectl --context k3d-k3s-default -n project logs "job/$job"
```

Refresh the Todo App and check that the new task matches the line in the job log.
