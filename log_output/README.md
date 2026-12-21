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
kubectl create deployment log-output --image=leepu194/log-output:1.1
```

## View logs

```bash
kubectl logs -f deployment/log-output
```
