"""
Ablation Study — Event-Driven Congestion Challenge
Drops endlongitude / endlatitude to verify genuine multi-feature learning.

Run AFTER train_autogluon.py. Compare leaderboard PR-AUC here vs original.

Expected outcomes:
  - PR-AUC stays > 0.80  →  model genuinely learned event_cause + corridor + time. 
  - PR-AUC drops to 0.60-0.75  →  was over-relying on coordinate proxy. Still usable.
  - PR-AUC drops below 0.60  →  essentially had no signal beyond endlongitude. Problem.
"""

import warnings
warnings.filterwarnings("ignore")
import pandas as pd
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from pathlib import Path
from sklearn.metrics import average_precision_score, roc_auc_score, f1_score, classification_report
from autogluon.tabular import TabularPredictor

# ─── CONFIG ──────────────────────────────────────────────────────────────────
DATA_PATH      = "Astram event data_anonymized - Astram event data_anonymizedb40ac87.csv"
OUTPUT_DIR_ABL = Path("ag_ablation")
RESULTS_DIR    = Path("results_ablation")
TARGET         = "requires_road_closure"
TIME_COL       = "start_datetime"
TRAIN_RATIO    = 0.75
TIME_LIMIT     = None   # raise from 600 — CatBoost/GBM need time to outperform RF

OUTPUT_DIR_ABL.mkdir(exist_ok=True)
RESULTS_DIR.mkdir(exist_ok=True)

# ─── LOAD + CLEAN (same as original) ─────────────────────────────────────────
df = pd.read_csv(DATA_PATH)
for col in ["start_datetime", "created_date", "modified_datetime"]:
    df[col] = pd.to_datetime(df[col], format="mixed", utc=True)

DROP_COLS = ["comment", "map_file", "meta_data"]
LEAKAGE_COLS = ["closed_datetime", "closed_by_id", "resolved_datetime", "resolved_by_id",
                "resolved_at_address", "resolved_at_latitude", "resolved_at_longitude",
                "status", "authenticated"]
ID_COLS = ["id", "kgid", "client_id", "created_by_id", "last_modified_by_id",
           "citizen_accident_id", "gba_identifier", "assigned_to_police_id"]
DROP_OPS = ["direction", "route_path", "end_address", "end_datetime",
            "modified_datetime", "created_date"]

df.drop(columns=DROP_COLS + LEAKAGE_COLS + ID_COLS + DROP_OPS, inplace=True, errors="ignore")

df["event_cause"] = df["event_cause"].str.lower().str.strip()
df["event_cause"] = df["event_cause"].replace({
    "fog / low visibility": "others",
    "test_demo":            "others",
    "debris":               "others",
})

# ─── FEATURE ENGINEERING ─────────────────────────────────────────────────────
df["start_datetime"] = pd.to_datetime(df["start_datetime"], utc=True, errors="coerce")
df["hour"]          = df["start_datetime"].dt.hour
df["day_of_week"]   = df["start_datetime"].dt.dayofweek
df["month"]         = df["start_datetime"].dt.month
df["week_of_year"]  = df["start_datetime"].dt.isocalendar().week.astype(int)
df["quarter"]       = df["start_datetime"].dt.quarter
df["is_weekend"]    = (df["start_datetime"].dt.dayofweek >= 5).astype(int)

def time_bucket(h):
    if h < 6:   return "night"
    if h < 12:  return "morning"
    if h < 18:  return "afternoon"
    return "evening"

df["time_bucket"] = df["hour"].apply(time_bucket)
df["planned_flag"] = (df["event_type"] == "planned").astype(int)

# ── NEW: domain-based route event flag ──────────────────────────────────────
# Replaces the coordinate proxy with clean domain knowledge.
# VIP/procession/construction always have route definitions — this is NOT leakage:
# it's the same information that endlongitude was proxying, expressed explicitly.
ROUTE_EVENTS = {"vip_movement", "procession", "construction", "public_event", "protest"}
df["is_route_event"] = df["event_cause"].isin(ROUTE_EVENTS).astype(int)

df["zone"]     = df["zone"].fillna("Unknown")
df["junction"] = df["junction"].fillna("Unknown")
df["corridor"] = df["corridor"].fillna("Unknown")
df["priority"] = df["priority"].fillna("Unknown")


