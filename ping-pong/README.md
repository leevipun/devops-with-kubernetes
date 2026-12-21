# Ping-pong

A Node.js app that responds to `GET /pingpong` with `pong` and a request counter. The counter starts at zero and is stored in memory, so a new pod resets it.

## Run locally

From the `ping-pong` directory, start the app and then open [http://localhost:3000/pingpong](http://localhost:3000/pingpong).

```bash
node index.js
```

## Test both routes through the shared Ingress

Follow the [Log Output setup guide](../log_output/README.md#open-both-apps-through-the-shared-ingress-on-k3d) to deploy both apps to `k3s-default`. The two apps share the Ingress defined in [`log_output/manifests/ingress.yml`](../log_output/manifests/ingress.yml).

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
