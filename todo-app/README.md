# Todo App

A Node.js server that serves `index.html` at `/`. Run the commands below from the `todo-app` directory.

## Run locally

```bash
node index.js
```

Open [http://localhost:3000](http://localhost:3000). Set the `PORT` environment variable to use a different port.

## Run with Docker

```bash
docker build -t todo-app:html .
docker run --rm -p 3000:3000 todo-app:html
```

Open [http://localhost:3000](http://localhost:3000).

## Deploy to k3d

Build the image and import it into the local `k3s-default` cluster.

```bash
docker build -t todo-app:html .
k3d image import todo-app:html -c k3s-default
kubectl --context k3d-k3s-default set image -f manifests/deployment.yml todo-app=todo-app:html --local -o yaml | kubectl --context k3d-k3s-default apply -f -
kubectl --context k3d-k3s-default rollout status deployment/todo-app
```

The manifest sets `PORT=1414` in the pod. Forward port `3003` on your machine to that port.

```bash
kubectl --context k3d-k3s-default port-forward deployment/todo-app 3003:1414
```

Keep the command running and open [http://localhost:3003](http://localhost:3003). Press `Ctrl+C` to stop forwarding.

## View logs

```bash
kubectl --context k3d-k3s-default logs deployment/todo-app --tail=10
```
