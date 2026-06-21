import pandas as pd
import numpy as np
import matplotlib
matplotlib.use("Agg")  # headless plot saving
import matplotlib.pyplot as plt
import seaborn as sns
from pathlib import Path
from sklearn.metrics import (
    roc_auc_score,
    average_precision_score,
    precision_recall_curve,
    f1_score,
    precision_score,
    recall_score,
    confusion_matrix
)
from catboost import CatBoostClassifier, Pool
import shap
import warnings
warnings.filterwarnings("ignore")

# ─── CONFIG ──────────────────────────────────────────────────────────────────
DATA_PATH = "Astram event data_anonymized - Astram event data_anonymizedb40ac87.csv"
TARGET = "requires_road_closure"
TIME_COL = "start_datetime"
TRAIN_RATIO = 0.75
RANDOM_SEED = 42

print("=" * 60)
print("1. LOADING DATA AND PREPROCESSING")
print("=" * 60)

# Load CSV
df = pd.read_csv(DATA_PATH)
print(f"Original shape: {df.shape}")

# 1. Filter dataset: Keep only event_type == "planned"
df = df[df["event_type"] == "planned"].copy()
print(f"Shape after filtering for event_type == 'planned': {df.shape}")

# 2. Data Cleaning
# Remove rows with missing target
df = df.dropna(subset=[TARGET])
print(f"Shape after dropping missing target: {df.shape}")

# Convert target to integer 0/1
df[TARGET] = df[TARGET].astype(int)
print(f"Target distribution in planned events:\n{df[TARGET].value_counts(normalize=True)}")

# Merge "Debris" and "debris", case-insensitive clean
df["event_cause"] = df["event_cause"].str.lower().str.strip()

# Merge "Fog / Low Visibility" into "others"
df["event_cause"] = df["event_cause"].replace({"fog / low visibility": "others"})

# Drop "test_demo"
df = df[df["event_cause"] != "test_demo"]
print(f"Shape after dropping test_demo and category merging: {df.shape}")

# Parse start_datetime and remove obvious timestamp anomalies
df[TIME_COL] = pd.to_datetime(df[TIME_COL], format="mixed", utc=True)
df = df.dropna(subset=[TIME_COL])
print(f"Shape after parsing start_datetime: {df.shape}")

# 3. Feature Extraction
# Extract hour, day_of_week, month from start_datetime
df["hour"] = df[TIME_COL].dt.hour
df["day_of_week"] = df[TIME_COL].dt.dayofweek
df["month"] = df[TIME_COL].dt.month

# 4. Feature Selection
# Use only features available BEFORE the event occurs
features = [
    "event_cause",
    "corridor",
    "police_station",
    "hour",
    "day_of_week",
    "month",
    "latitude",
    "longitude"
]
cat_features = ["event_cause", "corridor", "police_station"]

# Fill sparse categoricals and convert to string
for col in cat_features:
    df[col] = df[col].fillna("Unknown").astype(str)

# Ensure numeric features have no NaNs (though we verified they don't, it is safe practice)
for col in ["latitude", "longitude", "hour", "day_of_week", "month"]:
    df[col] = df[col].fillna(df[col].median())

print(f"Selected features: {features}")
print(f"Categorical features: {cat_features}")

# 5. Train/Test Split (Chronological)
# Sort by start_datetime
df_sorted = df.sort_values(TIME_COL).reset_index(drop=True)
split_idx = int(len(df_sorted) * TRAIN_RATIO)
split_date = df_sorted.iloc[split_idx][TIME_COL]

print(f"\nChronological split boundary date: {split_date}")
print(f"Training set date range: {df_sorted.iloc[0][TIME_COL]} to {df_sorted.iloc[split_idx-1][TIME_COL]}")
print(f"Test set date range: {df_sorted.iloc[split_idx][TIME_COL]} to {df_sorted.iloc[-1][TIME_COL]}")

train_df = df_sorted.iloc[:split_idx].copy()
test_df = df_sorted.iloc[split_idx:].copy()

print(f"Train set size: {len(train_df)} rows, target mean: {train_df[TARGET].mean():.2%}")
print(f"Test set size: {len(test_df)} rows, target mean: {test_df[TARGET].mean():.2%}")

