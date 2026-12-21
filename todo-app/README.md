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
kubectl create deployment todo-app --image=leepu194/todo-app:1.2
```

## Change the port

```bash
kubectl set env deployment/todo-app PORT=8080
kubectl rollout status deployment/todo-app
```

## View logs

```bash
kubectl logs deployment/todo-app
```
