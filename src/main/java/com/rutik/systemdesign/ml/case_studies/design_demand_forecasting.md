# Design a Demand Forecasting System (Retail Scale)
## Intuition

> Retail demand forecasting is a weather service for shopping. It issues 10 billion small local forecasts, one per product per store, each noisy on its own. They must still add up to correct national totals and be honest about their uncertainty, because orders go out two weeks before anyone knows the answer.

**Key insight:** the unit of learning is the population, not the series. Ten billion series cannot each get a model, and most have too little history to support one. A single global LightGBM learns shared seasonality, promotion lift and price response across all of them. The hard parts are the data contracts around that model: no feature may use information from after the forecast origin (§9 Failure 1), promotions must be inputs rather than noise, stockouts censor the labels, and the hierarchy must reconcile.

Mental model: lag, rolling, calendar, promotion and price features feed one global model per quantile (P10, P50, P90). MinT reconciliation makes the hierarchy add up, and three consumers read the result: weekly ordering, daily logistics and hourly pricing.

Why this system exists: forecast error costs money in both directions. Over-forecasting a quarter by 38% wrote down $180M of inventory in §9 Failure 1; under-forecasting shows up as empty shelves and lost sales that the sales data then hides.

<!-- clip empty-shelf-hides-demand -->

---

## 1. Requirements Clarification

Design a demand forecasting system for a large retailer with 1 million products (SKUs) across 10,000 stores — producing 10 billion individual time series. Forecasts feed three downstream systems: inventory ordering (weekly horizon, ordered 2 weeks in advance), logistics planning (daily horizon, truck routing and warehouse staffing), and dynamic pricing (hourly horizon, markdown decisions). The system must handle strong seasonality (Christmas, Black Friday, back-to-school), promotional lift (a 50% price cut can 10x demand), holiday effects, new product cold start (no history), and product discontinuations. Target: weighted mean absolute error (WMAE, as a share of sales) below 15% and weighted RMSSE below 1.0 (Kaggle M5 competition benchmark).

### Functional Requirements
- Produce weekly unit-sales forecasts for all 1M SKU × 10K store combinations
- Support promotional scenarios: what-if forecasting for planned promotions
- Handle cold start: new products with < 4 weeks of sales history
- Hierarchical consistency: store forecasts sum to district, district to national
- Batch processing: all forecasts refreshed weekly; high-priority SKUs daily

### Non-Functional Requirements
- Scale: 10 billion time series (1M SKUs * 10K stores), practical via global model
- Latency: full weekly refresh in < 4 hours (batch), single SKU forecast < 200ms (API)
- Accuracy: WMAE < 15%, WRMSSE < 1.0 on held-out test set
- Coverage: 99.9% of SKU-store pairs receive a forecast even without history (cold start)
- Retraining: weekly full retrain + daily incremental update for new sales data

### Out of Scope
- Price optimization (uses forecasts as input)
- Store replenishment logic (consumes forecasts)
- Real-time point-of-sale integration (daily batch suffices)

---

## 2. Scale Estimation

| Quantity | Derivation | Result |
|---|---|---|
| Potential series | 1M SKUs x 10K stores | 10B SKU-store pairs |
| Weekly training rows | 8 weeks x ~9M pairs with recent sales | ~72M rows, ~14.4 GB at ~200 B/row |
| Values per weekly refresh | 10B pairs x 3 quantiles | 30B, ~2.1M writes/s across the 4-hour window |
| Single-SKU API | requirement and planning-peak load | < 200 ms at ~1,000 concurrent requests |
| Sales history in S3 | 10B x 52 weeks x 200 B | ~104 TB |

The third row, not training, is the batch bottleneck: one model trains on 72M rows in about 3 hours, but writing 30B forecast values is what sizes the export and serving stores (§10).

### Data Volume Projections

```
Year 0 (current):
  Scope: 1M SKUs × 10K stores = 10B SKU-store pairs
  Weekly training table: 72M rows (8 weeks history × 9M active SKU-store pairs)
  Row size: ~200 bytes (50 features + metadata)
  Training table: 72M × 200B = 14.4GB (fits in memory on r5.4xlarge)
  Parquet on S3 (52 weeks history): 10B × 52 × 200B = 104TB
  DynamoDB features: 10B × 1KB feature vector = 10TB (stored as S3 Parquet, DynamoDB for hot)

Year 1 (10% SKU growth):
  1.1M SKUs × 10K stores = 11B pairs
  Training table: ~15.8GB
  S3 historical: 114TB

Year 3 (50% growth + 2 new countries):
  1.5M SKUs × 15K stores = 22.5B pairs
  Training table: 14.4GB × 2.25 = ~32GB → may need distributed Spark training (GBM on Spark MLlib)
  Forecast store: DynamoDB at 22.5B × 500B forecasts = 11.25TB per week
  S3 forecast archive: 11.25TB × 52 = 585TB/year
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

    pos(["POS systems\n(daily sales)"])
    promo(["Promotions\ncalendar"])
    ext(["External\n(weather, holidays)"])
    lake["Data Lakehouse (Databricks / Spark)\nBronze raw - Silver cleaned - Gold features (Parquet, S3)"]
    feat["Feature Engineering\nlag t-7, rolling stats, time encodings,\npromo flags, price elasticity"]
    hier["Hierarchy Manager\nSKU-store to district to national\nMinT mapping"]
    model["Global LightGBM\nall SKU-store pairs, cross-learning\n500 trees, lr=0.05, ~72M rows"]
    quant["Quantile forecasts\nP10 / P50 / P90 (safety stock)"]
    point["Point forecast\ninventory ordering"]
    recon["Hierarchical Reconciliation\nMinT: store sums == national"]
    store["Forecast Store\nDynamoDB SKU lookups + S3 Parquet + REST API"]
    inv(["Inventory\nplanning"])
    log(["Logistics\nplanning"])
    price(["Pricing\nengine"])
    report(["Reporting\ndashboards"])

    pos --> lake
    promo --> lake
    ext --> lake
    lake --> feat
    lake --> hier
    feat --> model
    model --> quant
    model --> point
    hier --> recon
    quant --> recon
    point --> recon
    recon --> store
    store --> inv
    store --> log
    store --> price
    store --> report

    class pos,promo,ext,inv,log,price,report io
    class lake,store base
    class feat,hier,quant,point,recon mathOp
    class model train
```

The global LightGBM ingests POS, promotion, and external signals through the lakehouse; one cross-learning model emits quantile (safety-stock) and point (ordering) forecasts, which MinT reconciliation makes hierarchically consistent before the forecast store fans out to four downstream consumers.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    spark@{ icon: "logos:apache-spark", form: "square", label: "Databricks<br/>Spark", pos: "b", h: 44 }
    spark --> table["Feature\ntable"] --> gbm["LightGBM\nmulti-node train"] --> reg["MLflow Model\nRegistry"] --> deploy(["Deploy"])

    class table base
    class gbm train
    class reg base
    class deploy io
```

Weekly training pipeline: the full retrain runs in ~3 hours for all 10B series because one global model replaces 10B per-SKU models.

---

## 4. Component Deep Dives

Every training row is built as of its forecast origin: features, promotions and prices may only come from before that date. That is the point-in-time rule in [Feature Store and Point-in-Time Correctness](./cross_cutting/feature_store_and_point_in_time_correctness.md), and breaking it is §9 Failure 1.

### 4.1 Global Model, Walk-Forward Validation and Reconciliation


```python
from __future__ import annotations

import zlib

