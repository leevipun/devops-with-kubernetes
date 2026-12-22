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

Run these commands from the repository root. Use the `k3s-default` cluster with at least one agent. If it does not exist yet, create it with `k3d cluster create k3s-default --agents 1`.

The [PersistentVolume](manifests/persistentvolume.yml) stores the image cache in `/tmp/kube` on `k3d-k3s-default-agent-0`. The Todo App pod mounts the [PersistentVolumeClaim](manifests/persistentvolumeclaim.yml) at `/data`. Todo Backend stores tasks in memory.

```bash
cluster_name=k3s-default
kube_context=k3d-k3s-default
tag="todos-$(date +%Y%m%d%H%M%S)"

docker exec k3d-k3s-default-agent-0 mkdir -p /tmp/kube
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
kubectl --context "$kube_context" rollout status deployment/todo-app --timeout=90s
kubectl --context "$kube_context" rollout status deployment/todo-backend --timeout=90s
kubectl --context "$kube_context" get pvc todo-pv-claim
```

The claim should show `Bound`. The Ingress routes `/` and `/image` to Todo App and `/todos` to Todo Backend. Todo App and Log Output both claim `/`. Use a cluster where that path is available for Todo App.

```bash
kubectl --context "$kube_context" -n kube-system port-forward svc/traefik 8081:80
```

Open [Todo App](http://localhost:8081/), enter a task and click **Lähetä**. Check that the task appears and is still present after refreshing the page. The task should also appear in the [JSON response](http://localhost:8081/todos).

## Verify the cache survives a Pod replacement

Open [http://localhost:8081/image](http://localhost:8081/image) to populate the cache. Record the cached file's modification time, then restart the Deployment before the 10 minutes expire.

```bash
kubectl --context k3d-k3s-default exec deployment/todo-app -- stat -c %Y /data/image.jpg
kubectl --context k3d-k3s-default rollout restart deployment/todo-app
kubectl --context k3d-k3s-default rollout status deployment/todo-app --timeout=60s
```

If port forwarding stopped, start it again. Reload `/image` and rerun the `stat` command. The image and modification time should be the same. Once the cached image is 10 minutes old, reload `/image` again and check that the modification time advances.

## View logs

```bash
kubectl --context k3d-k3s-default logs deployment/todo-app --tail=10
```
