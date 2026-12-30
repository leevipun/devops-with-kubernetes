# Log Output

Log Output runs two Node.js containers in one pod. The writer generates a UUID at startup and appends a timestamp and that UUID to `/logs/time` every five seconds. The writer and reader share an `emptyDir` for this file.

The [ConfigMap](manifests/configmap.yml) named `log-output-config` provides two settings to the reader in the `exercises` namespace. The [Deployment](manifests/deployment.yml) mounts `information.txt` as a read-only file at `/config/information.txt` and sets the `MESSAGE` environment variable using `configMapKeyRef`.

On each `GET /`, the reader returns the file contents, the value of `MESSAGE`, the latest log entry and the count fetched from `http://ping-pong-svc:80/pongs`.

## GKE Gateway API

The [Gateway](manifests/gateway.yml) listens on HTTP port 80. The [HTTPRoute](manifests/route.yml) sends requests to two ClusterIP Services in `exercises`. Both applications share one public IP.

| Public request | Destination | Expected response |
| --- | --- | --- |
| `GET /` | [Log Output](manifests/service.yaml) on port 2345 | ConfigMap values, one timestamp and UUID, and the current count |
| `GET /pingpong` | [Ping-pong](../ping-pong/manifests/service.yaml) on port 80 | `pong N`, then the counter advances by one |
| `GET /pongs` | Log Output via the `/` prefix rule | `404`. Only the exact path `/pingpong` routes to Ping-pong. |

The reader calls `http://ping-pong-svc:80/pongs` directly inside the cluster. Refreshing `/` reads the counter without incrementing it. Only the newest log line appears. Refresh after five seconds to see a new timestamp with the same UUID while the writer keeps running.

### Choose a starting point

