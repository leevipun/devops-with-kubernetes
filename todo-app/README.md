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

## Open through Ingress on k3d

Use the `k3s-default` cluster with Traefik. If the Log Output Ingress still claims `/` in this cluster, remove that Ingress before deploying Todo App because both use the same path.

```bash
kubectl --context k3d-k3s-default delete ingress log-output --ignore-not-found
```

Build and import the image, then apply the Deployment, ClusterIP Service, and Ingress.

```bash
docker build -t todo-app:html .
k3d image import todo-app:html -c k3s-default
kubectl --context k3d-k3s-default apply -f manifests/
kubectl --context k3d-k3s-default rollout status deployment/todo-app --timeout=60s
```

Forward local port `8081` to Traefik.

```bash
kubectl --context k3d-k3s-default -n kube-system port-forward svc/traefik 8081:80
```

Keep the command running and open [http://localhost:8081](http://localhost:8081). The Ingress routes `/` to `todo-app-svc` on port `2345`, and the Service forwards the request to the app on port `1414`.

## View logs

```bash
kubectl --context k3d-k3s-default logs deployment/todo-app --tail=10
```
