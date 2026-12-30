# Ping-pong

When calling the application directly, use these paths.

- `GET /` returns `pong N` and increments the PostgreSQL counter in one atomic update. A new database starts at zero.
- `GET /pongs` returns `Ping / Pongs: N` without changing the count. Log Output reads it at `http://ping-pong-svc:80/pongs`.

The [StatefulSet and headless Service](manifests/postgres.yaml) run one PostgreSQL 17 replica in `exercises`. The pod mounts the claim `data-ping-pong-db-0` using the cluster's default StorageClass. The [application](manifests/deployment.yml) connects to `ping-pong-db` and retries initialization until it can create the counter table and seed a missing row. Existing counts survive pod replacement. The old in-memory count is not imported.

## Exercise 3.4 – Rewrite the public path

The public URL stays `/pingpong`. The [HTTPRoute](../log_output/manifests/route.yml) matches that prefix and uses `URLRewrite` with `ReplacePrefixMatch` to replace it with `/` before forwarding the request. The browser keeps the original URL.

```text
GET /pingpong → Gateway → ping-pong-svc:80 → GET / on port 3002 → pong N
```

The public root still serves Log Output. Its internal call to `http://ping-pong-svc:80/pongs` bypasses the Gateway and reads the counter without changing it.

GKE health checks that call Ping-pong at `/` also increment the counter. This can cause gaps between values seen in the browser.

### Upgrade an existing Gateway

From the repository root, [connect to the cluster](#connect-to-the-cluster) and [publish the image](#publish-the-image). Then run the following in the same terminal. The existing Gateway, Services, database and Secret can stay in place.

```bash
kubectl set image --local -f ping-pong/manifests/deployment.yml "ping-pong=$image" -o yaml |
  kubectl apply -f -
kubectl -n exercises rollout status deployment/ping-pong --timeout=120s
kubectl apply -f log_output/manifests/route.yml
kubectl -n exercises describe httproute log-output-route
```

[Check the public routes](../log_output/README.md#test-the-gateway) after GKE reconciles the change. To compare the application's own paths, run `kubectl -n exercises port-forward svc/ping-pong-svc 8082:80` and open [the root](http://localhost:8082/) or [the read-only count](http://localhost:8082/pongs).

## Fresh GKE deployment

For the previous routing examples, use the matching code and manifests from [3.1 (LoadBalancer)](https://github.com/leevipun/devops-with-kubernetes/tree/3.1/ping-pong), [3.2 (Ingress)](https://github.com/leevipun/devops-with-kubernetes/tree/3.2/log_output) or [3.3 (Gateway)](https://github.com/leevipun/devops-with-kubernetes/tree/3.3/log_output).

### Connect to the cluster

Run the commands from the repository root in one terminal with Docker, the Google Cloud CLI, `gke-gcloud-auth-plugin` and `kubectl` installed. This example uses the existing zonal cluster `dwk-cluster` and an Artifact Registry Docker repository named `dwk`. Check the active Google Cloud project before continuing.

```bash
project_id=$(gcloud config get-value project)
echo "$project_id"
gcloud container clusters get-credentials dwk-cluster \
  --zone=europe-north1-b --project="$project_id"
kubectl config current-context
kubectl get nodes -L kubernetes.io/arch
```

### Publish the image

If the repository does not exist yet, create it once. The cluster needs permission to pull images from this repository.

```bash
gcloud artifacts repositories create dwk --repository-format=docker \
  --location=europe-north1 --project="$project_id"
```

The exercise nodes use AMD64. Set the target platform explicitly when building on Apple Silicon. Make sure `docker-credential-gcloud` is on your shell's `PATH`.

```bash
gcloud auth configure-docker europe-north1-docker.pkg.dev
image="europe-north1-docker.pkg.dev/$project_id/dwk/ping-pong:3.4"
docker buildx build --platform linux/amd64 -t "$image" --push ./ping-pong
```

### Deploy the database and application

```bash
kubectl create namespace exercises --dry-run=client -o yaml | kubectl apply -f -
```

Create the password only for a new database. Reuse the existing Secret when the PVC already contains PostgreSQL data.

```bash
openssl rand -hex 24 | tr -d '\n' |
  kubectl -n exercises create secret generic ping-pong-db --from-file=password=/dev/stdin
```

Use the published image in the Deployment without editing the checked-in project ID.

```bash
kubectl apply -f ping-pong/manifests/postgres.yaml
kubectl set image --local -f ping-pong/manifests/deployment.yml "ping-pong=$image" -o yaml |
  kubectl apply -f -
kubectl -n exercises get pods,pvc
```

Continue with the [Log Output and Gateway setup](../log_output/README.md#deploy-from-the-repository-root) to create the Services and publish both routes.

## Run on k3d

For both applications, follow the [Log Output setup](../log_output/README.md#run-on-k3d). For Ping-pong alone, run the following from the repository root with the `k3s-default` cluster running.

```bash
kubectl --context k3d-k3s-default create namespace exercises --dry-run=client -o yaml |
  kubectl --context k3d-k3s-default apply -f -
docker build -t ping-pong:3.4 ./ping-pong
k3d image import ping-pong:3.4 -c k3s-default
```

Create this Secret once for a fresh database. Keep it when reusing the volume. Replacing the Secret alone does not change the password stored in PostgreSQL.

```bash
openssl rand -hex 24 | tr -d '\n' |
  kubectl --context k3d-k3s-default -n exercises create secret generic ping-pong-db --from-file=password=/dev/stdin
```

For local testing, the commands below use the imported image and a ClusterIP Service. Kubernetes pulls the PostgreSQL image automatically. Ping-pong retries database setup every three seconds. The pods may show as ready before the HTTP server starts, so retry the first request if needed.

```bash
kubectl --context k3d-k3s-default apply -f ping-pong/manifests/postgres.yaml
kubectl set image --local -f ping-pong/manifests/deployment.yml ping-pong=ping-pong:3.4 -o yaml |
  kubectl --context k3d-k3s-default apply -f -
kubectl --context k3d-k3s-default apply -f ping-pong/manifests/service.yaml
kubectl --context k3d-k3s-default -n exercises rollout status statefulset/ping-pong-db --timeout=180s
kubectl --context k3d-k3s-default -n exercises rollout status deployment/ping-pong --timeout=120s
kubectl --context k3d-k3s-default -n exercises get pods,pvc
kubectl --context k3d-k3s-default -n exercises port-forward svc/ping-pong-svc 8082:80
```

## Verify persistence

In another terminal, increment the counter and note the total.

```bash
curl -fsS http://localhost:8082/ && echo
curl -fsS http://localhost:8082/pongs && echo
```

On a test cluster, restart both workloads. The database is briefly unavailable during the restart.

```bash
kubectl --context k3d-k3s-default -n exercises rollout restart statefulset/ping-pong-db
kubectl --context k3d-k3s-default -n exercises rollout status statefulset/ping-pong-db --timeout=120s
kubectl --context k3d-k3s-default -n exercises rollout restart deployment/ping-pong
kubectl --context k3d-k3s-default -n exercises rollout status deployment/ping-pong --timeout=120s
```

Start the port-forward again and repeat only the `/pongs` request. The total should match the recorded value if no other requests incremented it. Keep the PVC to retain the counter.
