# 3D Vision and Neural Rendering - Deep Dive

> Paper numbers (PointNet, PointPillars, BEVFormer, NeRF, Instant-NGP, 3D Gaussian Splatting, VGGT, Depth Pro), model licenses and the glTF Gaussian splat extension status were checked against the papers, official repositories and Khronos announcements on 2026-12-06.

Parent module: [Computer Vision](computer_vision.md). The parent works in the 2D image plane. This file adds depth: how a camera maps the 3D world to pixels, how to estimate depth, how networks consume point clouds and bird's-eye-view grids, and how NeRF and 3D Gaussian Splatting rebuild a scene you can view from new angles. 2D detection is in [object_detection.md](object_detection.md). DINOv2 and DINOv3 as frozen backbones for depth heads are in [open_vocabulary_and_vision_foundation.md](open_vocabulary_and_vision_foundation.md). The full multi-sensor driving stack is the [autonomous driving perception case study](../case_studies/design_autonomous_driving_perception.md).

---

## 1. Concept Overview

3D vision recovers geometry from sensors. The sensors are cameras (one or several), LiDAR (laser range, returns a point cloud), depth cameras (structured light or time of flight) and radar. The tasks are:

| Task | Input | Output |
|------|-------|--------|
| Depth estimation | One image or a stereo pair | A depth value per pixel |
| Point cloud classification and segmentation | A point set | A label per cloud or per point |
| 3D object detection | LiDAR points, camera images, or both | 3D boxes with position, size and heading |
| Bird's-eye-view (BEV) perception | Multi-camera images, often plus LiDAR | A top-down grid of objects, lanes or occupancy |
| Structure from motion (SfM) and multi-view stereo | Many photos of a scene | Camera poses and a sparse or dense point cloud |
| Novel view synthesis | Posed photos of a scene | Images from camera positions never photographed |
| Feed-forward 3D reconstruction | A few photos, no poses | Poses, depth maps and point maps in one network pass |

Two threads run through the field. **Perception** (depth, point clouds, BEV) feeds robots and vehicles that must act in metric 3D space within milliseconds. **Reconstruction and rendering** (SfM, NeRF, 3D Gaussian Splatting) builds a scene model from photos, for viewing, mapping and simulation. Both depend on the same base: the camera model, the choice of 3D representation, and coordinate conventions that cause silent bugs when two tools disagree.

---

## 2. Intuition

**One-line analogy:** a photo is a shadow of the 3D world on a flat wall. 3D vision is the work of rebuilding the object from its shadows, and one shadow is never enough to be sure of its size.

**Mental model:** every pixel is a ray leaving the camera. A 2D model only knows the direction of each ray. Depth says how far along the ray the surface is. Stereo finds depth by seeing the same point from two cameras and measuring how far it shifts. A monocular network guesses depth from learned cues (object sizes, perspective, texture gradients), which gives good relative depth but no reliable scale on its own. Neural rendering runs the process the other way: it learns what is along every ray so that rendering those rays reproduces the photos.

**Why it matters:** robots, vehicles and AR glasses act in metric space. A box 2 metres away and a box 20 metres away can look the same in one image. Map products, real estate tours, film effects and simulators need scenes you can walk around in, built from ordinary photos.

**Key insight:** the representation decides what is cheap. Point clouds are exact where the sensor hit and empty everywhere else. Voxels are regular but waste memory on empty space. NeRF stores the scene inside an MLP, which is compact (about 5 MB) but slow to render. 3D Gaussian Splatting stores millions of explicit blobs, which renders in real time but takes hundreds of megabytes. Most design choices in this field trade one of these for another.

---

## 3. Core Principles

**The pinhole camera model.** A 3D point `X_w` in world coordinates maps to a pixel by `x = K [R | t] X_w`. The extrinsics `[R | t]` move the point into the camera frame. The intrinsics `K = [[f_x, 0, c_x], [0, f_y, c_y], [0, 0, 1]]` project it onto the image, where `f_x, f_y` are focal lengths in pixels and `(c_x, c_y)` is the principal point. Unprojection inverts this: pixel `(u, v)` with depth `Z` becomes `X = (u - c_x) Z / f_x`, `Y = (v - c_y) Z / f_y`. Real lenses add distortion, which you remove before using this model.

**Stereo depth is inverse disparity.** For two rectified cameras with baseline `B`, a point that shifts by `d` pixels between images has depth `Z = f B / d`. Depth error grows with the square of distance: `dZ = Z^2 / (f B) x dd`. With `f = 720` px and `B = 0.12` m, a one-pixel disparity error is about 4.6 cm at 2 m and about 86 cm at 8.6 m.

**Monocular depth has a scale ambiguity.** One image of a toy car and one of a real car can be identical. Monocular networks trained on mixed datasets therefore usually predict **relative** depth (often affine-invariant inverse depth), correct up to an unknown scale and shift. **Metric** depth models (Depth Pro, Depth Anything V2 metric heads) learn to predict scale from cues and camera information, and their scale can still drift on unusual scenes.

**Point sets have no order.** A LiDAR scan is an unordered set of `(x, y, z, intensity)` points. A network on raw points must give the same output for any permutation. PointNet achieves this with a shared per-point MLP followed by a symmetric function (max pooling).

**3D is sparse.** In a driving scene, almost all of a 3D voxel grid is empty air. Dense 3D convolutions waste compute there. Pillars, sparse convolutions and BEV projections exist to spend compute only where the data is.

**Differentiable rendering turns reconstruction into optimisation.** If a renderer is differentiable, you can compare its output with real photos and push the gradient back into the scene parameters. NeRF and 3D Gaussian Splatting both train this way, per scene, with photometric loss on the input views.

**Coordinate conventions are part of the data.** OpenCV and COLMAP cameras look along `+z` with `y` down. OpenGL and Blender cameras look along `-z` with `y` up. Datasets also differ in world up-axis (`z` up or `y` up) and in whether poses are camera-to-world or world-to-camera. Mixing conventions gives no error, only a scene that renders black or upside down (§10).

---

## 4. Types / Architectures / Strategies

### A. Depth estimation

| Approach | Output | Example models | Note |
|----------|--------|----------------|------|
| Classical stereo | Metric depth | Semi-global matching | Needs a calibrated, rectified pair |
| Learned stereo | Metric depth | Cost-volume networks | Better on low texture and reflections |
| Monocular relative | Depth up to scale and shift | MiDaS, Depth Anything V2 | Strong zero-shot, needs alignment for metric use |
| Monocular metric | Metric depth | Depth Pro, Depth Pro 2, Depth Anything V2 metric | Scale learned from data, check it on your domain |
| Feed-forward multi-view | Depth, poses and point maps | VGGT | Several images in, geometry out, in one pass |