import numpy as np
import pandas as pd
import lightgbm as lgb
from dataclasses import dataclass
from typing import Optional
from sklearn.preprocessing import LabelEncoder


# --- Feature Engineering ---

def create_lag_features(
    df: pd.DataFrame,
    target_col: str = "units_sold",
    lags: list[int] = [7, 14, 21, 28, 56],
    group_cols: list[str] = ["sku_id", "store_id"],
) -> pd.DataFrame:
    """
    Create lag features for time series data.

    df must have columns: group_cols + ["date", target_col]

    UNITS: shift() moves by ROWS, not by calendar time. These lags are only "days"
    because the input is one row per SKU-store per day with no gaps. On daily data
    lag=7 is the same weekday last week; on WEEKLY rows the same shift(7) means
    seven WEEKS back. Resample to a dense daily grid (or convert the lag to rows
    for your own frequency) before calling this.

    IMPORTANT: df must be sorted by group_cols + date before calling this.
    Rolling/lag windows below carry the same rows-not-days caveat.
    """
    df = df.sort_values(group_cols + ["date"]).copy()

    for lag in lags:
        col_name = f"{target_col}_lag_{lag}d"
        df[col_name] = (
            df.groupby(group_cols)[target_col]
            .shift(lag)
        )

    return df


def create_rolling_features(
    df: pd.DataFrame,
    target_col: str = "units_sold",
    windows: list[int] = [7, 28, 91, 365],
    group_cols: list[str] = ["sku_id", "store_id"],
) -> pd.DataFrame:
    """
    Rolling mean, std, min, max over specified windows (in days).
    Uses shift(1) to avoid look-ahead bias: rolling stats computed from data
    up to (but not including) current day.
    """
    df = df.sort_values(group_cols + ["date"]).copy()

    for window in windows:
        grouped = df.groupby(group_cols)[target_col]
        df[f"rolling_mean_{window}d"] = (
            grouped.transform(lambda x: x.shift(1).rolling(window, min_periods=1).mean())
        )
        df[f"rolling_std_{window}d"] = (
            grouped.transform(lambda x: x.shift(1).rolling(window, min_periods=1).std().fillna(0))
        )
        df[f"rolling_max_{window}d"] = (
            grouped.transform(lambda x: x.shift(1).rolling(window, min_periods=1).max())
        )

    return df


