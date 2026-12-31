# Todo App

A Node.js server serves the page at `/` and a random JPEG from [Lorem Picsum](https://picsum.photos/) at `/image`. The app stores the image as `image.jpg` and uses its modification time to keep serving it for 10 minutes. The first request after expiry fetches a new image. An empty cache or an expired image requires an outbound connection to Lorem Picsum.

The page loads tasks with `GET /todos`. The form accepts up to 140 characters and submits a JSON request to `POST /todos`. After a successful submission, the page fetches the updated list from [Todo Backend](../todo-backend/README.md).

## Deploy to GKE with Kustomize (exercise 3.5)

Run the commands from the **repository root**. The [root Kustomization](../kustomization.yaml) deploys the frontend, backend, PostgreSQL, hourly Wikipedia job and [Ingress](manifests/ingress.yml) in `project`. It sets the frontend and backend image tags to `3.5`. The CronJob uses the same image as the backend.

| Public path | NodePort Service | Container port |
| --- | --- | --- |
| `/` and `/image` | `todo-app-svc:2345` | 1414 |
| `/todos` | `todo-backend-svc:80` | 3000 |

### Connect and publish the images

This example uses an existing GKE cluster with AMD64 nodes and a Docker repository named `dwk`. Check the active Google Cloud project and Kubernetes context before deploying. If you use another project or repository, update both `images[].newName` entries in the Kustomization to match the registry below.

```bash
project_id=$(gcloud config get-value project)
gcloud container clusters get-credentials dwk-cluster --zone=europe-north1-b --project="$project_id"
kubectl config current-context
kubectl get nodes -L kubernetes.io/arch
```

```bash
registry="europe-north1-docker.pkg.dev/$project_id/dwk"
gcloud auth configure-docker europe-north1-docker.pkg.dev
docker buildx build --platform linux/amd64 -t "$registry/todo-app:3.5" --push ./todo-app
docker buildx build --platform linux/amd64 -t "$registry/todo-backend:3.5" --push ./todo-backend
```

### Prepare the namespace and database password

Kustomize assigns the namespace to the resources. Create the namespace before applying them.

```bash
kubectl create namespace project --dry-run=client -o yaml | kubectl apply -f -
```

Create the Secret once for a fresh database. If you already have a PostgreSQL volume, keep its original Secret. Changing the Secret alone does not reset the stored password.

```bash
openssl rand -hex 24 | tr -d '\n' |
  kubectl -n project create secret generic todo-db --from-file=password=/dev/stdin
```

### Deploy and verify

Preview the resolved images. Expect `todo-app:3.5` once and `todo-backend:3.5` twice, all from your registry, plus `postgres:17-alpine`.

```bash
kubectl kustomize . | grep 'image:'
kubectl apply -k .
kubectl -n project rollout status statefulset/todo-db --timeout=180s
kubectl -n project rollout status deployment/todo-backend --timeout=180s
kubectl -n project rollout status deployment/todo-app --timeout=180s
kubectl -n project get pods,svc,pvc,cronjob
kubectl -n project get ingress todo-app -w
```

Both `todo-pv-claim` (image cache) and `data-todo-db-0` (tasks) should show `Bound`. The default StorageClass provisions their disks. The Kustomization excludes the old node-specific PersistentVolume.

Press `Ctrl+C` when the Ingress shows an address. The load balancer may need a few more minutes to start serving traffic.

```bash
ip=$(kubectl -n project get ingress todo-app -o jsonpath='{.status.loadBalancer.ingress[0].ip}')
echo "http://$ip/"
curl -fsS "http://$ip/todos"
```

Open the printed URL, add a task with **Lähetä**, then repeat the curl command. The new task should appear in the JSON array and remain on the page after a refresh. If a route fails, check `kubectl -n project describe ingress todo-app` and the [backend health checks](../todo-backend/README.md#check-the-backend-on-gke).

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

The frontend mounts its [cache claim](manifests/persistentvolumeclaim.yml) at `/data`. The [PostgreSQL StatefulSet](../todo-backend/manifests/postgres.yaml) uses a separate claim for tasks. Both use the cluster's default StorageClass on a fresh install.

Create the namespace before deploying.

```bash
cluster_name=k3s-default
kube_context=k3d-k3s-default

kubectl --context "$kube_context" create namespace project --dry-run=client -o yaml |
  kubectl --context "$kube_context" apply -f -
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
```

Both claims should show `Bound` and both Deployments should show `1/1` ready. The backend retries setup every three seconds until PostgreSQL accepts connections.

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