# ─── ABLATION FEATURE SET ────────────────────────────────────────────────────
# REMOVED: endlongitude, endlatitude, has_end_coords — the proxy features
# REMOVED: all 10 features with negative importance from original run
#           (latitude, longitude, hour, time_bucket, is_weekend, has_vehicle_info,
#            police_station, junction, zone_missing, junction_missing)
# KEPT:    only features with p < 0.10 from original + new domain feature

ABLATION_FEATURES = [
    # Core event identity
    "event_cause",       # p=0.024 in original ✓
    "event_type",        # p=0.001 ✓
    "planned_flag",      # p=0.013 ✓

    # New domain feature (replaces coordinate proxy cleanly)
    "is_route_event",

    # Spatial (categorical, not raw coordinates)
    "corridor",          # p=0.054, borderline — keep for this run

    # Time (significant)
    "month",             # p=0.007 ✓
    "day_of_week",       # p=0.201, borderline — check importance

    # Excluded from original: priority (inverted, p=0.370 not sig)
    # Excluded: police_station (negative importance)
    # Excluded: zone (p=0.500, zero importance)
    # Excluded: all raw coordinate features
]

ABLATION_FEATURES = [c for c in ABLATION_FEATURES if c in df.columns]
print(f"Ablation feature count: {len(ABLATION_FEATURES)}")
print(f"Features: {ABLATION_FEATURES}")

# ─── TIME-BASED SPLIT ────────────────────────────────────────────────────────
df_sorted  = df.sort_values(TIME_COL).reset_index(drop=True)
split_idx  = int(len(df_sorted) * TRAIN_RATIO)
train_data = df_sorted.iloc[:split_idx][ABLATION_FEATURES + [TARGET]].copy()
test_data  = df_sorted.iloc[split_idx:][ABLATION_FEATURES + [TARGET]].copy()

print(f"Train: {len(train_data)}  |  Test: {len(test_data)}")
print(f"Test positive rate: {test_data[TARGET].mean()*100:.2f}%")



# ─── SMOOTHED TARGET ENCODING (computed on train only) ──────────────────────
# Bayesian smoothing: blend category-specific closure rate with global mean
# to avoid overfitting to rare categories. k=20 is the smoothing strength.
print("\n" + "=" * 60)
print("STEP 3 — Target Encoding (train-only, no leakage)")
print("=" * 60)

global_rate = train_data[TARGET].astype(int).mean()
print(f"Global closure rate: {global_rate*100:.2f}%")

ENCODING_FEATURES = ["event_cause", "corridor"]
encoding_map = {}

for col in ENCODING_FEATURES:
    # Compute statistics on TRAIN only
    rates = train_data.groupby(col)[TARGET].agg(["sum", "count"]).reset_index()
    rates.columns = [col, "sum", "count"]
    
    # Bayesian smoothing
    k = 20  # smoothing weight — lower = more trust in category, higher = more trust in global
    rates["smoothed"] = (rates["sum"].astype(float) + k * global_rate) / (rates["count"] + k)
    
    # Create mapping dict
    encoding_map[col] = dict(zip(rates[col], rates["smoothed"]))
    print(f"\nEncoding {col}:")
    print(rates.sort_values("smoothed", ascending=False).head(10).to_string(index=False))
    
    # Map to BOTH train and test
    new_col_name = f"{col}_encoded_rate"
    train_data[new_col_name] = train_data[col].map(encoding_map[col]).fillna(global_rate)
    test_data[new_col_name]  = test_data[col].map(encoding_map[col]).fillna(global_rate)
    
    print(f"  → Created feature: {new_col_name}")

# ─── UPDATE ABLATION FEATURES ─────────────────────────────────────────────────
# Remove raw categoricals, add encoded versions
ABLATION_FEATURES = [c for c in ABLATION_FEATURES if c not in ENCODING_FEATURES]
ABLATION_FEATURES += [f"{col}_encoded_rate" for col in ENCODING_FEATURES]

print(f"\nUpdated ablation features ({len(ABLATION_FEATURES)} total):")
print(ABLATION_FEATURES)

# Re-align train/test data to match features
train_data = train_data[ABLATION_FEATURES + [TARGET]].copy()
test_data  = test_data[ABLATION_FEATURES + [TARGET]].copy()