**Depth Anything V2** (2024) comes in Small (24.8M parameters), Base, Large and Giant sizes. Only Small is Apache-2.0. Base, Large and Giant are CC-BY-NC-4.0, which rules them out for most commercial products. **Depth Pro** (Apple, 2024) predicts zero-shot metric depth with no camera intrinsics required, and produces a 2.25-megapixel depth map in about 0.3 seconds on a V100. Apple released **Depth Pro 2** in November 2026 in four sizes from 24M to 872M parameters, adding temporal consistency for video.

### B. Point cloud networks: PointNet and PointNet++

**PointNet** (Qi et al., 2017) applies the same MLP to every point independently (layer widths up to 1,024), then max-pools across points to a single global feature. Max is symmetric, so point order does not matter. A small network (T-Net) predicts an alignment transform for the input. PointNet reached 89.2% accuracy on ModelNet40 classification.

PointNet sees each point alone and then the global max, so it misses local structure. **PointNet++** adds hierarchy: **farthest point sampling** picks well-spread centre points, a **ball query** groups the neighbours within a radius of each centre, and a mini PointNet summarises each group. Stacking these set-abstraction layers gives local-to-global features, like a CNN's growing receptive field. PointNet++ reached 90.7% on ModelNet40 from points alone, and 91.9% with surface normals.

### C. LiDAR 3D detection: voxels and pillars

**VoxelNet** split space into 3D voxels, encoded the points in each voxel with a small PointNet, and ran 3D convolutions. 3D convolutions were slow. **PointPillars** (Lang et al., 2019) uses vertical columns (pillars) with no split along height. Each pillar's points are encoded by a PointNet into one feature vector, which is scattered into a 2D pseudo-image, and a standard 2D CNN detector runs on it. The paper reports detection that beat the state of the art on KITTI at 62 Hz, with a faster version at 105 Hz. **Sparse 3D convolution** backbones, which compute only at occupied voxels, are the other main line.

### D. Camera BEV perception

Planning happens in a top-down map, but cameras see in perspective. Camera BEV methods move image features into a BEV grid.

- **Lift-Splat-Shoot (LSS)** (Philion and Fidler, ECCV 2020) predicts, for each pixel, a categorical distribution over depth bins and a context feature. Their outer product "lifts" each pixel into a frustum of features along its ray. All frustums from all cameras are "splatted" (sum-pooled) into the BEV grid, where a 2D network "shoots" the output.
- **BEVFormer** (Li et al., ECCV 2022) keeps a grid of learnable BEV queries. Spatial cross-attention lets each query sample image features where its 3D location projects into each camera, using deformable attention. Temporal self-attention fuses the previous frame's BEV features, which helps velocity and occluded objects. It reported 56.9 NDS on the nuScenes test set, 9.0 points above DETR3D.
- **Camera-LiDAR BEV fusion** puts both sensors' features into the same BEV grid and fuses them there, which is the main path in the parent case study.
- **Occupancy networks** predict, for each voxel around the vehicle, whether it is occupied, instead of only boxes for known classes. Tesla presented a camera-only occupancy network at the CVPR 2022 Workshop on Autonomous Driving and at AI Day 2022. Occupancy handles odd objects (a fallen ladder, an overturned cart) that a box detector has no class for.

### E. Neural Radiance Fields (NeRF)

**NeRF** (Mildenhall et al., ECCV 2020) represents one scene as an MLP `F(x, d) -> (rgb, sigma)`: given a 3D position `x` and viewing direction `d`, it returns a colour and a volume density. To render a pixel, sample points along its ray, query the MLP, and composite with the volume rendering equation:

```
C(r) = sum_i  T_i * (1 - exp(-sigma_i * delta_i)) * c_i
T_i  = exp( - sum_{j<i} sigma_j * delta_j )
```

`delta_i` is the distance between neighbouring samples, and `T_i` is the light that survives to sample `i`. Two details made it work. **Positional encoding** maps each coordinate to sines and cosines at `L` frequencies (`L = 10` for position, `L = 4` for direction), because a plain MLP cannot fit high-frequency detail from raw coordinates. **Hierarchical sampling** uses 64 coarse samples per ray to find where density is, then 128 fine samples there. The original model is 8 fully connected layers of 256 channels, about 5 MB of weights, and needs about 1 to 2 days on one V100 per scene (100K to 300K iterations at 4,096 rays per batch).

**Instant-NGP** (Müller et al., SIGGRAPH 2022) replaced most of the MLP with a **multiresolution hash encoding**: trainable feature grids at several resolutions, indexed by a hash, feeding a tiny MLP. Training dropped from days to minutes and in simple cases seconds. **Mip-NeRF 360** improved quality on unbounded real scenes at a training cost of up to 48 hours.

### F. 3D Gaussian Splatting (3DGS)

**3D Gaussian Splatting** (Kerbl et al., SIGGRAPH 2023) represents the scene as millions of explicit 3D Gaussians and renders them by rasterisation, not ray marching. Each Gaussian stores:

| Parameter | Floats | Stored as |
|-----------|--------|-----------|
| Position (mean) | 3 | Raw |
| Scale | 3 | Log, activated with `exp` |
| Rotation | 4 | Quaternion, normalised |
| Opacity | 1 | Logit, activated with sigmoid |
| Colour as spherical harmonics, degree 3 | 48 (16 per colour channel) | Raw coefficients |

The covariance is built as `Sigma = R S S^T R^T` from the rotation `R` and the diagonal scale `S`, which keeps it positive semi-definite during optimisation. To render, each Gaussian is projected to a 2D ellipse with covariance `Sigma' = J W Sigma W^T J^T`, where `W` is the view transform and `J` the Jacobian of the projection. The screen is split into `16 x 16` tiles, Gaussians are sorted by depth per tile, and colours are alpha-blended front to back.

Training starts from the sparse SfM points that COLMAP produces during camera calibration. **Adaptive density control** adds Gaussians where the view-space position gradient is large (threshold 0.0002): small Gaussians are cloned, large ones are split into two smaller ones with scale divided by 1.6. Every 3,000 iterations, opacities are set near zero so that useless Gaussians fade and get pruned. Spherical harmonic bands are added one at a time every 1,000 iterations.

<!-- clip blobs-clone-split-and-fade -->

