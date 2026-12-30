# Todo App

A Node.js server serves the page at `/` and a random JPEG from [Lorem Picsum](https://picsum.photos/) at `/image`. The app stores the image as `image.jpg` and uses its modification time to keep serving it for 10 minutes. The first request after expiry fetches a new image. An empty cache or an expired image requires an outbound connection to Lorem Picsum.

The page loads tasks with `GET /todos`. The form accepts up to 140 characters and submits a JSON request to `POST /todos`. After a successful submission, the page fetches the updated list from [Todo Backend](../todo-backend/README.md).

## Configuration

The [frontend Deployment](manifests/deployment.yml) reads these environment variables from [todo-app-config](manifests/configmap.yml) in the `project` namespace.

| Variable | Configured value | Purpose |
| --- | --- | --- |
| `PORT` | `1414` | HTTP port. Keep the Service's `targetPort` in sync. |
| `IMAGE_URL` | `https://picsum.photos/1200` | JPEG source |
| `IMAGE_CACHE_DIR` | `/data` | Mounted cache directory |
| `IMAGE_FILE` | `image.jpg` | Cached filename |
| `MAX_AGE` | `600000` | Cache lifetime in milliseconds |
| `TIMEOUT_TIME` | `10000` | Image download timeout in milliseconds |

Both Deployments read `MAX_TODO_LENGTH` from [todo-backend-config](../todo-backend/manifests/configmap.yml). At startup, the frontend replaces `{{MAX_TODO_LENGTH}}` in [index.html](index.html) with the configured limit. The backend enforces the same limit on submitted tasks.

## Run locally

For the full task form, use the [k3d setup](#run-on-k3d). The standalone commands below serve the page and image only. They require a separate reverse proxy for `/todos`.

From `todo-app`, run Node.js 24 with all seven settings.

```bash
mkdir -p /tmp/todo-image-cache
PORT=1414 IMAGE_CACHE_DIR=/tmp/todo-image-cache IMAGE_FILE=image.jpg \
  IMAGE_URL=https://picsum.photos/1200 MAX_AGE=600000 TIMEOUT_TIME=10000 \
  MAX_TODO_LENGTH=140 node index.js
```

Open [http://localhost:1414/](http://localhost:1414/).

## Run with Docker

Run from `todo-app`. The named volume retains the cached image after the container stops.

```bash
docker volume create todo-app-image-cache
docker build -t todo-app:2.6 .
docker run --rm -p 1414:1414 -v todo-app-image-cache:/data \
  -e PORT=1414 -e IMAGE_CACHE_DIR=/data -e IMAGE_FILE=image.jpg \
  -e IMAGE_URL=https://picsum.photos/1200 -e MAX_AGE=600000 \
  -e TIMEOUT_TIME=10000 -e MAX_TODO_LENGTH=140 todo-app:2.6
```

Open [http://localhost:1414/](http://localhost:1414/).

## Run on k3d

Run these commands from the repository root with Docker running. If the cluster does not exist yet, run `k3d cluster create k3s-default`.

Both Deployments, the Services, the Ingress and the [PersistentVolumeClaim](manifests/persistentvolumeclaim.yml) specify the `project` namespace. The [PersistentVolume](manifests/persistentvolume.yml) is cluster-scoped. It uses `/tmp/kube` on `k3d-k3s-default-server-0`, which Todo App mounts at `/data` for the image cache. Todo Backend stores tasks in a separate [PostgreSQL StatefulSet](../todo-backend/manifests/postgres.yaml) with one replica and its own 1 GiB claim. A new database starts empty. Tasks held in memory by the previous version are lost when that backend stops.

Create the namespace and cache directory before deploying. You can repeat these steps on an existing cluster.

```bash
cluster_name=k3s-default
kube_context=k3d-k3s-default

kubectl --context "$kube_context" create namespace project --dry-run=client -o yaml |
  kubectl --context "$kube_context" apply -f -
docker exec k3d-k3s-default-server-0 mkdir -p /tmp/kube
```

Create the database Secret once, before the first deployment. Reuse it for the lifetime of the database volume. Replacing the Secret alone does not change the password in PostgreSQL.

```bash
openssl rand -hex 24 | tr -d '\n' |
  kubectl --context "$kube_context" -n project create secret generic todo-db --from-file=password=/dev/stdin
```

Build and import both images in the same terminal. Apply both ConfigMaps before starting the Deployments because the frontend also needs the backend ConfigMap.

```bash
tag="todos-$(date +%Y%m%d%H%M%S)"
docker build -t "todo-app:$tag" ./todo-app
docker build -t "todo-backend:$tag" ./todo-backend
k3d image import "todo-app:$tag" "todo-backend:$tag" -c "$cluster_name"

kubectl --context "$kube_context" apply \
  -f todo-app/manifests/configmap.yml \
  -f todo-backend/manifests/configmap.yml \
  -f todo-backend/manifests/postgres.yaml \
  -f todo-app/manifests/persistentvolume.yml \
  -f todo-app/manifests/persistentvolumeclaim.yml \
  -f todo-app/manifests/service.yaml \
  -f todo-backend/manifests/service.yml

kubectl --context "$kube_context" -n project rollout status statefulset/todo-db --timeout=180s

kubectl set image --local -f todo-app/manifests/deployment.yml "todo-app=todo-app:$tag" -o yaml |
  kubectl --context "$kube_context" apply -f -

kubectl set image --local -f todo-backend/manifests/deployment.yml "todo-backend=todo-backend:$tag" -o yaml |
  kubectl --context "$kube_context" apply -f -

kubectl --context "$kube_context" apply -f todo-app/manifests/ingress.yml
kubectl set image --local -f todo-backend/manifests/cronjob.yml "wikipedia-todo=todo-backend:$tag" -o yaml |
  kubectl --context "$kube_context" apply -f -
kubectl --context "$kube_context" -n project rollout status deployment/todo-app --timeout=90s
kubectl --context "$kube_context" -n project rollout status deployment/todo-backend --timeout=90s
kubectl --context "$kube_context" -n project get deployments,statefulsets,pods,services,ingress,pvc,configmaps
kubectl --context "$kube_context" get pv todo-pv-claim
```

The database claim `data-todo-db-0` should show `Bound`. The backend retries setup every three seconds until PostgreSQL accepts connections. Both Deployments should show `1/1` ready. The volume should show `Bound` with `project/todo-pv-claim` in the `CLAIM` column. If you see `default/todo-pv-claim`, the old claim still holds the volume.

The [Wikipedia CronJob](../todo-backend/README.md#hourly-wikipedia-todo) adds a reading task at the start of each hour.

## Test through Traefik

The [Ingress](manifests/ingress.yml) uses two prefix rules. The more specific `/todos` route goes to Todo Backend. The `/` route serves the frontend and `/image`.

**If Log Output also runs on this cluster**, both Ingresses may claim `/` on the same Traefik instance. You may see log entries instead of the form even when `/todos` returns JSON. To give Todo App its own hostname, run this optional command from the repository root before port forwarding. It updates the deployed Todo Ingress without editing the manifest.

```bash
kubectl patch --local -f todo-app/manifests/ingress.yml --type=json \
  -p='[{"op":"add","path":"/spec/rules/0/host","value":"todo.localhost"}]' -o yaml |
  kubectl --context "$kube_context" apply -f -
```

Use [todo.localhost:8081](http://todo.localhost:8081/) for the checks below if you applied the hostname. Reapplying the original Ingress manifest restores the hostless route.

```bash
kubectl --context "$kube_context" -n kube-system port-forward svc/traefik 8081:80
```

Keep the port-forward running and use a second terminal for the remaining commands. Open [Todo App](http://localhost:8081/) or the hostname above, enter a task and click **Lähetä**. Check that the task appears and is still present after refreshing the page. The task should also appear in the JSON response at `/todos` on the same host.

## Check the shared task limit

Run these commands from the repository root in the second terminal. With the supplied ConfigMaps, both pods should print `140`.

```bash
kubectl --context k3d-k3s-default -n project exec deployment/todo-app -- printenv MAX_TODO_LENGTH
kubectl --context k3d-k3s-default -n project exec deployment/todo-backend -- printenv MAX_TODO_LENGTH
```

If you change `MAX_TODO_LENGTH`, reapply the backend ConfigMap and restart both Deployments to refresh their environment variables. Existing tasks remain in PostgreSQL. The images can stay the same.

```bash
kubectl --context k3d-k3s-default apply -f todo-backend/manifests/configmap.yml
kubectl --context k3d-k3s-default -n project rollout restart deployment/todo-backend deployment/todo-app
kubectl --context k3d-k3s-default -n project rollout status deployment/todo-backend --timeout=90s
kubectl --context k3d-k3s-default -n project rollout status deployment/todo-app --timeout=90s
```

Refresh the page and inspect the input's `maxlength` attribute to confirm the new limit.

## Verify the cache survives a Pod replacement

Open `/image` on the same host to populate the cache. Record the cached file's modification time, then restart the Deployment before the 10 minutes expire.

```bash
kubectl --context k3d-k3s-default -n project exec deployment/todo-app -- stat -c %Y /data/image.jpg
kubectl --context k3d-k3s-default -n project rollout restart deployment/todo-app
kubectl --context k3d-k3s-default -n project rollout status deployment/todo-app --timeout=60s
```

If port forwarding stopped, start it again. Reload `/image` and rerun the `stat` command. The image and modification time should be the same. Once the cached image is 10 minutes old, reload `/image` again and check that the modification time advances.

## View logs

```bash
kubectl --context k3d-k3s-default -n project logs deployment/todo-app --tail=10
```
