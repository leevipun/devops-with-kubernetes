# Monitoring on k3d

Alloy collects pod logs and forwards them to Loki. Prometheus stores cluster metrics. Grafana provides both data sources in Explore.

## Install with Helm

Run from the repository root with Helm installed and the local `k3d-k3s-default` cluster running. Check the current context before installing. The chart versions match the course setup tested on this cluster.

```bash
kubectl config current-context
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo add grafana https://grafana.github.io/helm-charts
helm repo update
```

```bash
helm upgrade --install prom prometheus-community/prometheus --version 31.3.4 \
  -n monitoring --create-namespace -f monitoring/prom-values.yaml
helm upgrade --install loki grafana/loki --version 7.8.0 \
  -n monitoring -f monitoring/loki-values.yaml
helm upgrade --install k8smon grafana/k8s-monitoring --version 4.6.4 \
  -n monitoring -f monitoring/k8smon-values.yaml
helm upgrade --install grafana grafana/grafana --version 10.5.15 \
  -n monitoring -f monitoring/grafana-values.yaml
```

Check the releases and wait for all containers to become ready. The Alloy operator creates the collector automatically.

```bash
helm list -n monitoring
kubectl get pods -n monitoring
kubectl wait -n monitoring --for=condition=Ready pod --all --timeout=300s
```

## Open Grafana

```bash
kubectl -n monitoring port-forward svc/grafana 3001:80
```

Keep the terminal open. Sign in at [localhost:3001](http://localhost:3001/) with the local exercise credentials `admin` / `admin`. Port 3000 stays available for the backend. Keep this setup local.

Open **Explore**, select **Loki** instead of the default Prometheus data source, and switch to **Code**. Run the following query to see rejected tasks.

```logql
{namespace="project"} |= "Todo rejected"
```

If there are no recent results, follow the [curl test for the 140-character limit](../todo-backend/README.md#verify-request-logging). Allow a few seconds for collection and run the query again.
