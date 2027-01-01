# DevOps with Kubernetes

University of Helsinki – DevOps with Kubernetes 2026

## Chapter 2 - Kubernetes basics

- [1.1](https://github.com/leevipun/devops-with-kubernetes/tree/1.1/log_output)
- [1.2](https://github.com/leevipun/devops-with-kubernetes/tree/1.2/todo-app)
- [1.3](https://github.com/leevipun/devops-with-kubernetes/tree/1.3/log_output)
- [1.4](https://github.com/leevipun/devops-with-kubernetes/tree/1.4/todo-app)
- [1.5](https://github.com/leevipun/devops-with-kubernetes/tree/1.5/todo-app)
- [1.6](https://github.com/leevipun/devops-with-kubernetes/tree/1.6/todo-app)
- [1.7](https://github.com/leevipun/devops-with-kubernetes/tree/1.7/log_output)
- [1.8](https://github.com/leevipun/devops-with-kubernetes/tree/1.8/todo-app)
- [1.9](https://github.com/leevipun/devops-with-kubernetes/tree/1.9/)
- [1.10](https://github.com/leevipun/devops-with-kubernetes/tree/1.10/log_output)
- [1.11](https://github.com/leevipun/devops-with-kubernetes/tree/1.11)
- [1.12](https://github.com/leevipun/devops-with-kubernetes/tree/1.12/todo-app)
- [1.13](https://github.com/leevipun/devops-with-kubernetes/tree/1.13/todo-app)

## Chapter 3 - More building blocks

- [2.1](https://github.com/leevipun/devops-with-kubernetes/tree/2.1/)
- [2.2](https://github.com/leevipun/devops-with-kubernetes/tree/2.2/)
- [2.3](https://github.com/leevipun/devops-with-kubernetes/tree/2.3/)
- [2.4](https://github.com/leevipun/devops-with-kubernetes/tree/2.4/)
- [2.5](https://github.com/leevipun/devops-with-kubernetes/tree/2.5/)
- [2.6](https://github.com/leevipun/devops-with-kubernetes/tree/2.6/)
- [2.7](https://github.com/leevipun/devops-with-kubernetes/tree/2.7/)
- [2.8](https://github.com/leevipun/devops-with-kubernetes/tree/2.8/)
- [2.9](https://github.com/leevipun/devops-with-kubernetes/tree/2.9/)
- [2.10](https://github.com/leevipun/devops-with-kubernetes/tree/2.10/)

## Chapter 4 - To the cloud

- [3.1](https://github.com/leevipun/devops-with-kubernetes/tree/3.1/)
- [3.2](https://github.com/leevipun/devops-with-kubernetes/tree/3.2/)
- [3.3](https://github.com/leevipun/devops-with-kubernetes/tree/3.3/)
- [3.4](https://github.com/leevipun/devops-with-kubernetes/tree/3.4/)
- [3.5](https://github.com/leevipun/devops-with-kubernetes/tree/3.5/)
- [3.6](https://github.com/leevipun/devops-with-kubernetes/tree/3.6/)
- [3.7](https://github.com/leevipun/devops-with-kubernetes/tree/3.7/)
- [3.8](https://github.com/leevipun/devops-with-kubernetes/tree/3.8/)
- [3.10](https://github.com/leevipun/devops-with-kubernetes/tree/3.10/)
- [3.11](https://github.com/leevipun/devops-with-kubernetes/tree/3.11/)
- [3.12](https://github.com/leevipun/devops-with-kubernetes/tree/3.12/)

## Chapter 5 - GitOps and friends

- [4.1](https://github.com/leevipun/devops-with-kubernetes/tree/4.1/)
- [4.2](https://github.com/leevipun/devops-with-kubernetes/tree/4.2/)
- [4.3](https://github.com/leevipun/devops-with-kubernetes/tree/4.3/)
- [4.4](https://github.com/leevipun/devops-with-kubernetes/tree/4.4/)
- [4.5](https://github.com/leevipun/devops-with-kubernetes/tree/4.5/)
- [4.6](https://github.com/leevipun/devops-with-kubernetes/tree/4.6/)
- [4.7](https://github.com/leevipun/devops-with-kubernetes/tree/4.7/)
- [4.8](https://github.com/leevipun/devops-with-kubernetes/tree/4.8/)
- [4.9](https://github.com/leevipun/devops-with-kubernetes/tree/4.9/)

## Exercise: 3.12. The project, step 20

![Todo backend logs in Google Cloud Logs Explorer](3.12-todo-backend-logs.png)

## Exercise: 4.3. Prometheus query

This cluster runs Prometheus in the `monitoring` namespace. The query returns three pods created by StatefulSets.

```promql
sum(kube_pod_info{namespace="monitoring", created_by_kind="StatefulSet"})
```

![Prometheus query showing three StatefulSet pods in the monitoring namespace](4.3-prometheus-statefulset-pods.png)

## Exercise: 4.6. The project, step 23

I used a broadcaster to forward todo creation and update events from NATS to Webhook.site as JSON.

![Webhook.site showing a todos.created event from the broadcaster](4.6-broadcaster-webhook.png)

## AI Usage:

Codex (models: Astra-6.3 and Sol-6.2) have been used to check out the errors and helped me to verify that my code is right and meets the criteria set by the exercise. Used to help write the readme.md files. Used to add some CSS to index.html and helped to formulate the CLI commands when I was stuck :D
