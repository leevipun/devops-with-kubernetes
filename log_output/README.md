# Log Output

A simple Node.js application that generates a random UUID on
startup and prints it with a timestamp every five seconds.

## Run locally

```bash
node index.js
```

## Run with Docker

```bash
docker run leepu194/log-output:1.1
```

## Deploy to Kubernetes

```bash
kubectl apply -f manifests/deployment.yml
```

## Restart deployment

```bash
kubectl rollout restart deployment/log-output
kubectl rollout status deployment/log-output
```

## View logs

```bash
kubectl logs -f --tail=5 deployment/log-output
```