The numbers from the paper on Mip-NeRF 360 scenes show the tradeoff against NeRF-style methods:

| Method | Training time | Render speed | Model size |
|--------|---------------|--------------|------------|
| Mip-NeRF 360 | 48 h | about 0.1 fps | 8.6 MB |
| Instant-NGP (base) | 5 min 37 s | 11.7 fps | 13 MB |
| 3DGS, 7K iterations | 6 min 25 s | 160 fps | lower quality than 30K |
| 3DGS, 30K iterations | 41 min 33 s | 134 fps | 734 MB |

Real scenes use 1 to 5 million Gaussians. 3DGS wins on render speed, and the paper reports quality on par with Mip-NeRF 360. It loses on memory.

### G. Feed-forward reconstruction

NeRF and 3DGS optimise one model per scene. **VGGT** (Visual Geometry Grounded Transformer, Meta and Oxford) is a feed-forward network that takes one to hundreds of images and predicts camera parameters, depth maps, point maps and point tracks in one pass, in under a second for typical inputs. It won the CVPR 2025 Best Paper award. Feed-forward models are replacing the slow SfM step in many pipelines, and their outputs can initialise a 3DGS optimisation.

---

## 5. Architecture Diagrams

### 3D representations and what each one makes cheap

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef explicit fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef implicit fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef grid    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    sensor(["Sensors<br/>cameras, LiDAR"]) --> pc("Point cloud<br/>exact hits,<br/>no order")
    sensor --> depth("Depth map<br/>per-pixel<br/>distance")
    pc --> vox("Voxels / pillars<br/>regular grid,<br/>mostly empty")
    vox --> bev("BEV grid<br/>top-down,<br/>planner-ready")
    depth --> bev
    sensor --> nerf("NeRF<br/>MLP field,<br/>about 5 MB, slow")
    sensor --> gs("3D Gaussians<br/>explicit blobs,<br/>real-time, 100s MB")
    gs --> mesh("Mesh<br/>for engines<br/>and physics")
    nerf --> mesh

    class sensor io
    class pc,depth,gs,mesh explicit
    class nerf implicit
    class vox,bev grid
```

Perception systems move left to right toward a BEV grid the planner can use. Reconstruction systems choose between an implicit field (NeRF) and explicit Gaussians, and convert to a mesh when a game engine or physics simulator needs one.

### Stereo geometry: why depth error grows with distance

```
            P (point at depth Z)
           /\
          /  \
         /    \
        /      \
  left /        \ right          Z = f * B / d
  cam O----B-----O cam           d = x_left - x_right (pixels)
      |          |
  ----x_l--------x_r---- image   dZ = Z^2 / (f * B) * dd

  f = 720 px, B = 0.12 m, f*B = 86.4 px*m
  Z =  2.0 m  ->  d = 43.2 px  ->  1 px error = 0.05 m
  Z =  8.6 m  ->  d = 10.0 px  ->  1 px error = 0.86 m
  Z = 20.0 m  ->  d =  4.3 px  ->  1 px error = 4.6 m
```

The same one-pixel matching error costs 5 cm at 2 m and 4.6 m at 20 m. That is why stereo rigs for driving use wide baselines, and why LiDAR or radar covers long range.

<!-- clip one-pixel-costs-more-far-away -->

### Lift-Splat-Shoot: from camera pixels to a BEV grid

```mermaid
flowchart LR
    classDef io    fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef net   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef geom  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold

    img(["6 camera<br/>images"]) --> enc("Image<br/>encoder")
    enc --> dd("Per pixel:<br/>depth bins<br/>distribution")
    enc --> ctx("Per pixel:<br/>context<br/>feature")
    dd --> lift("Lift<br/>outer product<br/>into a frustum")
    ctx --> lift
    lift --> splat("Splat<br/>sum-pool frustum<br/>points into BEV cells")
    k(["K, R, t<br/>per camera"]) --> splat
    splat --> shoot("Shoot<br/>2D CNN<br/>on BEV grid")
    shoot --> out(["BEV boxes,<br/>lanes, occupancy"])

    class img,k,out io
    class enc,dd,ctx,shoot net
    class lift,splat geom
```

The camera intrinsics and extrinsics enter only at the splat step, which places each frustum point in the shared BEV grid. A wrong extrinsic shifts one camera's features to the wrong place in the grid with no error.

<!-- clip pixel-feature-spreads-along-its-ray -->

### NeRF versus 3D Gaussian Splatting: the render path

```mermaid
flowchart LR
    classDef io    fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef nerf  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef gs    fill:#98c379,stroke:#27ae60,color:#1a1a1a

    cam(["Camera<br/>pose"]) --> rays("One ray<br/>per pixel")
    rays --> samp("64 + 128<br/>samples per ray")
    samp --> mlp("MLP query<br/>per sample")
    mlp --> vr("Volume<br/>rendering sum")
    vr --> img1(["Image<br/>slow"])

    cam --> proj("Project each<br/>Gaussian to<br/>2D ellipse")
    proj --> tiles("Sort by depth<br/>per 16x16 tile")
    tiles --> blend("Alpha-blend<br/>front to back")
    blend --> img2(["Image<br/>real time"])

    class cam,img1,img2 io
    class rays,samp,mlp,vr nerf
    class proj,tiles,blend gs
```

An 800 x 800 NeRF image needs 640,000 rays times 256 queries (64 to the coarse network, 192 to the fine one), about 164 million MLP queries. 3DGS projects each Gaussian once and does a sort and a blend per tile on the GPU rasteriser.

---

## 6. How It Works - Detailed Mechanics

### 6.1 Unprojecting a depth map to a point cloud

```python
import numpy as np


def unproject(depth: np.ndarray, K: np.ndarray) -> np.ndarray:
    """depth: (H, W) metric depth along the camera z axis. Returns (N, 3) points, OpenCV frame."""
    h, w = depth.shape
    u, v = np.meshgrid(np.arange(w), np.arange(h))  # u = column (x), v = row (y)
    z = depth
    x = (u - K[0, 2]) * z / K[0, 0]
    y = (v - K[1, 2]) * z / K[1, 1]
    pts = np.stack([x, y, z], axis=-1).reshape(-1, 3)
    return pts[pts[:, 2] > 0]  # drop invalid zero-depth pixels


def stereo_depth(disparity: np.ndarray, f: float, baseline: float) -> np.ndarray:
    depth = np.zeros_like(disparity, dtype=float)
    valid = disparity > 0.5  # zero or tiny disparity means no match or infinite depth
    depth[valid] = f * baseline / disparity[valid]
    return depth


