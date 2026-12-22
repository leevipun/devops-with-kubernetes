# Todo App

A Node.js server serves the page at `/` and a random JPEG from [Lorem Picsum](https://picsum.photos/) at `/image`. The app stores the image as `image.jpg` and uses its modification time to keep serving it for 10 minutes. The first request after expiry fetches a new image. An empty cache or an expired image requires an outbound connection to Lorem Picsum.

The page loads tasks with `GET /todos`. The form accepts up to 140 characters and submits a JSON request to `POST /todos`. After a successful submission, the page fetches the updated list from [Todo Backend](../todo-backend/README.md).

The local and Docker commands start the page and image server from the `todo-app` directory. The k3d setup runs both services behind one Ingress.

## Run locally

Use Node.js 24 to match the container.

```bash
mkdir -p /tmp/todo-image-cache
IMAGE_CACHE_DIR=/tmp/todo-image-cache node index.js
```

Open [http://localhost:3000](http://localhost:3000). Set `PORT` to use a different port.

## Run with Docker

```bash
docker volume create todo-app-image-cache
docker build -t todo-app:html .
docker run --rm -p 3000:3000 -v todo-app-image-cache:/data todo-app:html
```

Open [http://localhost:3000](http://localhost:3000). The named volume retains `/data/image.jpg` when the container is removed.

## Run on k3d

Run these commands from the repository root with Docker running. If the cluster does not exist yet, run `k3d cluster create k3s-default`.

Both Deployments, both Services, the Ingress and the [PersistentVolumeClaim](manifests/persistentvolumeclaim.yml) specify the `project` namespace. The [PersistentVolume](manifests/persistentvolume.yml) is cluster-scoped. It uses `/tmp/kube` on `k3d-k3s-default-server-0`, which Todo App mounts at `/data` for the image cache. Todo Backend stores tasks in memory.

Create the namespace and cache directory before deploying. You can repeat these steps on an existing cluster.

```bash
cluster_name=k3s-default
kube_context=k3d-k3s-default

kubectl --context "$kube_context" create namespace project --dry-run=client -o yaml |
  kubectl --context "$kube_context" apply -f -
docker exec k3d-k3s-default-server-0 mkdir -p /tmp/kube
```

Build and import both images, then deploy them in the same terminal.

```bash
tag="todos-$(date +%Y%m%d%H%M%S)"
docker build -t "todo-app:$tag" ./todo-app
docker build -t "todo-backend:$tag" ./todo-backend
k3d image import "todo-app:$tag" "todo-backend:$tag" -c "$cluster_name"

kubectl --context "$kube_context" apply \
  -f todo-app/manifests/persistentvolume.yml \
  -f todo-app/manifests/persistentvolumeclaim.yml \
  -f todo-app/manifests/service.yaml \
  -f todo-backend/manifests/service.yml

kubectl set image --local -f todo-app/manifests/deployment.yml "todo-app=todo-app:$tag" -o yaml |
  kubectl --context "$kube_context" apply -f -

kubectl set image --local -f todo-backend/manifests/deployment.yml "todo-backend=todo-backend:$tag" -o yaml |
  kubectl --context "$kube_context" apply -f -

kubectl --context "$kube_context" apply -f todo-app/manifests/ingress.yml
kubectl --context "$kube_context" -n project rollout status deployment/todo-app --timeout=90s
kubectl --context "$kube_context" -n project rollout status deployment/todo-backend --timeout=90s
kubectl --context "$kube_context" -n project get deployments,pods,services,ingress,pvc
kubectl --context "$kube_context" get pv todo-pv-claim
```

Both Deployments should show `1/1` ready. The volume should show `Bound` with `project/todo-pv-claim` in the `CLAIM` column. If you see `default/todo-pv-claim`, the old claim still holds the volume.

## Test through Traefik

The Ingress routes `/` and `/image` to Todo App and `/todos` to Todo Backend. Todo App and Log Output both claim `/`. Separate namespaces do not isolate routes on the same Traefik instance. Use a cluster where the root path is available for Todo App.

```bash
kubectl --context "$kube_context" -n kube-system port-forward svc/traefik 8081:80
```

Keep the port-forward running and use a second terminal for the remaining commands. Open [Todo App](http://localhost:8081/), enter a task and click **Lähetä**. Check that the task appears and is still present after refreshing the page. The task should also appear in the [JSON response](http://localhost:8081/todos).

## Verify the cache survives a Pod replacement

Open [http://localhost:8081/image](http://localhost:8081/image) to populate the cache. Record the cached file's modification time, then restart the Deployment before the 10 minutes expire.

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
