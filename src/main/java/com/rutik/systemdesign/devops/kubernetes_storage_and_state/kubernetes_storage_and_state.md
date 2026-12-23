# Kubernetes Storage & State

> Phase 2 — Containers & Kubernetes · Difficulty: Intermediate

> **Version anchor (2026-11-25).** Kubernetes **1.37** is the current minor (1.37.0 "Garhwal" on 2026-08-26; latest patch 1.37.2, released 2026-10-13 per kubernetes.io/releases; 1.38 is planned for 2026-12-16). In 1.37, `SELinuxMount` is stable (`SELinuxChangePolicy` has been stable since 1.36), the PVC `Unused` condition (`PersistentVolumeClaimUnusedSinceTime`) is beta and on by default, and `StorageCapacityScoring` and `VolumeLimitScaling` are beta. Older features this page relies on: non-graceful node shutdown (`node.kubernetes.io/out-of-service` taint) GA in 1.28, `fsGroupChangePolicy` GA in 1.23, StatefulSet `persistentVolumeClaimRetentionPolicy` GA in 1.32, and `VolumeAttributesClass` (`storage.k8s.io/v1`) GA in 1.34 with its gate locked on in 1.36. Tools named on this page: **external-snapshotter v8.7.1** (2026-11-23, the VolumeSnapshot CRDs and controller), **Velero v1.19.0** (2026-11-23), **Rook v1.21.3** (2026-11-24), **Longhorn v1.13.0** (2026-09-29) and **CloudNativePG v1.30.2** (2026-11-17). **Added 2026-12-06:** raw block (`volumeMode: Block`) stable since 1.18, `subPathExpr` stable since 1.17, storage capacity tracking (`CSIStorageCapacity`) stable since 1.24, cloning rules from the CSI Volume Cloning page, and **AWS EBS CSI driver v1.69.0** (2026-12-01), which supports PVC clones.

Containers are ephemeral; their writable layer vanishes on restart. Running stateful workloads (databases, queues, caches) on Kubernetes requires durable storage that survives Pod rescheduling. The abstractions — Volumes, PersistentVolumes (PV), PersistentVolumeClaims (PVC), StorageClasses, and the CSI driver model — decouple "I need 100 GiB of fast SSD" from the specifics of EBS, GCE PD, or Ceph.

---

## 1. Concept Overview

Kubernetes storage separates *requesting* storage from *providing* it:

- **Volume** — storage attached to a Pod for its lifetime (or the container's). `emptyDir` is ephemeral (dies with the Pod); other types persist.
- **PersistentVolume (PV)** — a cluster resource representing a piece of real storage (an EBS volume, an NFS export). Has a lifecycle independent of any Pod.
- **PersistentVolumeClaim (PVC)** — a Pod's *request* for storage ("100 GiB, ReadWriteOnce"). Kubernetes binds it to a matching PV.
- **StorageClass** — defines a "type" of storage (provisioner, parameters, reclaim policy) and enables **dynamic provisioning**: a PVC referencing a StorageClass auto-creates a PV.
- **CSI (Container Storage Interface)** — the standard plugin API; cloud and storage vendors ship CSI drivers (EBS CSI, EFS CSI, etc.) that provision/attach/mount volumes.

**Access modes** govern sharing: `ReadWriteOnce` (RWO — one node), `ReadWriteMany` (RWX — many nodes, needs a shared FS like EFS/NFS), `ReadOnlyMany` (ROX).

Storage and loading of model weights, and the cold start they add to a new replica, are covered in [Model Storage, Loading and Cold Start](../../mlops/model_storage_loading_and_cold_start/model_storage_loading_and_cold_start.md).

---

## 2. Intuition

> **One-line analogy**: A PVC is a storage *order form* ("I need 100 GiB of fast SSD"); a StorageClass is the *catalog* defining what "fast SSD" means and who fulfills it; a PV is the *delivered unit*; CSI is the *supplier* that actually manufactures and ships it. You order against the catalog and the supply chain handles the rest.

**Mental model**: Pods are cattle, but their *data* may be a pet. A PVC outlives the Pod that uses it — when a StatefulSet Pod (`db-0`) is rescheduled to another node, its PVC (and the underlying EBS volume) detaches from the old node and reattaches to the new one, so the data follows. The binding PVC↔PV is sticky; the Pod↔node binding is not.

**Why it matters**: Get storage wrong and you lose data or wedge a workload. The classic failures: an `emptyDir` "database" that loses everything on restart; an RWO volume that can't move because a Pod with `ReadWriteOnce` is stuck on a dead node (volume still attached); a StatefulSet that won't schedule because its zone-locked EBS volume can't attach to a node in another AZ.

**Key insight**: Most cloud block storage (EBS, GCE PD) is **zone-scoped and single-attach (RWO)**. A Pod using it can only run on a node in the volume's availability zone, and only one node can mount it. This constraint shapes every stateful design decision — topology, failover, and why multi-attach needs a shared filesystem.

---

## 3. Core Principles

1. **Separate request from provision.** PVC (request) binds to PV (real storage), often auto-created via StorageClass.
2. **PVCs outlive Pods.** Data persists across rescheduling; the volume follows the Pod.
3. **Access mode dictates sharing.** RWO = one node; RWX needs a shared/networked filesystem.
4. **Topology constrains scheduling.** Zone-scoped volumes pin Pods to that zone.
5. **Reclaim policy decides deletion.** `Retain` keeps data after PVC deletion; `Delete` destroys the underlying volume.
6. **CSI standardizes the plugin layer.** Provision/attach/mount/snapshot via vendor drivers.

---

## 4. Types / Architectures / Strategies

### Volume types

| Type | Lifetime | Use |
|------|----------|-----|
| `emptyDir` | Pod lifetime (dies with Pod) | Scratch, cache, shared dir between containers |
| `emptyDir` (memory) | Pod lifetime, RAM-backed | Fast tmpfs scratch |
| PVC-backed (EBS/PD CSI) | Independent (persists) | Databases, durable state |
| `hostPath` | Node lifetime | Node agents (DaemonSets); risky for apps |
| ConfigMap/Secret volume | Pod lifetime | Config/cert injection (auto-updates) |
| EFS/NFS (RWX) | Independent | Shared read-write across many Pods |

The six types trade off two independent axes — how long the data survives, and how many Pods can share it at once:

```mermaid
quadrantChart
    title Choosing a volume type by persistence and sharing scope
    x-axis Low Persistence --> High Persistence
    y-axis Single Pod or Node --> Shared Across Many
    quadrant-1 Shared durable storage
    quadrant-2 Ephemeral shared scratch
    quadrant-3 Ephemeral local scratch
    quadrant-4 Single-writer durable storage
    "emptyDir (disk or RAM)": [0.08, 0.15]
    "hostPath": [0.42, 0.08]
    "PVC-backed (EBS/PD)": [0.85, 0.18]
    "ConfigMap/Secret": [0.30, 0.78]
    "EFS/NFS (RWX)": [0.85, 0.85]
```

`emptyDir` and `hostPath` sit low on persistence — the first dies with the Pod, the second with the node; PVC-backed volumes buy durability but stay single-writer (RWO); only EFS/NFS reaches the top-right quadrant of durable *and* shared.

### Access modes

| Mode | Meaning | Backed by |
|------|---------|-----------|
| ReadWriteOnce (RWO) | One node read-write | EBS, GCE PD (block) |
| ReadWriteOncePod | Exactly one Pod | CSI (stricter than RWO) |
| ReadWriteMany (RWX) | Many nodes read-write | EFS, NFS, CephFS (shared FS) |
| ReadOnlyMany (ROX) | Many nodes read-only | Shared FS, snapshots |

### Reclaim policies

| Policy | On PVC deletion |
|--------|-----------------|
| Delete (default for dynamic) | Underlying volume destroyed |
| Retain | Volume kept (manual cleanup); protects data |

---

## 5. Architecture Diagrams

**Dynamic provisioning flow**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    pod([Pod]) --> pvc["PVC data<br/>100Gi · RWO<br/>storageClassName: gp3"]
    pvc --> sc["StorageClass gp3<br/>provisioner: ebs.csi.aws.com<br/>reclaimPolicy: Delete"]
    sc -->|"triggers CSI<br/>provision"| csi["EBS CSI driver<br/>creates 100Gi gp3 volume<br/>in Pod's AZ"]
    csi --> pv["PV<br/>bound to PVC"]
    pv -->|"attach / mount"| node([Node where<br/>Pod is scheduled])

    class pod io
    class pvc req
    class sc,pv base
    class csi mathOp
    class node train
```

A Pod's PVC references a StorageClass, which triggers the CSI driver to provision the real volume in the Pod's AZ; the resulting PV then attaches and mounts to the node the Pod was scheduled on.

**StatefulSet storage follows the Pod**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start(["db-0 on node-A<br/>(us-east-1a)<br/>PVC bound to EBS vol-1"]) -->|"node-A dies"| resched["db-0 reschedules<br/>to node-B<br/>(must be us-east-1a)"]
    resched --> reattach["EBS vol-1 detaches<br/>from A, attaches to B"]
    reattach --> done(["Data intact"])

    class start,done train
    class resched mathOp
    class reattach base
```

Because EBS volumes are zone-locked, `db-0` can only reschedule to another node still inside `us-east-1a` — the PVC↔PV binding is what lets `vol-1` follow it there with no data loss.

**CSI driver deployment: controller plugin and node plugin**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    api(["API server<br/>PVC, VolumeAttachment,<br/>VolumeSnapshotContent"])

    subgraph ctrl["Controller plugin (Deployment, leader election)"]
        direction LR
        sc1("external-provisioner<br/>external-attacher<br/>external-resizer<br/>external-snapshotter") -->|"UNIX socket<br/>on emptyDir"| drvC("CSI driver<br/>Controller service")
    end

    subgraph node["Node plugin (DaemonSet, every node)"]
        direction LR
        reg("node-driver-registrar") --> drvN("CSI driver<br/>Node service")
    end

    cloud(["Storage backend<br/>EBS / PD / Ceph API"])
    kubelet(["kubelet"])

    api -->|"watch"| sc1
    drvC -->|"CreateVolume,<br/>ControllerPublish,<br/>CreateSnapshot"| cloud
    kubelet -->|"NodeStage / NodePublish<br/>via hostPath socket"| drvN
    reg -.->|"registers driver"| kubelet

    class api,kubelet io
    class sc1,reg req
    class drvC,drvN mathOp
    class cloud base
```

*The controller plugin talks to the Kubernetes API through sidecars and to the storage backend through the driver; the node plugin is driven by the kubelet, not by watching the API server. The kubelet calls the node plugin directly, which is why a dead node plugin strands Pods on one node while a dead controller plugin stalls provisioning cluster-wide.*

---

## 6. How It Works — Detailed Mechanics

### CSI driver anatomy: controller plugin, node plugin and sidecars

A CSI driver is deployed as two components. The **controller plugin** (a Deployment or StatefulSet, anywhere in the cluster) runs the driver's CSI Controller service next to the controller sidecars; it needs no host access because it works through the Kubernetes API and the storage backend's API (the EBS or GCE control plane). Several replicas can run for HA, with leader election so only one is active. The **node plugin** (a DaemonSet, one Pod per node) runs the CSI Node service and the registrar sidecar, and needs host access to create block devices and mounts. The sidecars are standard images from the Kubernetes Storage community that hold all the Kubernetes-specific watching code, so a driver author implements only the CSI gRPC services. Sidecars talk to the driver over a UNIX domain socket on a shared `emptyDir`; the kubelet talks to the node plugin over a socket on a `hostPath`.

| Sidecar | Runs in | Watches | Calls on the driver |
|---------|---------|---------|---------------------|
| `external-provisioner` | Controller | PVCs whose StorageClass `provisioner` matches the driver name | `CreateVolume`; on PVC delete with `Delete` reclaim, `DeleteVolume`. It then creates or removes the PV, and passes a snapshot or PVC `dataSource` into `CreateVolume` |
| `external-attacher` | Controller | `VolumeAttachment` objects | `ControllerPublishVolume` / `ControllerUnpublishVolume`; only for drivers that advertise `PUBLISH_UNPUBLISH_VOLUME` |
| `external-resizer` | Controller | PVC edits that raise the size (and VAC changes, see above) | `ControllerExpandVolume`; for drivers that advertise the `VolumeExpansion` capability |
| `external-snapshotter` (`csi-snapshotter`) | Controller | `VolumeSnapshotContent` objects | `CreateSnapshot`, `DeleteSnapshot`, `ListSnapshots`; with `--enable-volume-group-snapshots`, the group variants |
| `node-driver-registrar` | Node (each node) | none; it registers the driver with the kubelet through the kubelet plugin-registration mechanism, using `NodeGetInfo` | `NodeGetInfo` |
| `livenessprobe` | Controller and node Pods | the driver's health | exposes a Pod liveness endpoint so Kubernetes restarts a wedged driver |

The kubelet itself, not a sidecar, issues `NodeStageVolume` and `NodePublishVolume` to the node plugin. That is why the node plugin must mount its `/var/lib/kubelet/pods` hostPath with `mountPropagation: Bidirectional`: the mounts it creates have to be visible to the kubelet on the host. Drivers can skip the attach step by setting `attachRequired: false` on the `CSIDriver` object (attach is on by default), and the older `cluster-driver-registrar` sidecar is deprecated in favour of creating the `CSIDriver` object directly.

The first reflex when a Pod is stuck in `ContainerCreating` on one node is to check that this node's plugin Pod is running and that the driver appears in that node's `CSINode` object; when a PVC stays `Pending` everywhere, check the controller Pod and the `external-provisioner` logs.

### StorageClass + PVC (dynamic provisioning)

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata: {name: gp3}
provisioner: ebs.csi.aws.com
parameters: {type: gp3, iops: "3000", throughput: "125"}
reclaimPolicy: Retain                 # keep the EBS volume if the PVC is deleted (data safety)
volumeBindingMode: WaitForFirstConsumer  # delay provisioning until a Pod is scheduled (topology-aware)
allowVolumeExpansion: true            # enables online resize
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata: {name: data}
spec:
  accessModes: [ReadWriteOnce]
  storageClassName: gp3
  resources: {requests: {storage: 100Gi}}
```

`volumeBindingMode: WaitForFirstConsumer` is critical in multi-AZ clusters: it defers creating the EBS volume until the scheduler picks a node, so the volume is created in *that node's* AZ — avoiding "volume in 1a, but the only node with room is in 1b, so the Pod stays Pending."

### Expanding a volume online

```bash
# With allowVolumeExpansion: true, just edit the PVC request upward:
kubectl patch pvc data -p '{"spec":{"resources":{"requests":{"storage":"200Gi"}}}}'
# CSI resizes the EBS volume; the filesystem grows (often online). Shrinking is NOT supported.
```

### Volume snapshots (CSI)

```yaml
apiVersion: snapshot.storage.k8s.io/v1
kind: VolumeSnapshot
metadata: {name: db-snap-2026-06-05}
spec:
  volumeSnapshotClassName: ebs-snapclass
  source: {persistentVolumeClaimName: data-db-0}
# Restore: create a new PVC with dataSource referencing this snapshot.
```

```yaml
# Restore into a new PVC (same namespace as the VolumeSnapshot)
apiVersion: v1
kind: PersistentVolumeClaim
metadata: {name: data-db-restore}
spec:
  storageClassName: gp3
  dataSource: {name: db-snap-2026-06-05, kind: VolumeSnapshot, apiGroup: snapshot.storage.k8s.io}
  accessModes: [ReadWriteOnce]
  resources: {requests: {storage: 100Gi}}
```

Snapshots have more moving parts than the other storage objects, and the usual failure is a missing piece, not a bad YAML:

- `VolumeSnapshot` (namespaced, the request), `VolumeSnapshotContent` (cluster-scoped, the real snapshot, like a PV) and `VolumeSnapshotClass` (driver and parameters, like a StorageClass) are **CRDs, not part of the core API**, and they work only with CSI drivers that implement snapshots.
- Two controllers split the work. The **snapshot controller** runs in the control plane, watches `VolumeSnapshot` and `VolumeSnapshotContent`, and creates and binds the content objects (the binding is one to one). The **`csi-snapshotter` sidecar** runs with the driver and turns `VolumeSnapshotContent` into `CreateSnapshot` and `DeleteSnapshot` calls. Validation rules in the CRDs themselves (CEL) refuse a malformed object.
- **Installing the CRDs and the snapshot controller is the Kubernetes distribution's job, not the CSI driver's.** A cluster built from scratch has the driver but no snapshot CRDs, and `kubectl apply` of a `VolumeSnapshot` then fails. Managed offerings differ, so check before you rely on it.
- A snapshot is **dynamic** (a `VolumeSnapshot` naming a PVC is turned into a `VolumeSnapshotContent` by the controller) or **pre-provisioned** (an admin creates the `VolumeSnapshotContent` from an existing `snapshotHandle` on the storage system and a `VolumeSnapshot` binds to it).
- `deletionPolicy` on the class or content is `Delete` or `Retain`. Deleting the `VolumeSnapshot` under `Delete` also deletes the storage snapshot; under `Retain` both the storage snapshot and the content object stay. Use `Retain` for backup snapshots you cannot recreate.
- A PVC being snapshotted is protected: deleting it is postponed until the snapshot is `readyToUse` or aborted.
- A snapshot copies the volume at a point in time and knows nothing about the application on it. For a database, flush or quiesce at the application level first if you need an application-consistent copy.
- Volume **group** snapshots (several PVCs in one point in time) are a separate API, enabled with `--enable-volume-group-snapshots` on the sidecar.

### Cloning a PVC

A clone is a new PVC whose `dataSource` names an existing PVC. The CSI driver creates a new volume with the source's content, with no snapshot object in between.

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata: {name: data-db-staging, namespace: db}   # same namespace as the source
spec:
  storageClassName: gp3                            # may differ from the source's class
  dataSource: {kind: PersistentVolumeClaim, name: data-db-0}
  accessModes: [ReadWriteOnce]
  volumeMode: Filesystem                           # must match the source
  resources: {requests: {storage: 100Gi}}          # >= the source's capacity
```

The rules, from the CSI Volume Cloning page:

- **CSI only, dynamic provisioning only**, and only when the driver implements cloning. Many do not. The AWS EBS CSI driver does, through EBS volume copies in the same Availability Zone.
- **Same namespace.** A PVC in `prod` cannot be cloned into `staging`. To move data to another namespace, use a backup tool such as Velero, or a pre-provisioned `VolumeSnapshotContent` that points at the same storage snapshot.
- **Size** must be the same as or larger than the source's capacity. **`volumeMode`** must match: a `Block` clone needs a `Block` source.
- **StorageClass may differ** from the source, and the default class is allowed with `storageClassName` omitted. Whether the backend can copy across classes is up to the driver.
- **The source must be bound and not in use.** The docs say "bound and available (not in use)", so a clone of a database's live volume needs the database stopped or a driver that allows it.

| Need | Clone (`dataSource: PersistentVolumeClaim`) | Snapshot, then restore |
|------|--------------------------------------------|------------------------|
| Objects involved | Two PVCs | `VolumeSnapshotClass`, `VolumeSnapshot`, `VolumeSnapshotContent`, new PVC |
| Snapshot CRDs and controller required | No | Yes |
| Point in time kept for later | No; the copy is made once | Yes; restore many times from one snapshot |
| Cross-namespace | No | No for the PVC restore; the snapshot object is namespaced too |
| Typical use | One-off copy for a test or a migration | Backups, repeated restores, rollback points |

### Raw block volumes

`volumeMode: Block` gives the Pod a device node with no filesystem on it. `Filesystem` is the default; with it, Kubernetes creates a filesystem on an empty device before the first mount. Raw block has been stable since 1.18 for CSI, FC, iSCSI and local volumes.

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata: {name: ceph-osd-0}
spec:
  storageClassName: local-nvme
  volumeMode: Block
  accessModes: [ReadWriteOnce]
  resources: {requests: {storage: 1Ti}}
---
# in the Pod spec: volumeDevices, not volumeMounts
containers:
  - name: osd
    image: registry/osd@sha256:...
    volumeDevices:
      - {name: data, devicePath: /dev/xvda}   # a device node, not a directory
volumes:
  - {name: data, persistentVolumeClaim: {claimName: ceph-osd-0}}
```

Three things change with `Block`. The application must handle a raw device itself: databases with their own on-disk format, storage systems such as Ceph OSDs, and VM disks under KubeVirt use it to skip the filesystem layer. A PV and a PVC bind only when their `volumeMode` values match, and an unset value counts as `Filesystem`, so a `Block` claim stays `Pending` against `Filesystem` PVs. And `fsGroup` and SELinux relabeling do not apply, since there are no files to chown or label; the device node's permissions are what the container sees.

### `subPath`: what it changes and three gotchas

`volumeMounts[*].subPath` mounts one path inside a volume instead of the volume's root. The usual reason is to put one file into a directory without hiding the rest of it:

```yaml
# Mounting the ConfigMap at /etc/nginx would hide every other file in /etc/nginx.
# subPath mounts only the one key, as one file.
volumeMounts:
  - {name: cfg, mountPath: /etc/nginx/nginx.conf, subPath: nginx.conf}
```

1. **A ConfigMap or Secret mounted with `subPath` never updates.** The ConfigMap docs: "A container using a ConfigMap as a subPath volume mount will not receive ConfigMap updates." A normal ConfigMap volume does update, after up to the kubelet sync period (`syncFrequency`, default 1 m) plus the cache propagation delay. Environment variables never update without a restart. See Pitfall 5 for the fix.
2. **`subPathExpr` takes Downward API variables**, so each Pod of a DaemonSet or Deployment writes to its own directory of a shared volume: `subPathExpr: $(POD_NAME)`. It uses round brackets, it is mutually exclusive with `subPath`, and it has been stable since 1.17.
3. **`subPath` is a known escape route.** CVE-2017-1002101 let a container use a symlink inside a volume to make the kubelet mount a host path through `subPath`. CVE-2021-25741 got past that fix with a race: a tight loop swapped a symlink and a directory with `renameat(2)` and `RENAME_EXCHANGE`, so the kubelet validated a directory and then mounted the symlink's host target (fixed in 1.19.15, 1.20.11, 1.21.5 and 1.22.2). Patched kubelets resolve the path safely, but a cluster that lets untrusted users run Pods with writable volumes and `subPath` depends on that code. Keep nodes patched and do not grant `hostPath`.

### emptyDir vs persistent (the data-loss trap)

```yaml
# emptyDir: scratch only. Survives container restart, DIES on Pod deletion/reschedule.
volumes: [{name: cache, emptyDir: {}}]

# PVC-backed: survives reschedule. Use for ANY data you can't lose.
volumes: [{name: data, persistentVolumeClaim: {claimName: data}}]
```

### Why a Pod can get stuck on a dead node (RWO)

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    diesNode["node-A dies<br/>(not gracefully)"] --> stillAttached["EBS volume still shown<br/>attached to A<br/>(cloud API)"]
    stillAttached --> stuckPod["Pod can't start on node-B<br/>(Multi-Attach error /<br/>attach timeout)"]
    stuckPod --> resolution["Old Pod must go first:<br/>force-delete + 6 min, or<br/>out-of-service taint"]

    class diesNode,stuckPod lossN
    class stillAttached frozen
    class resolution mathOp
```

The `VolumeAttachment` object that records "this volume is attached to node-A" is what blocks the new attach. Two timers run on their own, and then the chain stops until somebody removes the old Pod:

| Time after the node dies | Component | What happens |
|---|---|---|
| about 50 s | node lifecycle controller (`--node-monitor-grace-period`, default 50s) | Node goes `Unknown`; taint `node.kubernetes.io/unreachable:NoExecute` added |
| about 5 min 50 s | taint manager | the default `tolerationSeconds: 300` that the `DefaultTolerationSeconds` admission plugin adds to every Pod expires; the Pod gets a `deletionTimestamp` but stays `Terminating`, because no kubelet can confirm the unmount |
| no timer | an operator, or Pod garbage collection after the Node object is deleted | the old Pod object is removed; until then its containers still count as running, and the attach-detach controller does not begin to detach |
| 6 min after a force-delete | attach-detach controller | `maxWaitForUnmountDuration` (6 minutes, hard-coded) runs out while the node is still unhealthy, so the controller force-detaches and calls the CSI `ControllerUnpublishVolume` |

If somebody runs `kubectl delete pod NAME --grace-period=0 --force` at the moment the Pod starts to hang, the disk moves about 12 minutes after the failure. If nobody does, it does not move.

<!-- clip dead-node-holds-the-disk-for-twelve-minutes -->

The two workload kinds look different while they wait. A Deployment has its replacement Pod early, because the ReplicaSet does not count `Terminating` Pods, but that Pod sits in `ContainerCreating` with a `Multi-Attach` error. A StatefulSet has no replacement at all: `pg-0` still exists as a `Terminating` object, so the controller cannot create a second `pg-0`. Both wait until the node returns, the old Pod is force-deleted, or the Node object is deleted (on EKS the cloud controller deletes it when the EC2 instance is terminated, not when it is only stopped or hung).

### Non-graceful node shutdown: the `out-of-service` taint

The operator lever for both kinds is the `node.kubernetes.io/out-of-service` taint (GA in 1.28). Once it is on a Node, Pods without a matching toleration are force-deleted and their volumes detach at once, with no 6-minute wait:

```bash
# 1. Prove the node is really off, not rebooting. Tainting a live node lets two writers mount one volume.
aws ec2 describe-instances --instance-ids i-0abc --query 'Reservations[].Instances[].State.Name'   # "stopped"
# 2. Mark it out of service: Pods are force-deleted, VolumeAttachments removed immediately.
kubectl taint nodes ip-10-0-1-23 node.kubernetes.io/out-of-service=nodeshutdown:NoExecute
# 3. After pg-0 runs elsewhere and the node is repaired, remove the taint yourself; nothing removes it for you.
kubectl taint nodes ip-10-0-1-23 node.kubernetes.io/out-of-service=nodeshutdown:NoExecute-
```

<!-- clip taint-on-a-live-node-makes-two-writers -->

The 6-minute force-detach breaks the CSI rule that `ControllerUnpublishVolume` runs only after `NodeUnpublishVolume` succeeds, so a node that is merely partitioned and still writing can corrupt the volume. A cluster that cannot accept that risk sets `disable-force-detach-on-timeout` on kube-controller-manager; volumes on an unhealthy node then never detach on a timer, and the taint becomes the only recovery path.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a

    dead(["node-A stops<br/>without drain"]) --> kind{"Workload<br/>kind?"}
    kind -->|"Deployment"| waits["new Pod waits with a<br/>Multi-Attach error"]
    kind -->|"StatefulSet"| stuck["pg-0 Terminating<br/>forever"]
    stuck --> check{"Node really<br/>powered off?"}
    waits --> check
    check -->|"Yes"| taint["out-of-service taint:<br/>force delete +<br/>detach now"]
    check -->|"No / unsure"| wait["Fence the node first;<br/>never taint a live one"]

    class dead io
    class kind,check mathOp
    class stuck,waits lossN
    class wait mathOp
    class taint train
```

### Changing IOPS and throughput on a live PVC: `VolumeAttributesClass`

The StorageClass `parameters` above (`iops: "3000"`, `throughput: "125"`) are read once, at provisioning. Editing the StorageClass changes nothing for existing volumes. A `VolumeAttributesClass` (VAC, `storage.k8s.io/v1`, GA in 1.34) holds the mutable performance attributes instead, and a PVC moves between classes by changing `spec.volumeAttributesClassName`. The external-resizer sidecar sees the change and calls the CSI `ControllerModifyVolume` RPC, which for the EBS CSI driver (v1.19.0 and later) is an EBS Elastic Volumes `ModifyVolume` call that runs while the volume stays attached.

```yaml
apiVersion: storage.k8s.io/v1
kind: VolumeAttributesClass
metadata: {name: gp3-fast}
driverName: ebs.csi.aws.com
parameters: {iops: "12000", throughput: "500"}    # parameters are immutable; make a new class to change them
---
# Raise the database volume from 3000 IOPS / 125 MiB/s to 12000 / 500 without a restart:
# kubectl patch pvc data-pg-0 -p '{"spec":{"volumeAttributesClassName":"gp3-fast"}}'
# Progress shows in .status.currentVolumeAttributesClassName and .status.modifyVolumeStatus
```

Three limits apply. The CSI driver must implement `ModifyVolume`; a driver without it leaves the PVC in a pending modify state. EBS allows four modifications per volume in a rolling 24-hour period and each must reach `completed` before the next, so a VAC is not an autoscaling knob for minute-scale load. A class holds at most 512 parameters and 256 KiB in total.

### StatefulSet PVC lifecycle and `fsGroup` ownership

Two StatefulSet settings decide what happens to volumes outside the failure path.

- **`persistentVolumeClaimRetentionPolicy`** (GA in 1.32) has two fields, `whenDeleted` and `whenScaled`, each `Retain` (default) or `Delete`. With `Delete` the controller puts owner references on the PVCs (the StatefulSet for `whenDeleted`, the condemned Pod for `whenScaled`) and the garbage collector deletes them after the Pod is gone, so the volume unmounts first. A Pod replaced after a node failure keeps its PVC under either policy; the policy applies only to delete and scale-down.
- **`fsGroupChangePolicy`** (GA in 1.23) in the Pod `securityContext`. With `fsGroup` set, the default `Always` makes the kubelet walk the whole volume and `chown`/`chmod` every file on each mount. `OnRootMismatch` checks only the volume root and skips the walk when it already matches. The setting has no effect on `secret`, `configMap` and `emptyDir`, or when the CSI driver applies `fsGroup` itself through the `VOLUME_MOUNT_GROUP` capability.
- **`CSIDriver.spec.fsGroupPolicy`** (GA in 1.23) decides whether `fsGroup` is applied to a CSI volume at all. `ReadWriteOnceWithFSType` is the default: the volume is examined and changed only when the PV defines an `fsType` and its access modes include `ReadWriteOnce`. `File` applies `fsGroup` regardless of `fsType` or access mode, and `None` mounts the volume untouched. So a RWX share (NFS-style) under a default-policy driver silently ignores `fsGroup`, and the Pod runs as a non-root user that cannot write; the fix belongs to the driver (`File`), to the share's own ownership, or to `runAsUser` matching it.

```yaml
spec:
  persistentVolumeClaimRetentionPolicy:
    whenDeleted: Retain     # deleting the StatefulSet keeps data-pg-*
    whenScaled: Delete      # scaling 3 -> 2 deletes data-pg-2 once pg-2 terminates
  template:
    spec:
      securityContext:
        fsGroup: 999
        fsGroupChangePolicy: OnRootMismatch   # no recursive chown of 50M files on every restart
```

### Finding idle PVCs: the `Unused` condition

A PVC outlives the Deployment or StatefulSet that created it, and with `reclaimPolicy: Retain` nothing ever cleans it up, so deleted apps leave billed volumes behind. Since 1.37 (beta, `PersistentVolumeClaimUnusedSinceTime`, on by default) the PVC protection controller sets condition `Unused=True` (reason `NoPodsUsingPVC`) when the last non-terminal Pod referencing the claim goes away, and flips it to `False` (`PodUsingPVC`) when a Pod uses it again. The condition's `lastTransitionTime` is the idle-since time. Kubernetes deletes nothing; the query is yours:

```bash
# PVCs idle for more than 30 days, across all namespaces
kubectl get pvc -A -o json | jq -r '
  .items[]
  | (.status.conditions // [] | map(select(.type=="Unused" and .status=="True"))[0]) as $c
  | select($c != null and (now - ($c.lastTransitionTime | fromdateiso8601)) > 30*86400)
  | "\(.metadata.namespace)/\(.metadata.name) unused since \($c.lastTransitionTime)"'
```

The timestamp is when the controller observed no Pods, not when the volume unmounted, so the idle time can read slightly short but never long. A CronJob that runs only on its schedule shows `Unused=True` between runs, so set the threshold above the longest schedule interval.

### SELinux volume labels: mount option instead of recursive relabel

On an SELinux node the container runtime used to relabel every file on a volume to the Pod's SELinux context before start. That walk grows with the file count and ran on every Pod start, so a volume with millions of files delayed every start. In 1.37 `SELinuxMount` is stable (and `SELinuxChangePolicy` has been since 1.36): when the CSI driver opts in with `spec.seLinuxMount: true` on its `CSIDriver` object, the kubelet mounts the volume with `-o context=<label>` and skips the walk. A driver may set it only when every volume is independent from the kernel's point of view, such as one block device per volume or one NFS export per volume; a driver that can serve two volumes as subdirectories of one NFS export must leave it `false`. A mount carries one context, so two Pods with different SELinux labels that share a volume on one node, which worked under relabeling, can now fail to start. Set `spec.securityContext.seLinuxChangePolicy: Recursive` on those Pods to keep the old behavior. Clusters without SELinux see no change.

### Capacity and attach limits in scheduling

| Feature (1.37 beta) | Gate | What changes |
|---|---|---|
| Storage capacity scoring | `StorageCapacityScoring` | the VolumeBinding plugin scores nodes from the driver's `CSIStorageCapacity` objects; the default shape prefers the node with the most free capacity, leaving room to expand. Needs `storageCapacity: true` on the `CSIDriver` for dynamic provisioning |
| CSI attach-limit aware autoscaling | `VolumeLimitScaling` | Cluster Autoscaler simulates scale-up against templated `CSINode` objects, so it counts attach limits (for example the per-instance EBS volume limit) on nodes it has not created yet; a `CSIDriver` can set `PreventPodSchedulingIfMissing` to keep Pods off a node until its driver has registered |

**How `CSIStorageCapacity` works.** For node-local or zone-local storage (LVM on local NVMe, a SAN per rack), the scheduler can place a Pod on a node whose storage is already full. Capacity tracking (stable since 1.24) fixes that:

- The CSI driver's controller deployment (its `external-provisioner` sidecar, started with capacity tracking turned on) calls the CSI `GetCapacity` RPC for each StorageClass and topology segment, and publishes one `CSIStorageCapacity` object per pair in the driver's namespace.
- Each object carries `storageClassName`, `nodeTopology` (a label selector for the nodes that reach that storage) and the two values the driver reported: `capacity` (available bytes) and `maximumVolumeSize` (the largest single volume it can create now, since CSI 1.4).
- The scheduler uses them only when the Pod's volume does not exist yet, its StorageClass uses `WaitForFirstConsumer`, and the `CSIDriver` object sets `storageCapacity: true`. With `Immediate` binding the driver picks the location alone. CSI ephemeral volumes never use it.
- The filter compares the requested size with `maximumVolumeSize`, falls back to `capacity` when that is unset, and treats a node as full when both are unset. `StorageCapacityScoring` (beta in 1.37) then ranks the nodes that pass.

```yaml
apiVersion: storage.k8s.io/v1
kind: CSIDriver
metadata: {name: lvm.csi.example.com}
spec:
  storageCapacity: true          # without this, the scheduler ignores the capacity objects
---
apiVersion: storage.k8s.io/v1
kind: CSIStorageCapacity         # published by the driver, never written by hand
metadata: {name: csisc-node-b, namespace: lvm-csi}
storageClassName: local-lvm
nodeTopology: {matchLabels: {topology.lvm.csi.example.com/node: node-b}}
capacity: 130Gi
maximumVolumeSize: 120Gi
```

**Worked arithmetic: capacity filter and its two races.** Values are assumed for the example. Node-local LVM, `maximumVolumeSize` per node: A = 300 Gi, B = 120 Gi, C = 80 Gi.

```
Pod 1 asks for one 100 Gi PVC
  filter:  A 300 >= 100 pass   B 120 >= 100 pass   C 80 < 100 fail
  score (StorageCapacityScoring, default shape prefers most free): A

Race 1, stale data: Pods 2 and 3 each ask for 100 Gi; the published value for B is still 120 Gi
  both pass the filter on B -> the first CreateVolume succeeds, B has 20 Gi left
  the second CreateVolume fails -> the scheduler resets the node choice and tries again
  cost: one failed provisioning call and a retry, not a stuck Pod

Race 2, two volumes in one Pod: Pod 4 asks for 100 Gi + 50 Gi and lands on B
  volume 1 (100 Gi) is created on B -> B has 20 Gi left
  volume 2 (50 Gi) cannot fit on B, and volume 1 now pins the Pod to B
  result: Pending until someone adds capacity on B or deletes volume 1
```

The docs name the second case as the one that "can fail permanently" and needs manual intervention. For node-local storage, prefer one PVC per Pod, or size each node's pool for the largest Pod's total claim.

<!-- clip first-disk-pins-the-pod-where-the-second-will-not-fit -->

---

## 7. Real-World Examples

- **Databases as StatefulSets** (Postgres, MySQL) use `volumeClaimTemplates` so each replica gets its own EBS-backed PVC that follows it across reschedules — though many teams prefer managed RDS to avoid this operational surface.
- **Kafka/Elasticsearch** rely on per-broker persistent volumes with `Retain` reclaim policy so a PVC mistake doesn't destroy data.
- **EFS for shared content** (RWX): CMS uploads, ML datasets, or shared model files mounted read-write by many Pods across nodes/AZs.
- **Velero** backs up PVCs (via CSI snapshots) plus Kubernetes objects for disaster recovery (see [disaster_recovery_and_resilience](../disaster_recovery_and_resilience/disaster_recovery_and_resilience.md)).

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| State location | Self-run StatefulSet | Managed service (RDS) | Ops burden vs control/cost |
| Access mode | RWO block (EBS, fast) | RWX shared (EFS, flexible) | Single-writer perf vs multi-node sharing |
| Reclaim policy | Retain (data-safe) | Delete (auto-cleanup) | Data protection vs tidiness |
| Binding mode | WaitForFirstConsumer (topology-aware) | Immediate | Multi-AZ correctness vs speed |
| Scratch | emptyDir (fast, ephemeral) | PVC (durable) | Loss-tolerant vs durable |
| Snapshots | CSI snapshots (fast, cloud-native) | App-level dumps (portable) | Speed vs portability/consistency |
| Snapshot `deletionPolicy` | `Delete` (storage snapshot goes with the object) | `Retain` (survives deleting the VolumeSnapshot) | Tidy cleanup vs protecting backups from an accidental delete |
| `fsGroup` on large volumes | `fsGroupChangePolicy: Always` (default, full walk) | `OnRootMismatch` (root check only) | Always-correct ownership vs restart time on volumes with millions of files |

---

## 9. When to Use / When NOT to Use

**Use Kubernetes-native storage when:** you must run stateful workloads in-cluster (no managed equivalent, data locality, cost), need shared RWX storage, or want CSI snapshots integrated with your backup tooling.

**Prefer managed services when:** a cloud database/queue fits (RDS, ElastiCache, MSK) — the operational burden of self-running stateful systems on Kubernetes (failover, backups, upgrades, zonal volume constraints) is high. Never use `emptyDir` or `hostPath` for data you can't lose.

---

## 10. Common Pitfalls

**Pitfall 1 — Using `emptyDir` (or no volume) for a database.**

```yaml
# BROKEN: "stateful" workload with ephemeral storage -> all data lost on reschedule/restart.
spec:
  containers:
    - name: postgres
      image: postgres:18
      volumeMounts: [{name: pgdata, mountPath: /var/lib/postgresql}]
  volumes: [{name: pgdata, emptyDir: {}}]      # gone the moment the Pod is rescheduled
```

```yaml
# FIX: StatefulSet with a volumeClaimTemplate -> durable, Pod-following PVC.
spec:
  volumeClaimTemplates:
    - metadata: {name: pgdata}
      spec: {accessModes: [ReadWriteOnce], storageClassName: gp3, resources: {requests: {storage: 100Gi}}}
```

**Pitfall 2 — `Immediate` binding in a multi-AZ cluster.** The PV is provisioned in AZ 1a before scheduling, so the scheduler may use only nodes in 1a. If these are full, or another rule of the Pod asks for 1b, no node fits and the Pod is stuck Pending with a volume node affinity conflict. FIX: `volumeBindingMode: WaitForFirstConsumer` so provisioning waits for the node choice and lands the volume in the right AZ.

<!-- clip disk-is-born-in-the-wrong-zone -->

**Pitfall 3 — `reclaimPolicy: Delete` on production data.** Someone deletes a PVC (or a `helm uninstall` does), and the underlying EBS volume — with the only copy of the data — is destroyed. FIX: use `Retain` for stateful production volumes, protect PVCs with finalizers/labels, and keep CSI snapshots/backups.

The three pitfalls above are really one triage flow — durability, then topology, then reclaim safety:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start(["New stateful<br/>workload"]) --> d1{"Can data be lost<br/>on restart?"}
    d1 -->|"Yes"| scratch["emptyDir<br/>(scratch only)"]
    d1 -->|"No"| d2{"Multi-AZ<br/>cluster?"}
    d2 -->|"Yes"| wffc["WaitForFirstConsumer<br/>binding"]
    d2 -->|"No"| immediate["Immediate binding<br/>is safe here"]
    wffc --> d3{"Production<br/>data?"}
    immediate --> d3
    d3 -->|"Yes"| retain["reclaimPolicy: Retain<br/>+ CSI snapshots"]
    d3 -->|"No"| del["reclaimPolicy: Delete<br/>is acceptable"]

    class start io
    class d1,d2,d3 mathOp
    class scratch,immediate,del base
    class wffc,retain train
```

The two green outcomes — `WaitForFirstConsumer` and `Retain` — are exactly the fixes from Pitfalls 2 and 3; skip either gate and you land back in one of the failures above.

**Pitfall 4: scaling a StatefulSet down with `whenScaled: Delete` and expecting the data back.** Scaling from 3 to 2 under `whenScaled: Delete` garbage-collects `data-pg-2`, and with a `Delete` reclaim policy the EBS volume goes with it, so scaling back to 3 starts `pg-2` on an empty volume. FIX: keep `whenScaled: Retain` (the default) for stores whose replicas own unique data, and use `Delete` only where a new replica rebuilds from its peers.

<!-- clip scale-down-then-up-comes-back-empty -->

**Pitfall 5: an nginx config change that never reaches the Pods.** A team mounts `nginx.conf` from a ConfigMap with `subPath`, so the rest of `/etc/nginx` stays visible. They update the ConfigMap and wait for the reload sidecar to pick up the change. Nothing happens: `kubectl exec` shows the old file hours later, and half the fleet runs the old config after a partial rollout restarted some Pods but not others.

<!-- clip subpath-file-never-changes -->

```yaml
# BROKEN: a subPath mount is a one-time copy of the key, never refreshed
volumeMounts:
  - {name: cfg, mountPath: /etc/nginx/nginx.conf, subPath: nginx.conf}
```

```yaml
# FIX 1: mount the ConfigMap as a directory nginx includes, so the kubelet refreshes it
# (after up to the kubelet sync period plus cache delay); nginx.conf has
#   include /etc/nginx/conf.d/*.conf;
volumeMounts:
  - {name: cfg, mountPath: /etc/nginx/conf.d}
# FIX 2: keep subPath, but make the config immutable and roll the Pods on change:
# put a hash of the ConfigMap in a Pod-template annotation (Helm, Kustomize
# configMapGenerator) so every config change is a normal rolling update.
```

FIX 2 is often the better default: a rolling update gives every Pod the same config, with readiness gates and a rollback path, while an in-place refresh changes running Pods at slightly different times.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| EBS / GCE PD / Azure Disk CSI | Block storage (RWO) |
| EFS / Filestore / Azure Files CSI | Shared filesystems (RWX) |
| CSI snapshot controller | Volume snapshots/restore (control-plane controller plus the snapshot CRDs, installed by the distribution) |
| CSI sidecars (`external-provisioner`, `external-attacher`, `external-resizer`, `external-snapshotter`, `node-driver-registrar`, `livenessprobe`) | Standard containers shipped with a CSI driver; they watch the API and call the driver's gRPC services |
| `kubectl` | Which drivers are installed and which are registered on each node |
| Velero | PVC + object backup/restore, DR |
| OpenEBS / Rook-Ceph / Longhorn | Software-defined storage in-cluster |
| `kubectl get pv,pvc,sc` | Inspect storage bindings |
| local-path-provisioner | Simple local PVs (dev) |
| `VolumeAttributesClass` + external-resizer | Change IOPS, throughput or volume type on a bound PVC through CSI `ControllerModifyVolume` |
| `node.kubernetes.io/out-of-service` taint | Force-delete Pods and detach volumes from a node confirmed powered off |

---

## 12. Interview Questions with Answers

**Q: A StatefulSet Pod sits in `Terminating` forever after its node lost power. How do you recover it safely?**
**Short:** Confirm the node is powered off, then add the `node.kubernetes.io/out-of-service` taint so Kubernetes force-deletes its Pods and detaches their volumes at once.
The StatefulSet controller cannot create a new `pg-0` while the old `pg-0` object still exists, and the old one stays `Terminating` because no kubelet answers to confirm the unmount. Deleting the Node object or bringing the node back also works, but the designed lever is the out-of-service taint (GA in 1.28): `kubectl taint nodes NODE node.kubernetes.io/out-of-service=nodeshutdown:NoExecute`. Pods without a matching toleration are force-deleted and their volume detach runs immediately, so `pg-0` reattaches its PVC on another node in seconds. The safety condition is the whole point: taint only a node proven off (stopped instance, IPMI power state), never one that is rebooting or partitioned, because a node still running can keep writing to a volume now attached elsewhere. Remove the taint by hand after the node is repaired.

**Q: Does deleting a StatefulSet or scaling it down delete its PVCs?**
**Short:** No by default: `persistentVolumeClaimRetentionPolicy` defaults to `Retain` for both `whenDeleted` and `whenScaled`; set either to `Delete` to have the PVCs garbage-collected.
`persistentVolumeClaimRetentionPolicy` (GA in 1.32) has two independent fields. `whenDeleted` covers deleting the StatefulSet, `whenScaled` covers reducing `replicas`, and both default to `Retain`, which is why deleted databases leave billed volumes behind. With `Delete`, the controller sets an owner reference on each PVC (the StatefulSet, or the condemned Pod for scale-down) and the garbage collector removes the PVC after the Pod terminates, so the volume unmounts cleanly first. Whether the backing EBS volume is also destroyed then depends on the PV's `reclaimPolicy`. Neither field fires when a Pod is replaced after a node failure; the replacement reuses the existing PVC.

**Q: How do you raise the IOPS of a gp3 PVC that is already bound, without recreating it?**
**Short:** Point the PVC's `spec.volumeAttributesClassName` at a VolumeAttributesClass with the higher `iops`; the resizer calls CSI `ControllerModifyVolume` while the volume stays attached.
Editing the StorageClass does nothing, because its `parameters` apply only at provisioning. A `VolumeAttributesClass` (GA in 1.34) carries mutable attributes such as `iops`, `throughput` and, for EBS, `type`. Create a class like `gp3-fast` with `iops: "12000"` and patch the PVC to reference it; the external-resizer calls `ControllerModifyVolume`, the EBS CSI driver issues an Elastic Volumes modification, and `.status.modifyVolumeStatus` reports progress. Class parameters are immutable, so a different tier means a new class. The cloud's own limits still bind: EBS allows four modifications per volume in a rolling 24 hours, each finishing before the next starts, and the driver must implement `ModifyVolume`.

**Q: Why does a Pod with a large volume take minutes to start once `fsGroup` is set?**
**Short:** The default `fsGroupChangePolicy: Always` recursively chowns every file on each mount; `OnRootMismatch` skips that walk when the volume root already has the right owner.
With `securityContext.fsGroup` set, the kubelet makes the volume group-owned by that GID before the container starts. Under the default `Always` it walks the entire tree on every mount, so a volume with tens of millions of files adds minutes to each restart and can hit the kubelet's volume mount timeout. `fsGroupChangePolicy: OnRootMismatch` (GA in 1.23) checks only the root directory's ownership and permissions and skips the walk when they match, which they do after the first start. If the CSI driver supports `VOLUME_MOUNT_GROUP`, the driver mounts with the group itself and the policy has no effect. The SELinux relabel walk is a separate cost with its own fix, the `SELinuxMount` mount option.

**Q: You update a ConfigMap, but the file mounted from it in a running Pod never changes. Why?**
**Short:** The file was mounted with `subPath`, and a `subPath` mount never receives ConfigMap updates; only a whole-volume ConfigMap mount is refreshed by the kubelet.
The ConfigMap docs state it directly: a container that uses a ConfigMap as a `subPath` volume mount will not receive updates. A ConfigMap mounted as a whole volume is refreshed, after up to the kubelet sync period (default 1 minute) plus the cache propagation delay, and ConfigMaps used as environment variables never change without a restart. Teams use `subPath` to drop one file into a directory without hiding the rest, then expect live reload. Mount the ConfigMap as its own directory that the app includes, or treat config as immutable and roll the Pods on change with a content hash in the Pod template.

**Q: Explain PV, PVC, and StorageClass.**
**Short:** A PV is real storage with its own lifecycle, a PVC is a Pod's request for storage, and a StorageClass defines a provisioner that dynamically creates a matching PV.
A PersistentVolume (PV) is a cluster resource representing real storage with its own lifecycle. A PersistentVolumeClaim (PVC) is a Pod's request for storage (size, access mode). A StorageClass defines a *type* of storage (provisioner + parameters + reclaim policy) and enables dynamic provisioning — a PVC referencing it auto-creates a matching PV via the CSI driver. The separation lets Pods request abstract storage without knowing the backend.

**Q: Why does a PVC outlive the Pod, and why does that matter?**
**Short:** The PVC-to-PV binding is independent of any Pod, so a rescheduled StatefulSet Pod's volume detaches and reattaches to the new node, letting data survive reschedules.
The PVC↔PV binding is independent of any Pod, so when a (StatefulSet) Pod is rescheduled, its PVC and the underlying volume detach from the old node and reattach to the new one — the data follows the Pod. This is the whole point of persistent storage: Pods are disposable, but their state survives reschedules, node failures, and restarts.

**Q: What's the difference between access modes, and what backs each?**
**Short:** RWO allows one node read-write, ReadWriteOncePod restricts to a single Pod, RWX allows many nodes read-write via shared filesystems, and ROX is many nodes read-only.
ReadWriteOnce (RWO) allows one node read-write (cloud block storage like EBS/PD); ReadWriteOncePod restricts to a single Pod; ReadWriteMany (RWX) allows many nodes read-write (shared filesystems like EFS/NFS/CephFS); ReadOnlyMany (ROX) is many nodes read-only. Block storage is single-attach (RWO); only networked/shared filesystems support RWX.

**Q: Why is `volumeBindingMode: WaitForFirstConsumer` important in multi-AZ clusters?**
**Short:** It delays provisioning a zonal cloud volume until the scheduler picks a node, guaranteeing the volume lands in the same AZ as the Pod.
Cloud block volumes are zone-scoped. With `Immediate` binding, the volume is provisioned (in some AZ) before the Pod is scheduled, and its node affinity then limits the Pod to nodes in that AZ. If none of them has room, or another rule of the Pod asks for a different AZ, the Pod hangs Pending with a volume node affinity conflict. `WaitForFirstConsumer` delays provisioning until the scheduler picks a node, then creates the volume in that node's AZ, guaranteeing they match.

**Q: What does the reclaim policy control, and which should production use?**
**Short:** It controls what happens to storage when a PVC is deleted — `Delete` destroys the volume while `Retain` keeps it, and production should use `Retain`.
It controls what happens to the underlying storage when the PVC is deleted: `Delete` destroys the volume (data gone); `Retain` keeps it for manual recovery. Production stateful workloads should use `Retain` so an accidental PVC deletion (or `helm uninstall`) doesn't irrecoverably destroy data — combined with snapshots/backups.

**Q: Why can a Pod using an RWO volume fail to move quickly after a node dies?**
**Short:** The old Pod stays Terminating and keeps the volume attached to the dead node; the 6-minute force-detach timer starts only after that Pod is force-deleted, so nothing moves on its own.
The replacement Pod on another node gets a `Multi-Attach` error because the `VolumeAttachment` still binds the RWO volume to the dead node. Two timers run on their own: about 50 s for the node lifecycle controller to mark the node `Unknown` (`--node-monitor-grace-period`), then 300 s of the default `unreachable` toleration before the old Pod is marked for deletion. The old Pod then stays `Terminating`, its containers still count as running, and the attach-detach controller does not begin to detach. After a force-delete of that Pod the controller waits its 6-minute `maxWaitForUnmountDuration` and force-detaches from the still-unhealthy node, so about 12 minutes is the best case by that path. The out-of-service taint on a node proven off skips the 6 minutes. A StatefulSet Pod does not even have a replacement before that, because its name is held by the `Terminating` Pod. This is why HA stateful systems replicate data rather than rely on volume re-attach.

**Q: What is CSI and why does it matter?**
**Short:** CSI is a standard plugin API decoupling Kubernetes from storage backends, letting vendors ship drivers implementing provisioning, attach, snapshot, and expansion uniformly.
The Container Storage Interface is a standard plugin API decoupling Kubernetes from storage backends. Vendors ship CSI drivers (EBS, EFS, Ceph) implementing provision/attach/mount/snapshot/expand operations. It means new storage systems integrate without changing Kubernetes core, and features like snapshots and volume expansion are available uniformly across backends that support them.

**Q: How do you safely run a database on Kubernetes — or should you?**
**Short:** Use a StatefulSet with per-Pod volumeClaimTemplates, Retain reclaim, and CSI snapshots if self-hosting — but most teams should prefer a managed database service instead.
If you must: use a StatefulSet with `volumeClaimTemplates` (per-Pod PVCs), `Retain` reclaim policy, `WaitForFirstConsumer` binding, anti-affinity across AZs, PodDisruptionBudgets, and CSI snapshots/Velero backups — ideally via a mature operator (e.g., CloudNativePG). But for most teams a managed service (RDS/Cloud SQL) is preferable, because failover, backups, patching, and zonal-volume constraints are substantial operational burden.

**Q: emptyDir vs persistent volume — when each?**
**Short:** `emptyDir` is scratch space destroyed when the Pod is deleted or rescheduled, fine for caches, while anything you can't lose needs a PVC-backed volume.
`emptyDir` is scratch space tied to the Pod's lifetime — fine for caches, temp files, or sharing data between containers in a Pod, but it's destroyed when the Pod is deleted or rescheduled. Use a PVC-backed volume for anything you can't lose. A frequent incident is someone using `emptyDir` for a database and losing all data on the first reschedule.

**Q: How do volume snapshots and expansion work?**
**Short:** A `VolumeSnapshot` triggers the driver to snapshot the volume, restored via a PVC's `dataSource`, while expansion grows an existing PVC's size upward but never shrinks it.
With a CSI driver supporting them: a `VolumeSnapshot` object triggers the driver to snapshot the underlying volume; you restore by creating a PVC with `dataSource` referencing the snapshot. Expansion requires `allowVolumeExpansion: true` on the StorageClass — you edit the PVC's requested size upward and the driver grows the volume and filesystem (online for many drivers). Shrinking is not supported.

**Q: How does cloning a PVC differ from restoring a snapshot, and what are the cloning rules?**
**Short:** A clone copies a bound, unused PVC into a new PVC in the same namespace with no snapshot objects; a snapshot keeps a point in time you can restore many times.
A clone is a PVC whose `dataSource` is another PVC: the CSI driver copies it once, with no `VolumeSnapshot` CRDs or snapshot controller involved. The rules: CSI drivers that implement cloning only, dynamic provisioning only, same namespace, requested size at least the source's capacity, and matching `volumeMode`; the StorageClass may differ. The source must be bound and not in use, which matters for a live database volume. A snapshot is a durable point in time that you can restore again and again, which is what backups and rollback need. Use a clone for a one-off copy, such as a staging dataset, and snapshots for anything you must restore later.

**Q: What's the risk of `hostPath` volumes?**
**Short:** `hostPath` mounts a node's filesystem into the Pod, tying it to that specific node with no portability and letting a compromised Pod touch the host filesystem.
`hostPath` mounts a node's filesystem path into the Pod. It ties the Pod to that specific node's data (no portability), bypasses storage abstraction, and is a security risk (a compromised Pod can read/write the host filesystem). It's appropriate for node-level agents (DaemonSets needing `/var/log` or `/proc`) but not for application data.

**Q: How does storage factor into Kubernetes disaster recovery?**
**Short:** DR backs up both the cluster's object definitions and PVC data — Velero captures both via CSI snapshots and manifest export for restore into a new cluster.
You back up two things: the Kubernetes objects (manifests/etcd) and the PVC data. Velero captures both — taking CSI snapshots of PVCs and exporting object definitions — enabling restore into a new cluster. Reclaim policy `Retain`, cross-region snapshot copies, and tested restores are the pillars; relying on volume re-attach alone is not DR (see [disaster_recovery_and_resilience](../disaster_recovery_and_resilience/disaster_recovery_and_resilience.md)).

**Q: What's the difference between ReadWriteOnce and ReadWriteOncePod, and why is it a common gotcha?**
**Short:** RWO only restricts a volume to a single node, letting multiple Pods on that node mount it, while ReadWriteOncePod is the stricter mode limiting it to exactly one Pod.
ReadWriteOnce (RWO) restricts a volume to a single *node* but does not stop multiple Pods scheduled onto that same node from all mounting it simultaneously. This surprises engineers who assume RWO means "one Pod," when in fact ReadWriteOncePod is the stricter CSI access mode that genuinely limits the volume to exactly one Pod cluster-wide, closing the gap for a single-writer database that would otherwise silently corrupt data. Use ReadWriteOncePod whenever true single-writer semantics matter, not RWO, since RWO's node-level guarantee is weaker than its name implies.

**Q: When would you run in-cluster software-defined storage (Rook-Ceph, OpenEBS, Longhorn) instead of cloud CSI block storage?**
**Short:** Choose it when you need capabilities cloud block storage lacks, like RWX volumes or bare-metal support, accepting the added operational burden of running it.
Choose in-cluster software-defined storage when you need capabilities cloud block storage doesn't offer natively, such as RWX shared volumes or a backend for bare-metal clusters. The tradeoff is real operational cost: Ceph and Longhorn are themselves distributed stateful systems you now run and upgrade, layering storage-cluster operations on top of Kubernetes operations. On a cloud provider with mature CSI drivers, prefer the managed cloud primitive; reach for in-cluster storage mainly for on-prem clusters or sharing needs the cloud CSI driver can't satisfy.

**Q: What does a StatefulSet's `volumeClaimTemplates` give you that a shared PVC on a Deployment doesn't?**
**Short:** It provisions one dedicated PVC per replica bound to its stable ordinal identity, so each Pod always reattaches to its own volume rather than sharing one.
`volumeClaimTemplates` provisions one dedicated PVC per replica, named and bound to that replica's stable ordinal identity, so each Pod always reattaches to *its own* volume across reschedules. A Deployment's Pods are interchangeable and typically share nothing or use RWX for shared state, which is wrong for a database where each replica must own distinct, non-interchangeable data such as its own WAL. This per-identity PVC binding is what makes StatefulSets the correct primitive for self-hosted databases, not Deployments.

**Q: How do you find PVCs left behind by deleted workloads?**
**Short:** On Kubernetes 1.37+, list PVCs whose `Unused` condition is True and read that condition's `lastTransitionTime` as the time the last Pod stopped using the claim.
Deleting a Deployment, a StatefulSet, or a Helm release does not delete its PVCs, and under `reclaimPolicy: Retain` the volume stays billed indefinitely. The PVC protection controller (1.37 beta, `PersistentVolumeClaimUnusedSinceTime`, on by default) sets `Unused=True` with reason `NoPodsUsingPVC` once no non-terminal Pod references the claim, and resets it to `False` when one does. Its `lastTransitionTime` is the idle-since timestamp, so a `kubectl get pvc -A -o json | jq` filter on age gives the cleanup list. Kubernetes never deletes anything on this signal, and the time is when the controller noticed, so it may undercount idle time slightly. Exclude claims owned by infrequent CronJobs by setting the age threshold above their interval, and snapshot before deleting.

**Q: Why isn't spreading StatefulSet replicas across AZs enough for stateful high availability by itself?**
**Short:** Topology spread only guarantees where Pods land, not that data is replicated between them, so real stateful HA needs database-level replication too.
Each replica's PVC is still a single zonal RWO volume, and topologySpreadConstraints only guarantees where the *Pods* land, not that the *data* is replicated between them. Losing the AZ holding the primary's volume still loses that replica's data if nothing has copied it elsewhere, so real HA requires the application or database layer to replicate data across the spread replicas — Postgres streaming replication, or an operator like CloudNativePG — so a failover promotes a replica that already has the data. Combine topology spread for placement with DB-level replication for actual failover; one without the other leaves a gap.

**Q: What runs in a CSI driver deployment, and which sidecar is responsible for provisioning, attaching, resizing and snapshotting?**
**Short:** A controller plugin (Deployment) with external-provisioner, -attacher, -resizer and -snapshotter, plus a per-node DaemonSet with the driver and node-driver-registrar; the kubelet calls the node service directly.
A driver ships as two parts. The controller plugin runs the CSI Controller service next to the controller sidecars, which hold the Kubernetes-specific logic: `external-provisioner` watches PVCs and calls `CreateVolume`/`DeleteVolume`, then manages the PV; `external-attacher` watches `VolumeAttachment` objects and calls `ControllerPublishVolume`/`ControllerUnpublishVolume`; `external-resizer` calls `ControllerExpandVolume` when a PVC's size is raised; `external-snapshotter` watches `VolumeSnapshotContent` and calls `CreateSnapshot`/`DeleteSnapshot`. The node plugin is a DaemonSet running the CSI Node service plus `node-driver-registrar`, which registers the driver with the kubelet; the kubelet itself then calls `NodeStageVolume` and `NodePublishVolume` over a hostPath socket, so the plugin needs privileged host access and `Bidirectional` mount propagation. `livenessprobe` runs in both so a wedged driver is restarted. Sidecars are optional per capability: a driver without attach support skips `external-attacher`.

**Q: A Pod is stuck in `ContainerCreating` on one node while the same PVC mounts fine elsewhere. Where do you look in the CSI stack?**
**Short:** At that node's plugin: the driver DaemonSet Pod, its node-driver-registrar registration with the kubelet, and the driver's entry in that node's CSINode object; the controller is not the problem.
Mount is the node-side half of the work, performed by the kubelet calling the driver's Node service. If the volume attaches (a `VolumeAttachment` is `attached`) but the mount hangs only on one node, check that the node-plugin Pod is running there, that its `node-driver-registrar` registered the driver (the driver should appear in that node's `CSINode` object), that the plugin's hostPath mounts and `Bidirectional` mount propagation are intact, and the plugin's logs for the `NodeStageVolume` or `NodePublishVolume` error. A restarted kubelet or a crashed plugin Pod on that node is the usual cause, and `livenessprobe` should have restarted a wedged driver. If every node fails, or the PVC is `Pending`, look at the controller Pod and the `external-provisioner` or `external-attacher` logs instead. Splitting the symptom by "one node versus all nodes" tells you which plugin to open.

**Q: How does `CSIStorageCapacity` keep Pods off nodes whose local storage is full, and when can a Pod still get stuck?**
**Short:** The driver publishes per-topology capacity that the scheduler filters on for `WaitForFirstConsumer` volumes; a Pod with several new volumes can still stick if one is created and the next does not fit.
The CSI driver's provisioner calls `GetCapacity` per StorageClass and topology segment and publishes `CSIStorageCapacity` objects with `capacity` and `maximumVolumeSize`. If the `CSIDriver` sets `storageCapacity: true` and the class uses `WaitForFirstConsumer`, the scheduler drops nodes whose `maximumVolumeSize` (or, failing that, `capacity`) is below the request. The data can be stale: two Pods can both pick a node with 120 Gi free for 100 Gi each, and the second `CreateVolume` fails, which only resets the node choice and retries. The permanent failure is a Pod with two new volumes where the first is created and leaves too little for the second, pinning the Pod to a node that cannot fit it. Prefer one PVC per Pod on node-local storage, and alert on Pods Pending with volume binding errors.

**Q: You create a `VolumeSnapshot` and nothing happens: no `VolumeSnapshotContent` and `readyToUse` never turns true. What can be missing?**
**Short:** The snapshot CRDs, the control-plane snapshot controller, a `VolumeSnapshotClass` for the driver, or the driver's `csi-snapshotter` sidecar; the distribution installs the first two, not the driver.
`VolumeSnapshot`, `VolumeSnapshotContent` and `VolumeSnapshotClass` are CRDs outside the core API, and the CRDs and the snapshot controller are installed by the Kubernetes distribution, not by the CSI driver, so a hand-built cluster can have a perfectly good driver and no snapshot support. Dynamic snapshots then need a `VolumeSnapshotClass` whose `driver` matches the PVC's CSI driver (or a default class), a driver that implements snapshots, and its `csi-snapshotter` sidecar to turn the `VolumeSnapshotContent` into a `CreateSnapshot` call. The snapshot controller creates and binds the content object, the sidecar calls the storage backend, and either missing half leaves the snapshot pending. Check `kubectl get crd | grep snapshot`, the controller Pod, then the class and sidecar logs.

**Q: What happens to the underlying storage snapshot when you delete a `VolumeSnapshot`, and what protects the source PVC?**
**Short:** The `deletionPolicy` decides: `Delete` removes the storage snapshot with the `VolumeSnapshotContent`, `Retain` keeps both; a PVC in use as a snapshot source cannot be deleted until the snapshot is ready.
Deleting a `VolumeSnapshot` triggers the `deletionPolicy` set on the `VolumeSnapshotClass` and copied to the `VolumeSnapshotContent`. With `Delete` the storage-side snapshot is removed along with the content object, so an accidental `kubectl delete volumesnapshot` or a deleted namespace destroys the backup. With `Retain` both stay, and an admin can later bind a new `VolumeSnapshot` to the retained content as a pre-provisioned snapshot using its `snapshotHandle`. Separately, a PVC being snapshotted is protected: if it is deleted while the snapshot is in progress, removal waits until the snapshot is `readyToUse` or aborted. Use `Retain` for snapshots you cannot recreate, and remember that a snapshot of the volume does not know about the application on it, so quiesce or flush the database first when you need an application-consistent copy.

**Q: When would you use `volumeMode: Block`, and what changes in the Pod spec?**
**Short:** Use it when the app manages a raw device itself, such as a Ceph OSD, a VM disk or a database with its own format; the Pod uses `volumeDevices` with a `devicePath`.
`Block` hands the container a device node with no filesystem, while the default `Filesystem` mode formats an empty device and mounts it as a directory. The container lists it under `volumeDevices` with a `devicePath` instead of `volumeMounts` with a `mountPath`. A PV and PVC bind only when their modes match, with unset meaning `Filesystem`, so a `Block` claim stays Pending against filesystem PVs, and a clone must use the same mode as its source. `fsGroup` and SELinux relabeling do not apply, since there are no files. Pick it only when the software is written for raw devices; everything else wants `Filesystem`.

**Q: `fsGroup: 2000` is set, but the files on a mounted volume keep their old owner and the non-root container cannot write. What is going on?**
**Short:** The driver's `CSIDriver.fsGroupPolicy` may exclude the volume: the default `ReadWriteOnceWithFSType` changes ownership only for RWO volumes with an `fsType`, and `None` never does.
`fsGroup` is applied by the kubelet only if the CSI driver permits it. `fsGroupPolicy` on the `CSIDriver` object defaults to `ReadWriteOnceWithFSType`, which examines and changes the volume only when the PV defines an `fsType` and its access modes include `ReadWriteOnce`; an RWX filesystem such as a shared NFS-style export is skipped silently. `File` applies `fsGroup` regardless of `fsType` or access mode, and `None` mounts the volume untouched, for drivers that cannot change ownership. If a driver supports the `VOLUME_MOUNT_GROUP` capability it applies the group itself during the mount, and `fsGroupChangePolicy` then has no effect. On volumes where `fsGroup` is applied, `fsGroupChangePolicy: OnRootMismatch` avoids the slow recursive walk on every start. Read the `CSIDriver` object with `kubectl get csidriver NAME -o yaml`, then fix ownership at the share or match `runAsUser` to it.

---

## 13. Best Practices

- Never use `emptyDir`/`hostPath` for durable data; use PVC-backed volumes.
- Set `volumeBindingMode: WaitForFirstConsumer` for zonal block storage in multi-AZ clusters.
- Use `reclaimPolicy: Retain` for production stateful volumes; protect PVCs from accidental deletion.
- Enable `allowVolumeExpansion`; plan for growth (you can grow, not shrink).
- Change performance tiers on live volumes with a `VolumeAttributesClass`, not by editing the StorageClass; budget for EBS's four modifications per volume per 24 hours.
- Write a runbook for powered-off nodes: verify power state, apply `node.kubernetes.io/out-of-service`, remove it after repair.
- Set `persistentVolumeClaimRetentionPolicy` explicitly on every StatefulSet, and `fsGroupChangePolicy: OnRootMismatch` on Pods that use `fsGroup` with large volumes.
- Take **CSI snapshots + Velero backups**; test restores regularly.
- Confirm the snapshot CRDs, snapshot controller and a `VolumeSnapshotClass` exist before relying on snapshots, and use `deletionPolicy: Retain` for backup snapshots.
- Alert on the CSI controller and node plugin Pods like any other critical system component; a dead node plugin strands Pods on that node and a dead controller stalls every provision, resize and snapshot.
- Review PVCs whose `Unused` condition has been `True` for longer than your longest job interval (1.37+); delete or snapshot-and-delete them, since a `Retain` volume with no Pod is pure cost.
- Spread stateful replicas across AZs with anti-affinity; add PodDisruptionBudgets.
- Do not mount a ConfigMap or Secret with `subPath` if the app expects live updates; mount a directory, or roll Pods on a config hash.
- Turn on `storageCapacity: true` for node-local CSI drivers that publish capacity, keep `WaitForFirstConsumer`, and prefer one new PVC per Pod.
- Use PVC clones for one-off copies inside a namespace and snapshots for anything you must restore later.
- Strongly prefer **managed databases** unless you have a clear reason to self-host.
- Use a mature **operator** if you do run stateful systems in-cluster.

---

## 14. Case Study

### Scenario: StatefulSet database Pods stuck "Pending" after a node failure

A self-hosted Postgres StatefulSet (`pg-0..2`) runs across a 3-AZ cluster with one storage node in each AZ. The EC2 instance in `us-east-1a` fails and is terminated, so its Node object is deleted and the old `pg-0` with it. The controller creates `pg-0` again, but that Pod goes Pending and never recovers; the app loses its primary.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    setup["Cluster: nodes in 1a/1b/1c<br/>pg-0 PVC bound to EBS vol<br/>in us-east-1a (zonal, RWO)"] --> nodeDies["Node in 1a dies,<br/>Node object deleted"]
    nodeDies --> reschedAttempt["Controller creates<br/>pg-0 again"]
    reschedAttempt --> cantAttach["EBS vol (1a) allows<br/>only nodes in 1a,<br/>none is left"]
    cantAttach --> stuckPending["pg-0 stuck Pending<br/>(volume node affinity<br/>conflict)"]

    class setup base
    class nodeDies,cantAttach,stuckPending lossN
    class reschedAttempt mathOp
```

The nodes in 1b and 1c have room, but the EBS volume exists only in 1a, so the scheduler may not use them. A new node in 1a would free `pg-0`; a failure of the whole AZ would not. The fix below spreads the replicas and copies the data, so the database does not depend on one volume.

```yaml
# BROKEN: no AZ spread, Immediate binding, and reliance on volume re-attach for HA.
spec:
  replicas: 3
  volumeClaimTemplates:
    - metadata: {name: data}
      spec:
        accessModes: [ReadWriteOnce]
        storageClassName: gp3-immediate     # Immediate binding, zonal volumes scattered
        resources: {requests: {storage: 100Gi}}
  # no topologySpreadConstraints; HA assumed via volume re-attach (wrong for zonal RWO)
```

```yaml
# FIX: topology-aware binding + spread replicas across AZs + replicate at the DB layer.
# StorageClass:
volumeBindingMode: WaitForFirstConsumer       # volume created in the scheduled node's AZ
---
# StatefulSet:
spec:
  template:
    spec:
      topologySpreadConstraints:               # one replica per AZ
        - maxSkew: 1
          topologyKey: topology.kubernetes.io/zone
          whenUnsatisfiable: DoNotSchedule
          labelSelector: {matchLabels: {app: pg}}
  # + use streaming replication (or an operator like CloudNativePG) so failover promotes
  #   a replica in another AZ -- the data is REPLICATED, not dependent on re-attaching a
  #   single zonal volume.
```

The core lesson: **a single zonal RWO volume is not high availability.** Real HA for stateful systems comes from replicating data across AZs (DB-level replication or an operator that manages failover), not from hoping a zonal volume re-attaches. After the change, an AZ failure promotes a healthy replica in another zone within seconds, and new volumes always provision in the correct AZ.

**Discussion questions:**
1. Why does spreading replicas across AZs require DB-level replication rather than shared storage?
2. When a new node in `us-east-1a` attaches the old EBS volume after a replica was promoted, how do you avoid split-brain?
3. How would a managed RDS Multi-AZ deployment change this calculus entirely? (It handles synchronous standby + failover for you.)

---

**Cross-references:** [kubernetes_workloads_and_objects](../kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md) (StatefulSets, volumeClaimTemplates), [kubernetes_scheduling_and_autoscaling](../kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md) (topology spread, affinity), [disaster_recovery_and_resilience](../disaster_recovery_and_resilience/disaster_recovery_and_resilience.md) (Velero, snapshots, RPO/RTO), [`../../database/replication_and_high_availability`](../../database/replication_and_high_availability/replication_and_high_availability.md) (DB-level HA).
