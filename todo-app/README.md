# Todo App

A Node.js server that serves `index.html` at `/`. Run the commands below from the `todo-app` directory.

## Run locally

```bash
node index.js
```

Open [http://localhost:3000](http://localhost:3000). Set the `PORT` environment variable to use a different port.

## Run with Docker

```bash
docker build -t todo-app:html .
docker run --rm -p 3000:3000 todo-app:html
```

Open [http://localhost:3000](http://localhost:3000).

## Open through a NodePort Service on k3d

Create the cluster with a port mapping from localhost port `8082` to NodePort `30080` on the agent. If the `nodeport-test` cluster already exists with this mapping, skip this command.

```bash
k3d cluster create nodeport-test -p "127.0.0.1:8082:30080@agent:0" --agents 1 --kubeconfig-switch-context=false
```

Build and import the image, then apply the Deployment and Service.

```bash
docker build -t todo-app:html .
k3d image import todo-app:html -c nodeport-test
kubectl set image -f manifests/deployment.yml todo-app=todo-app:html --local -o yaml |
  kubectl --context k3d-nodeport-test apply -f -
kubectl --context k3d-nodeport-test apply -f manifests/service.yaml
kubectl --context k3d-nodeport-test rollout status deployment/todo-app
```

Open [http://localhost:8082](http://localhost:8082). The Service routes traffic from NodePort `30080` to the app on port `1414`. Its in-cluster port is `1234`.

## View logs

```bash
kubectl --context k3d-nodeport-test logs deployment/todo-app --tail=10
```
