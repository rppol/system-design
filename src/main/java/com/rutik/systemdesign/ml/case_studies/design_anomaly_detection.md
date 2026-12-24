# Design an Anomaly Detection System

## Intuition

> Anomaly detection on infrastructure metrics is a smoke detector in a busy kitchen. It must ignore the toast every morning (seasonality), notice a slow gas leak (drift), and wake you for a real fire within a minute. If it goes off every day, people take the battery out.

**Key insight:** precision is the product. At 100K series scored on 15-minute windows, the 0.1% false-positive budget still allows about 9,600 false alarms a day before grouping. Seasonal adjustment, alert correlation and cooldowns are therefore not polish; they decide whether on-call engineers keep reading the alerts.

Mental model: layered detectors on deseasonalized residuals. A 3-sigma fast path answers in under 5 seconds, CUSUM catches slow drift, and Isolation Forest plus an autoencoder catch subtle and multivariate patterns. A correlation layer turns alerts into incidents, and a meta-monitor watches the detector's own alert volume.

Why this system exists: a fleet of hundreds of thousands of hosts fails in ways nobody wrote a static threshold for. The value is detecting an incident in the 60 seconds before it cascades, without training engineers to ignore the pager.

---

## 1. Requirements Clarification

Design an anomaly detection system for a cloud infrastructure monitoring platform (Datadog/Grafana scale). The system ingests 100K+ time series metrics per second (CPU utilization, memory usage, request latency, error rates, disk I/O) from hundreds of thousands of hosts. Anomalies must be surfaced within 60 seconds of occurrence. The false positive rate must stay below 0.1% to prevent alert fatigue. The system must catch both well-known anomaly patterns (sudden spikes, gradual drift) and novel patterns never seen before.

### Functional Requirements
- Ingest 100K metrics/second in real time
- Detect anomalies within 60 seconds of occurrence
- Support multi-variate correlation: if CPU and latency both spike, attribute to one root cause
- Provide anomaly scores (not just binary labels) for prioritization
- Alert suppression: deduplicate correlated alerts, 5-minute cooldown per metric

### Non-Functional Requirements
- False positive rate: < 0.1%
- False negative rate: < 5% for amplitude anomalies > 3 standard deviations
- Throughput: 100K metrics/sec sustained ingestion
- Detection latency: < 60 seconds end-to-end
- Model retraining: weekly, with rolling online updates for drift

### Out of Scope
- Root cause analysis (separate causal inference service)
- Log and trace anomaly detection (different pipeline)

---

## 2. Scale Estimation

| Quantity | Derivation | Result |
|---|---|---|
| Data points per day | 100K/s x 86,400 s | 8.64B |
| Scored windows per day | 100K series x 96 fifteen-minute windows | 9.6M |
| False alarms at the 0.1% budget | 9.6M x 0.001 | ~9,600/day before grouping |
| Alert volume after grouping | measured baseline (§8) | ~120/hour, ~2,880/day |
| Lag that equals 15 s of delay | 15 s x 100K/s | 1.5M messages (§9 Failure 3) |

The third row is why the correlation layer exists, and the last row is why lag alerts are defined in seconds of delay and converted to messages, never the other way round.

### Data Volume Projections

```
Year 0 (current):
  Ingestion: 100K metrics/sec × 30 days × 86400 sec = 259B metric data points/month
  InfluxDB (30-day hot): 259B × 16 bytes/point = 4.14TB hot storage
  Parquet cold: 259B/month × 12 = 3.1T points/yr × 16B = ~50TB/yr (so ~100TB
    for the 2-year retention window, not 100TB per year)
  Kafka: 100K × 100 bytes/msg = 10MB/sec sustained, 7-day retention = 6TB of
    log data (×3 replicas on disk = ~18TB provisioned)

Year 1 (50% fleet growth):
  150K metrics/sec, 6.2TB InfluxDB hot, 9TB Kafka
  Flink task managers: scale from 32 to 48

Year 3 (3x growth — new data centers, more services):
  300K metrics/sec, 12.4TB InfluxDB hot
  Parquet cold: ~150TB/yr
  May require InfluxDB cluster expansion: from 6-node to 12-node cluster
```

---

## 3. High-Level Architecture

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    SRC(["Metrics sources\nhosts / containers / DBs"]) --> KAF
    KAF --> F1
    KAF --> F2
    KAF --> F3
    subgraph SCORE["Anomaly Scoring Layer"]
        S1["3-sigma - fast path"]
        S2["CUSUM - drift"]
        S3["Isolation Forest - general"]
        S4["Autoencoder - complex"]
        S5["Prophet - seasonal"]
    end
    F1 --> SCORE
    F2 --> SCORE
    F3 --> SCORE
    SCORE --> CORR["Alert correlation\ngraph grouping + 5-min dedup"]
    CORR --> PD(["PagerDuty / Slack"])
    CORR --> UI

    KAF@{ icon: "logos:kafka", form: "square", label: "Kafka<br/>8 part, 3 replica, 7d", pos: "b", h: 44 }
    F1@{ icon: "simple-icons:apacheflink", form: "square", label: "Flink<br/>Normalize", pos: "b", h: 44 }
    F2@{ icon: "simple-icons:apacheflink", form: "square", label: "Flink<br/>Feature Extract", pos: "b", h: 44 }
    F3@{ icon: "simple-icons:apacheflink", form: "square", label: "Flink<br/>STL Decomp", pos: "b", h: 44 }
    UI@{ icon: "logos:grafana", form: "square", label: "Grafana", pos: "b", h: 44 }

    class SRC,PD io
    class S1,S2 mathOp
    class S3,S4,S5 train
    class CORR mathOp
```

100K metrics/sec land in Kafka, fan out to three Flink jobs (normalize, feature-extract, STL deseasonalize), then five detectors score in parallel; the correlation layer collapses co-occurring anomalies into incidents before paging.

Backing stores sit off the hot detection path:

```
Storage Layer:
  InfluxDB (raw metrics, 30-day hot retention)
  Parquet on S3 (cold storage, 2 years)
  Redis (model scores cache, 5-min TTL)
  PostgreSQL (alert history, suppression state)
```

---

## 4. Component Deep Dives

Detector features are computed by one windowed-aggregation code path for both training and scoring, and on-call labels are joined to the window as it was at alert time; see [Feature Store and Point-in-Time Correctness](./cross_cutting/feature_store_and_point_in_time_correctness.md).

### 4.1 Detector Implementations

```python
from __future__ import annotations

import numpy as np
import pandas as pd
from dataclasses import dataclass, field
from typing import Optional
from sklearn.ensemble import IsolationForest
from statsmodels.tsa.seasonal import STL
import torch
import torch.nn as nn


# --- Data structures ---

@dataclass
class MetricPoint:
    metric_name: str
    host: str
    timestamp: float          # Unix epoch seconds
    value: float
    tags: dict[str, str] = field(default_factory=dict)


@dataclass
class AnomalyResult:
    metric_name: str
    host: str
    timestamp: float
    anomaly_score: float      # 0.0 = normal, 1.0 = certain anomaly
    detector: str
    residual: Optional[float] = None
    reconstruction_error: Optional[float] = None


# --- STL Decomposition + 3-Sigma ---

