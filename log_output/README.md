# Log Output

Log Output runs two Node.js containers in one pod. The writer generates a UUID at startup and appends a timestamp and that UUID to `/logs/time` every five seconds. The writer and reader share an `emptyDir` for this file.

The [ConfigMap](manifests/configmap.yml) named `log-output-config` provides two settings to the reader in the `exercises` namespace. The [Deployment](manifests/deployment.yml) mounts `information.txt` as a read-only file at `/config/information.txt` and sets the `MESSAGE` environment variable using `configMapKeyRef`.

On each `GET /`, the reader returns the file contents, the value of `MESSAGE`, the latest log entry and the count fetched from `http://ping-pong-svc:80/pongs`.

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
