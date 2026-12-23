# Ping-pong

- `GET /pingpong` returns `pong N` and increments the PostgreSQL counter in one atomic update. A new database starts at zero.
- `GET /pongs` returns `Ping / Pongs: N` without changing the count. Log Output reads it at `http://ping-pong-svc:80/pongs`.

The [StatefulSet and headless Service](manifests/postgres.yaml) run one PostgreSQL 17 replica in `exercises`. The pod mounts the claim `data-ping-pong-db-0` using the cluster's default StorageClass. The [application](manifests/deployment.yml) connects to `ping-pong-db` and retries initialization until it can create the counter table and seed a missing row. Existing counts survive pod replacement. The old in-memory count is not imported.

## Run on k3d

For both applications, follow the [Log Output setup](../log_output/README.md#run-on-k3d). For Ping-pong alone, run the following from the repository root with the `k3s-default` cluster running.

```bash
kubectl --context k3d-k3s-default create namespace exercises --dry-run=client -o yaml |
  kubectl --context k3d-k3s-default apply -f -
docker build -t ping-pong:2.7 ./ping-pong
k3d image import ping-pong:2.7 -c k3s-default
```

Create this Secret once for a fresh database. Keep it when reusing the volume. Replacing the Secret alone does not change the password stored in PostgreSQL.

```bash
openssl rand -hex 24 | tr -d '\n' |
  kubectl --context k3d-k3s-default -n exercises create secret generic ping-pong-db --from-file=password=/dev/stdin
```

Kubernetes pulls the PostgreSQL image automatically. Ping-pong retries database setup every three seconds. The pods may show as ready before the HTTP server starts, so retry the first request if needed.

```bash
kubectl --context k3d-k3s-default apply -f ping-pong/manifests/
kubectl --context k3d-k3s-default -n exercises rollout status statefulset/ping-pong-db --timeout=180s
kubectl --context k3d-k3s-default -n exercises rollout status deployment/ping-pong --timeout=120s
kubectl --context k3d-k3s-default -n exercises get pods,pvc
kubectl --context k3d-k3s-default -n exercises port-forward svc/ping-pong-svc 8082:80
```

## Verify persistence

In another terminal, increment the counter and note the total.

```bash
curl -fsS http://localhost:8082/pingpong && echo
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
