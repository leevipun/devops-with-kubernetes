# Ping-pong

- `GET /pingpong` returns the current count as `pong N`, then increments it. The first request to a fresh pod returns `pong 0`.
- `GET /pongs` returns the count as `Ping / Pongs: N` without incrementing it.

Ping-pong and Log Output run in the `exercises` namespace. This lets Log Output use the short Service name `ping-pong-svc` when it calls `http://ping-pong-svc:80/pongs`. The Kubernetes Service forwards traffic from port `80` to the Ping-pong container on port `3002`.

In the Kubernetes deployment, the count is held in memory and resets when the Ping-pong pod is replaced.

See the [k3d setup guide](../log_output/README.md#run-on-k3d) and the [counter test](../log_output/README.md#test-the-counter-through-the-shared-ingress).