def create_calendar_features(df: pd.DataFrame, date_col: str = "date") -> pd.DataFrame:
    """
    Create time-based features from the date column.
    Cyclical encoding (sin/cos) preserves periodicity:
      day_of_week=6 and day_of_week=0 are adjacent (Saturday -> Sunday).
    """
    df = df.copy()
    dates = pd.to_datetime(df[date_col])

    df["day_of_week"] = dates.dt.dayofweek
    df["month"] = dates.dt.month
    df["week_of_year"] = dates.dt.isocalendar().week.astype(int)
    df["quarter"] = dates.dt.quarter
    df["year"] = dates.dt.year
    df["is_weekend"] = (df["day_of_week"] >= 5).astype(int)

    # Cyclical encoding of day_of_week and month
    df["dow_sin"] = np.sin(2 * np.pi * df["day_of_week"] / 7)
    df["dow_cos"] = np.cos(2 * np.pi * df["day_of_week"] / 7)
    df["month_sin"] = np.sin(2 * np.pi * df["month"] / 12)
    df["month_cos"] = np.cos(2 * np.pi * df["month"] / 12)

    return df


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Full feature engineering pipeline. df must contain:
    sku_id, store_id, date, units_sold, price, is_on_promotion,
    promotion_discount_pct, store_state, store_size_tier, category, brand.
    """
    df = create_lag_features(df, lags=[7, 14, 21, 28, 56, 91, 365])
    df = create_rolling_features(df, windows=[7, 28, 91, 365])
    df = create_calendar_features(df)

    # Price features
    df["price_lag_7d"] = df.groupby(["sku_id", "store_id"])["price"].shift(7)
    df["price_change_pct"] = (df["price"] - df["price_lag_7d"]) / (df["price_lag_7d"] + 1e-9)

    # Category median price (relative positioning)
    cat_median = df.groupby(["category", "date"])["price"].transform("median")
    df["relative_price_vs_category"] = df["price"] / (cat_median + 1e-9)

    # Promotion interaction
    df["promo_x_discount"] = df["is_on_promotion"] * df["promotion_discount_pct"]

    # Keep rows with a missing lag (young SKU-store pairs): LightGBM handles NaN natively
    return df


# --- Global LightGBM Model ---

FEATURE_COLS = [
    # Lag features
    "units_sold_lag_7d", "units_sold_lag_14d", "units_sold_lag_21d",
    "units_sold_lag_28d", "units_sold_lag_56d", "units_sold_lag_91d",
    "units_sold_lag_365d",
    # Rolling statistics
    "rolling_mean_7d", "rolling_std_7d", "rolling_max_7d",
    "rolling_mean_28d", "rolling_std_28d", "rolling_max_28d",
    "rolling_mean_91d", "rolling_std_91d",
    "rolling_mean_365d",
    # Calendar
    "dow_sin", "dow_cos", "month_sin", "month_cos",
    "week_of_year", "quarter", "year", "is_weekend",
    # Price
    "price", "price_change_pct", "relative_price_vs_category",
    # Promotion
    "is_on_promotion", "promotion_discount_pct", "promo_x_discount",
    # Categorical (LightGBM handles natively)
    "store_state", "store_size_tier", "category", "brand",
]

CATEGORICAL_FEATURES = ["store_state", "store_size_tier", "category", "brand"]

TARGET_COL = "units_sold"


def train_lightgbm_global(
    train_df: pd.DataFrame,
    val_df: pd.DataFrame,
    quantile: Optional[float] = None,      # None = point forecast (MSE), else quantile
    n_estimators: int = 2000,
    learning_rate: float = 0.05,
    num_leaves: int = 127,
    min_child_samples: int = 20,
) -> lgb.Booster:
    """
    Train a global LightGBM model on all SKU-store pairs.

    Training rows: one row per week over the last 8 weeks for each of ~9M SKU-store pairs
    with recent sales (72M rows). The features of a row are computed on the daily history,
    up to a year back.
    Walk-forward validation: hold out the newest 4 weeks, train only on rows before them.

    quantile=None  -> point forecast (objective=mse, metric=mae)
    quantile=0.9   -> P90 for safety stock (objective=quantile, alpha=0.9)
    """
    # Encode categorical features
    le_dict: dict[str, LabelEncoder] = {}
    for cat_col in CATEGORICAL_FEATURES:
        le = LabelEncoder()
        train_df[cat_col] = le.fit_transform(train_df[cat_col].astype(str))
        val_df[cat_col] = le.transform(val_df[cat_col].astype(str).map(
            lambda x: x if x in le.classes_ else le.classes_[0]
        ))
        le_dict[cat_col] = le

    X_train = train_df[FEATURE_COLS]
    y_train = train_df[TARGET_COL].clip(lower=0)   # demand is non-negative
    X_val = val_df[FEATURE_COLS]
    y_val = val_df[TARGET_COL].clip(lower=0)

    dtrain = lgb.Dataset(
        X_train, label=y_train,
        categorical_feature=CATEGORICAL_FEATURES,
        free_raw_data=False,
    )
    dval = lgb.Dataset(
        X_val, label=y_val,
        categorical_feature=CATEGORICAL_FEATURES,
        reference=dtrain,
        free_raw_data=False,
    )

    if quantile is None:
        objective = "regression"
        metric = "mae"
    else:
        objective = "quantile"
        metric = "quantile"

    params: dict = {
        "objective": objective,
        "metric": metric,
        "num_leaves": num_leaves,
        "learning_rate": learning_rate,
        "min_child_samples": min_child_samples,
        "feature_fraction": 0.8,      # subsample 80% of features per tree
        "bagging_fraction": 0.8,      # subsample 80% of data per tree
        "bagging_freq": 1,
        "reg_alpha": 0.1,             # L1 regularization
        "reg_lambda": 0.1,            # L2 regularization
        "verbose": -1,
        "n_jobs": -1,
    }
    if quantile is not None:
        params["alpha"] = quantile    # quantile level

    booster = lgb.train(
        params,
        dtrain,
        num_boost_round=n_estimators,
        valid_sets=[dval],
        callbacks=[
            lgb.early_stopping(stopping_rounds=50, verbose=False),
            lgb.log_evaluation(period=100),
        ],
    )

    return booster


# --- Walk-Forward Cross-Validation ---

def walk_forward_cv(
    df: pd.DataFrame,
    n_folds: int = 3,
    val_weeks: int = 4,
    gap_weeks: int = 0,          # weeks between train end and val start (avoids leakage)
) -> list[dict]:
    """
    Walk-forward (expanding window) cross-validation for time series.
    Returns list of dicts with fold metrics.

    Example with n_folds=3, val_weeks=4:
      Fold 1: train=[week 1..48], val=[week 49..52]
      Fold 2: train=[week 1..52], val=[week 53..56]
      Fold 3: train=[week 1..56], val=[week 57..60]
    """
    df = df.copy()
    # week_of_year (1-53) is NOT usable as a fold key: it wraps every year, so week 3
    # of 2024 and week 3 of 2023 collapse into one "fold" and future data leaks into
    # training. Build a strictly monotonic week ordinal from the date instead.
    dates = pd.to_datetime(df["date"])
    df["week_index"] = ((dates - dates.min()).dt.days // 7).astype(int)
    all_weeks = sorted(df["week_index"].unique())
    results = []

    total_weeks = len(all_weeks)
    # Start such that last fold ends at last available week
    first_val_end = total_weeks
    first_val_start = first_val_end - val_weeks - gap_weeks

    for fold in range(n_folds - 1, -1, -1):
        val_start_week_idx = first_val_start - fold * val_weeks
        val_end_week_idx = val_start_week_idx + val_weeks
        train_end_week_idx = val_start_week_idx - gap_weeks

        if val_start_week_idx <= 0 or train_end_week_idx <= 0:
            break

        train_weeks = set(all_weeks[:train_end_week_idx])
        val_weeks_set = set(all_weeks[val_start_week_idx:val_end_week_idx])

        train_df = df[df["week_index"].isin(train_weeks)]
        val_df = df[df["week_index"].isin(val_weeks_set)]

        if len(train_df) == 0 or len(val_df) == 0:
            continue

        val_df = val_df.copy()    # train_lightgbm_global encodes the categories in place
        booster = train_lightgbm_global(train_df.copy(), val_df)
        preds = booster.predict(val_df[FEATURE_COLS])
        actuals = val_df[TARGET_COL].values

        # WMAE: weighted error as a share of sales (high-volume items count more)
        weights = actuals + 1.0   # +1 avoids zero weight for zero-sales weeks
        wmae = float((weights * np.abs(preds - actuals)).sum() / (weights * actuals).sum())
        mae = float(np.mean(np.abs(preds - actuals)))

        results.append({
            "fold": fold,
            "train_rows": len(train_df),
            "val_rows": len(val_df),
            "mae": mae,
            "wmae": wmae,
            "best_iteration": booster.best_iteration,
        })

    return results


# --- Cold Start: New Product Forecasting ---

@dataclass
class ProductFeatures:
    sku_id: str
    category: str
    brand: str
    price: float
    package_size_ml: float
    price_tier: str   # "budget", "mid", "premium"


def cold_start_forecast(
    new_product: ProductFeatures,
    catalog: list[ProductFeatures],
    historical_sales: dict[str, pd.Series],  # sku_id -> daily sales series
    n_similar: int = 5,
) -> pd.Series:
    """
    Forecast demand for a new product using k-nearest-neighbor proxy.
    Similarity computed on product feature vector (cosine similarity).

    Steps:
    1. Encode all catalog products as feature vectors
    2. Find k=5 most similar products by cosine similarity
    3. Average their normalized demand histories
    4. Scale by price ratio (price elasticity adjustment)

    Returns: pd.Series of daily demand forecasts (next 28 days)
    """
    def product_to_vector(p: ProductFeatures) -> np.ndarray:
        # Hash-encode the categoricals, then scale the numerics.
        # Use a STABLE hash: Python's built-in hash() is salted per process
        # (PYTHONHASHSEED), so it would give a different vector — and therefore
        # different neighbours — on every run and every Spark executor.
        stable = lambda t: zlib.crc32(t.encode()) % 1000 / 1000.0
        tier_map = {"budget": 0, "mid": 1, "premium": 2}
        return np.array([
            stable(p.category),                # category hash as float in [0,1]
            stable(p.brand),
            p.price / 100.0,                   # normalize price by $100
            p.package_size_ml / 2000.0,        # normalize by 2L
            tier_map.get(p.price_tier, 1) / 2.0,
        ])

    new_vec = product_to_vector(new_product)
    catalog_vecs = np.vstack([product_to_vector(p) for p in catalog])

    # Cosine similarity
    new_norm = np.linalg.norm(new_vec)
    catalog_norms = np.linalg.norm(catalog_vecs, axis=1)
    similarities = catalog_vecs @ new_vec / (catalog_norms * new_norm + 1e-9)

    top_k_indices = np.argsort(similarities)[-n_similar:][::-1]
    similar_products = [catalog[i] for i in top_k_indices]

    # Average normalized demand histories of similar products
    proxy_series = []
    for prod in similar_products:
        if prod.sku_id not in historical_sales:
            continue
        hist = historical_sales[prod.sku_id]
        # Normalize by product price (demand is price-elastic)
        price_ratio = new_product.price / (prod.price + 1e-9)
        # Rough price elasticity: 10% price increase -> 5% demand decrease (elasticity -0.5)
        demand_multiplier = price_ratio ** (-0.5)
        normalized = hist * demand_multiplier
        proxy_series.append(normalized)

    if not proxy_series:
        # Last resort: flat forecast at category median
        return pd.Series([10.0] * 28)   # placeholder

    avg_proxy = pd.concat(proxy_series, axis=1).mean(axis=1)
    # Return last 28 days of proxy as forecast for new product
    return avg_proxy.tail(28).reset_index(drop=True)


# --- Hierarchical Reconciliation (MinT — simplified) ---

def mint_reconciliation(
    base_forecasts: dict[str, float],      # level -> forecast value
    summing_matrix: np.ndarray,            # maps bottom-level to all levels
    covariance_matrix: np.ndarray,         # forecast error covariance
) -> dict[str, float]:
    """
    MinT (Minimum Trace) reconciliation for hierarchical forecasts.

    Ensures: sum of store forecasts == national forecast.
    MinT adjusts all levels simultaneously to be coherent while minimizing total error.

    Full implementation uses: reconciled = S @ (S.T @ W_inv @ S)^-1 @ S.T @ W_inv @ base
    where W is the covariance matrix of base forecast errors and S is the summing matrix.

    Simplified version shown here; production uses Nixtla's `hierarchicalforecast`
    (`hierarchicalforecast.methods.MinTrace`). Note it is NOT in `statsforecast` —
    statsforecast produces the base forecasts, hierarchicalforecast reconciles them.
    """
    S = summing_matrix
    W_inv = np.linalg.pinv(covariance_matrix)
    base = np.array(list(base_forecasts.values()))

    # MinT reconciliation formula
    reconciled = S @ np.linalg.pinv(S.T @ W_inv @ S) @ S.T @ W_inv @ base

    keys = list(base_forecasts.keys())
    return dict(zip(keys, reconciled.tolist()))
```

### 4.2 Walk-Forward Validation — Broken Then Fixed

```python
# BROKEN: Using simple k-fold cross-validation for time series evaluation
# Fold 3 (training) contains week 40; fold 3 (validation) contains week 35
# Model has "future knowledge" when predicting week 35 via week 40 training data

import numpy as np
import pandas as pd
import lightgbm as lgb
from sklearn.model_selection import KFold


def evaluate_forecast_broken(
    df: pd.DataFrame,
    feature_cols: list[str],
    label_col: str = "units_sold",
) -> dict[str, float]:
    """BROKEN: K-fold ignores time ordering — massive temporal leakage."""
    X = df[feature_cols].values
    y = df[label_col].values

    kf = KFold(n_splits=5, shuffle=True, random_state=42)  # BUG: shuffled
    maes = []
    for train_idx, val_idx in kf.split(X):
        model = lgb.LGBMRegressor(n_estimators=200, learning_rate=0.05)
        model.fit(X[train_idx], y[train_idx])
        preds = model.predict(X[val_idx])
        mae = np.abs(preds - y[val_idx]).mean()
        maes.append(mae)

    # Reported WMAE: 8.2% — looks great!
    # Actual production WMAE: 19.4% — 2.4x worse than reported
    return {"mae": np.mean(maes)}


# FIX: Walk-forward expanding window validation
# Train on weeks 1-40, validate on weeks 41-44
# Train on weeks 1-44, validate on weeks 45-48
# Etc. — never train on future data

def evaluate_forecast_correct(
    df: pd.DataFrame,
    feature_cols: list[str],
    label_col: str = "units_sold",
    week_col: str = "week_number",
    n_folds: int = 4,
    validation_weeks: int = 4,
) -> dict[str, float]:
    """
    Walk-forward cross-validation with expanding training window.
    Each fold trains on all data before validation period.
    """
    max_week = df[week_col].max()
    first_val_week = max_week - (n_folds * validation_weeks)

    all_maes: list[float] = []
    for fold in range(n_folds):
        val_start = first_val_week + fold * validation_weeks
        val_end = val_start + validation_weeks

        train_mask = df[week_col] < val_start  # strictly before validation window
        val_mask = (df[week_col] >= val_start) & (df[week_col] < val_end)

        X_train = df.loc[train_mask, feature_cols].values
        y_train = df.loc[train_mask, label_col].values
        X_val = df.loc[val_mask, feature_cols].values
        y_val = df.loc[val_mask, label_col].values

        if len(X_train) == 0 or len(X_val) == 0:
            continue

        model = lgb.LGBMRegressor(n_estimators=500, learning_rate=0.05)
        model.fit(X_train, y_train)
        preds = model.predict(X_val)
        mae = float(np.abs(preds - y_val).mean())
        all_maes.append(mae)
        print(f"Fold {fold}: val weeks [{val_start},{val_end}), MAE={mae:.4f}")

    return {"mae": float(np.mean(all_maes))}
```

### 4.3 Promotion Lift — Broken Then Fixed

```python
# BROKEN: Computing promotion lift by comparing promoted weeks to adjacent weeks
# Adjacent weeks are affected by stock-up (pre-promotion) and hangover (post-promotion)
# This contamination makes the lift estimate 30-50% too low

import pandas as pd
import numpy as np


def estimate_promo_lift_broken(
    sales_df: pd.DataFrame,
    sku_id: str,
    promo_week: int,
) -> float:
    """BROKEN: Compare promo week to adjacent weeks — contaminated baseline."""
    sku_data = sales_df[sales_df["sku_id"] == sku_id].set_index("week")

    promo_sales = sku_data.loc[promo_week, "units_sold"]

    # BUG: week promo_week-1 has stock-up effect; week promo_week+1 has hangover
    # Both adjacent weeks are suppressed by the promotion itself
    adjacent_weeks = [promo_week - 2, promo_week - 1, promo_week + 1, promo_week + 2]
    baseline = sku_data.loc[
        [w for w in adjacent_weeks if w in sku_data.index], "units_sold"
    ].mean()

    return float(promo_sales / baseline) - 1.0  # lift as fraction


# FIX: Use matched control SKUs (never promoted during same period) as counterfactual
# Plus a regression discontinuity approach for the pre/post comparison

def estimate_promo_lift_correct(
    sales_df: pd.DataFrame,
    sku_id: str,
    promo_week: int,
    control_sku_ids: list[str],  # similar SKUs never promoted in this window
    pre_weeks: int = 4,
    post_weeks: int = 2,
) -> dict[str, float]:
    """
    Difference-in-Differences: compare treated vs control SKU trends.
    Accounts for pre-promotion stock-up and post-promotion hangover.
    """
    sku_data = sales_df[sales_df["sku_id"] == sku_id].set_index("week")
    control_data = sales_df[sales_df["sku_id"].isin(control_sku_ids)].groupby("week")["units_sold"].mean()

    pre_period = range(promo_week - pre_weeks - post_weeks, promo_week - post_weeks)
    # Exclude post_weeks immediately before promotion (potential stock-up)
    pure_baseline_period = range(promo_week - pre_weeks - post_weeks, promo_week - post_weeks)

    sku_pre_avg = sku_data.loc[
        [w for w in pure_baseline_period if w in sku_data.index], "units_sold"
    ].mean()
    control_pre_avg = control_data.loc[
        [w for w in pure_baseline_period if w in control_data.index]
    ].mean()

    sku_promo = sku_data.loc[promo_week, "units_sold"]
    control_promo = control_data.loc[promo_week] if promo_week in control_data.index else control_pre_avg

    # DiD: (treated_after - treated_before) - (control_after - control_before)
    did_lift = (sku_promo - sku_pre_avg) - (control_promo - control_pre_avg)
    relative_lift = did_lift / max(sku_pre_avg, 1e-6)

    return {
        "absolute_lift_units": float(did_lift),
        "relative_lift_pct": float(relative_lift * 100),
        "baseline_units": float(sku_pre_avg),
    }
```

---

## 5. Design Decisions & Tradeoffs

### 1. Global Model vs Per-SKU Models

The naive approach trains one model per SKU-store pair (10 billion models). This is computationally infeasible and fails for cold start (new products have no model). The global model trains a single LightGBM on all SKU-store pairs simultaneously. The model sees features identifying which SKU and which store it is predicting for. Cross-learning transfers demand patterns across similar products (all yogurt SKUs share seasonal patterns). One weekly retrain on ~72M rows (8 weeks of history across the ~9M SKU-store pairs with recent sales — the same basis used in §10) runs in ~3 hours on a 16-vCPU r5.4xlarge.

### 2. Temporal Cross-Validation (Walk-Forward)

Standard k-fold CV is invalid for time series (data leakage: future informs past). Walk-forward validation uses expanding windows: train on weeks 1-52, validate on weeks 53-56; train on weeks 1-56, validate on 57-60. Three validation folds minimum. LightGBM early stopping monitors WMAE on the most recent validation fold to prevent overfitting.

### 3. Feature Engineering as Core IP

The model is only as good as its features. Key feature groups:
- Lag features: sales at t-7, t-14, t-28, t-56 (capture weekly seasonality)
- Rolling statistics: 4-week, 13-week, 52-week rolling mean/std (capture trend)
- Calendar features: day_of_week, week_of_year, is_holiday, days_to_next_holiday, days_since_holiday
- Promotion features: is_on_promotion, promotion_discount_pct, promotion_type (BOGO, % off)
- Price features: current_price, price_change_vs_last_week, relative_price_vs_category_median
- Store features: store_state, store_size_tier (S/M/L), urban_rural_flag
- Product features: category, subcategory, brand, price_tier, is_perishable

### 4. Quantile Forecasting for Inventory Safety Stock

Point forecasts (P50) drive ordering quantities. Quantile forecasts drive safety stock calculations: ordering at P90 covers understocking risk, and P10 shows how much stock may be left over if demand is low. LightGBM supports quantile regression natively via `objective='quantile'`. Three separate models trained for P10, P50, P90. Inventory team uses P90 for high-margin products (stockout cost > overstock cost) and P50 for low-margin commodities.

### 5. Hierarchical Reconciliation via MinT

Store-level forecasts are generated independently and will not sum exactly to the national forecast. MinT (Minimum Trace Reconciliation) adjusts all hierarchy levels simultaneously to be internally consistent while minimizing total forecast error. This is critical: the logistics team plans national truck movements from the national forecast; the store team orders from store forecasts. Inconsistency creates phantom inventory or shortages.

<!-- clip totals-made-to-agree -->

### 6. Cold Start for New Products

New products with < 4 weeks of history use a category-level proxy:
1. Find the 5 most similar products (cosine similarity on product feature vector: category,
   price tier, brand tier, package size)
2. Average their demand histories normalized by product price ratio
3. Apply the new product's promotional calendar
After 4 weeks, the global model begins including the new product in training with exponential weighting (recent weeks weighted 2x vs older weeks).

**Tradeoff summary:**

| Decision | Chosen Approach | Alternative | Reason |
|----------|----------------|-------------|--------|
| Model architecture | Global LightGBM | 10B per-SKU ARIMA | Global model: 3h training vs computationally infeasible; cross-learning improves cold-start |
| Temporal model | LightGBM (tabular) | Temporal Fusion Transformer | LightGBM: 10x faster, more interpretable, easier to debug; TFT better for very long sequences |
| Lag features | Manual lag engineering | Learned temporal patterns (LSTM) | Manual lags: interpretable, no sequence padding overhead, easier to add new features |
| Cold start | KNN proxy | Category average | KNN uses product similarity features; category average ignores price positioning |
| Hierarchical consistency | MinT reconciliation | Bottom-up aggregation | MinT minimizes total error; bottom-up propagates store-level errors to national |
| Validation | Walk-forward CV | Random k-fold | Walk-forward prevents temporal leakage; k-fold overestimates accuracy by ~20% |
| Quantile forecasting | 3 separate models (P10, P50, P90) | Distributional forecasting | 3 separate models: simpler, independently tunable; distributional models require parametric assumption |

---

## 6. Real-World Implementations

**Walmart data, M5 competition (2020):** the M5 competition ran on Kaggle with real Walmart data: about 42,000 hierarchical daily series from SKU level up to large geographical totals, with prices, promotions and calendar information, scored with WRMSSE (the metric in §1). In the published findings, all top performers were pure machine-learning approaches that beat every statistical benchmark and their combinations; LightGBM featured prominently, and the three best each used ensembles of separately trained models. That is the empirical case for the global gradient-boosted model in §5.

**Amazon (DeepAR):** Salinas, Flunkert and Gasthaus, "DeepAR: Probabilistic Forecasting with Autoregressive Recurrent Networks" (arXiv:1704.04110), train one autoregressive recurrent network on a large number of related series, framed around retail demand, and report accuracy improvements of around 15% over the state-of-the-art methods they compare against. It is the same global-model bet as this design, with a full predictive distribution instead of three quantile models (§11).

**Uber (M4 winner, hybrid model):** the M4 competition (2018) was won by a hybrid statistical and machine-learning method submitted by Slawek Smyl of Uber, close to 10% more accurate by sMAPE than the competition's combination benchmark. What carries over: a statistical structure (level, seasonality) plus learned components beats either alone, which is what lag and calendar features give LightGBM here.

---

## 7. Technologies & Tools

| Component | Purpose | Key Parameters |
|-----------|---------|----------------|
| LightGBM | Global demand forecasting model | n_estimators=2000, lr=0.05, num_leaves=127, early_stopping=50 |
| LightGBM Quantile | P10/P50/P90 for safety stock | objective=quantile, alpha=0.1/0.5/0.9 |
| Walk-Forward CV | Time-series cross-validation (no leakage) | 3 folds, 4-week validation windows |
| STL (optional) | Detrending for residual modeling | Used in exploratory analysis |
| MinT Reconciliation | Hierarchical coherence | hierarchicalforecast.methods.MinTrace (Nixtla) |
| MLflow | Experiment tracking, model registry | Log WMAE, WRMSSE, feature importance |
| Databricks + Spark | Feature engineering at 10B series scale | 64 workers, Parquet I/O |
| DynamoDB | Online forecast serving (SKU lookups) | < 5ms P99, provisioned 1,000 RCU (§10) |
| S3 Parquet | Bulk forecast export for downstream systems | Partitioned by date + store |

---

## 8. Operational Playbook

Bias, not accuracy, is the first production signal. Quantile forecasts are calibration claims (a P90 should be exceeded about 10% of the time), checked per category as in [Model Calibration and Thresholding](./cross_cutting/model_calibration_and_thresholding.md). Feature drift and retraining triggers follow [Drift Monitoring and Retraining](./cross_cutting/drift_monitoring_and_retraining.md), and promotion and price effects are measured with holdout stores as in [Experimentation and Online Evaluation](./cross_cutting/experimentation_and_online_evaluation.md).

### Features That Drift Fastest

```
Feature                              Drift rate   Reason
──────────────────────────────────────────────────────────────────────────
is_on_promotion / discount_pct       Very high    Promotions change weekly by definition
rolling_4wk_avg_units                High         Demand itself shifts (trend + seasonality)
lag_7d_units (last week's sales)     High         Captures recent demand shocks
price_vs_category_median             Medium       Price changes across category shift median
competitor_out_of_stock_flag         Medium       Supply chain events; competitor launches
season_indicator (Christmas, etc.)   Predictable  Pre-known annual seasonality
product_age_weeks                    Low          Linear time variable; no surprise drift
```

### Forecast Bias Monitoring

```python
from dataclasses import dataclass
from typing import Optional
import numpy as np


@dataclass
class ForecastBiasReport:
    """Weekly bias report comparing forecast to actuals."""
    category: str
    week: int
    mean_error: float           # positive = overforecast, negative = underforecast
    wmae: float                 # weighted absolute error as a share of sales
    bias_ratio: float           # mean_forecast / mean_actual; should be 1.0 ± 0.05
    stockout_rate: float        # fraction of SKU-store weeks in which on-hand stock hit 0
    overstocked_rate: float     # fraction where forecast > 2× actual


def compute_forecast_bias(
    forecasts: np.ndarray,   # shape (N,) predicted units
    actuals: np.ndarray,     # shape (N,) actual units sold
    out_of_stock: np.ndarray,  # shape (N,) bool, from inventory: on-hand stock hit 0
    weights: Optional[np.ndarray] = None,  # optional sales-volume weights
) -> ForecastBiasReport:
    if weights is None:
        weights = np.ones(len(actuals))
    stockout_rate = float(out_of_stock.mean())  # zero sales alone is not a stockout

    # In a stockout week sales are only a lower limit of demand: leave those rows out
    seen = ~out_of_stock
    forecasts, actuals, weights = forecasts[seen], actuals[seen], weights[seen]

    errors = forecasts - actuals
    wmae = float((weights * np.abs(errors)).sum() / max((weights * actuals).sum(), 0.01))
    mean_error = float(np.mean(errors))
    bias_ratio = float(forecasts.mean() / max(actuals.mean(), 0.01))
    overstocked_rate = float((forecasts > 2 * actuals).mean())

    return ForecastBiasReport(
        category="all",
        week=-1,
        mean_error=mean_error,
        wmae=wmae,
        bias_ratio=bias_ratio,
        stockout_rate=stockout_rate,
        overstocked_rate=overstocked_rate,
    )

# Alert thresholds
BIAS_ALERTS = {
    "bias_ratio_bounds": (0.95, 1.05),    # ±5% systematic bias triggers alert
    "wmae_regression_threshold": 0.03,    # WMAE increase > 3 percentage points
    "stockout_rate_increase": 0.05,       # stockout rate up > 5 percentage points
    "overstocked_rate_increase": 0.10,   # overstock rate up > 10 percentage points
}
```

### Retraining Triggers and Cadence

```
Cadence        Trigger                                    Action
──────────────────────────────────────────────────────────────────────────────
Weekly         Scheduled (Monday 2 AM)                    Full LightGBM retrain + MinT reconciliation
Daily          Scheduled (nightly)                        Incremental update (100 trees warm-start)
Triggered      bias_ratio outside (0.95, 1.05)            Retrain with feature audit
Triggered      WMAE degrades > 3pp vs trailing 4-week avg Emergency retrain + hyperparameter search
Triggered      New promotional event type (3-for-2, BOGO) Add new promo feature; retrain
Triggered      New store opens                            Update store metadata; include in next retrain
Triggered      New SKU launches in high-volume category   Prototypical forecast via KNN; monitor 8wks
Quarterly      Scheduled                                  Walk-forward cross-validation audit; hyperparameter tuning
```

### Incident runbooks

**Runbook 1 — Bias ratio outside 0.95-1.05 for a category:** check first for leakage (promotion or price data joined after the forecast origin, §9 Failure 1), then for stockout censoring in the actuals. While investigating, order the category from the previous model's forecasts.

**Runbook 2 — Over 0.1% of store forecasts negative before clipping:** MinT on sparse SKUs (§9 Failure 2). Confirm clipping plus rescaling ran, and review the error-covariance estimate for those SKUs.

**Runbook 3 — Single-SKU API P99 above 500 ms:** confirm features are read from the precomputed table and not recomputed from the sales database (§9 Failure 3).

**Runbook 4 — WMAE up more than 3 points on the trailing 4 weeks:** check for a shifted holiday or a changed promotion calendar before retraining; then retrain with a feature audit.

---

## 9. Common Pitfalls & War Stories

*The three scenarios below are illustrative composites — failure modes that recur in systems of this shape, written up with representative numbers so the mechanics are concrete. They are not accounts of specific, publicly documented incidents at any named company, and the dollar figures, percentages and time-to-detect values are teaching magnitudes rather than measured results.*

### Failure 1: Promotional Feature Leakage Causing 40% Forecast Inflation

**What failed:** The promotions team added future planned promotions to the training data with the promotion flag already set for weeks that had not yet occurred. The global LightGBM model learned that is_on_promotion=1 was correlated with high demand regardless of actual promotion timing. When this model was used for baseline forecasting (no promotions planned), it still produced inflated forecasts because the promotion_x_discount_pct cross-feature had been computed using future promotion data. National inventory for the spring quarter was over-ordered by 38%, resulting in $180M in excess inventory write-downs.

**Detection:** Walk-forward cross-validation caught WMAE degradation of 22% on the validation set before full deployment — but the sign of the error (overestimation vs underestimation) was not inspected. The overestimation was masked by the overall WMAE figure. Time-to-detect: 6 weeks post-deployment (quarterly inventory review).

**Recovery steps:**
1. Rebuilt training pipeline with strict temporal join: promotions table joined only on dates strictly before the forecast origin date.
2. Added prediction sign bias monitoring: weekly check of mean(forecast - actual) per category. Systematic overestimation triggers an alert.
3. Retrained model on corrected data; re-forecasted the remaining 8 weeks of the quarter with corrected model.
4. Implemented "forecast vs actuals" dashboard showing rolling 4-week mean error per category for immediate bias detection.

**Prevention:** Automated data pipeline test: for each training example at time t, assert that no features use data with timestamp > t. Implemented as a Great Expectations suite running in CI/CD before each training run.

---

### Failure 2: MinT Reconciliation Causing Negative Forecasts for Zero-Demand SKUs

**What failed:** MinT (Minimum Trace) hierarchical reconciliation optimally adjusts store-level forecasts to sum to national-level forecasts. When applied to SKUs with very sparse demand (0 units sold in 8 of 12 past weeks), MinT's matrix algebra produced negative store-level forecasts for some SKU-store pairs (e.g., forecast = -0.3 units). The ordering system turned each negative forecast into an order of int(max(0, -0.3)) = 0 units. Those stores had sold units in 4 of the 12 weeks, so they ran out. Clipping at the consumer also broke the sums: the store orders no longer added up to the national plan.

**Detection:** Inventory analyst noticed a pattern: specific SKU-store pairs had persistent stockouts despite non-zero historical demand. Traced to consistently zero-order quantities. Compared forecasts to raw model output and found MinT had produced negative values. Time-to-detect: 4 weeks.

**Recovery steps:**
1. Applied hard non-negativity constraint after MinT: clip all store-level forecasts to max(0, forecast).
2. Added upper scaling to preserve the hierarchical constraint after clipping: if clipping increases the sum of store forecasts above the national forecast, proportionally reduce non-clipped stores.
3. Added a monitoring check: fraction of store-level forecasts that are negative before clipping — alert if > 0.1% (currently near 0 for non-sparse SKUs).

**Prevention:** Evaluate MinT reconciliation on a held-out set of sparse SKUs specifically. Include sparse SKU recall (fraction of non-zero demand weeks correctly forecasted as non-zero) as a model acceptance criterion.

---

### Failure 3: Lag Feature Computation During Real-Time Single-SKU API Calls

**What failed:** The REST API endpoint (single SKU forecast, <200ms) recomputed lag features on-the-fly from the PostgreSQL sales database. For SKUs with 2 years of daily sales history, the lag feature computation (t-7, t-14, t-28, rolling 4/8/12-week averages) required a table scan of ~730 rows per SKU and 40 aggregate queries. Under peak load (1,000 concurrent single-SKU requests during inventory planning), PostgreSQL IOPS saturated at 12,000 IOPS, causing query latency to exceed 3 seconds (target: 200ms). The API returned HTTP 504 timeouts for 45% of requests.

**Detection:** API latency alert fired when P99 exceeded 500ms. Time-to-detect: 3 minutes.

**Recovery steps:**
1. Pre-materialized feature table: Spark batch job computes lag features nightly for the ~2M high-priority SKU-store pairs that the API serves (§10); stores in DynamoDB (key: sku_id + store_id + week_number, value: JSON feature vector).
2. API now reads features from DynamoDB (< 5ms single-item lookup) rather than computing from PostgreSQL.
3. Added feature staleness indicator: features computed as of "last_updated_at" timestamp; API returns this with forecast so callers can judge freshness.

**Prevention:** Load test the API at 2,000 concurrent requests before each major quarterly planning cycle. Feature computation must not be on the critical serving path for any latency-sensitive API.

---

## 10. Capacity Planning

### Training Compute Requirements

```
NOTE ON UNITS: a month is 52/12 = 4.33 weeks, not 52. Multiplying a weekly cost by
52 gives an ANNUAL figure; that mistake inflates every line below by 12x.

Global LightGBM Weekly Full Retrain:
  Dataset: 72M rows × 50 features = fits in 15GB RAM
  Hardware: r5.4xlarge (16 vCPU, 128GB RAM)
  LightGBM: 500 trees, max_depth=7, num_leaves=127
  Training time: 3 hours (parallel 16-thread)
  Cost: r5.4xlarge at $1.008/hr × 3hr = $3.02/week × 4.33 = ~$13/month

Quantile Models (P10, P50, P90):
  3 separate LightGBM models, same dataset
  Training time: 9 hours total (3 × 3hr)
  Cost: $9.07/week × 4.33 = ~$39/month

Daily Incremental Update:
  7M new rows (1 day of sales) added to rolling window
  Warm-start from previous model (100 additional trees)
  Hardware: r5.2xlarge (8 vCPU, 64GB RAM)
  Duration: 45 minutes
  Cost: $0.504/hr × 0.75hr = $0.38/run × 7 = $2.65/week × 4.33 = ~$11/month

Forecast Serving (batch scoring, weekly):
  Score 10B SKU-store pairs using LightGBM predict()
  Spark on EMR: 20-node cluster (r5.2xlarge), each node processes 500M rows
  Duration: 4 hours (parallel Spark UDF for LightGBM scoring)
  Cost: 20 × $0.504/hr × 4hr = $40.32/run × 4.33 = ~$175/month EC2
        (plus the EMR service charge on top)

Total monthly training + scoring cost: ~$238
```

### Serving Infrastructure

```
DynamoDB Feature Store (online API, <5ms):
  Capacity: 10B items × 1KB = 10TB (too large for hot DynamoDB at standard cost)
  Strategy: DynamoDB stores only the ~2M high-priority SKU-store pairs that planners query
  High-priority pairs: 2M × 1KB = 2GB. DynamoDB is serverless — you size capacity, not nodes.
  Cost: on-demand reads are $0.125 per million, so 1M reads/day = 30M/month = ~$3.75/month,
        plus 2GB × $0.25/GB-month = $0.50 → ~$5/month. Reads are not the expense here.

REST API Service (single-SKU forecasting):
  Peak: 1,000 concurrent requests during planning cycles
  Each request: DynamoDB lookup 5ms + LightGBM inference 2ms = 7ms
  6× c5.xlarge (4 vCPU) API servers
  Cost: 6 × $0.17/hr = ~$733/month

Forecast Output Store (DynamoDB for inventory system consumption):
  10B forecasts refreshed weekly, ~100M reads/week from inventory system
  Do NOT land all 10B in DynamoDB. The WRITE side is what costs. Each forecast item
  is ~500B, i.e. under the 1KB that one write request unit covers, so 10B items/week
  is 10,000M WRU at the on-demand rate of $0.625/M (AWS Price List, us-east-1)
  = ~$6,250 per refresh (~$27k/month), plus 10B × 500B = 5TB at $0.25/GB-month
  = $1,250/month of storage. Two levers change that number and both must be stated,
  not assumed: an item above 1KB costs ceil(size/1KB) WRUs, and provisioned capacity
  prices the same load differently — 10B writes spread evenly over a week is ~16.5K
  sustained WCU, or 16,500 × $0.00065/hr × 730 = ~$7.8k/month. This table is priced
  on-demand throughout, to match the rest of the design.
  Design: the full 10B forecast set goes to S3 Parquet (below); DynamoDB holds only
  the ~2M high-priority SKU-store pairs the API actually serves.
  Reads: 100M/week = ~165 reads/s, so 1,000 provisioned RCU is ample headroom.
  Cost: 1,000 RCU × $0.00013/RCU-hr × 720hr = ~$94/month + ~1GB storage = ~$95/month

S3 Storage (forecast archive, training data):
  Training data (52-week rolling): 104TB × $0.023/GB = $2,392/month
  Forecast archive (2-year retention): 585TB × $0.023/GB = $13,455/month
  Archive compressed 5:1, training data is Parquet already:
  $2,392/month training + $2,691/month archive = ~$5,083/month

Total monthly serving infrastructure: ~$5,916 (training + scoring adds ~$238)
```

```mermaid
xychart-beta
    title "Monthly cost by component (USD)"
    x-axis ["Train+Score", "DynamoDB FS", "REST API", "Forecast Store", "S3 Storage"]
    y-axis "USD / month" 0 --> 5500
    bar [238, 5, 733, 95, 5083]
```

S3 archival storage dominates the ~$6.2K/month bill; compute is a small slice because the single global model keeps training and scoring cheap relative to storing 585TB/year of forecasts.

---

## 11. Interview Discussion Points

**Q: Why use a global model instead of one model per SKU-store pair?**
**Short:** Ten billion per-pair models are infeasible and fail for new items; one global model trains on ~72M rows, shares seasonality across similar products and copes with sparse history.
A: Three reasons. First, 10 billion models are computationally infeasible to train weekly. Second, cold start: a product with 2 weeks of history has no model; the global model handles it with missing lag features as NaN (LightGBM handles them natively) and learns from similar products. Third, cross-learning: all strawberry yogurt SKUs share the same seasonal patterns; the global model learns this shared structure from millions of examples. The global model does not overfit to any single SKU because the regularization effect of 72M training rows dominates any single SKU's signal.

**Q: How do you prevent promotional uplift from corrupting the baseline forecast?**
**Short:** Make promotions explicit model inputs, then forecast twice, with and without the promotion flags; the difference is the lift estimate and the baseline stays clean.
A: Promotion features are explicit model inputs (is_on_promotion, promotion_discount_pct, promo_x_discount interaction term). The model learns the expected lift from promotions and can produce two forecasts: one with promotion flags set (promoted scenario) and one without (baseline scenario). The difference is the promo lift estimate. For planning, inventory systems use the promoted scenario forecast for weeks with planned promotions.

**Q: How do you measure forecast accuracy given that demand is unobservable (stockouts bias actuals)?**
**Short:** Stockouts cap sales below true demand, so drop stockout days from error metrics, estimate unconstrained demand, and track service level separately from forecast error.
A: Censored demand problem. When stock runs out, actual sales = stock level, not true demand. Naive MAE on censored actuals underestimates error for high-demand items. Three mitigations:
1. Exclude stockout days from MAE calculation (filter where on-hand inventory dropped to 0).
2. Train on estimates of the full demand, never on the capped sales. With hourly data, scale the sales up to the moment the shelf ran empty to the full day; with daily data, fit a censored-demand model (for example Bayesian, with MCMC).
3. Track service level separately from forecast error: a 95% service level means 95% of store-weeks
had no stockout regardless of forecast accuracy.

**Q: How do you handle the cold start problem for a brand-new store opening?**
**Short:** Find the 3 most similar stores by demographics and size, scale their average by size and a regional index, then fold the store into the global model after 8 weeks.
A: Store-level cold start is harder than product cold start. Approach: cluster new store by demographic features (population density, median income, nearby competitor density, store size). Use the 3 most similar existing stores as proxies. Apply new store forecast = proxy store average
* (new store size / proxy size) * regional demand index. After 8 weeks of actual sales, the global
model begins incorporating the new store with exponential upweighting of recent data (recent weeks weighted 4x). The new store flag remains a feature until 26 weeks of history accumulate.

**Q: How do you forecast for a product launched by a competitor that directly impacts your own demand?**
**Short:** Feed external pricing and category demand indices into the model, and estimate the launch's causal impact with a synthetic control before adjusting the affected SKUs.
Competitor cannibalization is captured via external data signals: (1) Web scraping or third-party retail measurement data provides competitor pricing and promotional activity. The vendor names have changed — use NielsenIQ or Circana, the latter being the company formed when IRI and NPD merged in 2022 and rebranded in March 2023; "IRI" no longer exists as a brand. (2) Category-level demand index: if total category sales drop 15% in a week coinciding with a competitor launch, the global model learns to attribute this to the category_demand_index feature rather than treating it as noise. (3) Causal inference: estimate the causal impact of the competitor's launch using a synthetic control method — identify a set of "donor" weeks and SKUs not affected by the competitor, construct a weighted average that matches pre-launch trends, use as counterfactual. The forecast for affected SKUs is then adjusted by the difference between observed and counterfactual. This requires a causal inference module separate from the main forecasting model.

**Q: What is hierarchical reconciliation, and why is MinT preferred over proportional or bottom-up aggregation?**
**Short:** MinT reconciles all hierarchy levels at once using the error covariance, so totals add up while total error variance is minimized; bottom-up passes noisy leaf errors straight upward.
Hierarchical reconciliation adjusts independently-produced forecasts at each level (SKU, category, store, region, national) so they are consistent — store forecasts sum to regional, regional to national. Bottom-up aggregation: use only the lowest-level forecasts, aggregate to all higher levels. Problem: lower-level forecasts have higher noise; errors accumulate upward. Top-down aggregation: use national forecast, distribute using historical proportions. Problem: ignores store-level patterns. Proportional reconciliation (middle ground): similar issues. MinT (Minimum Trace): computes a reconciled forecast vector that minimizes the total variance of the forecasting error across all levels simultaneously, using the covariance structure of the base forecast errors. MinT requires estimating the error covariance matrix (often approximated as diagonal for scalability). In published hierarchical-forecasting evaluations MinT beats bottom-up most clearly at the intermediate levels (store, region), where bottom-up is accumulating noisy leaf forecasts; the size of the gain is dataset-specific, so measure it on your own hierarchy rather than carrying a headline percentage.

**Q: How would you extend the system to produce probabilistic forecasts (full distribution, not just P10/P50/P90)?**
**Short:** Train more quantile models, wrap a point model in conformal intervals with the (n+1)/n correction, or use a distributional model such as DeepAR for a full predictive distribution.
Three approaches: (1) Quantile regression forest: LightGBM supports quantile loss, producing P10/P50/P90 as separate models. Extending to 19 quantiles (P5 to P95 in 5% steps) requires 19 models but provides the full distribution. (2) Conformal prediction: train a point forecast model, then compute residuals on a calibration set. Conformalize the prediction intervals: for a target coverage of 1-alpha, take the ceil((n+1)(1-alpha))/n empirical quantile of the calibration residuals — the (n+1)/n correction is what buys the finite-sample coverage guarantee, and using the plain 90th percentile slightly undercovers. This is distribution-free and computationally cheap. (3) DeepAR (Amazon): autoregressive RNN that models the full demand distribution via parametric families — the paper uses a negative binomial likelihood for count data and a Gaussian for real-valued data; Student-t and other heads are available in GluonTS but are not the paper's default. DeepAR natively produces full predictive distributions but requires GPU training and is harder to interpret than LightGBM. For inventory safety stock optimization (requires the full distribution, not just percentiles), DeepAR or conformal prediction provide the necessary uncertainty estimates.

**Q: How does the demand forecasting system integrate with dynamic pricing to create a feedback loop risk?**
**Short:** Prices respond to forecasts and demand responds to prices, so include price as a feature, learn elasticity, and run small randomized price tests to measure it independently.
The pricing engine uses demand forecasts to set prices: higher forecasted demand → higher price; lower demand → markdown. This creates a potential feedback loop: a forecast overestimation leads to higher pricing, which reduces actual demand, which appears to "validate" the lower demand expectation if the model is not careful. Breaking the loop: (1) Price elasticity features must be included in the forecasting model — the model must predict demand given a specific price, not just recent demand trends. (2) Training data must include the actual price as a feature, not just volume, so the model learns the price-demand relationship. (3) Monitor for Simpson's paradox: if overall demand appears stable while prices are rising, the model may be failing to account for price-induced demand suppression. (4) Periodically run price sensitivity experiments (randomly vary prices 5-10% for a short window) to estimate true elasticity independent of the model's learned behavior.

**Q: How do you handle extreme outlier events (a product going viral on social media, causing 100x demand spike) in the training data?**
**Short:** Cap one-off spikes in the training labels, flag known viral events as a feature, and override the short-term forecast with a decaying rule while the event lasts.
Extreme viral events violate the stationarity assumption of the forecasting model: they are one-time, nearly unpredictable occurrences that the model cannot generalize from. Including them in training data without handling damages the model for all similar products that did not go viral. Three approaches: (1) Outlier detection and capping: use a rolling z-score; if weekly sales exceed mean + 3 × std for that SKU, cap the training label at mean + 3 × std. This prevents the model from overfit to the outlier. (2) Separate event features: add a viral_event_flag feature when social media monitoring detects an anomalous spike. The model then learns the "viral event effect" explicitly, not as a baseline. (3) For forecasting purposes: when a viral event is occurring, the short-term forecast is overridden by a rule-based system that extrapolates the spike trajectory for 2 weeks, then decays back to baseline. The long-term forecast is unaffected.

**Q: Why do inventory teams order from P90 for some products and P50 for others?**
**Short:** The right quantile is the newsvendor critical ratio, underage cost / (underage + overage): costly stockouts on high-margin items justify P90, symmetric costs on commodities justify P50.
The order quantity that minimises expected cost is the demand quantile at q* = c_u / (c_u + c_o), where c_u is the cost of one unit short (lost margin) and c_o the cost of one unit over (holding, markdown, spoilage). A product that loses $10 of margin per missed sale and costs $1 per leftover unit has q* = 10 / 11, about 0.91, so it orders near P90. A commodity with equal costs orders at P50. Perishables raise c_o and push the quantile down. This only works if the quantiles are calibrated: check weekly that actuals exceed the P90 forecast about 10% of the time in each category, and recalibrate when they do not.

**Q: Why do global gradient-boosted models beat classical per-series methods in retail forecasting competitions?**
**Short:** In M5 on Walmart data, every top entry was a pure ML method that beat all statistical benchmarks, because a global model pools signal across ~42,000 related series that per-series methods see alone.
A per-series method such as ARIMA or exponential smoothing estimates its parameters from one series' history, so sparse and short series get noisy fits and new products get none. A global model sees every series at once and learns patterns such as holiday lift, price response and day-of-week shape from all of them, with series identity as just another feature. M5 (Walmart, about 42,000 hierarchical series, 2020) showed it at scale: LightGBM featured prominently and the top three were ensembles of separately trained models. The cost is that a global model can be confidently wrong for an unusual series, so keep per-series bias monitoring (§8).