if __name__ == "__main__":
    K = np.array([[720.0, 0, 320], [0, 720.0, 240], [0, 0, 1]])
    disp = np.full((480, 640), 10.0)
    disp[0, 0] = 0.0
    d = stereo_depth(disp, f=720.0, baseline=0.12)
    pts = unproject(d, K)
    print(round(d[1, 1], 2), pts.shape)  # 8.64 (307199, 3)
    # the principal point maps to the optical axis
    assert np.allclose(pts[np.argmin(np.abs(pts[:, 0]) + np.abs(pts[:, 1]))][:2], 0, atol=0.02)
```

### 6.2 Aligning relative monocular depth to metric scale

A relative depth model predicts inverse depth up to scale `s` and shift `t`. Given a few metric anchors (sparse LiDAR, a stereo patch, a known object size), solve for `s` and `t` by least squares in inverse-depth space:

```python
import numpy as np


def align_scale_shift(pred_inv: np.ndarray, metric_depth: np.ndarray) -> tuple[float, float]:
    """Fit metric_inv ~ s * pred_inv + t on pixels with a metric anchor."""
    target = 1.0 / metric_depth
    A = np.stack([pred_inv, np.ones_like(pred_inv)], axis=1)
    (s, t), *_ = np.linalg.lstsq(A, target, rcond=None)
    return float(s), float(t)


if __name__ == "__main__":
    rng = np.random.default_rng(0)
    true_depth = rng.uniform(1.0, 10.0, 500)
    pred_inv = (1.0 / true_depth - 0.02) / 3.0          # relative output: unknown scale and shift
    s, t = align_scale_shift(pred_inv[:20], true_depth[:20])  # 20 anchor points
    recovered = 1.0 / (s * pred_inv + t)
    print(round(s, 3), round(t, 3), float(np.abs(recovered - true_depth).max()) < 1e-6)  # 3.0 0.02 True
```

Fit in inverse-depth space, because that is the space the model's affine invariance holds in. Fitting scale only, in depth space, leaves a shift error that grows with distance.

### 6.3 PointNet: a shared MLP and a symmetric pool

```python
import torch
from torch import nn


class PointNetCls(nn.Module):
    def __init__(self, num_classes: int, in_dim: int = 3) -> None:
        super().__init__()
        # Conv1d with kernel 1 = the same MLP applied to every point
        self.mlp = nn.Sequential(
            nn.Conv1d(in_dim, 64, 1), nn.BatchNorm1d(64), nn.ReLU(),
            nn.Conv1d(64, 128, 1), nn.BatchNorm1d(128), nn.ReLU(),
            nn.Conv1d(128, 1024, 1), nn.BatchNorm1d(1024), nn.ReLU(),
        )
        self.head = nn.Sequential(nn.Linear(1024, 256), nn.ReLU(), nn.Dropout(0.3), nn.Linear(256, num_classes))

    def forward(self, pts: torch.Tensor) -> torch.Tensor:
        """pts: (B, N, 3)."""
        f = self.mlp(pts.transpose(1, 2))      # (B, 1024, N)
        g = f.max(dim=2).values                # symmetric: same result for any point order
        return self.head(g)


if __name__ == "__main__":
    torch.manual_seed(0)
    net = PointNetCls(num_classes=40).eval()
    pts = torch.randn(2, 1024, 3)
    with torch.no_grad():
        a = net(pts)
        b = net(pts[:, torch.randperm(1024)])
    print(a.shape, torch.allclose(a, b, atol=1e-5))  # torch.Size([2, 40]) True
```

The permutation test in `__main__` is the unit test every point network needs. Any operation that mixes points by index (a flatten, a positional embedding, a 1D convolution with kernel size above 1 along the point axis) breaks it.

### 6.4 NeRF: positional encoding and volume rendering weights

```python
import numpy as np


def positional_encoding(x: np.ndarray, num_freqs: int) -> np.ndarray:
    """x: (..., 3). Returns (..., 3 + 3*2*num_freqs). L=10 gives 63 dims, L=4 gives 27."""
    freqs = 2.0 ** np.arange(num_freqs) * np.pi
    xb = x[..., None, :] * freqs[:, None]             # (..., L, 3)
    enc = np.concatenate([np.sin(xb), np.cos(xb)], axis=-2).reshape(*x.shape[:-1], -1)
    return np.concatenate([x, enc], axis=-1)


def render_weights(sigma: np.ndarray, t: np.ndarray) -> np.ndarray:
    """sigma: (S,) densities at sample depths t: (S,). Returns compositing weights (S,)."""
    delta = np.append(np.diff(t), 1e10)               # last sample extends to infinity
    alpha = 1.0 - np.exp(-sigma * delta)
    trans = np.cumprod(np.append(1.0, 1.0 - alpha[:-1] + 1e-10))  # T_i, light reaching sample i
    return trans * alpha


if __name__ == "__main__":
    print(positional_encoding(np.zeros((1, 3)), 10).shape)       # (1, 63)
    t = np.linspace(2.0, 6.0, 64)
    sigma = np.where(np.abs(t - 4.0) < 0.1, 50.0, 0.0)           # a thin opaque slab, 3.9 to 4.1
    w = render_weights(sigma, t)
    print(round(w.sum(), 3), round(float((w * t).sum() / w.sum()), 2))  # 1.0 3.91: the slab's front face
```

The weights also give depth for free: the weighted mean of sample distances is the expected depth along the ray. That is how NeRF-style models produce depth maps without depth supervision.

<!-- clip light-runs-out-along-the-ray -->

### 6.5 3D Gaussian Splatting: covariance, projection and compositing

```python
import numpy as np


def quat_to_rot(q: np.ndarray) -> np.ndarray:
    w, x, y, z = q / np.linalg.norm(q)
    return np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
        [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
        [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
    ])


def covariance_3d(log_scale: np.ndarray, q: np.ndarray) -> np.ndarray:
    R, S = quat_to_rot(q), np.diag(np.exp(log_scale))
    return R @ S @ S.T @ R.T                          # PSD by construction


def project_covariance(cov: np.ndarray, mean_cam: np.ndarray, fx: float, fy: float) -> np.ndarray:
    """EWA splatting: 2D covariance of a Gaussian already in camera coordinates (W applied)."""
    x, y, z = mean_cam
    J = np.array([[fx / z, 0, -fx * x / z**2], [0, fy / z, -fy * y / z**2]])
    return J @ cov @ J.T


