# Log Output

Log Output runs two Node.js containers in one Pod. The writer generates a UUID at startup and appends a timestamp and that UUID to `/logs/time` every five seconds. The reader returns the latest log line and the Ping-pong request count at `GET /`.

The writer and reader share an `emptyDir` for the log file. Ping-pong and the reader mount the same `log-pv-claim` PersistentVolumeClaim at `/data`. Ping-pong writes `/data/ping-pongs`, and the reader reads that file on each request. The local PersistentVolume uses `/tmp/kube` on `k3d-k3s-default-agent-0`, so both Pods run on that node.

## Run on k3d

Run these commands from the repository root with Docker running. If the cluster does not exist yet, create it with `k3d cluster create k3s-default --agents 1`. The PersistentVolume pins the workloads to the agent named in [`persistentvolume.yml`](manifests/persistentvolume.yml).

Build and import the images. A fresh tag ensures the changed Ping-pong and reader images are used on repeat builds.

```bash
tag="1.11-test-$(date +%Y%m%d%H%M%S)"

docker build -t "ping-pong:$tag" ./ping-pong
docker build -t "log-output-reader:$tag" ./log_output/reader
docker build -t log-output-writer:1.11 ./log_output/writer
k3d image import "ping-pong:$tag" "log-output-reader:$tag" log-output-writer:1.11 -c k3s-default
```

Create the directory inside the k3d node before applying the PV and PVC. The image substitutions below are applied to the generated manifests in memory.

```bash
docker exec k3d-k3s-default-agent-0 mkdir -p /tmp/kube

kubectl --context k3d-k3s-default apply -f log_output/manifests/persistentvolume.yml
kubectl --context k3d-k3s-default apply -f log_output/manifests/persistentvolumeclaim.yml

kubectl set image --local -f ping-pong/manifests/deployment.yml "ping-pong=ping-pong:$tag" -o yaml |
  kubectl --context k3d-k3s-default apply -f -

kubectl set image --local -f log_output/manifests/deployment.yml "reader=log-output-reader:$tag" -o yaml |
  kubectl --context k3d-k3s-default apply -f -

kubectl --context k3d-k3s-default apply \
  -f ping-pong/manifests/service.yaml \
  -f log_output/manifests/service.yaml \
  -f log_output/manifests/ingress.yml

kubectl --context k3d-k3s-default rollout status deployment/ping-pong --timeout=90s
kubectl --context k3d-k3s-default rollout status deployment/log-output --timeout=90s
kubectl --context k3d-k3s-default get pv,pvc,pods -o wide
```

The claim should show `Bound`. Ping-pong should show `1/1` ready and Log Output `2/2` ready.

## Test the counter through the shared Ingress

The shared Ingress routes [`/`](http://localhost:8081/) to Log Output and [`/pingpong`](http://localhost:8081/pingpong) to Ping-pong. If the Todo App Ingress from exercise 1.8 still claims `/`, remove that Ingress before testing.

```bash
kubectl --context k3d-k3s-default -n kube-system port-forward svc/traefik 8081:80
```

Keep the port-forward running and use a second terminal. The writer creates its first log entry five seconds after it starts.

```bash
curl -fsS http://localhost:8081/pingpong && echo
curl -fsS http://localhost:8081/pingpong && echo
curl -fsS http://localhost:8081/pingpong && echo
curl -fsS http://localhost:8081/
```

On an empty volume, Log Output shows the latest timestamp and UUID followed by `Ping / Pongs: 3`. If the volume already contains a counter, the three requests add three to it.

Replace the Ping-pong Pod and compare the count before and after the rollout. The first Log Output request afterwards should show the same count. One more Ping-pong request should increase it by one.

```bash
kubectl --context k3d-k3s-default rollout restart deployment/ping-pong
kubectl --context k3d-k3s-default rollout status deployment/ping-pong --timeout=90s
curl -fsS http://localhost:8081/

curl -fsS http://localhost:8081/pingpong && echo
curl -fsS http://localhost:8081/
```

## View container logs

```bash
kubectl --context k3d-k3s-default logs deployment/log-output -c writer --tail=20
kubectl --context k3d-k3s-default logs deployment/log-output -c reader --tail=20
```