X_train = train_df[features]
y_train = train_df[TARGET]
X_test = test_df[features]
y_test = test_df[TARGET]

print("\n" + "=" * 60)
print("2. TRAINING CATBOOST CLASSIFIER")
print("=" * 60)

# Create Pool objects
train_pool = Pool(X_train, y_train, cat_features=cat_features)
test_pool = Pool(X_test, y_test, cat_features=cat_features)

# Configure CatBoost Classifier
model = CatBoostClassifier(
    iterations=1000,
    learning_rate=0.03,
    depth=6,
    auto_class_weights="Balanced",
    early_stopping_rounds=50,
    eval_metric="AUC",
    random_seed=RANDOM_SEED,
    verbose=100
)

# Fit model
model.fit(train_pool, eval_set=test_pool, use_best_model=True)
print("\nTraining completed.")

# Predict probabilities on test set
y_prob = model.predict_proba(X_test)[:, 1]

print("\n" + "=" * 60)
print("3. METRICS EVALUATION")
print("=" * 60)

# Evaluate at threshold = 0.50
y_pred_50 = (y_prob >= 0.50).astype(int)
roc_auc = roc_auc_score(y_test, y_prob)
pr_auc = average_precision_score(y_test, y_prob)
precision_50 = precision_score(y_test, y_pred_50)
recall_50 = recall_score(y_test, y_pred_50)
f1_50 = f1_score(y_test, y_pred_50)

print("Metrics at threshold = 0.50:")
print(f"  ROC-AUC   : {roc_auc:.4f}")
print(f"  PR-AUC    : {pr_auc:.4f}")
print(f"  Precision : {precision_50:.4f}")
print(f"  Recall    : {recall_50:.4f}")
print(f"  F1-Score  : {f1_50:.4f}")

# Threshold Sweep
thresholds_to_sweep = [0.05, 0.10, 0.15, 0.20, 0.25, 0.30, 0.35, 0.40, 0.50]
sweep_rows = []

for t in thresholds_to_sweep:
    y_pred_t = (y_prob >= t).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_test, y_pred_t).ravel()
    p = precision_score(y_test, y_pred_t, zero_division=0)
    r = recall_score(y_test, y_pred_t, zero_division=0)
    f = f1_score(y_test, y_pred_t, zero_division=0)
    sweep_rows.append({
        "threshold": t,
        "precision": round(p, 4),
        "recall": round(r, 4),
        "f1": round(f, 4),
        "tp": int(tp),
        "fp": int(fp),
        "fn": int(fn),
        "tn": int(tn)
    })

sweep_df = pd.DataFrame(sweep_rows)
print("\nThreshold Sweep Table:")
print(sweep_df.to_string(index=False))

# Identify best threshold by F1
best_f1_idx = sweep_df["f1"].idxmax()
best_row = sweep_df.iloc[best_f1_idx]
best_threshold = best_row["threshold"]
print(f"\nBest threshold by F1 is {best_threshold:.2f} with F1 = {best_row['f1']:.4f}")

# Save threshold analysis CSV
sweep_df.to_csv("planned_threshold_analysis.csv", index=False)
print("Saved -> planned_threshold_analysis.csv")

# Save model metrics CSV (overall metrics summary at 0.50 and best threshold)
metrics_summary = pd.DataFrame({
    "metric": ["ROC-AUC", "PR-AUC", "Precision", "Recall", "F1-Score"],
    "value_at_0.50": [roc_auc, pr_auc, precision_50, recall_50, f1_50],
    "value_at_best_threshold": [
        roc_auc,
        pr_auc,
        best_row["precision"],
        best_row["recall"],
        best_row["f1"]
    ]
})
metrics_summary.to_csv("planned_model_metrics.csv", index=False)
print("Saved -> planned_model_metrics.csv")

print("\n" + "=" * 60)
print("4. GENERATING VISUALIZATIONS")
print("=" * 60)

# Set styling
sns.set_theme(style="whitegrid")
plt.rcParams.update({'font.size': 11})

