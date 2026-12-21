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

## Open through Ingress on k3d

Build and import the HTTP-enabled image into the `k3s-default` cluster. Apply the Deployment with that image, then apply the Service and Ingress.

```bash
docker build -t log-output:ingress .
k3d image import log-output:ingress -c k3s-default
kubectl set image -f manifests/deployment.yml log-output=log-output:ingress --local -o yaml |
  kubectl --context k3d-k3s-default apply -f -
kubectl --context k3d-k3s-default apply -f manifests/service.yaml -f manifests/ingress.yml
kubectl --context k3d-k3s-default rollout status deployment/log-output
```

Forward local port `8081` to Traefik so that requests go through the Ingress.

```bash
kubectl --context k3d-k3s-default -n kube-system port-forward svc/traefik 8081:80
```

Keep the command running and open [http://localhost:8081](http://localhost:8081). The Ingress routes `/` to `log-output-svc` on port `2345`, and the Service forwards the request to the app on port `3000`.

## Restart deployment

```bash
kubectl --context k3d-k3s-default rollout restart deployment/log-output
kubectl --context k3d-k3s-default rollout status deployment/log-output
```

## View logs

```bash
kubectl --context k3d-k3s-default logs -f --tail=5 deployment/log-output
```