# ─── AUTOGLUON — ABLATION RUN ────────────────────────────────────────────────
# 1800s gives CatBoost / LightGBM time to train. These models matter more
# here because features are purely categorical + time — boosting handles
# this better than RF once coordinate shortcuts are removed.
HYPERPARAMETERS = {
    "GBM": [
        {},
        {"num_leaves": 64, "learning_rate": 0.05},
        {"num_leaves": 32, "learning_rate": 0.01, "n_estimators": 1000},
    ],
    "CAT": [
        {},
        {"learning_rate": 0.03, "depth": 8},
        {"learning_rate": 0.01, "depth": 10, "iterations": 2000},
    ],
    "XGB": {},
    "RF":  {},
    "XT":  {},
}

predictor_abl = TabularPredictor(
    label        = TARGET,
    problem_type = "binary",
    eval_metric  = "average_precision",
    path         = str(OUTPUT_DIR_ABL),
    verbosity    = 2,
)

predictor_abl.fit(
    train_data      = train_data,
    hyperparameters = HYPERPARAMETERS,
    time_limit      = TIME_LIMIT,
    presets         = "best_quality",
    num_bag_folds   = 5,
    num_bag_sets    = 1,
    num_stack_levels= 1,
    dynamic_stacking = False, 
)

# ─── EVALUATE ────────────────────────────────────────────────────────────────
print("\n" + "=" * 60)
print("ABLATION LEADERBOARD")
print("=" * 60)
lb = predictor_abl.leaderboard(test_data, silent=True)
print(lb[["model", "score_test", "score_val"]].to_string())
lb.to_csv(RESULTS_DIR / "leaderboard_ablation.csv", index=False)

y_test = test_data[TARGET].astype(int)
y_prob = predictor_abl.predict_proba(test_data)[True].values
y_pred = predictor_abl.predict(test_data).astype(int)

prauc  = average_precision_score(y_test, y_prob)
rocauc = roc_auc_score(y_test, y_prob)
f1     = f1_score(y_test, y_pred)

print(f"\nAblation PR-AUC  : {prauc:.4f}")
print(f"Ablation ROC-AUC : {rocauc:.4f}")
print(f"Ablation F1      : {f1:.4f}")
print(classification_report(y_test, y_pred, target_names=["No Closure", "Closure"]))

# ─── FEATURE IMPORTANCE ──────────────────────────────────────────────────────
try:
    imp = predictor_abl.feature_importance(test_data, num_shuffle_sets=5, silent=True)
    print("\nAblation feature importance:")
    print(imp.to_string())
    imp.to_csv(RESULTS_DIR / "feature_importance_ablation.csv")
except Exception as e:
    print(f"FI skipped: {e}")

# ─── COMPARISON SUMMARY ──────────────────────────────────────────────────────
print("\n" + "=" * 60)
print("RESULT INTERPRETATION")
print("=" * 60)
if prauc >= 0.82:
    verdict = "GOOD: Model genuinely learned event_cause + corridor patterns. " \
              "endlongitude was a shortcut, not the only signal. Use this ablation model."
elif prauc >= 0.65:
    verdict = "PARTIAL: Meaningful signal remains without coordinates. " \
              "Add smoothed historical closure rates per corridor as explicit features to recover performance."
else:
    verdict = "POOR: Model over-relied on coordinate proxy. " \
              "Revisit feature engineering — consider external data sources for spatial risk."

print(f"Ablation PR-AUC = {prauc:.4f}")
print(f"Verdict: {verdict}")

# ─── PER-CAUSE BREAKDOWN (ablation) ─────────────────────────────────────────
test_eval = test_data.copy()
test_eval["pred_prob"] = y_prob

per_cause = (
    test_eval.groupby("event_cause")
    .agg(
        n              = (TARGET, "count"),
        actual_rate    = (TARGET, "mean"),
        mean_pred_prob = ("pred_prob", "mean"),
    )
    .sort_values("actual_rate", ascending=False)
)
per_cause["actual_rate"]    = (per_cause["actual_rate"] * 100).round(1)
per_cause["mean_pred_prob"] = (per_cause["mean_pred_prob"] * 100).round(1)
per_cause["gap"]            = (per_cause["mean_pred_prob"] - per_cause["actual_rate"]).abs().round(1)

print("\nPer-cause ablation comparison (gap = |pred - actual|):")
print(per_cause.to_string())
per_cause.to_csv(RESULTS_DIR / "per_cause_ablation.csv")

print(f"\nMean absolute gap (ablation): {per_cause['gap'].mean():.2f}%")
print("Compare to original mean gap (should have been ~0.1% — suspiciously low).")
print("Ablation gap of 5-10% is HEALTHY — shows genuine uncertainty, not memorisation.")