def composite(colors: np.ndarray, alphas: np.ndarray) -> np.ndarray:
    """Front-to-back alpha blending of depth-sorted splats at one pixel."""
    out, trans = np.zeros(3), 1.0
    for c, a in zip(colors, alphas):
        out += trans * a * c
        trans *= 1.0 - a
        if trans < 1e-4:  # early stop, as the tile rasteriser does
            break
    return out


if __name__ == "__main__":
    cov = covariance_3d(np.log([0.1, 0.1, 0.02]), np.array([1.0, 0, 0, 0]))
    cov2d = project_covariance(cov, np.array([0.0, 0.0, 5.0]), fx=1000, fy=1000)
    print(np.round(np.sqrt(np.diag(cov2d)), 1))       # [20. 20.] px std at 5 m
    print(composite(np.array([[1, 0, 0], [0, 0, 1]]), np.array([0.6, 1.0])))  # [0.6 0. 0.4]
```

A Gaussian with a 10 cm standard deviation, 5 m away, under a 1,000 px focal length, becomes a 2D blob with a 20 px standard deviation. The red splat in front with opacity 0.6 lets 40% of the blue one behind it through.

---

## 7. Real-World Examples

**Google, Immersive View in Maps (2023).** Google uses NeRF to give indoor views of restaurants, cafes and other venues in Immersive View. A Google Research post from June 2023 describes capturing spaces with DSLR cameras and building on mip-NeRF 360 to reconstruct them, so that users can judge a venue's look before they go. The February 2023 launch covered London, Los Angeles, New York, San Francisco and Tokyo.

**Khronos, Gaussian splats in glTF (2025 to 2026).** Khronos published a review draft of the `KHR_gaussian_splatting` glTF 2.0 extension in August 2025, with a companion SPZ compression extension, and announced a release candidate in February 2026. Splats are stored as point primitives with position, rotation, scale, opacity and spherical harmonics, and a viewer that does not know the extension can still draw them as a point cloud. Early adopters named in the announcement include CesiumJS, Esri ArcGIS and Niantic Spatial's Scaniverse. A standard file format is the step that moves 3DGS from research code into map and AEC tools.

**Tesla, camera-only occupancy networks (2022).** Tesla showed an occupancy network at the CVPR 2022 Workshop on Autonomous Driving and at AI Day 2022. It turns the vehicle's camera images into a 3D voxel grid of occupancy, plus motion per voxel, so the planner can avoid objects that no box detector has a class for.

**Apple, Depth Pro (2024) and Depth Pro 2 (2026).** Depth Pro produces zero-shot metric depth at 2.25 megapixels in about 0.3 seconds on a V100, with no camera intrinsics needed. Depth Pro 2, released in November 2026, adds temporal consistency for video in four sizes from 24M to 872M parameters.

**Meta and Oxford, VGGT (CVPR 2025 Best Paper).** VGGT predicts cameras, depth, point maps and tracks for up to hundreds of images in one forward pass, typically in under a second. It shows the direction of the field: learned feed-forward geometry in place of iterative SfM for many uses.

---

## 8. Tradeoffs

### Scene representations

| Representation | Memory | Render speed | Editing | Best for |
|----------------|--------|--------------|---------|----------|
| Point cloud | Proportional to points | Fast as points, holes between them | Easy | Sensor data, detection input |
| Voxel grid | Cubic in resolution, mostly empty | Fast | Easy | Occupancy, collision checks |
| Mesh | Compact | Fast in any engine | Mature tools | Games, physics, CAD |
| NeRF | About 5 MB (original) | Slow (seconds per frame for original) | Hard | Compact storage, research |
| Instant-NGP | Tens of MB | Interactive (about 12 fps on Mip-NeRF 360 scenes) | Hard | Fast capture and preview |
| 3D Gaussians | Hundreds of MB (734 MB average on Mip-NeRF 360 scenes) | Real time (134 fps at 1080p) | Moderate (move, delete blobs) | Real-time viewing of captured scenes |

### Sensors for 3D perception

| Choice | Strength | Weakness |
|--------|----------|----------|
| LiDAR | Direct metric range, works at night | Cost, sparse at range, weak in heavy rain and snow |
| Camera only (BEV, occupancy) | Cheap, dense, colour and texture | Depth must be inferred, error grows with distance |
| Stereo camera | Metric depth from geometry | Error grows with `Z^2`, fails on textureless surfaces |
| Radar | Velocity, long range, all weather | Low angular resolution |
| Fusion | Each sensor covers the others' gaps | Calibration and time sync become critical |

### Depth models

| Choice | Option A | Option B |
|--------|----------|----------|
| Relative vs metric | Relative (Depth Anything V2): strong zero-shot shape, align with anchors | Metric (Depth Pro): scale out of the box, check it on your domain |
| License | Depth Anything V2 Small: Apache-2.0 | Base, Large, Giant: CC-BY-NC-4.0, research only |
| Single image vs multi-view | One image: works anywhere | Multi-view (VGGT, stereo): consistent geometry and scale across views |

---

## 9. When to Use / When NOT to Use

**Use stereo or LiDAR when** you need reliable metric distance for safety decisions. Learned monocular metric depth is a good extra signal, not a single source of truth for braking.

**Use relative monocular depth plus anchor alignment when** you have a few metric measurements (sparse LiDAR, a known object size, a marker) and need dense depth everywhere else.

**Use PointNet-style networks when** the input is a small point set (object scans, part classification). **Use pillars or sparse convolutions when** the input is a full LiDAR sweep with 100K points, where a flat PointNet misses local structure and costs too much.

**Use camera BEV when** the product needs a top-down map for planning and cameras are the main or only sensor. **Add occupancy when** the world contains objects outside any fixed class list.

**Use 3D Gaussian Splatting when** you need real-time, photoreal viewing of a captured real scene: property tours, digital twins, film previs, AR. **Use NeRF-style methods when** storage size matters more than render speed, or for research on scene fields.

**Use VGGT-style feed-forward reconstruction when** you need poses and geometry fast from a handful of unposed photos, or to replace a slow SfM step.

**Do not use** neural rendering when the output must be an editable CAD model or a watertight mesh for manufacturing. Convert, or use classical photogrammetry tuned for meshes. **Do not use** Depth Anything V2 Base, Large or Giant in a commercial product without checking the license. **Do not use** a per-scene NeRF or 3DGS where scenes change every minute: each capture needs its own optimisation.

---

## 10. Common Pitfalls

**Pitfall 1: OpenCV poses fed to an OpenGL-convention renderer.** COLMAP writes camera poses in the OpenCV convention (`+z` forward, `y` down). NeRF's original synthetic data, Blender and many NeRF codebases use OpenGL (`-z` forward, `y` up). A team loaded COLMAP camera-to-world matrices straight into an OpenGL-convention trainer. Training ran. Every camera looked away from the scene, PSNR stayed near the background colour's value, and the first guess was "the learning rate is wrong".

```python
# BROKEN
import numpy as np

