# Todo broadcaster

The broadcaster subscribes to `todos.*` on NATS and forwards `todos.created` and `todos.updated` as HTTP POST requests to a generic JSON webhook. Without `WEBHOOK_URL` it only logs the event, ID and completion state.

```json
{"event":"todos.updated","id":"967a3d4b-3e31-4caf-b47e-fec0939ecd6f","text":"NATS test","done":true}
```

## Run on local k3d

Run from the repository root with NATS running at the address in [configmap.yml](manifests/configmap.yml). The backend must publish to the same NATS server.

```bash
docker build -t broadcaster:4.6 ./broadcaster
k3d image import broadcaster:4.6 -c k3s-default
kubectl --context k3d-k3s-default -n project apply -f broadcaster/manifests/
kubectl --context k3d-k3s-default -n project logs -f deployment/broadcaster
```

## Enable forwarding

Set the shell variable `WEBHOOK_URL` to a trusted HTTPS endpoint that accepts generic JSON. This sends todo text outside the cluster, including tasks added by the Wikipedia job. Keep the URL out of Git.

```bash
printf '%s' "${WEBHOOK_URL:?Set WEBHOOK_URL first}" |
  kubectl --context k3d-k3s-default -n project create secret generic broadcaster-webhook \
    --from-file=WEBHOOK_URL=/dev/stdin --dry-run=client -o yaml |
  kubectl --context k3d-k3s-default -n project apply -f -
kubectl --context k3d-k3s-default -n project rollout restart deployment/broadcaster
kubectl --context k3d-k3s-default -n project rollout status deployment/broadcaster
```

Wait for `Listening on todos.* (webhook enabled)` in the logs. Create a test todo and mark it done. The receiver should see two events with the same ID. Core NATS only delivers live events. Failed webhook deliveries are logged and skipped.
