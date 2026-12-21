## Run locally

```bash
node index.js
```

## Run with Docker

```bash
docker run -p 3000:3000 leepu194/todo-app:1.2
```

## Deploy to Kubernetes

```bash
kubectl apply -f manifests/deployment.yml
```

## View logs

```bash
kubectl logs -f deployment/todo-app
```

## View logs

```bash
kubectl logs deployment/todo-app
```
