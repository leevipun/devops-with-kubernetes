# Log Output

Exercise 1.10 runs two Node.js containers in one Pod. The writer generates a UUID at startup and appends a timestamp and that UUID to `/logs/time` every five seconds. The reader mounts the same `emptyDir` volume read-only and returns the file contents as plain text at `GET /`.

## Run on k3d

Run these commands from the repository root with Docker running. If you have not created the cluster yet, run `k3d cluster create k3s-default` first.

```bash
docker build -t log-output-writer:1.11 ./log_output/writer
docker build -t log-output-reader:1.11 ./log_output/reader
k3d image import log-output-writer:1.11 log-output-reader:1.11 -c k3s-default
kubectl --context k3d-k3s-default apply -f log_output/manifests/deployment.yml -f log_output/manifests/service.yaml
kubectl --context k3d-k3s-default rollout status deployment/log-output
kubectl --context k3d-k3s-default get pods -l app=log-output
kubectl --context k3d-k3s-default port-forward svc/log-output-svc 8080:2345
```

The Pod should show `2/2` ready. Keep the port-forward running and run the following in a second terminal. The first log line is written five seconds after the writer starts.

```bash
curl -fsS http://localhost:8080/
sleep 5
curl -fsS http://localhost:8080/
```

The second response should contain an additional line with a newer timestamp and the same UUID.

## Use the shared Ingress with Ping Pong

After deploying Log Output, run these commands from the repository root to also expose Ping Pong. If the Todo App still claims `/` in this cluster, remove its Ingress before applying this one.

```bash
docker build -t ping-pong:1.9 ./ping-pong
k3d image import ping-pong:1.9 -c k3s-default
kubectl --context k3d-k3s-default apply -f ping-pong/manifests/
kubectl --context k3d-k3s-default rollout status deployment/ping-pong
kubectl --context k3d-k3s-default apply -f log_output/manifests/ingress.yml
kubectl --context k3d-k3s-default -n kube-system port-forward svc/traefik 8081:80
```

The shared Ingress routes [`/`](http://localhost:8081/) to Log Output and [`/pingpong`](http://localhost:8081/pingpong) to Ping Pong.

## View container logs

```bash
kubectl --context k3d-k3s-default logs deployment/log-output -c writer --tail=20
kubectl --context k3d-k3s-default logs deployment/log-output -c reader --tail=20
```