def to_renderer_broken(c2w_opencv: np.ndarray) -> np.ndarray:
    return c2w_opencv  # renderer assumes the camera looks down its -z axis

c2w = np.eye(4); c2w[:3, 3] = [0, 0, -4]          # OpenCV camera at z=-4, looking +z at the origin
forward = -to_renderer_broken(c2w)[:3, 2] + 0.0    # renderer reads -z as forward
print(forward)                                     # [ 0.  0. -1.] points away from the scene
```

```python
# FIX
import numpy as np

OPENCV_TO_OPENGL = np.diag([1.0, -1.0, -1.0, 1.0])  # flip camera y and z axes

def to_renderer(c2w_opencv: np.ndarray) -> np.ndarray:
    return c2w_opencv @ OPENCV_TO_OPENGL             # right-multiply: change camera-local axes

c2w = np.eye(4); c2w[:3, 3] = [0, 0, -4]
forward = -to_renderer(c2w)[:3, 2] + 0.0
print(forward)                                     # [0. 0. 1.] points at the scene
```

The matrix multiplies on the right because the flip changes the camera's local axes, not the world. Left-multiplying turns the world instead: it rotates the camera positions half a turn around x and leaves each camera's own axes in the OpenCV convention, so the cameras still look the wrong way. Add a test that renders one camera's view of the scene centroid and checks it lands in front of the camera with positive depth.

**Pitfall 2: relative depth used as metric.** A warehouse team measured pallet heights from Depth Anything V2 output, read as metres. The output is affine-invariant inverse depth, so the numbers were not metres at all. The fix is scale and shift alignment against metric anchors (§6.2), or a metric depth model validated on the site.

**Pitfall 3: division by zero disparity.** A stereo pipeline computed `f * B / d` on every pixel. Unmatched pixels have `d = 0` and became `inf`, and the point cloud's bounding box, and with it the voxel grid, grew to infinity. Fix: mask disparity below a threshold before dividing.

**Pitfall 4: floaters and over-fit views in 3DGS.** With too few or poorly spread photos, 3DGS places semi-transparent blobs in mid-air that look right only from the training views. A walkthrough from a new angle shows fog. Fix: capture with overlap from many heights and angles, hold out views for evaluation, and keep the opacity reset and pruning on.

**Pitfall 5: an arbitrary SfM scale treated as metres.** COLMAP reconstructions have an unknown global scale. Measurements on the model are in "COLMAP units". Fix: scale from a known distance (markers, a measured object) or from a metric depth or GPS prior. See §14 for a version of this bug in a 3DGS file.

**Pitfall 6: time sync and calibration drift in sensor fusion.** A LiDAR sweep takes about 100 ms, and the car moves 3 m in that time at 108 km/h. Fusing it with a camera frame from a different moment shifts every LiDAR point. A bumped camera mount shifts its BEV features. Fix: motion-compensate LiDAR sweeps, timestamp every sensor against one clock, and monitor reprojection error online to catch calibration drift.

**Pitfall 7: an order-dependent layer in a point network.** An engineer added a positional embedding indexed by point position in the array to a PointNet variant, as a transformer would. Training accuracy rose and test accuracy on reshuffled scans fell. The array index of a LiDAR point carries scan-order information that differs between sensors. Fix: keep point networks permutation-invariant and test it (§6.3).

---

## 11. Technologies & Tools

| Tool | Purpose | Note |
|------|---------|------|
| COLMAP | Structure from motion and multi-view stereo | Standard source of camera poses for NeRF and 3DGS. OpenCV camera convention |
| Open3D | Point cloud and mesh processing, visualisation, registration (ICP) | Good for prototyping and data checks |
| PyTorch3D | Differentiable rendering, 3D losses, camera utilities | Has its own camera convention, check it |
| nerfstudio | Modular NeRF and Gaussian splatting training (`splatfacto`) | Converts between data conventions |
| gsplat | CUDA rasteriser library for Gaussian splatting | Used by nerfstudio's splatfacto |
| 3D Gaussian Splatting | Official 3DGS implementation | Reference for the PLY layout (log scales, logit opacity) |
| instant-ngp (NVIDIA) | Hash-grid NeRF training and viewer | Fast captures and previews |
| OpenPCDet / MMDetection3D | LiDAR and multi-modal 3D detection model zoos | PointPillars, sparse-conv detectors, BEV models |
| Depth Anything V2 / Depth Pro / Depth Pro 2 | Monocular depth | Check licenses: Depth Anything V2 Base and larger are CC-BY-NC-4.0 |
| VGGT | Feed-forward poses, depth and point maps | Public code and weights |

---

## 12. Interview Questions with Answers

**Q: Why can a single image not give reliable metric depth on its own?**
**Short:** Scale is ambiguous: a small object near the camera and a large one far away can produce the same image, so one view fixes depth only up to scale.
Projection divides by depth, so multiplying the whole scene's size and distance by the same factor gives an identical image. Monocular networks resolve this with learned priors (typical car sizes, room heights), which work on familiar scenes and drift on unusual ones. Stereo, LiDAR, a known object size or camera motion with known scale provide the missing measurement. For safety-critical distance, use a geometric source and treat monocular metric depth as a prior.

**Q: How does stereo depth error change with distance, and why?**
**Short:** It grows with the square of distance, because depth is f B / d, and a fixed pixel error in d matters more as d gets small.
Differentiating `Z = f B / d` gives `dZ = Z^2 / (f B) x dd`. With `f = 720` px and `B = 0.12` m, a one-pixel error is about 5 cm at 2 m and about 4.6 m at 20 m. Wider baselines and higher resolution help, which is why driving stereo rigs use wide baselines and why long range is left to LiDAR or radar.

**Q: What breaks when you mix the OpenCV and OpenGL camera conventions?**
**Short:** The camera looks the wrong way or the image flips, because OpenCV uses +z forward and y down while OpenGL uses -z forward and y up.
COLMAP outputs OpenCV-convention poses, while Blender, the original NeRF synthetic data and many renderers use OpenGL. Feeding one into code expecting the other gives no error: cameras face away from the scene, renders are empty or upside down, and training looks like it has a learning-rate problem. Convert by right-multiplying camera-to-world matrices by `diag(1, -1, -1, 1)`, and test that the scene centre has positive depth in every camera.

**Q: How does PointNet handle the fact that a point cloud has no order?**
**Short:** It applies the same MLP to every point and then max-pools across points, and max is a symmetric function, so any order gives the same output.
The shared MLP turns each point into a feature vector on its own, and max pooling over the point axis collects a global descriptor that does not depend on order. PointNet reached 89.2% on ModelNet40. Its limit is that it sees each point alone and then a global summary, with no local neighbourhoods, which PointNet++ adds.

**Q: What does PointNet++ add over PointNet?**
**Short:** Local hierarchy: farthest point sampling picks centres, a ball query groups neighbours, and a mini PointNet summarises each group, layer by layer.
Stacked set-abstraction layers build features from local to global, like a CNN's growing receptive field. PointNet++ reached 90.7% on ModelNet40 from points alone and 91.9% with normals. Farthest point sampling covers the shape evenly, and the ball query's fixed radius makes the local scale consistent even when point density varies.

**Q: Why did PointPillars make LiDAR detection fast?**
**Short:** It encodes vertical pillars with a PointNet and scatters them into a 2D pseudo-image, so a fast 2D CNN replaces slow 3D convolutions.
VoxelNet split space along height too and ran 3D convolutions over a mostly empty grid. Pillars have no height split, so the encoded features form a 2D bird's-eye image. Standard 2D detection backbones run on it efficiently. The paper reported state-of-the-art KITTI results at 62 Hz and a faster variant at 105 Hz.

**Q: How does Lift-Splat-Shoot move camera features into a bird's-eye-view grid?**
**Short:** It predicts a depth distribution and a context feature per pixel, takes their outer product to fill a frustum, then sum-pools frustum points into BEV cells.
Because depth is uncertain, each pixel spreads its feature along its ray, weighted by the predicted depth probabilities, instead of committing to one depth. The camera intrinsics and extrinsics place every frustum point in the shared BEV grid, where a 2D network makes predictions. Errors in extrinsics silently shift a camera's features, so calibration quality directly limits BEV accuracy.

**Q: What is the difference between how BEVFormer and LSS build the BEV grid?**
**Short:** LSS pushes image features out along rays using predicted depth, while BEVFormer pulls features into BEV queries by projecting each query into the cameras.
BEVFormer keeps learnable queries on the BEV grid. Spatial cross-attention projects each query's 3D location into the camera images and samples features there with deformable attention. Temporal self-attention fuses the previous BEV frame, which helps with velocity and occlusion. BEVFormer reported 56.9 NDS on nuScenes test, 9.0 points above DETR3D.

**Q: How does NeRF render a pixel?**
**Short:** It samples points along the pixel's ray, queries an MLP for colour and density at each, and composites them with the volume rendering equation.
Each sample contributes `T_i (1 - exp(-sigma_i delta_i)) c_i`, where `T_i` is the light surviving to that sample. The original queries the coarse network at 64 points per ray and the fine network at 192 (the same 64 plus 128 more), so an 800 x 800 image needs about 164 million MLP queries. Because the whole process is differentiable, the MLP trains by matching rendered pixels to the input photos.

**Q: Why does NeRF need positional encoding?**
**Short:** A plain MLP on raw coordinates learns only smooth, low-frequency functions, so sines and cosines at many frequencies are needed to fit fine detail.
This spectral bias makes MLPs blur textures and edges. NeRF maps each coordinate to sines and cosines at `L` frequencies, with `L = 10` for position (63 dimensions with the raw input) and `L = 4` for direction (27 dimensions). Instant-NGP later replaced most of this with a multiresolution hash grid, which fits detail faster with a much smaller MLP.

**Q: Why does 3D Gaussian Splatting render so much faster than NeRF?**
**Short:** It rasterises explicit Gaussians, projecting each once and blending per screen tile, instead of querying a neural network hundreds of times per pixel.
Each Gaussian projects to a 2D ellipse, splats are sorted by depth within `16 x 16` tiles, and colours are alpha-blended front to back on the GPU. On Mip-NeRF 360 scenes the paper reports 134 fps at 30K iterations, against 11.7 fps for Instant-NGP and seconds per frame for Mip-NeRF 360. The cost is memory: about 734 MB per scene on average for 1 to 5 million Gaussians.

**Q: What does each 3D Gaussian store, and why is the covariance built from scale and rotation?**
**Short:** Position, scale, rotation, opacity and spherical-harmonic colour; building covariance as R S S^T R^T keeps it valid during gradient descent.
A raw 3x3 covariance updated by gradients can stop being positive semi-definite, which has no physical meaning. Storing a 3D scale (as a log) and a unit quaternion and composing them always gives a valid ellipsoid. Opacity is stored as a logit and colour as degree-3 spherical harmonics, 48 coefficients, which model view-dependent effects like shine.

**Q: How does 3DGS decide where to add Gaussians during training?**
**Short:** Adaptive density control clones small Gaussians and splits large ones wherever the view-space position gradient exceeds a threshold.
A large gradient means the region is not yet reconstructed well. Under-reconstructed areas get clones of small Gaussians, and over-large Gaussians covering detail are split into two smaller ones, with scale divided by 1.6. Opacity is reset near zero every 3,000 iterations so that unneeded Gaussians fade and are pruned, which limits floaters and memory growth.

**Q: How do you get metric depth from a relative monocular depth model?**
**Short:** Fit a scale and shift in inverse-depth space against a few metric anchors, such as sparse LiDAR points or an object of known size.
Relative models predict depth correct up to an affine transform, usually of inverse depth. A least-squares fit of `s` and `t` on anchor pixels recovers metric depth for the whole image. Fitting only a scale, or fitting in depth instead of inverse depth, leaves an error that grows with distance. Re-fit per image or per scene, because the scale and shift change.

**Q: When would you choose 3D Gaussian Splatting over a mesh from photogrammetry?**
**Short:** Choose 3DGS for real-time photoreal viewing of a captured scene, and a mesh when you need editing, physics, CAD or game-engine use.
3DGS reproduces view-dependent appearance, thin structures and foliage that meshes handle poorly, and renders in real time. Meshes are compact, editable, watertight and supported everywhere. Many pipelines capture once, train 3DGS for viewing, and extract a mesh for measurement or collision. The glTF Gaussian splat extension is making 3DGS easier to ship in standard viewers.

**Q: What is an occupancy network and why do driving systems add one to box detection?**
**Short:** It predicts whether each 3D voxel around the vehicle is occupied, so the planner can avoid objects that no box-detector class covers.
Box detectors only find classes in their label set. A fallen ladder, debris or an odd vehicle shape may be missed or boxed badly. Occupancy is class-agnostic geometry, often with per-voxel motion, and it gives the planner free space directly. Tesla showed a camera-only occupancy network in 2022.

**Q: What changed with feed-forward reconstruction models like VGGT?**
**Short:** One network pass predicts cameras, depth and point maps from many unposed images, replacing slow iterative SfM for many uses.
Classical pipelines detect features, match them and run bundle adjustment, which takes minutes to hours and fails on low texture. VGGT predicts geometry for up to hundreds of images, typically in under a second, and won the CVPR 2025 Best Paper award. Its outputs can initialise a 3DGS or NeRF optimisation, which shortens the slowest step of scene capture.

---

## 13. Best Practices

1. **Write down every convention once per project**: camera axes, world up-axis, camera-to-world or world-to-camera, units. Convert at the boundary, in one function.
2. **Test conventions with a render**: project the scene centroid into every camera and assert positive depth and an in-image pixel.
3. **Keep point networks permutation-invariant**, and run a shuffle test in CI.
4. **Mask invalid depth and disparity** before any division or unprojection.
5. **Treat monocular depth as relative until proven metric**: align with anchors, or validate a metric model on your own scenes.
6. **Fix scale in reconstructions explicitly** with markers or measured distances, and apply it to every geometric parameter (§14).
7. **Capture for reconstruction, not for photos**: high overlap, several heights, steady exposure, and a few held-out views for evaluation.
8. **Synchronise and calibrate multi-sensor rigs**, motion-compensate LiDAR sweeps, and monitor reprojection error in production.
9. **Check model licenses before shipping**, especially depth models whose larger sizes are non-commercial.
10. **Budget 3DGS memory**: about 236 bytes per Gaussian at full precision, times 1 to 5 million Gaussians. Use compression (SPZ, quantised SH) for web delivery.

---

## 14. Case Study

**Problem.** A facilities company wants web-viewable digital twins of client buildings, so that technicians can walk a plant room remotely and measure clearances before a site visit. Capture is done with a phone, about 300 photos per room. The viewer must run in a browser at interactive frame rates, and measurements must be within 2 cm over 3 m.

**Pipeline.**

1. Photos go through COLMAP for camera poses and sparse points. Two printed markers of known separation (1.000 m) are placed in each room.
2. A 3DGS model trains for 30K iterations from the COLMAP points, on one GPU, in about 40 minutes per room.
3. The model is scaled to metres using the markers, compressed, and exported as glTF with the Gaussian splat extension for the web viewer.
4. Measurements are taken in the viewer by picking two surface points.

**BROKEN -> FIX: scaling the Gaussian positions but not their sizes.** The first scale step multiplied only the Gaussian centres by the marker-derived factor. COLMAP had reconstructed the first room at about 0.31 units per metre, so the factor was about 3.2. After scaling, the centres were in the right metric places, but each Gaussian kept its old size. The room rendered as a sparse cloud of small dots with gaps between them, because every splat was 3.2 times too small for its new spacing. Measurements were correct, which is why the bug passed the first measurement test and was found only when a client opened the viewer.

```python
# BROKEN
import numpy as np

