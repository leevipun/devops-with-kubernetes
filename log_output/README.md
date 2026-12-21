# Log Output

A Node.js application that generates a random UUID on startup and logs it with a timestamp every five seconds. An HTTP request to `/` returns the current timestamp and the same UUID.

Run the commands below from the `log_output` directory.

## Run locally

```bash
node index.js
```

Open [http://localhost:3000](http://localhost:3000).

## Run with Docker

```bash
docker build -t log-output:ingress .
docker run --rm -p 3000:3000 log-output:ingress
```

Open [http://localhost:3000](http://localhost:3000).

## Open both apps through the shared Ingress on k3d

Run the following commands from the repository root. If the Todo App Ingress from exercise 1.8 is still using `/` in this cluster, remove it first.

```bash
kubectl --context k3d-k3s-default delete ingress todo-app --ignore-not-found
```

Build and import both images into the `k3s-default` cluster, then deploy the apps and apply the shared Ingress.

```bash
docker build -t log-output:ingress ./log_output
docker build -t ping-pong:1.9 ./ping-pong
k3d image import log-output:ingress ping-pong:1.9 -c k3s-default
kubectl set image -f log_output/manifests/deployment.yml log-output=log-output:ingress --local -o yaml |
  kubectl --context k3d-k3s-default apply -f -
kubectl --context k3d-k3s-default apply -f log_output/manifests/service.yaml -f ping-pong/manifests/
kubectl --context k3d-k3s-default apply -f log_output/manifests/ingress.yml
kubectl --context k3d-k3s-default rollout status deployment/log-output
kubectl --context k3d-k3s-default rollout status deployment/ping-pong
```

The shared Ingress sends `/` to `log-output-svc:2345` and `/pingpong` to `ping-pong-svc:80`.

Start the shared Traefik port-forward if it is not already running.

```bash
kubectl --context k3d-k3s-default -n kube-system port-forward svc/traefik 8081:80
```

Keep the port-forward running and run these commands in another terminal.

```bash
curl -fsS http://localhost:8081/ && echo
curl -fsS http://localhost:8081/pingpong && echo
curl -fsS http://localhost:8081/pingpong && echo
```

The root path returns a timestamp and the Log Output UUID. Two consecutive requests to `/pingpong` return successive counter values, starting with `pong 0` and `pong 1` on a fresh pod.

## Restart deployment

```bash
kubectl --context k3d-k3s-default rollout restart deployment/log-output
kubectl --context k3d-k3s-default rollout status deployment/log-output
```

## View logs

```bash
kubectl --context k3d-k3s-default logs -f --tail=5 deployment/log-output
```