class STLAnomalyDetector:
    """
    Decomposes time series into trend + seasonal + residual using STL.
    Applies 3-sigma rule on residuals to flag anomalies.
    Eliminates false positives from daily/weekly seasonality.
    """

    def __init__(
        self,
        period: int = 1440,          # 1440 minutes = 1 day for minute-resolution data
        sigma_threshold: float = 3.0,
        robust: bool = True,         # robust=True: resistant to outliers in decomposition
    ) -> None:
        self.period = period
        self.sigma_threshold = sigma_threshold
        self.robust = robust

    def detect(self, series: pd.Series) -> list[AnomalyResult]:
        """
        series: pd.Series with DatetimeIndex, at least 2*period points required.
        Returns list of AnomalyResult for detected anomalies.
        """
        if len(series) < 2 * self.period:
            # Fall back to simple z-score when not enough history
            return self._zscore_fallback(series)

        stl = STL(series, period=self.period, robust=self.robust)
        result = stl.fit()
        residual = result.resid

        mu = residual.mean()
        sigma = residual.std()
        if sigma == 0:
            return []

        z_scores = (residual - mu) / sigma
        anomalies = []
        for ts, z, res_val in zip(series.index, z_scores, residual):
            if abs(z) > self.sigma_threshold:
                score = min(1.0, abs(z) / (self.sigma_threshold * 2))
                anomalies.append(AnomalyResult(
                    metric_name="unknown",
                    host="unknown",
                    timestamp=ts.timestamp(),
                    anomaly_score=score,
                    detector="stl_3sigma",
                    residual=float(res_val),
                ))
        return anomalies

    def _zscore_fallback(self, series: pd.Series) -> list[AnomalyResult]:
        mu, sigma = series.mean(), series.std()
        if sigma == 0:
            return []
        anomalies = []
        for ts, val in series.items():
            z = abs((val - mu) / sigma)
            if z > self.sigma_threshold:
                anomalies.append(AnomalyResult(
                    metric_name="unknown",
                    host="unknown",
                    timestamp=ts.timestamp(),
                    anomaly_score=min(1.0, z / (self.sigma_threshold * 2)),
                    detector="zscore_fallback",
                ))
        return anomalies


# --- CUSUM Detector ---

class CUSUMDetector:
    """
    Cumulative Sum control chart for detecting gradual drift.
    Maintains two accumulators: one for upward drift, one for downward.
    Triggers when cumulative deviation exceeds threshold h.

    Parameters:
        k: slack value (allowance for natural variation), typically 0.5 * sigma
        h: decision threshold, typically 4-5 * sigma
    """

    def __init__(self, k: float = 0.5, h: float = 5.0) -> None:
        self.k = k
        self.h = h
        self._cusum_pos: float = 0.0
        self._cusum_neg: float = 0.0
        self._mu: float = 0.0
        self._sigma: float = 1.0

    def fit(self, baseline: np.ndarray) -> None:
        """Estimate mu and sigma from normal baseline data."""
        self._mu = float(np.mean(baseline))
        self._sigma = float(np.std(baseline)) or 1.0

    def update(self, value: float) -> Optional[AnomalyResult]:
        """
        Process one new value. Returns AnomalyResult if drift detected, else None.
        Resets accumulators after alarm to avoid sustained false alerts.
        """
        z = (value - self._mu) / self._sigma
        self._cusum_pos = max(0.0, self._cusum_pos + z - self.k)
        self._cusum_neg = max(0.0, self._cusum_neg - z - self.k)

        if self._cusum_pos > self.h or self._cusum_neg > self.h:
            score = min(1.0, max(self._cusum_pos, self._cusum_neg) / (self.h * 2))
            # Reset to prevent repeated alarms for same event
            self._cusum_pos = 0.0
            self._cusum_neg = 0.0
            return AnomalyResult(
                metric_name="unknown",
                host="unknown",
                timestamp=0.0,
                anomaly_score=score,
                detector="cusum",
            )
        return None


# --- Isolation Forest Detector ---

class IsolationForestDetector:
    """
    Unsupervised anomaly detection using Isolation Forest.
    Trained on feature vectors extracted from normal metric windows.
    Contamination=0.01: expects ~1% anomalies in unlabeled training data.
    No labels required — ideal for infrastructure monitoring.

    Feature vector per metric window (15-minute):
        [mean, std, min, max, p50, p95, p99, trend_slope, range, cv]
    """

    def __init__(
        self,
        n_estimators: int = 200,
        contamination: float = 0.01,
        max_samples: int = 256,      # subsample size per tree, default in sklearn
        random_state: int = 42,
    ) -> None:
        self.model = IsolationForest(
            n_estimators=n_estimators,
            contamination=contamination,
            max_samples=max_samples,
            random_state=random_state,
            n_jobs=-1,               # use all CPUs for training
        )
        self._fitted = False

    @staticmethod
    def extract_features(window: np.ndarray) -> np.ndarray:
        """
        Extract statistical features from a metric window.
        window: 1-D array of metric values (e.g., 15 minutes at 1-sec resolution = 900 points)
        """
        if len(window) == 0:
            return np.zeros(10)

        mean = np.mean(window)
        std = np.std(window)
        p50 = np.percentile(window, 50)
        p95 = np.percentile(window, 95)
        p99 = np.percentile(window, 99)
        minimum = np.min(window)
        maximum = np.max(window)
        value_range = maximum - minimum
        # Coefficient of variation (relative variability)
        cv = std / (mean + 1e-9)
        # Linear trend slope via least squares
        x = np.arange(len(window))
        slope = float(np.polyfit(x, window, 1)[0]) if len(window) > 1 else 0.0

        return np.array([mean, std, minimum, maximum, p50, p95, p99, slope, value_range, cv])

    def fit(self, windows: list[np.ndarray]) -> None:
        """
        Train on a list of normal metric windows.
        Expects ~30 days of data per metric at 15-min window resolution = ~2880 windows.
        """
        feature_matrix = np.vstack([self.extract_features(w) for w in windows])
        self.model.fit(feature_matrix)
        self._fitted = True

    def score(self, window: np.ndarray) -> float:
        """
        Returns anomaly score in [0, 1]. Higher = more anomalous.
        Isolation Forest raw score: -1 (anomaly) to 1 (normal).
        We map to [0, 1] where 1 = definite anomaly.
        """
        if not self._fitted:
            raise RuntimeError("Detector not fitted. Call fit() first.")
        features = self.extract_features(window).reshape(1, -1)
        raw_score = self.model.decision_function(features)[0]
        # decision_function: lower = more anomalous; typically in [-0.5, 0.5]
        # Map: score 0 = normal, 1 = anomaly
        anomaly_score = max(0.0, min(1.0, (-raw_score + 0.5)))
        return anomaly_score


# --- Autoencoder Anomaly Detector ---

