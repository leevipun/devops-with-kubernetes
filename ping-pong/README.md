# Ping-pong

Ping-pong responds to `GET /pingpong` with `pong` and the previous request count. On an empty volume, the first response is `pong 0`, and that request saves `1` to `/data/ping-pongs`.

Ping-pong loads that file when the process starts. Log Output reads the same file through the shared PersistentVolumeClaim, so it displays the total even after the Ping-pong Pod is replaced.

Follow the [k3d setup guide](../log_output/README.md#run-on-k3d) to deploy both apps. The [Ingress test](../log_output/README.md#test-the-counter-through-the-shared-ingress) shows how to verify the count before and after replacing the Pod.
