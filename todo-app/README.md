# Todo App

A Node.js server serves the page at `/` and a random JPEG from [Lorem Picsum](https://picsum.photos/) at `/image`. The app stores the image as `image.jpg` and uses its modification time to keep serving it for 10 minutes. The first request after expiry fetches a new image. An empty cache or an expired image requires an outbound connection to Lorem Picsum.

The page displays three sample todos and a text field limited to 140 characters. The send button is a placeholder for a later exercise.

Run the commands below from the `todo-app` directory.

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

Use the `k3s-default` cluster with at least one agent. If it does not exist yet, create it with `k3d cluster create k3s-default --agents 1`.

The [PersistentVolume](manifests/persistentvolume.yml) uses `/tmp/kube` on `k3d-k3s-default-agent-0`. The Pod mounts the [PersistentVolumeClaim](manifests/persistentvolumeclaim.yml) at `/data`.

```bash
docker exec k3d-k3s-default-agent-0 mkdir -p /tmp/kube
docker build -t todo-app:html .
k3d image import todo-app:html -c k3s-default
kubectl --context k3d-k3s-default apply -f manifests/
kubectl --context k3d-k3s-default rollout restart deployment/todo-app
kubectl --context k3d-k3s-default rollout status deployment/todo-app --timeout=60s
kubectl --context k3d-k3s-default get pvc todo-pv-claim
```

The claim should show `Bound`. Open the app by forwarding its Service.

```bash
kubectl --context k3d-k3s-default port-forward svc/todo-app-svc 8081:2345
```

Keep the command running and open [http://localhost:8081](http://localhost:8081). To test through Traefik instead, forward `8081:80` on `svc/traefik` in the `kube-system` namespace. The Todo App and Log Output Ingresses both claim `/`, so only one should be active when testing that path through Traefik.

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