class MetricAutoencoder(nn.Module):
    """
    Autoencoder trained exclusively on normal metric behavior.
    Input: flattened feature vector (10-dim from IsolationForestDetector.extract_features).
    High reconstruction error (MSE) signals novel anomaly.

    Architecture: 10 -> 64 -> 32 -> 8 -> 32 -> 64 -> 10
    Bottleneck dimension 8 forces learning of compressed normal representation.
    """

    def __init__(self, input_dim: int = 10) -> None:
        super().__init__()
        self.encoder = nn.Sequential(
            nn.Linear(input_dim, 64),
            nn.ReLU(),
            nn.Linear(64, 32),
            nn.ReLU(),
            nn.Linear(32, 8),       # bottleneck
        )
        self.decoder = nn.Sequential(
            nn.Linear(8, 32),
            nn.ReLU(),
            nn.Linear(32, 64),
            nn.ReLU(),
            nn.Linear(64, input_dim),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.decoder(self.encoder(x))


class AutoencoderDetector:
    """
    Wrapper around MetricAutoencoder for anomaly scoring.
    Threshold: 99th percentile of reconstruction error on normal validation data.
    Trained only on normal data — anomalies have no gradient influence.
    """

    def __init__(
        self,
        input_dim: int = 10,
        lr: float = 1e-3,
        epochs: int = 50,
        batch_size: int = 256,
    ) -> None:
        self.model = MetricAutoencoder(input_dim=input_dim)
        self.optimizer = torch.optim.Adam(self.model.parameters(), lr=lr)
        self.criterion = nn.MSELoss()
        self.epochs = epochs
        self.batch_size = batch_size
        self.threshold: float = float("inf")
        self._fitted = False

    def fit(self, normal_windows: list[np.ndarray]) -> None:
        """
        Train on normal windows. Extract features, train AE, set threshold.
        normal_windows: list of numpy arrays, each a 15-minute metric window.
        """
        feature_matrix = np.vstack([
            IsolationForestDetector.extract_features(w) for w in normal_windows
        ]).astype(np.float32)

        # Normalize features to [0, 1] for stable training
        self._feature_min = feature_matrix.min(axis=0)
        self._feature_max = feature_matrix.max(axis=0)
        feature_range = self._feature_max - self._feature_min + 1e-9
        normalized = (feature_matrix - self._feature_min) / feature_range

        tensor_data = torch.from_numpy(normalized)
        dataset = torch.utils.data.TensorDataset(tensor_data)
        loader = torch.utils.data.DataLoader(dataset, batch_size=self.batch_size, shuffle=True)

        self.model.train()
        for epoch in range(self.epochs):
            for (batch,) in loader:
                self.optimizer.zero_grad()
                reconstructed = self.model(batch)
                loss = self.criterion(reconstructed, batch)
                loss.backward()
                self.optimizer.step()

        # Set threshold at 99th percentile of reconstruction errors on training data
        self.model.eval()
        with torch.no_grad():
            reconstructed = self.model(tensor_data)
            errors = ((reconstructed - tensor_data) ** 2).mean(dim=1).numpy()
        self.threshold = float(np.percentile(errors, 99))
        self._fitted = True

    def score(self, window: np.ndarray) -> float:
        """Returns anomaly score in [0, 1]."""
        if not self._fitted:
            raise RuntimeError("Detector not fitted.")
        features = IsolationForestDetector.extract_features(window).astype(np.float32)
        feature_range = self._feature_max - self._feature_min + 1e-9
        normalized = (features - self._feature_min) / feature_range
        tensor = torch.from_numpy(normalized).unsqueeze(0)

        self.model.eval()
        with torch.no_grad():
            reconstructed = self.model(tensor)
            error = float(((reconstructed - tensor) ** 2).mean().item())

        # Score: how many multiples of threshold
        return min(1.0, error / (self.threshold + 1e-9))


# --- Alert Correlation ---

class AlertCorrelator:
    """
    Groups co-occurring anomalies into incidents to reduce alert noise.
    Two anomalies are correlated if they occur within time_window seconds of each other.
    Uses Union-Find for efficient connected component grouping.
    Applies 5-minute deduplication cooldown per (metric, host) pair.
    """

    def __init__(
        self,
        time_window_seconds: float = 30.0,
        min_group_size: int = 3,
        cooldown_seconds: float = 300.0,   # 5-minute cooldown
    ) -> None:
        self.time_window = time_window_seconds
        self.min_group_size = min_group_size
        self.cooldown = cooldown_seconds
        self._last_alert: dict[str, float] = {}   # key: (metric, host), value: last alert ts

    def correlate(
        self, anomalies: list[AnomalyResult], current_time: float
    ) -> list[list[AnomalyResult]]:
        """
        Groups anomalies into correlated incidents.
        Filters out alerts still in cooldown.
        Returns list of groups; groups with >= min_group_size are collapsed to one incident.
        """
        # Apply cooldown filter
        active = []
        for a in anomalies:
            key = f"{a.metric_name}:{a.host}"
            last = self._last_alert.get(key, 0.0)
            if current_time - last >= self.cooldown:
                active.append(a)
                self._last_alert[key] = current_time

        if not active:
            return []

        # Build groups by timestamp proximity (simple O(n^2) for small batches)
        n = len(active)
        parent = list(range(n))

        def find(x: int) -> int:
            while parent[x] != x:
                parent[x] = parent[parent[x]]
                x = parent[x]
            return x

        def union(x: int, y: int) -> None:
            parent[find(x)] = find(y)

        for i in range(n):
            for j in range(i + 1, n):
                if abs(active[i].timestamp - active[j].timestamp) <= self.time_window:
                    union(i, j)

        groups: dict[int, list[AnomalyResult]] = {}
        for i, a in enumerate(active):
            root = find(i)
            groups.setdefault(root, []).append(a)

        return list(groups.values())


# --- Orchestrator ---

class AnomalyDetectionPipeline:
    """
    Orchestrates all detectors. In production, Flink calls score() for each
    15-minute window as a tumbling window operation.
    """

    def __init__(self) -> None:
        self.stl_detector = STLAnomalyDetector(period=1440, sigma_threshold=3.0)
        self.cusum_detectors: dict[str, CUSUMDetector] = {}
        self.if_detector = IsolationForestDetector(n_estimators=200, contamination=0.01)
        self.ae_detector = AutoencoderDetector(input_dim=10, epochs=50)
        self.correlator = AlertCorrelator(time_window_seconds=30.0, cooldown_seconds=300.0)

    def score_window(
        self, metric_name: str, host: str, window: np.ndarray, timestamp: float
    ) -> AnomalyResult:
        """
        Score a 15-minute window of metric data.
        Returns the highest-scoring anomaly result across all detectors.
        """
        if_score = self.if_detector.score(window) if self.if_detector._fitted else 0.0
        ae_score = self.ae_detector.score(window) if self.ae_detector._fitted else 0.0

        # Ensemble: max score with detector label
        if if_score >= ae_score:
            score, detector = if_score, "isolation_forest"
        else:
            score, detector = ae_score, "autoencoder"

        return AnomalyResult(
            metric_name=metric_name,
            host=host,
            timestamp=timestamp,
            anomaly_score=score,
            detector=detector,
        )
```

### 4.2 Isolation Forest Contamination — Broken Then Fixed

```python
# BROKEN: contamination=0.001 (0.1%) underestimates real anomaly rate
# If true anomaly rate is 0.5%, Isolation Forest misclassifies 80% of anomalies as normal
# Alert volume drops 80% — appears to be "improvement" but is actually missed detections

from sklearn.ensemble import IsolationForest
import numpy as np


def train_isolation_forest_broken(
    X_train: np.ndarray,
) -> IsolationForest:
    """BROKEN: contamination too low — misses most true anomalies."""
    model = IsolationForest(
        n_estimators=200,
        contamination=0.001,  # BUG: too low; assumes only 0.1% anomalies
        random_state=42,
        n_jobs=-1,
    )
    model.fit(X_train)
    # model.score_samples() returns lower values for anomalies
    # decision_function < 0 = anomaly; threshold calibrated for contamination=0.001
    # At true anomaly rate 0.5%, 80% of true anomalies have score above threshold
    return model


# FIX: Calibrate contamination using actual labeled anomaly rate from historical data
# Or use decision function raw scores and tune threshold independently on a labeled set

def train_isolation_forest_correct(
    X_train: np.ndarray,
    X_labeled: np.ndarray,
    y_labeled: np.ndarray,  # 1=anomaly, 0=normal
    target_fpr: float = 0.001,  # 0.1% FPR target
) -> tuple["IsolationForest", float]:
    """
    Train Isolation Forest with threshold tuned on labeled set.
    Do NOT rely on contamination parameter for threshold — tune explicitly.
    """
    model = IsolationForest(
        n_estimators=200,
        contamination="auto",  # auto: does not use contamination for threshold
        random_state=42,
        n_jobs=-1,
    )
    model.fit(X_train)

    # Score labeled set and find threshold that achieves target FPR
    scores = model.score_samples(X_labeled)  # lower = more anomalous

    normal_scores = scores[y_labeled == 0]
    # At target_fpr, the threshold is the (fpr * 100)th percentile of normal scores
    # i.e., only top-fpr fraction of normal instances score below threshold
    threshold = float(np.percentile(normal_scores, target_fpr * 100))

    tp = ((scores[y_labeled == 1] < threshold)).sum()
    fp = ((scores[y_labeled == 0] < threshold)).sum()
    recall = tp / max((y_labeled == 1).sum(), 1)
    actual_fpr = fp / max((y_labeled == 0).sum(), 1)

    print(f"Threshold: {threshold:.4f}")
    print(f"Recall: {recall:.4f}, Actual FPR: {actual_fpr:.4f} (target: {target_fpr:.4f})")
    return model, threshold
```

### 4.3 Autoencoder Trained on Leaky "Normal" Data — Broken Then Fixed

```python
# BROKEN: Training autoencoder on "normal" data that includes slow memory leaks
# A memory leak growing 0.1% per hour looks "normal" over any single hour
# Autoencoder learns to reconstruct the slowly-growing pattern as normal
# When leak accelerates (0.5% per hour), score stays low — missed

import torch
import torch.nn as nn
import numpy as np
from typing import Optional


def train_autoencoder_broken(
    normal_data: np.ndarray,  # BUG: contains slow drift that is actually anomalous
    epochs: int = 100,
) -> nn.Module:
    """Broken: training data includes gradual drift patterns labeled as 'normal'."""
    model = MetricAutoencoder(input_dim=normal_data.shape[1])
    optimizer = torch.optim.Adam(model.parameters(), lr=1e-3)
    X = torch.FloatTensor(normal_data)

    for epoch in range(epochs):
        model.train()
        recon = model(X)
        loss = nn.MSELoss()(recon, X)
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()

    return model  # will not detect slow memory leaks it was trained on


# FIX: Detrend training data before autoencoder training
# CUSUM is better suited for drift; Autoencoder for sudden structural changes
# Autoencoder trains on STL residuals (seasonal + trend removed), not raw metrics

def train_autoencoder_on_residuals_correct(
    raw_data: np.ndarray,  # (T, num_metrics) raw metric time series
    seasonal_period: int = 1440,  # 1440 * 1-min intervals = 1 day
    epochs: int = 100,
) -> tuple[nn.Module, float]:
    """
    Train autoencoder on STL residuals to isolate structural anomalies
    from trend and seasonal components. Autoencoder learns 'normal' residual
    patterns, not 'normal' levels.
    """
    from statsmodels.tsa.seasonal import STL

    residuals = np.zeros_like(raw_data)
    for i in range(raw_data.shape[1]):
        try:
            stl = STL(raw_data[:, i], period=seasonal_period, robust=True)
            result = stl.fit()
            residuals[:, i] = result.resid
        except Exception:
            residuals[:, i] = raw_data[:, i] - raw_data[:, i].mean()

    # Normalize residuals per feature (z-score)
    residual_mean = residuals.mean(axis=0)
    residual_std = residuals.std(axis=0) + 1e-8
    normalized = (residuals - residual_mean) / residual_std

    model = MetricAutoencoder(input_dim=normalized.shape[1])
    optimizer = torch.optim.Adam(model.parameters(), lr=1e-3)
    X = torch.FloatTensor(normalized)

    for epoch in range(epochs):
        model.train()
        recon = model(X)
        loss = nn.MSELoss()(recon, X)
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()

    # Compute reconstruction threshold from training data (p99 of reconstruction error)
    model.eval()
    with torch.no_grad():
        train_recon = model(X)
        train_errors = ((train_recon - X) ** 2).mean(dim=1).numpy()
    threshold = float(np.percentile(train_errors, 99))

    return model, threshold
```

---

## 5. Design Decisions & Tradeoffs

### 1. Layered Detection Pipeline (Fast Path + Slow Path)

Fast path (< 5 seconds): 3-sigma rule on rolling z-score catches gross anomalies immediately. Slow path (< 60 seconds): Isolation Forest and Autoencoder run on 15-minute feature windows. Rationale: 3-sigma catches obvious spikes cheaply; ML models catch subtle patterns (gradual drift, multivariate anomalies) that statistics miss.

### 2. STL Decomposition for Seasonal Adjustment

Cloud metrics are highly seasonal (daily/weekly cycles). Running anomaly detection on raw values generates false positives every morning when CPU naturally rises. STL decomposes:
- Trend: long-term drift (retraining signal)
- Seasonal: expected periodic pattern (subtracted before detection)
- Residual: true anomaly signal

Anomaly detection runs on the residual, eliminating seasonal false positives.

### 3. Isolation Forest as Primary Unsupervised Detector

No labeled anomaly dataset exists at ingest time. Isolation Forest requires no labels, is fast at inference (O(log n) per sample), handles high-dimensional feature vectors, and produces interpretable anomaly scores. Contamination parameter = 0.01 (expect 1% anomalies). Retrained weekly on last 30 days of normal behavior.

### 4. Autoencoder for Novel Pattern Detection

Trained exclusively on normal traffic. High reconstruction error signals an unknown anomaly pattern. Threshold set at 99th percentile of reconstruction error on validation normal data. Catches correlated multi-metric anomalies (e.g., memory leak pattern: memory up + GC time up + latency up) that univariate detectors miss.

### 5. Alert Correlation via Metric Graph

When 200 metrics spike simultaneously (e.g., host failure), naive detection fires 200 alerts. Correlation layer builds a similarity graph on anomaly timestamps and scores. Connected components with > 3 co-occurring anomalies are grouped into one incident. The reduction is not a fixed percentage — it is 1 - (incidents / raw alerts), so it scales with how correlated the event is: a single host failure firing 200 alerts collapses to 1 (99.5%), while a scattered mix of independent anomalies collapses hardly at all. Size the win from your own incident distribution.

```mermaid
sankey-beta
10000 raw alerts,Timestamp grouping,10000
Timestamp grouping,Correlated incident,1
Timestamp grouping,Suppressed duplicates,9999
```

During an AZ-down event, connected-component grouping on anomaly timestamps collapses ~10,000 individual metric alerts into a single incident — a 99.99% reduction in that scenario, which is what keeps on-call engineers from drowning in duplicates. A correlated blast radius is the best case for this technique, not the average case.

### 6. CUSUM for Slow Drift Detection

CUSUM (Cumulative Sum Control Chart) detects gradual drift that 3-sigma misses (each individual point is within bounds, but the cumulative direction is clearly anomalous). Critical for detecting memory leaks, slow disk degradation, and traffic migration patterns.

<!-- clip small-shift-piles-up -->

```mermaid
xychart-beta
    title "CUSUM catches drift 3-sigma misses (+0.6 sigma drift, k=0.5, h=5)"
    x-axis ["0 min", "10", "20", "30", "40", "50"]
    y-axis "Detection statistic" 0 --> 6
    line "CUSUM" [0, 1, 2, 3, 4, 5]
    bar "drift per point (sigma)" [0.6, 0.6, 0.6, 0.6, 0.6, 0.6]
```

Each point sits only 0.6 sigma above baseline (bars) — nowhere near the 3-sigma trip line — yet CUSUM adds 0.1 per step and crosses its h=5 threshold after ~50 minutes (line), catching the sustained drift a point rule never would.

**Tradeoff summary:**

| Decision | Chosen Approach | Alternative | Reason for Choice |
|----------|----------------|-------------|------------------|
| Primary detector | Isolation Forest | One-class SVM | IF is O(log n) inference vs O(n) for OCSVM; scales to 100K metrics/sec |
| Seasonal adjustment | STL decomposition | Prophet | STL is a Loess smoother with no parameter fitting, so it is far cheaper per series than Prophet's Bayesian curve fit — benchmark the ratio on your own series rather than assuming a fixed multiple; Prophet is better for long-horizon forecasting |
| Drift detection | CUSUM | ADWIN | CUSUM is simpler to tune; ADWIN better for concept drift in non-stationary series |
| Ensemble method | Max score | Weighted average | Max score is conservative (high recall); weighted average gives more false positives |
| Alert grouping | Timestamp proximity graph | ML-based clustering | Proximity is deterministic and debuggable; ML clustering adds latency |
| Storage (hot) | InfluxDB | TimescaleDB | InfluxDB purpose-built for time series; TimescaleDB better for SQL join requirements |
| Training cadence | Weekly retrain + online CUSUM | Continuous learning | Weekly retrain prevents concept drift without training instability |

### False Positive Control Strategy

The 0.1% FPR target is achieved through defense in depth (the relative contribution of each layer is workload-specific — measure it by ablating one layer at a time, do not assume a split):
1. Seasonal adjustment (STL) removes the false positives caused by daily and weekly cycles, which on a strongly seasonal fleet is the single largest source
2. Threshold calibration: Isolation Forest contamination=0.01 tuned on 30-day baseline
3. Alert deduplication: 5-minute cooldown prevents alarm storms
4. Correlated alert grouping: co-occurring anomalies grouped into one incident

Thresholds such as `contamination=0.01` and the autoencoder's p99 cutoff are calibration choices: they turn a score into an alert rate. Tune them against labelled alerts the same way a classifier threshold is tuned; see [Model Calibration and Thresholding](./cross_cutting/model_calibration_and_thresholding.md).

---

## 6. Real-World Implementations

**Twitter (Seasonal Hybrid ESD, open source):** Twitter's `AnomalyDetection` R package (GitHub `twitter/AnomalyDetection`, archived in 2021) is built to be robust "in the presence of seasonality and an underlying trend". Its algorithm, Seasonal Hybrid ESD (S-H-ESD), combines time-series decomposition with robust statistics (the median together with the generalized ESD test), and uses piecewise approximation for long series such as 6 months of minutely data. The README names system metrics after a software release as a use case. It is the same decompose-then-test structure as the STL residual path in §5, with a robust test in place of 3-sigma.

**Amazon CloudWatch (managed anomaly bands):** CloudWatch anomaly detection trains a model per metric and statistic on up to two weeks of data, models trend plus hourly, daily and weekly patterns, and produces a band of expected values that alarms compare against. It lets you exclude time periods, such as deployments, from training. That feature is the managed form of the lesson in §9 Failure 2: planned events must not train the baseline.

**Isolation Forest (the primary detector):** Liu, Ting and Zhou, "Isolation Forest" (ICDM 2008), isolate points with random axis-aligned splits; anomalies need fewer splits, so a short average path length is a high anomaly score. The paper's small subsample size (256) is also scikit-learn's default `max_samples` cap, which is why the weekly retrain in §10 takes minutes of compute.

---

## 7. Technologies & Tools

| Component | Purpose | Key Parameters |
|-----------|---------|----------------|
| Apache Kafka | Metric ingestion buffer | 8 partitions, 3 replicas, 7-day retention |
| Apache Flink | Streaming feature extraction | 15-min tumbling windows, parallelism=32 |
| STL Decomposition | Seasonal adjustment | period=1440 (daily), robust=True |
| 3-Sigma Rule | Fast path: gross spike detection | threshold=3.0 sigma |
| CUSUM | Slow drift detection | k=0.5, h=5.0 sigma |
| Isolation Forest | General unsupervised anomaly detection | n_estimators=200, contamination=0.01 |
| Autoencoder | Novel pattern / multivariate detection | 10->64->32->8 bottleneck, MSE threshold at p99 |
| Prophet | Seasonal baseline forecasting (optional) | weekly + daily seasonality |
| InfluxDB | Hot metric storage | 30-day retention, 100K writes/sec |
| Redis | Anomaly score cache | 5-min TTL, eliminates redundant scoring |
| PostgreSQL | Alert history and suppression state | cooldown tracking per metric/host |

---

## 8. Operational Playbook

Feature drift and detector health are monitored below with the PSI mechanics from [Drift Monitoring and Retraining](./cross_cutting/drift_monitoring_and_retraining.md). A new detector version runs in shadow first and is promoted only if its alert set matches or beats the current one on labelled alerts and injected anomalies, the same discipline as [Experimentation and Online Evaluation](./cross_cutting/experimentation_and_online_evaluation.md).

### Metrics That Drift Fastest

```
Feature / Signal                  Drift rate   Reason
──────────────────────────────────────────────────────────────────────────
CPU utilization baseline          High         New deployments change service behavior
Request rate patterns             High         Product launches, viral events, seasonality
Memory leak rate (slow drift)     Moderate     Appears as gradual increase; often weeks
STL seasonal component            Moderate     Business hours shift with timezone, seasons
Disk I/O patterns                 Moderate     Database growth, new indexes, vacuum jobs
Error rate baseline               High         Code deployments change error behavior
Network traffic distribution      Moderate     CDN routing changes, new services launch
GC pause frequency (JVM)          Low          Changes with heap growth or GC tuning
```

### PSI Monitoring for Anomaly Detection Features

```python
# PSI monitoring for anomaly detection input feature distributions
FEATURE_PSI_THRESHOLDS = {
    "cpu_utilization_mean": 0.20,      # high drift expected from deployments
    "request_latency_p99": 0.15,       # medium: changes with traffic mix
    "memory_utilization_trend": 0.10,  # low: gradual change is the signal
    "error_rate": 0.20,                # high: deployment-driven changes
    "isolation_forest_score": 0.15,    # model output drift = model needs retraining
    "autoencoder_recon_error": 0.15,
}

# Meta-monitoring: monitor the anomaly detector outputs themselves
DETECTOR_HEALTH_METRICS = {
    "alert_volume_hourly": {
        "baseline": 120,        # alerts/hour baseline
        "upper_alert_multiplier": 5.0,   # 5x baseline = alert storm
        "lower_alert_multiplier": 0.2,   # 80% below baseline = missed detections?
    },
    "mean_score_per_metric": {
        "drift_threshold": 0.20,   # PSI on isolation forest scores
    },
    "false_positive_rate": {
        "target": 0.001,           # 0.1% FPR
        "alert_upper": 0.005,      # 5x target triggers retraining
    },
}
```

### Retraining Triggers and Cadence

```
Cadence        Trigger                                    Action
──────────────────────────────────────────────────────────────────────────────
Weekly         Scheduled                                   Isolation Forest + Autoencoder retrain
Monthly        Scheduled                                   CUSUM parameter grid search
Triggered      Alert volume > 5× baseline (1 hour)        Alert storm: raise thresholds + investigate
Triggered      Alert volume < 0.2× baseline (1 hour)      Missed detections: lower thresholds + audit
Triggered      PSI > 0.20 on any top-5 feature            Feature drift: trigger Isolation Forest retrain
Triggered      Major infrastructure change (deployment,   Put detection in observation mode (2x threshold)
               migration, new service)                     for 7 days; collect data; retrain
Triggered      Labeled FPR > 0.5% (weekly precision audit)Emergency threshold recalibration
Triggered      Synthetic anomaly injection recall < 95%   Recall regression: investigate + retrain
Quarterly      Scheduled                                   Full system evaluation with synthetic
                                                           anomalies across all scenario types
```
### Incident runbooks

**Runbook 1 — Alert volume over 5x baseline for an hour (alert storm):** find the host population producing the alerts. If it matches a migration or maintenance event (§9 Failures 1-2), put that population in observation mode (2x thresholds, 5-sigma only) and reset CUSUM state.

**Runbook 2 — Alert volume below 0.2x baseline for an hour:** assume missed detections, not a quiet fleet. Check Kafka consumer lag and Flink health first (§9 Failure 3), then run a synthetic-anomaly injection to measure recall.

**Runbook 3 — Kafka lag above 1.5M messages (15 s of delay):** scale Flink task managers; if STL is the CPU hot spot, fall back to the precomputed seasonal baseline.

**Runbook 4 — Synthetic-anomaly recall below 95%:** check the contamination setting and thresholds (§4.2) and the composition of the last training window (§4.3), then retrain.

---

## 9. Common Pitfalls & War Stories


### Failure 1: Autoencoder Reconstruction Threshold Set Too Low During Traffic Migration

**What failed:** A major infrastructure migration moved 40% of the fleet from bare-metal to containerized workloads. Containerization changed CPU utilization patterns significantly: containers showed higher micro-burst frequency (10-100ms bursts every few seconds) and lower sustained utilization. The Autoencoder had been trained on bare-metal telemetry only and had not seen this pattern. Its reconstruction error for container metrics was consistently above the p99 training threshold, triggering 47,000 alerts over 8 hours. On-call engineers were overwhelmed; true incidents were buried in false positives and went undetected for 3 hours.

**Detection:** Alert volume spike to 5,800/hour (baseline: 120/hour) triggered an alert-volume anomaly detector (meta-monitoring). Time-to-detect the threshold problem: 25 minutes after alert storm began.

**Recovery steps:**
1. Immediately disabled Autoencoder detection for containerized hosts, reverting to 3-sigma + CUSUM only.
2. Collected 7 days of container telemetry, trained a separate Autoencoder on container patterns.
3. Deployed infrastructure-type conditional: Autoencoder model routing based on host_type label (bare-metal vs container).
4. Added pre-deployment validation: when training data composition changes by > 20% in any infrastructure category, flag for human review before deploying the new model.

**Prevention:** Infrastructure migration events trigger automatic "observation mode" for anomaly detection: increase thresholds by 2x, disable all except 5-sigma detection, collect new-environment data for 7 days, then retrain and validate before returning to normal sensitivity.

---

### Failure 2: CUSUM Accumulated State Not Reset After Scheduled Maintenance Windows

**What failed:** A 4-hour maintenance window caused legitimate CPU spikes (deployments, restarts, health checks) across 2,000 hosts. CUSUM's cumulative sum accumulated a large positive value during the maintenance window. When maintenance ended and systems returned to normal, CUSUM's internal state was already far above the alarm threshold — it interpreted the end-of-maintenance return to normal as a continuation of an anomaly. CUSUM was stuck in "alarming" state for 6 hours after maintenance ended, suppressing legitimate alerts for new anomalies that occurred post-maintenance.

**Detection:** On-call engineers noticed CUSUM was still generating alerts for metrics that had clearly returned to normal (visual inspection on Grafana). Time-to-detect: 2 hours after maintenance window ended.

**Recovery steps:**
1. CUSUM state is now reset to zero at the start and end of scheduled maintenance windows (maintenance window metadata from the CMDB is streamed to the anomaly detection service via Kafka).
2. Added a "maintenance mode" where 3-sigma fast path still runs (for catching real failures during maintenance) but CUSUM and Autoencoder are paused.
3. Added automatic CUSUM state audit: if CUSUM state remains above 0.8× threshold for > 1 hour after an alert fires, and the raw metric has returned to baseline, force a CUSUM reset.

**Prevention:** Integrate with the deployment and maintenance scheduling system. Any event tagged as "planned maintenance" automatically triggers anomaly detector state reset at event start and end.

---

### Failure 3: Kafka Consumer Lag Causing 60-Second Detection Delay to Inflate to 8 Minutes

**What failed:** The Flink streaming job processing metric data from Kafka fell behind during a traffic spike. Processing rate dropped to 80K messages/sec — 20% below the 100K/sec ingestion rate — because STL decomposition was CPU-bound. Lag accumulated at the 20K/sec deficit: after 30 minutes it had reached 20K × 1,800 s = 36M messages, and at the 80K/sec drain rate that is 36M / 80K = ~7.5 minutes behind real time. (A 5% deficit, as an earlier version of this write-up assumed, only produces ~1.6 minutes of lag in 30 minutes — nowhere near an SLA breach. The size of the deficit, not its existence, is what turns lag into an incident.) The 60-second SLA was violated for 2 hours, and two real infrastructure incidents were detected after their cascade had already caused user-visible impact.

**Detection:** Convert lag to delay before you set a threshold: at 100K metrics/sec, 100K messages of lag is only ~1 second of data, so the old "100K messages = 30-second delay" alert was mis-scaled by 30x and fired far too late relative to its label. A genuine 30-second delay is ~3M messages. Time-to-detect the lag: 8 minutes. Time-to-detect that detection was delayed: after the fact, from post-mortem.

**Recovery steps:**
1. Profiled Flink job: STL decomposition consumed 70% of CPU. Moved STL to a daily precompute (deseasonalized baseline computed offline), replacing the streaming STL with a simple baseline subtraction using the precomputed seasonal component. STL streaming CPU dropped from 70% to 15%.
2. Re-derived the lag alert from the delay it is meant to represent: 1.5M messages = 15 seconds of data at 100K/sec. Alerts are now defined in seconds-of-delay and converted to a message count from the measured ingestion rate, so they stay correct when the rate changes.
3. Enabled Flink autoscaling: task managers scale from 32 to 64 when lag exceeds 1.5M messages (15 seconds).

**Prevention:** Processing throughput must be >= 1.3× peak ingestion rate (30% headroom) measured on the 99th percentile of historical ingestion spikes. This is validated quarterly with a load test.

---

## 10. Capacity Planning

### Training Compute Requirements

```
A 15-minute tumbling window yields 96 windows/day, not 2,880 — 2,880 is the number
of windows one metric accumulates over the whole 30-day training window.

Isolation Forest Weekly Retrain:
  Dataset: 30-day rolling window × 100K metrics × 15-min windows
  = 100K metrics × 96 windows/day × 30 days = 288M samples (subsample 1% = 2.88M)
  Hardware: c5.4xlarge (16 vCPU, 32GB RAM) at $0.68/hr
  Duration: budget a 3-hour batch window, not 3 hours of compute. With
    max_samples=256 and n_estimators=200 each tree is built from 256 rows, so the
    sklearn fit over 2.88M 10-dim samples is a matter of minutes with n_jobs=-1;
    the window covers feature extraction, the S3 read and scoring the full set.
  Cost: $0.68/hr × 3hr = $2.04/run; at ~4.33 runs/month = ~$8.84/month
    (the padding is worth ~$6/month, which is why nobody tunes it)

Autoencoder Weekly Retrain:
  Dataset: same 2.88M subsampled windows, each a 10-dim feature vector
    (matches MetricAutoencoder input_dim=10; the 10->64->32->8 bottleneck
     is sized for that, not for a 1024-dim input)
  Hardware: 1× A10G GPU (g5.xlarge) at $1.006/hr
  Duration: 4 hours (early stopping typical at epoch 50)
  Cost: $1.006/hr × 4hr = $4.02/run; at ~4.33 runs/month = ~$17.42/month

CUSUM Parameters Re-optimization (monthly):
  Grid search over k ∈ [0.25, 0.5, 1.0] × h ∈ [3, 5, 7] on labeled anomaly set
  CPU-only: 1 hour on c5.2xlarge at $0.34/hr
  Cost: $0.34/month ≈ negligible

Total monthly training cost: ~$27 (a weekly job runs ~4.33 times a month)
```

### Serving Infrastructure

```
Flink Streaming (feature extraction):
  100K metrics/sec, 15-minute tumbling windows
  32 task managers (c5.xlarge, 4 vCPU each): 3,125 metrics/task manager
  Cost: 32 × $0.17/hr = $5.44/hr = ~$3,917/month

Anomaly Scoring Service:
  Two very different rates — do not conflate them:
    fast path (3-sigma, CUSUM) runs per data point: 100K scores/sec
    slow path (Isolation Forest, Autoencoder) runs per 15-min window:
      100K metrics / 900 sec = ~111 window scores/sec
  3-sigma and CUSUM: in-process, no additional infrastructure
  Isolation Forest: serialized model loaded in-memory (100MB), 10ms per batch of 1K
    = 100K window scores/sec per core — ~900x the required 111/sec
  Autoencoder: GPU inference, 1× g5.xlarge at ~50K samples/sec is likewise far
    above the 111/sec the slow path needs; it is sized for burst re-scoring
  Cost: 1 × $1.006/hr = ~$724/month

InfluxDB Cluster:
  6-node cluster (r5.2xlarge, 64GB RAM): 100K writes/sec, 4.14TB hot storage
  Cost: 6 × $0.504/hr = $3.03/hr = ~$2,182/month of EC2
  Caveat: the open-source InfluxDB editions are single-node. Horizontal clustering
  is a commercial (Enterprise / Cloud Dedicated) capability, so the $2,182 above is
  the compute line only — budget licensing separately, or the "cluster expansion
  from 6 to 12 nodes" in Year 3 is not a purchase you can actually make on OSS.

Redis (anomaly score cache, 5-min TTL):
  100K active metrics × 500B per score = 50MB working set
  1× r5.large: trivially small
  Cost: $0.126/hr = ~$91/month

PostgreSQL (alert history + suppression):
  Alert volume: 120/hr baseline (matches DETECTOR_HEALTH_METRICS), 50GB/year
    including per-alert scoring context and suppression state
  1× r5.large: adequate
  Cost: $0.126/hr = ~$91/month

Kafka Cluster:
  10MB/sec ingestion, 7-day retention = 6TB
  5-broker cluster (kafka.m5.2xlarge)
  Cost: ~$600/month

Total monthly serving infrastructure: ~$7,605
```

---

## 11. Interview Discussion Points

**Q: How do you handle a new metric with no historical baseline?**
**Short:** Watch it for 24 hours with only a conservative 5-sigma rule, fit CUSUM and Isolation Forest next, and add the autoencoder and STL after 7 days, suppressing all but extreme alerts meanwhile.
A: Cold start problem. Apply a 24-hour observation window collecting data before enabling ML detectors. During the window, use only conservative 5-sigma rule on rolling z-score. After 24 hours, fit CUSUM and Isolation Forest on collected data. After 7 days, enable Autoencoder and STL. New metrics are tagged as "bootstrapping" and alerts are suppressed except for extreme deviations.

**Q: How do you prevent the model from treating a new normal as anomalous?**
**Short:** Let CUSUM rebase after a sustained 6-hour shift and retrain Isolation Forest and the autoencoder weekly on the last 30 days, so a lasting shift becomes the baseline within about a week.
A: Concept drift. CUSUM resets its baseline when cumulative drift persists for > 6 hours (sustained shift, not a spike). Isolation Forest is retrained weekly on last 30 days — new normal is included after 1 week. Autoencoder threshold is recalculated on the validation set at each weekly retrain. The key insight: drift changes the baseline gradually; the model must relearn the baseline without forgetting extreme values are still anomalous.

**Q: How do you handle correlated metrics causing alert storms during incidents?**
**Short:** Group anomalies that co-occur within 30 seconds, apply a 5-minute cooldown per metric, and attribute each group to a shared host or AZ, turning ~10,000 alerts into one incident.
A: Three layers. First, timestamp-proximity grouping collapses co-occurring anomalies within 30 seconds into one incident. Second, 5-minute cooldown suppresses repeat alerts per metric. Third, graph analysis identifies common infrastructure ancestor (same host, same AZ) and attributes all anomalies to one root incident. During a large incident (entire AZ down), this reduces 10,000 individual metric alerts to 1 incident with severity proportional to the count of affected metrics.

**Q: How would you evaluate detection quality without ground truth labels?**
**Short:** Measure precision by labelling ~500 alerts a week, recall by injecting synthetic anomalies, and watch alert volume and the alert-to-incident ratio for drift.
A: Multi-pronged evaluation. Precision: manually label a sample of 500 alerts per week (15 minutes of on-call engineer time) — track precision@500. Recall: inject synthetic anomalies (chaos engineering: CPU spike, memory leak simulation) and measure detection rate and latency. Drift: track alert volume over time — sudden increase suggests model drift or changed system behavior. False positive rate: track alert-to-incident ratio; alerts that are acknowledged and marked "not an issue" count as false positives.

**Q: Why Isolation Forest over supervised methods like XGBoost on labeled data?**
**Short:** Labels are scarce and go stale as infrastructure changes, while Isolation Forest needs no labels and refits weekly; supervised models are a second pass for known, labelled failure modes.
A: Label scarcity and distribution shift. In infrastructure monitoring, well under 1% of metric windows are true anomalies — the contamination=0.01 setting used above is a deliberately conservative upper bound on that rate, and the 0.1% figure in the FPR target is the *alerting* budget, not the true anomaly prevalence. Confusing the two is how contamination gets set to 0.001 and recall silently collapses (see §4.2). Collecting enough labels for supervised training requires months of on-call annotation. Worse, infrastructure changes monthly — labeled anomalies from Q1 (memory leak in old service) may not represent Q3 anomalies. Isolation Forest adapts to whatever "normal" is in the last 30 days. Supervised methods are used as a second pass when labels accumulate for specific known failure modes (e.g., "database connection pool exhaustion" pattern).

**Q: How do you detect anomalies in multivariate metric correlations, not just individual metrics?**
**Short:** Train an autoencoder on joint per-host vectors, track drift in pairwise metric correlations, or model services as a graph, so unusual combinations of individually normal values surface.
Single-metric detectors miss anomalies where each individual metric appears normal but their joint behavior is unusual. Example: CPU utilization at 70% and network I/O at 50% are both normal individually, but their simultaneous occurrence at 2 AM on a Sunday is unusual. Three approaches: (1) Multivariate Autoencoder: train on joint feature vectors of correlated metrics per host (e.g., [cpu, memory, network, disk] as a 4-dim vector). The autoencoder learns the joint normal distribution; unusual combinations produce high reconstruction error even if each dimension is individually normal. (2) Correlation drift detection: compute pairwise Pearson correlation between related metrics (e.g., request_count vs CPU) on a rolling basis. A sudden change in correlation (from 0.9 to 0.2) indicates a structural change worth investigating. (3) Graph-based anomaly: model services as nodes, metric correlations as edges. Anomaly if a node's correlation profile with its neighbors changes significantly.

**Q: How does the CUSUM algorithm detect gradual drift versus the 3-sigma rule?**
**Short:** 3-sigma tests each point alone, so it misses a steady +0.6 sigma drift; CUSUM sums the excess over a slack k and alarms when the sum passes h, catching that drift in ~50 steps.
The 3-sigma rule computes the z-score of the current value against the rolling mean and standard deviation, z = (x - mu) / sigma, so it detects point anomalies but is blind to gradual drift: a run of points each 0.6 sigma above the mean never trips it, even though together they are a large sustained shift. CUSUM accumulates evidence instead: S_t = max(0, S_{t-1} + (x_t - mu) / sigma - k), where k is the allowed slack (typically 0.5) and the alarm fires when S_t exceeds h (typically 5). Points below mu + k sigma drain S_t back toward 0, so noise does not accumulate. For a sustained +0.6 sigma drift each step adds 0.6 - 0.5 = 0.1, so CUSUM alarms after h / 0.1 = 50 steps (50 minutes at one point per minute), while 3-sigma never alarms. Run both: 3-sigma for spikes, CUSUM for drift, and reset CUSUM state around planned maintenance (§9 Failure 2).

**Q: How do you build an anomaly detection system that supports multi-tenancy (different teams with different baselines)?**
**Short:** Cluster services by behaviour and train per cluster, calibrate thresholds per service on its own 30 days, share seasonal decomposition, and let teams shift their own sensitivity.
Infrastructure monitoring at scale serves hundreds of teams with different baseline behaviors. Single global models fail: what is anomalous for the checkout service is normal for the batch processing service. Multi-tenancy design: (1) Per-service-type models: cluster services by behavior profile (web APIs, batch jobs, databases, streaming) using k-means on feature vector statistics. Train separate Isolation Forest and Autoencoder models per cluster (4-8 clusters). (2) Per-service thresholds: the Isolation Forest score distribution varies by service. Calibrate the decision threshold independently per service using its own 30-day historical data. (3) Shared seasonal decomposition: STL decomposition of the seasonal component is reusable across services if they share the same time zone and business hour patterns. (4) Team-configurable sensitivity: expose a sensitivity parameter (low/medium/high) that shifts the Isolation Forest decision threshold by ±1 sigma, letting teams tune their own alert sensitivity without affecting others.

**Q: How would you design anomaly detection for a metric that has no normal state (e.g., error count that should always be near zero)?**
**Short:** Use a minimum-count threshold, a Poisson test against a 7-day rate, or CUSUM on errors per 1,000 requests, since z-scores are undefined or explode when the baseline is ~0.
Metrics with near-zero baseline (error counts, exception rates, 5xx error rates) require a different approach than typical mean-reversion metrics. Problems with standard z-score: if the mean is 0 and std is 0, the z-score is undefined; if std is 0.001, any count above 0 is thousands of sigma. Solutions: (1) Threshold-based detection: any non-zero value triggers an alert, with a minimum threshold (e.g., > 5 errors in 5 minutes) to suppress noise. (2) Poisson distribution test: model error counts as Poisson(lambda) where lambda is estimated from the last 7 days. Use a Poisson exact test: P(count >= observed | lambda). Flag if p-value < 0.001. This accounts for natural variability in rare events without being confused by zero baseline. (3) Rate change detection: instead of absolute count, compute errors_per_1000_requests. This metric has a meaningful mean even when counts are low and is insensitive to traffic volume changes. Apply CUSUM on the rate.

**Q: How do you measure the recall of an anomaly detection system in production where ground truth is rare and expensive?**
**Short:** Inject ~10 synthetic anomalies a week, check that every user-impacting incident had an alert within 5 minutes, and keep permanent honeypot metrics that must always alarm.
Ground truth labeling for anomaly detection is expensive: on-call engineers manually reviewing 500 alerts/week is the maximum sustainable budget. Three complementary recall measurement methods: (1) Injected synthetic anomalies (chaos engineering): schedule controlled experiments — inject a CPU spike to 95%, simulate a memory leak growing 2% per hour, kill and restart a service. Measure what fraction of these known anomalies are detected within 60 seconds. Run 10 synthetic anomalies per week; target recall > 95%. (2) Post-hoc incident coverage: for every production incident that caused user impact (tracked in PagerDuty), check whether the anomaly detection system fired an alert within 5 minutes of the incident start. Track "incident coverage rate" — what fraction of production incidents had a preceding anomaly alert. (3) Honeypot metrics: inject fake metrics that simulate known failure patterns (a metric that always increases 1% per hour, simulating a memory leak) permanently in the metric stream. These honeypot anomalies must always be detected; failure to detect = recall regression.

**Q: Why exclude deployments and maintenance windows from the data a detector trains on?**
**Short:** Planned events are not normal behaviour: training on them widens the normal band and inflates stateful detectors such as CUSUM, so real anomalies afterwards are missed.
A 4-hour maintenance window full of restarts teaches Isolation Forest and the autoencoder that restart-shaped metrics are normal, and leaves CUSUM's cumulative sum far above its threshold when the window ends (§9 Failure 2). Stream planned-event metadata from the change system, mask those windows out of the training set, pause the drift detectors during them while keeping the 3-sigma fast path on, and reset detector state at the start and end. Managed products build the same control in: CloudWatch anomaly detection lets you exclude time periods such as deployments from model training (§6).