def rescale_broken(xyz: np.ndarray, log_scale: np.ndarray, s: float) -> tuple[np.ndarray, np.ndarray]:
    return xyz * s, log_scale                    # centres move apart, splats keep their old size

xyz = np.array([[0.0, 0, 0], [0.1, 0, 0]]); log_scale = np.log(np.full((2, 3), 0.05))
xyz2, ls2 = rescale_broken(xyz, log_scale, s=3.2)
print(np.exp(ls2[0, 0]) / (xyz2[1, 0] - xyz2[0, 0]))  # 0.156: splat size vs spacing fell from 0.5
```

```python
# FIX
import numpy as np

def marker_scale(p_a: np.ndarray, p_b: np.ndarray, true_m: float) -> float:
    return true_m / float(np.linalg.norm(p_a - p_b))

def rescale(xyz: np.ndarray, log_scale: np.ndarray, s: float) -> tuple[np.ndarray, np.ndarray]:
    # 3DGS stores scale as log(scale), so a uniform factor s is an addition of log(s)
    return xyz * s, log_scale + np.log(s)

s = marker_scale(np.array([0.0, 0, 0]), np.array([0.3125, 0, 0]), true_m=1.0)  # 3.2
xyz = np.array([[0.0, 0, 0], [0.1, 0, 0]]); log_scale = np.log(np.full((2, 3), 0.05))
xyz2, ls2 = rescale(xyz, log_scale, s)
print(round(s, 2), np.exp(ls2[0, 0]) / (xyz2[1, 0] - xyz2[0, 0]))  # 3.2 0.5: ratio kept
```

A uniform scale must apply to every quantity with units of length: centres, Gaussian scales, and the camera translations if they are kept. Rotations, opacities and spherical-harmonic colours have no length units and stay the same. Because the file stores `log(scale)`, multiplying by `s` is an addition of `log(s)`. Multiplying the stored log value by `s` instead is a second, common form of the same bug. The team added a test that renders one training view before and after rescaling (with the camera scaled the same way) and requires the images to match within a small PSNR tolerance.

**Measurement accuracy.** On a test set of 40 tape-measured distances between 0.5 m and 4 m, the median error was 0.6 cm and the 95th percentile 1.7 cm, inside the 2 cm target. Errors were largest on reflective metal ducts, where 3DGS places Gaussians behind the surface to fake reflections. The viewer now snaps measurement points to the COLMAP dense depth, not to the first splat along the ray.

**Delivery.** Uncompressed rooms averaged about 600 MB, too large for a browser on a site connection. SPZ compression and pruning Gaussians with very low opacity brought the average under 60 MB with no visible loss in the viewer. Exporting through the glTF extension let the company use an off-the-shelf web viewer instead of maintaining its own renderer.

**What the case shows.** Each stage had a units or convention boundary: COLMAP's arbitrary scale, 3DGS's log-space scale storage, and the camera convention between COLMAP and the trainer. Every bug the team hit was silent at one of those boundaries, and every fix was a test that rendered or measured something with a known answer.
