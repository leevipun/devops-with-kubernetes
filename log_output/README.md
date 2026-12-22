# Log Output

Log Output runs two Node.js containers in one pod. The writer generates a UUID at startup and appends a timestamp and that UUID to `/logs/time` every five seconds. The writer and reader share an `emptyDir` for this file.

On each `GET /`, the reader returns the latest log entry followed by the count it fetches from `http://ping-pong-svc:80/pongs`. The two applications communicate over HTTP. The `/logs` volume is used within the Log Output pod.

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

Deploy the workloads with the new image tags.

```bash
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

The two Log Output responses each contain a timestamp and UUID followed by a `Ping / Pongs: N` line. The second count should be one higher, for example `0 → 1`.

## View container logs

Run these commands in the terminal where you set `kube_context` after stopping the port-forward.

```bash
kubectl --context "$kube_context" -n exercises logs deployment/log-output -c writer --tail=20
kubectl --context "$kube_context" -n exercises logs deployment/log-output -c reader --tail=20
```