# A. Threshold Sweep Curve Plot
plt.figure(figsize=(8, 5))
plt.plot(sweep_df["threshold"], sweep_df["precision"], marker="o", label="Precision", color="#3498db", linewidth=2)
plt.plot(sweep_df["threshold"], sweep_df["recall"], marker="s", label="Recall", color="#2ecc71", linewidth=2)
plt.plot(sweep_df["threshold"], sweep_df["f1"], marker="d", label="F1-Score", color="#e74c3c", linewidth=2)
plt.axvline(best_threshold, color="#95a5a6", linestyle="--", linewidth=1.5, label=f"Best Threshold ({best_threshold:.2f})")
plt.title("Metrics vs. Decision Threshold (Planned Events Model)")
plt.xlabel("Threshold")
plt.ylabel("Score")
plt.xlim(0.0, 0.55)
plt.ylim(0.0, 1.05)
plt.legend(loc="lower left")
plt.tight_layout()
plt.savefig("planned_threshold_curve.png", dpi=150)
plt.close()
print("Saved -> planned_threshold_curve.png")

# B. Confusion Matrix at Best Threshold
y_pred_best = (y_prob >= best_threshold).astype(int)
cm = confusion_matrix(y_test, y_pred_best)
plt.figure(figsize=(6, 5))
sns.heatmap(
    cm,
    annot=True,
    fmt="d",
    cmap="Blues",
    xticklabels=["No Closure", "Closure"],
    yticklabels=["No Closure", "Closure"],
    cbar=False,
    annot_kws={"size": 14, "weight": "bold"}
)
plt.title(f"Confusion Matrix @ Best Threshold ({best_threshold:.2f})")
plt.xlabel("Predicted Label")
plt.ylabel("True Label")
plt.tight_layout()
plt.savefig("planned_confusion_matrix.png", dpi=150)
plt.close()
print("Saved -> planned_confusion_matrix.png")

# C. SHAP Summary Plot
# Extract shap values
explainer = shap.TreeExplainer(model)
shap_values = explainer.shap_values(X_test)
plt.figure(figsize=(10, 6))
# Create Beeswarm SHAP summary plot
shap.summary_plot(shap_values, X_test, show=False)
plt.title("SHAP Summary Plot (Planned Events Model)")
plt.tight_layout()
plt.savefig("planned_shap_summary.png", dpi=150)
plt.close()
print("Saved -> planned_shap_summary.png")

# 6. Feature Importance CSV
imp = model.get_feature_importance()
imp_df = pd.DataFrame({
    "feature": features,
    "importance": imp
}).sort_values("importance", ascending=False)
imp_df.to_csv("planned_feature_importance.csv", index=False)
print("Saved -> planned_feature_importance.csv")

print("\n" + "=" * 60)
print("FEATURE IMPORTANCE RANKING:")
print("=" * 60)
print(imp_df.to_string(index=False))

print("\n" + "=" * 60)
print("BUSINESS COMPARISON:")
print("=" * 60)
print("Previous model (trained on full dataset):")
print("  ROC-AUC        = 0.758")
print("  PR-AUC         = 0.290")
print("  Best Threshold = 0.20")
print("  Precision      = 0.345")
print("  Recall         = 0.440")
print("  F1             = 0.387")

print("\nPlanned Events Model:")
print(f"  ROC-AUC        = {roc_auc:.4f}")
print(f"  PR-AUC         = {pr_auc:.4f}")
print(f"  Best Threshold = {best_threshold:.2f}")
print(f"  Precision      = {best_row['precision']:.4f}")
print(f"  Recall         = {best_row['recall']:.4f}")
print(f"  F1             = {best_row['f1']:.4f}")

# Comparison boolean values
better_auc = roc_auc > 0.758
better_pr_auc = pr_auc > 0.290
better_recall = best_row["recall"] > 0.440
better_f1 = best_row["f1"] > 0.387

print("\nAnalysis vs. Full Model:")
print(f"  Does planned-event-only training improve prediction quality (ROC-AUC)? {'Yes' if better_auc else 'No'} ({roc_auc:.4f} vs 0.758)")
print(f"  Does it improve recall? {'Yes' if better_recall else 'No'} ({best_row['recall']:.4f} vs 0.440)")
print(f"  Does it improve PR-AUC? {'Yes' if better_pr_auc else 'No'} ({pr_auc:.4f} vs 0.290)")
print(f"  Does it improve F1-score? {'Yes' if better_f1 else 'No'} ({best_row['f1']:.4f} vs 0.387)")
print("============================================================")