- **Already running exercise 3.2** – [enable the Gateway API](#enable-the-gateway-api) and reuse both Deployments, the ConfigMap, the database and its Secret. No image rebuild is needed.
- **New cluster or exercise 3.1** – complete the application setup below first.
- **Reproducing exercise 3.2** – use the [Ingress instructions](#gke-ingress-exercise-32) after the application setup.

### Deploy from the repository root

If you completed exercise 3.1, reuse the running Ping-pong Deployment, PostgreSQL volume and Secret. For a fresh cluster, follow the [Ping-pong setup](../ping-pong/README.md#connect-to-the-cluster) through the database and application deployment, skipping the standalone LoadBalancer and its public endpoint test.

Connect to the exercise cluster and publish the two AMD64 images to the existing Artifact Registry repository. Check the project and context before deploying.

```bash
project_id=$(gcloud config get-value project)
gcloud container clusters get-credentials dwk-cluster --zone=europe-north1-b --project="$project_id"
kubectl config current-context
kubectl -n exercises get pods,svc,pvc
```

```bash
registry="europe-north1-docker.pkg.dev/$project_id/dwk"
gcloud auth configure-docker europe-north1-docker.pkg.dev
docker buildx build --platform linux/amd64 -t "$registry/log-output-writer:3.2" --push ./log_output/writer
docker buildx build --platform linux/amd64 -t "$registry/log-output-reader:3.2" --push ./log_output/reader
```

Deploy the reader and writer using images from your project. The next steps create the Services.

```bash
kubectl apply -f log_output/manifests/configmap.yml
kubectl set image --local -f log_output/manifests/deployment.yml \
  "writer=$registry/log-output-writer:3.2" "reader=$registry/log-output-reader:3.2" -o yaml |
  kubectl apply -f -
```

### Enable the Gateway API

Run from the repository root. Check that the selected project and Kubernetes context point to the intended GKE cluster.

```bash
project_id=$(gcloud config get-value project)
gcloud container clusters get-credentials dwk-cluster --zone=europe-north1-b --project="$project_id"
kubectl config current-context
kubectl get gatewayclass
```

If the Gateway API is disabled, enable it on the existing cluster. Wait until `gke-l7-global-external-managed` shows `ACCEPTED=True` before switching traffic. Press `Ctrl+C` to stop watching.

```bash
gcloud container clusters update dwk-cluster --zone=europe-north1-b --project="$project_id" --gateway-api=standard
kubectl get gatewayclass -w
```

### Switch to the Gateway

GKE cannot attach the same Service to both an Ingress and a Gateway. Removing the old Ingress retires its public endpoint. Expect a short interruption while the Gateway gets its own address. Wait for deletion to finish before continuing.

```bash
kubectl -n exercises delete ingress log-output --ignore-not-found --wait=true --timeout=10m
```

Apply the two Services, Gateway and HTTPRoute individually. Applying the whole directory would recreate the old Ingress.

```bash
kubectl apply -f ping-pong/manifests/service.yaml -f log_output/manifests/service.yaml
kubectl apply -f log_output/manifests/gateway.yml -f log_output/manifests/route.yml
kubectl -n exercises wait --for=condition=Programmed gateway/log-output-gateway --timeout=10m
kubectl -n exercises get gateway,httproute,svc
kubectl -n exercises describe httproute log-output-route
```

Check that the Gateway has an address and the route reports `Accepted=True` and `ResolvedRefs=True` for `log-output-gateway`.

### Test the Gateway

```bash
ip=$(kubectl -n exercises get gateway log-output-gateway -o jsonpath='{.status.addresses[0].value}')
curl -fsS "http://$ip/"
curl -fsS "http://$ip/pingpong" && echo
curl -fsS "http://$ip/"
```

If the first response ends with `Ping / Pongs: 7`, expect `pong 7` and then `Ping / Pongs: 8` when no other requests increment the counter.

An empty response or a temporary 404 at `/` can occur for a few minutes after the Gateway reports `Programmed=True`. Retry the root request. If it still fails, check `kubectl -n exercises describe gateway log-output-gateway` and the pod logs. Both backends must respond to their own `GET /` health checks with HTTP 200. Log Output needs its first log entry and a working connection to Ping-pong.

## GKE Ingress (exercise 3.2)

To reproduce the earlier exercise on a cluster without a Gateway using these Services, complete the [application setup](#deploy-from-the-repository-root) first. These commands render the Services as NodePorts locally and leave the checked-in ClusterIP manifests unchanged. This replaces any standalone Ping-pong LoadBalancer endpoint.

```bash
for service in ping-pong/manifests/service.yaml log_output/manifests/service.yaml; do
  kubectl patch --local -f "$service" --type=merge -p '{"spec":{"type":"NodePort"}}' -o yaml |
    kubectl apply -f -
done
kubectl apply -f log_output/manifests/ingress.yml
kubectl -n exercises get ingress log-output -w
```

Press `Ctrl+C` when the address appears. Use the Ingress IP for both applications.

```bash
ip=$(kubectl -n exercises get ingress log-output -o jsonpath='{.status.loadBalancer.ingress[0].ip}')
curl -fsS "http://$ip/"
curl -fsS "http://$ip/pingpong" && echo
curl -fsS "http://$ip/"
```

## Run on k3d

Run these commands from the repository root with Docker running. If you need a cluster, create one with `k3d cluster create k3s-default`. For an existing cluster, use the name from `k3d cluster list` and check its Kubernetes context with `kubectl config get-contexts`.

Build and import the three images. A fresh tag lets you repeat these steps after changing the source.

```bash
cluster_name=k3s-default
kube_context=k3d-k3s-default
tag="http-$(date +%Y%m%d%H%M%S)"

docker build -t "ping-pong:$tag" ./ping-pong
docker build -t "log-output-reader:$tag" ./log_output/reader
docker build -t "log-output-writer:$tag" ./log_output/writer

k3d image import "ping-pong:$tag" "log-output-reader:$tag" "log-output-writer:$tag" -c "$cluster_name"
```

Both Deployments, both Services and the shared Ingress specify the `exercises` namespace. Create it before deploying the applications. You can run this step again if the namespace already exists.

```bash
kubectl --context "$kube_context" create namespace exercises --dry-run=client -o yaml |
  kubectl --context "$kube_context" apply -f -
```

Create the database password once per new PostgreSQL volume. Keep the existing Secret when redeploying. The [PostgreSQL StatefulSet](../ping-pong/manifests/postgres.yaml) uses the cluster's default StorageClass.

```bash
if ! kubectl --context "$kube_context" -n exercises get secret ping-pong-db -o name; then
  openssl rand -hex 24 | tr -d '\n' |
    kubectl --context "$kube_context" -n exercises create secret generic ping-pong-db --from-file=password=/dev/stdin
fi
kubectl --context "$kube_context" apply -f ping-pong/manifests/postgres.yaml
kubectl --context "$kube_context" -n exercises rollout status statefulset/ping-pong-db --timeout=180s
```

Apply the ConfigMap before starting the reader, then deploy both applications with the new image tags.

```bash
kubectl --context "$kube_context" apply -f log_output/manifests/configmap.yml

kubectl set image --local -f ping-pong/manifests/deployment.yml "ping-pong=ping-pong:$tag" -o yaml |
  kubectl --context "$kube_context" apply -f -

kubectl set image --local -f log_output/manifests/deployment.yml \
  "reader=log-output-reader:$tag" "writer=log-output-writer:$tag" -o yaml |
  kubectl --context "$kube_context" apply -f -

kubectl --context "$kube_context" apply \
  -f ping-pong/manifests/service.yaml \
  -f log_output/manifests/service.yaml \
  -f log_output/manifests/ingress.yml

kubectl --context "$kube_context" -n exercises rollout status deployment/ping-pong --timeout=90s
kubectl --context "$kube_context" -n exercises rollout status deployment/log-output --timeout=90s
kubectl --context "$kube_context" -n exercises get deployments,pods,services,ingress
```

Check that both Deployments show `1/1` ready and that the list includes `log-output-svc`, `ping-pong-svc` and the `log-output` Ingress.

## Check the ConfigMap in the browser

Forward the Log Output Service directly to avoid conflicts with other Ingress routes at `/`.

```bash
kubectl --context "$kube_context" -n exercises port-forward svc/log-output-svc 8080:2345
```

Open [http://localhost:8080/](http://localhost:8080/) after the writer creates its first entry (about five seconds after startup). You should see output like this.

```text
file content: This is some information.
This is another line.
env variable: MESSAGE=Hello from ConfigMap!
2026-12-22T15:57:24.962Z: 8dc9a54a-1075-48c3-854c-55360bd14e4d
Ping / Pongs: 0
```

Press `Ctrl+C` to stop forwarding. If you edit the ConfigMap, reapply it with the command above. The reader reads the file on every request, so file changes appear once Kubernetes updates the mount. If you change `MESSAGE`, also restart the Deployment to load the new environment variable.

```bash
kubectl --context "$kube_context" -n exercises rollout restart deployment/log-output
kubectl --context "$kube_context" -n exercises rollout status deployment/log-output --timeout=90s
```

## Test the counter through the shared Ingress

The Ingress routes `/` to Log Output and `/pingpong` to Ping-pong. Use a cluster where the root path is available for Log Output.

```bash
kubectl --context "$kube_context" -n kube-system port-forward svc/traefik 8081:80
```

Keep the port-forward running and use a second terminal. The writer creates its first log entry about five seconds after it starts.

```bash
curl -fsS http://localhost:8081/
curl -fsS http://localhost:8081/pingpong && echo
curl -fsS http://localhost:8081/
```

Compare the final `Ping / Pongs: N` line in the two Log Output responses. The second count should be one higher, for example `0 → 1`.

## View container logs

Run these commands in the terminal where you set `kube_context` after stopping the port-forward.

```bash
kubectl --context "$kube_context" -n exercises logs deployment/log-output -c writer --tail=20
kubectl --context "$kube_context" -n exercises logs deployment/log-output -c reader --tail=20
```
