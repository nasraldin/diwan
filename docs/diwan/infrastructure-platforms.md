# Servers, Kubernetes and cloud adapters

[Infrastructure](infrastructure.md) · [Inventory](infrastructure-inventory.md) · [Operation policy](infrastructure-authority.md)

## Diwan Node

Enroll explicitly with a short-lived scoped identity and authenticated outbound channel. Separate Inventory, Metrics, Runner, Containers, Maintenance, Log adapter, Health checks and Recovery. A monitoring-only installation has no runner. Isolate privileged helpers behind typed, allowlisted operations with local enforcement. Stop and invalidate cached access on revocation. Personal MacBook and MINISFORUM grants are independent even for the same owner.

![Modular node](visuals/inf-node.svg)

Target Debian, Ubuntu, Fedora, RHEL, Rocky Linux, AlmaLinux, SUSE and Arch, Windows services, event logs and updates, and macOS builders. Negotiate CPU, RAM, swap, disk space, inodes, I/O, network, services, scoped process groups, redacted logs, packages, updates, boot history, scheduled jobs, certificate metadata, backup status, hardware, GPU, VRAM, temperature, battery and power. Unsupported sensors remain unknown. Exclude personal files, environment values and command arguments by default.

## Kubernetes

Qualify AKS, EKS, GKE, OpenShift, K3s, RKE2, MicroK8s, Talos and local clusters independently. Cover clusters, nodes, namespaces, Deployments, StatefulSets, DaemonSets, Pods, Jobs, CronJobs, Services, Ingress, Gateways, NetworkPolicies, PVs, PVCs, StorageClasses, HPA, VPA, node autoscaling, ConfigMap metadata, PDBs, replicas, scheduling, quotas, limits, policies, approved CRDs, operators, events, Helm, Argo CD and Flux. No Secret bodies. Reject metadata bindings that cannot enforce the requested privacy boundary.

Use [Kubernetes API list and watch semantics](https://kubernetes.io/docs/reference/using-api/api-concepts/). Share watches only within equivalent tenant, identity, permission generation, namespace, selector and resource scopes. Start with bounded paged lists. Keep resourceVersion opaque. Coalesce display changes by UID. Preserve mandatory transitions in the durable ledger. On backpressure mark a gap and resync. Reauthorize subscribers independently and release idle watches.

```mermaid
flowchart TD
  L[Scoped list] --> W[Watch from resourceVersion]
  W --> D[Commit delta with cursor]
  D --> W
  W --> G{Interruption}
  G -->|Valid cursor| W
  G -->|410 Gone or gap| S[Mark stale and relist]
  S --> L
  G -->|Revoked| X[Detach and purge]
```

![Field ownership](visuals/inf-writers.svg)

Resolve ownership per field. Route desired versions through Argo CD or Flux, replicas through HPA when managed, nodes through autoscaler or Karpenter, provisioned resources through Terraform or OpenTofu and renewal through cert-manager. Propose a source change for managed fields. Only explicitly Diwan-owned fields can receive direct writes. Stop on ambiguous ownership.

Diagnose CrashLoopBackOff with restart history and last exit, OOMKilled with limits and working set, Pending with placement events, ImagePullBackOff with artifact and identity status, NodeNotReady with heartbeat and pressure. Correlate disk pressure, failed jobs, certificate expiry, latency imbalance, stuck deployments and stalled autoscaling with traffic, scheduling and release evidence. Check actual use alongside requests, quotas, placement constraints, PDBs, failover headroom and cost before a capacity proposal.

## Adapter qualification matrix

| Family | Candidates | Evidence |
|---|---|---|
| Cloud | AWS, Azure, GCP, OCI, DigitalOcean, Hetzner, Vultr, Linode | Account, billing coverage, quotas and region |
| Private compute | OpenStack, VMware, Proxmox | Host, VM and pool bindings |
| Edge and storage | Cloudflare, S3, MinIO, NAS | Zone, retention, service and volume ownership |
| Containers | Docker, Podman, optional Marsa | Engine identity and permitted metadata |
| Configuration | Terraform, OpenTofu, Pulumi, Ansible | Workspace, plan digest and writer |
| Telemetry | Prometheus, Grafana, OpenTelemetry, Dynatrace, Datadog, New Relic, Loki, Elasticsearch, OpenSearch | Freshness, sampling and dropped observations |
| Response | PagerDuty, Opsgenie, ServiceNow, Jira Service Management, CMDB | Incident identity, acknowledgment and deduplication |

Publish capability by API version, endpoint, scope, rate limit, pagination, timeout, retry semantics, cost and test date. Progress from fixture to read-only pilot to separately qualified operations. Unsupported versions degrade explicitly. These are integration targets, with no claim of shipped connectors.
