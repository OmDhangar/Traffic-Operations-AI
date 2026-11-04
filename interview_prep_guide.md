# 🎯 ML Model Project Interview Preparation Guide
## Astram Operations Planner — Hybrid-AI Traffic Decision Support System

---

## 📌 Executive Summary / 30-Second Elevator Pitch
> *"Astram Operations Planner is an event-driven, hybrid AI decision-support system built for urban traffic authorities. Rather than just predicting whether a road closure will happen, our platform dynamically routes requests across specialized CatBoost models based on event nature (Planned vs. Incident), calculates corridor vulnerability, recommends 4 operational mitigation strategies (Budget, Balanced, Maximum Safety, Smart Diversion), and provides defensible historical evidence with real-time SHAP explainability under 20ms latency."*

---

## 🏗️ 1. Project Background & Business Context

### The Core Problem
* **Traditional Systems:** Standard traffic management tools are purely reactive or provide simple binary alerts ("High Risk") without actionable guidance.
* **Cost Asymmetry:** In city operations, a **False Negative** (failing to deploy officers to a major event that causes gridlock) carries immense public and economic cost compared to a **False Positive** (deploying a few extra officers).
* **Data Imbalance:** Road closures occur in only **8.27%** of historical events across 8,173 recorded incidents. Standard accuracy metrics ($91\%+$) can be misleading because a model predicting "No Closure" every time achieves 91.7% accuracy while being completely useless.

---

## 🔍 2. Feature Pipeline: Selection, Removal & Engineering

### A. Feature Selection (What We Kept)

| Feature Name | Feature Type | Importance / Rationale |
| :--- | :--- | :--- |
| `event_cause` | Categorical | Top driver of closure risk. (VIP movements/protests are 5.5x more likely to close roads than vehicle breakdowns). |
| `corridor` | Spatial Categorical | **25.8% Feature Importance.** Certain narrow or high-volume corridors (e.g., Mysore Road) have inherently higher baseline risk. |
| `police_station` | Spatial Categorical | **25.7% Feature Importance.** Proxy for jurisdictional coverage and local urban density. |
| `hour`, `day_of_week`, `month` | Temporal | Captures diurnal traffic peaks (8–11 AM, 5–8 PM) and weekend planned event spikes. |
| `latitude`, `longitude` | Spatial Continuous | Provides granular geographic coordinate representation for spatial density models. |
| `planned_flag` | Derived Binary | Explicit flag (`event_type == 'planned'`) to immediately signal high-impact events. |

---

### B. Feature Removal (What We Dropped & Why)

| Category | Columns Dropped | Rationale / Interview Talking Point |
| :--- | :--- | :--- |
| **Data Leakage** | `closed_datetime`, `closed_by_id`, `resolved_datetime`, `resolved_by_id`, `resolved_at_address`, `resolved_at_latitude`, `status`, `authenticated` | **Critical Data Science Hygiene:** These fields are filled *after* the incident is resolved. Including them leads to 100% offline test accuracy, but completely breaks in live production inference. |
| **Pure Identifiers** | `id`, `kgid`, `client_id`, `created_by_id`, `last_modified_by_id`, `citizen_accident_id`, `gba_identifier` | High cardinality IDs cause tree models to memorize specific row IDs rather than learning generalizable traffic patterns. |
| **Zero Signal / Sparse** | `comment`, `map_file`, `meta_data`, `direction`, `route_path` | Columns with 100% missing data or unstructured text without consistent encoding. |
| **Rare Category Noise** | Merged `fog / low visibility` ($n=2$), `test_demo` ($n=3$), `debris` ($n=13$) $\rightarrow$ `others` | Rare categories create noisy leaf nodes in tree splits and degrade generalization on test data. |
| **Inverted Signal / Bias** | `priority` | **Data Discovery:** EDA revealed an inverted correlation (High priority had a 5.9% closure rate vs Low priority's 12.1%). *Why?* High-priority events receive rapid dispatch intervention before closures occur, or priority was assigned post-intake. Kept out of core pruned models to prevent counter-intuitive model bias. |

---

### C. Feature Engineering Thought Process

1. **Domain Alignment & Structural Categorization:**
   - Identified that events naturally partition into **Planned Events** (VIP Transits, Public Events, Demonstrations, Processions) and **Unplanned Incidents** (Accidents, Breakdowns, Tree Falls, Congestion).
   - Created `planned_flag` and `is_route_event` binary flags.

2. **Automated Geolocation Fallback (`GeoLookup` Service):**
   - **Production Constraint:** During live dispatch simulation (`POST /simulate-event`), operators only select a corridor and police station, not exact coordinates.
   - **Solution:** Engineered an automated centroid mapping lookup based on historical mean coordinates for each `police_station` and `corridor` pair, ensuring inference pipeline receives clean spatial features without forcing extra manual data entry.

3. **Target Encoding & Smoothing:**
   - For high-cardinality features like `corridor` and `event_cause` in lighter ablation models, we applied smoothed target encoding with Laplace smoothing factor $k=20$:
     $$\text{Smoothed Rate} = \frac{\text{Positives} + k \times \text{Global Rate}}{\text{Count} + k}$$
   - Prevented overfitting on low-frequency corridors while preserving spatial risk signals.

---

## ⚡ 3. Architecture & Technical Complexity: Hybrid ML & Throughput Strategy

```mermaid
graph TD
    Client[Operator / Frontend] -->|POST /simulate-event| API[FastAPI Router]
    API --> Service[Prediction Service Routing]
    
    Service -->|Planned Event| ModelA[CatBoost Planned Model<br/>100% Recall @ t=0.15]
    Service -->|Unplanned Incident| ModelB[CatBoost Incident Model<br/>General Distribution]
    
    ModelA --> Prob[Closure Probability & Risk Tier]
    ModelB --> Prob
    
    Prob --> StrategyEngine[4-Tier Strategy Generator<br/>Budget / Balanced / Safety / Smart Diversion]
    Prob --> Explain[TreeExplainer SHAP Engine]
    
    StrategyEngine --> Response[JSON Payload < 20ms Latency]
    Explain --> Response
```

### A. Why a Hybrid Architecture over a Monolithic Model?
* **Data Disparity:** Planned events occur less frequently but carry high closure probability (5.5x higher). A single model trained on all data gets dominated by high-volume unplanned incidents (breakdowns, minor jams).
* **Routing Logic:** Requests are dynamically routed:
  - **Planned Model (CatBoost):** Trained exclusively on `event_type == 'planned'`. Optimized for high recall on high-stakes operations.
  - **Incident Model (CatBoost):** Trained on general incident data to handle routine urban traffic events.

---

### B. Accuracy vs. Throughput Trade-offs: Why CatBoost over Heavy AutoGluon Ensembles?
* **AutoGluon Multi-Layer Stacked Ensembles:** Achieved near-perfect test scores (PR-AUC 0.97+) in offline exploration. However, multi-layer stacked ensembles:
  - Required massive memory footprints and sub-second IPC overhead (process queues on Windows servers).
  - Acted as black boxes with high inference latency ($>200\text{ms}$).
* **Production Decision (CatBoost Standalone Models):**
  - **Inference Speed:** Lightweight `.pkl` serialization delivers sub-20ms inference time (high throughput).
  - **Categorical Handling:** Native target statistics handling without needing giant sparse one-hot encoded matrices.
  - **Explainability:** Fully compatible with SHAP `TreeExplainer` for sub-second linear SHAP value generation.

---

### C. Cost-Asymmetric Decisioning & Threshold Tuning
* **Metric Choice:** Evaluated models using **PR-AUC (Precision-Recall AUC)** instead of standard Accuracy or ROC-AUC, due to the 8.27% class imbalance.
* **Operating Point Shift:**
  - Standard threshold ($t = 0.50$): Yielded 54.4% Precision and 84.1% Recall.
  - **Optimal Decision Threshold ($t = 0.15 - 0.25$):** Precision = 49.4%, **Recall = 100%**.
  - **Business Justification:** In traffic command centers, catching 100% of actual road closures is paramount. A false alarm costs a few extra barricades; an uncaught closure leads to catastrophic city-wide traffic paralysis.

---

## 💼 4. Business Impact & Decision Support Framework

```
         [ Baseline Risk Probability ]
                      │
        ┌─────────────┴─────────────┐
        ▼                           ▼
[ Corridor Vulnerability ]   [ Historical Defensible Evidence ]
(Historical Rate + Alternate) (Top 3 Similar Historical Events)
        │                           │
        └─────────────┬─────────────┘
                      ▼
  [ 4-Tier Operational Strategy Generator ]
   1. Budget Plan       (50% lower resources)
   2. Balanced Plan     (ML-optimized baseline)
   3. Maximum Safety    (+4 officers, +4 barricades)
   4. Smart Diversion   (Detours + Key Intersections)
```

### 1. Actionable Mitigation vs. Passive Prediction
- **Value Add:** Rather than displaying a passive risk percentage, Astram translates probabilities into **4 discrete deployment packages**, giving incident commanders ready-to-deploy choices tailored to budget and risk tolerance.

### 2. Defensible Evidence Engine
- **Value Add:** Operators face scrutiny when deploying traffic detours. Astram queries an 8,173-row historical SQLite database to surface the **Top 3 Similar Historical Events** (same corridor and cause), giving commanders empirical, audit-proof justification.

### 3. Post-Event Feedback Loop (Continuous Learning)
- **Value Add:** Closed-loop architecture allows dispatchers to log actual operational outcomes back into the SQLite storage, establishing ground-truth data to continuously tune threshold parameters and resource multipliers over time.

---

## 🧠 5. Project ML Deep-Dive: Technical Questions & Detailed Answers

This section covers the exact machine learning concepts, algorithms, and engineering choices used in this project, formatted as tough interview questions with rigorous answers and interviewer follow-up traps.

---

### Q1: Class Imbalance, PR-AUC vs. ROC-AUC, and Decision Threshold Tuning
**Question:** *"Your dataset had an 8.27% positive class rate. Why did you choose PR-AUC over ROC-AUC, and how did you choose your operational decision threshold?"*

* **The Problem:** In an 8,173-row dataset with only 676 road closures ($8.27\%$), a naive classifier predicting the majority class ("No Closure") achieves **$91.73\%$ accuracy** while providing **$0\%$ utility**.
* **Why ROC-AUC Fails Here:** 
  $$\text{FPR} = \frac{\text{FP}}{\text{FP} + \text{TN}}$$
  Because the number of true negatives ($\text{TN} \approx 7,497$) is overwhelmingly large, a massive surge in False Positives (e.g., 200 false alarms) results in an FPR of only $\frac{200}{200 + 7497} \approx 0.026$ ($2.6\%$). This creates an artificially inflated, optimistic ROC curve that hides poor precision.
* **Why PR-AUC (Average Precision) is King:** 
  $$\text{Precision} = \frac{\text{TP}}{\text{TP} + \text{FP}}, \quad \text{Recall} = \frac{\text{TP}}{\text{TP} + \text{FN}}$$
  PR-AUC isolates the minority positive class. It evaluates precision directly against recall without being diluted by the large negative class. The random baseline for PR-AUC is equal to the positive class prevalence ($0.0827$), whereas ROC-AUC baseline is always $0.5$.
* **Asymmetric Cost Matrix & Threshold Tuning:**
  - Standard model threshold is $t = 0.50$, yielding $54.4\%$ Precision and $84.1\%$ Recall.
  - In municipal traffic dispatch (and mission-critical operations), the cost of a **False Negative** ($C_{\text{FN}}$: missing a major closure, resulting in gridlock, emergency route blockages, and public safety hazard) is at least **$5\times \text{to } 10\times$ higher** than a **False Positive** ($C_{\text{FP}}$: deploying a few precautionary barricades/traffic marshals):
    $$\text{Expected Cost} = C_{\text{FP}} \cdot \text{FP} + C_{\text{FN}} \cdot \text{FN}$$
  - By systematically sweeping thresholds from $0.05$ to $0.50$ via [th.py](file:///d:/Projects/MLRound-2/th.py), we identified an operational threshold $t \in [0.15, 0.25]$. At $t = 0.15$, our planned model achieves **$100\%$ Recall** ($\text{FN} = 0$) with $\sim 49.4\%$ Precision, guaranteeing zero missed high-stakes closures.
* **Follow-up / Interviewer Trap:** *"Why didn't you just use SMOTE (Synthetic Minority Over-sampling Technique)?"*
  - **Defense:** *"SMOTE generates synthetic examples in continuous Euclidean feature space via $k$-nearest neighbors. Our dataset is heavily categorical (`corridor`, `event_cause`, `police_station`). SMOTE in high-cardinality discrete spaces creates unrealistic synthetic combinations (e.g., an impossible corridor/police station pair) and distorts non-linear tree boundaries. Instead, we addressed imbalance via algorithmic cost weighting (`auto_class_weights='Balanced'` in CatBoost), focal loss formulation, and post-hoc threshold moving."*

---

### Q2: Gradient Boosting Architectures — Why CatBoost over LightGBM, XGBoost, and AutoGluon Ensembles?
**Question:** *"You explored AutoGluon, LightGBM, XGBoost, and CatBoost. What are the fundamental algorithmic differences between them, and why did CatBoost win the production slot?"*

* **Algorithmic Breakdown:**
  1. **XGBoost (Extreme Gradient Boosting):**
     - Splits trees **depth-wise** (level-wise).
     - Uses second-order Taylor expansion of the loss function:
       $$\mathcal{L}^{(t)} \approx \sum_{i=1}^n \left[ l(y_i, \hat{y}^{(t-1)}) + g_i f_t(x_i) + \frac{1}{2} h_i f_t^2(x_i) \right] + \Omega(f_t)$$
       where $g_i = \partial_{\hat{y}} l$ (gradient) and $h_i = \partial^2_{\hat{y}} l$ (hessian).
     - Traditionally requires pre-encoding of categoricals (one-hot or label encoding), which balloons memory on high-cardinality features.
  2. **LightGBM:**
     - Splits trees **leaf-wise** (best-first) choosing the leaf that maximizes loss reduction.
     - Uses **GOSS** (Gradient-based One-Side Sampling) to keep instances with large gradients and randomly sample small gradients, and **EFB** (Exclusive Feature Bundling) to bundle mutually exclusive sparse features.
     - Faster training, but leaf-wise splitting can overfit rapidly on small-to-medium datasets ($<10k$ rows) like ours.
  3. **CatBoost (Categorical Boosting):**
     - Grows **symmetric / oblivious decision trees**, where the exact same splitting criterion is applied across an entire level of the tree. This acts as a structural regularizer against overfitting.
     - **Ordered Target Statistics (TS):** To compute categorical target encoding without data leakage (target contamination), CatBoost simulates an online sequential arrival of data:
       $$\hat{x}_i^k = \frac{\sum_{j=1}^{i-1} [x_j^k = x_i^k] y_j + a \cdot p}{\sum_{j=1}^{i-1} [x_j^k = x_i^k] + a}$$
       where only prior rows in a random permutation are used to compute the category mean, eliminating target leakage inside boosting iterations.
     - **Ordered Boosting:** Calculates gradient steps using models trained strictly on preceding samples, preventing prediction shift (bias in residual estimates).
* **Production Decision Matrix (Accuracy vs. Throughput):**
  - **AutoGluon Multi-layer Stacking:** Offline exploration yielded PR-AUC $>0.97$ using a 5-fold bagged ensemble stacked into Level-2 neural nets and random forests. However:
    - High inference latency ($>200\text{ms}$) due to evaluating 12+ base models sequentially.
    - Massive memory footprint ($>1.2\text{GB}$) and IPC worker process queue contention on Windows production servers.
  - **Standalone CatBoost:**
    - Sub-20ms inference latency (fast evaluation of symmetric tree bitwise indices via SIMD instructions).
    - Compact artifact size ($<15\text{MB}$ pickle).
    - Native support for Fast SHAP `TreeExplainer`.

---

### Q3: Model Explainability — SHAP (TreeExplainer) vs. Permutation Feature Importance
**Question:** *"How did you implement model explainability in Astram, and what are the mathematical properties of SHAP values compared to standard feature importance?"*

* **The Problem with Standard Tree Feature Importance (Gini / MDI / Permutation):**
  - **Mean Decrease in Impurity (MDI / Gini importance):** Biased toward continuous features and high-cardinality categoricals because they offer more splitting opportunities. It is strictly a **global** metric and cannot explain individual predictions.
  - **Permutation Importance:** Measures global loss change when a feature is shuffled. It breaks feature correlations, producing physically impossible synthetic points.
* **SHAP (SHapley Additive exPlanations):**
  - Rooted in cooperative game theory (Lloyd Shapley, 1953). Treats features as players in a coalition, where the payout is the model's prediction $f(x) - \mathbb{E}[f(x)]$.
  - The Shapley value for feature $i$ is the weighted average of its marginal contribution across all possible subsets of features $S \subseteq F \setminus \{i\}$:
    $$\phi_i(x) = \sum_{S \subseteq F \setminus \{i\}} \frac{|S|! (|F| - |S| - 1)!}{|F|!} \left[ f_x(S \cup \{i\}) - f_x(S) \right]$$
* **The 4 Fundamental Axioms Guaranteed by SHAP:**
  1. **Efficiency / Local Accuracy:** The sum of feature attributions equals the difference between the model output and the expected baseline: $\sum_{i=1}^M \phi_i(x) = f(x) - \phi_0$.
  2. **Symmetry:** If two features contribute equally to all coalitions, their Shapley values are identical.
  3. **Dummy / Null Player:** If a feature does not alter the prediction in any coalition, its Shapley value is strictly $0$.
  4. **Additivity:** For ensemble models, the Shapley value of the ensemble is the weighted sum of the Shapley values of the individual trees: $\phi_i(f + g) = \phi_i(f) + \phi_i(g)$.
* **TreeExplainer Algorithmic Efficiency:**
  - While exact Shapley computation is exponential ($\mathcal{O}(2^{|F|})$), Lundberg's `TreeExplainer` exploits tree topology to compute exact local SHAP values in polynomial time:
    $$\mathcal{O}(T \cdot L \cdot D^2)$$
    where $T$ is the number of trees, $L$ is the number of leaves, and $D$ is maximum tree depth. This allows Astram's [explainability_service.py](file:///d:/Projects/MLRound-2/Submission/astram-operations-api/backend/app/services/explainability_service.py) to generate on-the-fly explanations under $10\text{ms}$ per dispatch request.

---

### Q4: Data Leakage Prevention, Feature Hygiene & The "Priority Inversion" Paradox
**Question:** *"Walk me through how you audited your data for data leakage and why you dropped the `priority` column despite it being a seemingly obvious predictive feature."*

* **Data Leakage Taxonomy & Auditing:**
  1. **Target / Outcome Leakage:**
     - Dropped `closed_datetime`, `closed_by_id`, `resolved_datetime`, `resolved_by_id`, `resolved_at_latitude/longitude`, and `status`.
     - *Why:* These fields are populated by operators *during or after* the road closure is already resolved. An un-cleansed model uses `closed_datetime != null` as a shortcut, achieving $100\%$ accuracy in training but failing completely in production where these fields are initially blank.
  2. **Operational Artifacts:**
     - Dropped `authenticated` and `modified_datetime` because they reflect administrative triage workflows rather than ground-truth physical traffic conditions.
  3. **High-Cardinality Identifiers:**
     - Dropped `id`, `kgid`, `citizen_accident_id`, and `client_id` to prevent leaf nodes from memorizing individual incident primary keys.
* **The Priority Inversion Paradox (Confounding Variable Bias):**
  - **EDA Discovery:** Events marked as `"High Priority"` exhibited an empirical road closure rate of **$5.9\%$**, whereas `"Low Priority"` events exhibited a closure rate of **$12.1\%$** (an inverted correlation!).
  - **Root Cause Analysis (Operational Intervention Bias):**
    - High-priority incidents (e.g., accidents on major arterial roads) trigger immediate, aggressive police dispatch within minutes, clearing blockages before a full road closure becomes necessary.
    - Low-priority incidents are left unattended longer, allowing secondary congestion to snowball into mandatory road closures.
  - **Decision:** Including `priority` would train the model to output a *lower* closure probability when an operator flags an event as high priority—a dangerous and counter-intuitive model bias. It was deliberately pruned from the feature set.

---

### Q5: Bayesian Smoothed Target Encoding & Handling Spatial High-Cardinality
**Question:** *"How did you encode high-cardinality spatial features like `corridor` and `police_station` without causing target leakage or overfitting on rare locations?"*

* **The Problem with One-Hot vs. Label Encoding:**
  - `police_station` and `corridor` have dozens of distinct categorical levels.
  - One-hot encoding creates extreme dimensionality, sparsity, and slows tree splits.
  - Label encoding introduces an arbitrary numeric ordering ($1, 2, 3\dots$) that has no monotonic relationship with closure probability.
* **Bayesian Smoothed Target Encoding (Laplace Smoothing):**
  - For ablation experiments and linear baselines in [th.py](file:///d:/Projects/MLRound-2/th.py), we implemented empirical Bayesian target encoding with a smoothing constant $k = 20$:
    $$\hat{S}_c = \frac{\sum_{i \in c} y_i + k \cdot \bar{y}_{\text{global}}}{N_c + k}$$
    where $N_c$ is the number of historical occurrences for category $c$, and $\bar{y}_{\text{global}}$ is the overall dataset positive rate ($0.0827$).
  - **Why This Prevents Overfitting:**
    - For high-volume corridors ($N_c = 500$), the category empirical mean dominates ($\frac{500}{520} \approx 96\%$ weight).
    - For rare corridors ($N_c = 2$), the estimate is shrunk toward the global prior mean $\bar{y}_{\text{global}}$ ($\frac{20}{22} \approx 91\%$ weight on the global prior), preventing extreme probability spikes on low-sample noise.

---

### Q6: Chronological (Time-Based) Splitting vs. Random K-Fold Cross-Validation
**Question:** *"Why did you use a 75/25 chronological time split instead of standard 5-fold stratified cross-validation?"*

* **The Flaw of Random Splitting in Temporal Data:**
  - Standard random $K$-fold cross-validation randomly shuffles rows across splits.
  - In urban event logs, events exhibit strong **temporal autocorrelation** (e.g., an ongoing festival week, roadwork phase, seasonal monsoon patterns).
  - Shuffling allows data from day $T+1$ to train a model predicting day $T$. This induces **lookahead bias**, yielding over-optimistic validation metrics that collapse in live deployment.
* **Chronological Split Implementation:**
  - Sorted all 8,173 events by `start_datetime`.
  - Assigned the first $75\%$ chronologically to training and the remaining $25\%$ strictly to testing.
  - Tested whether rare categories (such as VIP movements and public protests) had adequate representation across the temporal split boundary (verified via lines 224-231 in [Autogluon.py](file:///d:/Projects/MLRound-2/Autogluon.py)).

---

### Q7: Probability Calibration — Why Tree Outputs Aren't True Probabilities
**Question:** *"Does a CatBoost prediction of 0.80 mean there is an 80% chance of road closure? How do you assess and calibrate model probabilities?"*

* **Why Tree Models Produce Uncalibrated Probabilities:**
  - Tree ensembles split feature space into hypercubes and compute leaf averages. When trained with boosting and cross-entropy loss, predictions tend to be pushed toward $0$ and $1$ as boosting rounds increase.
  - Furthermore, using `auto_class_weights='Balanced'` artificially multiplies positive gradients by $\frac{N_{\text{neg}}}{N_{\text{pos}}} \approx 11.08$, systematically shifting raw sigmoid scores higher.
* **Evaluation via Reliability Diagram (Calibration Curve):**
  - Binned predicted probabilities into quantiles and plotted mean predicted probability against observed fraction of road closures (implemented in Step 10 of [Autogluon.py](file:///d:/Projects/MLRound-2/Autogluon.py)).
  - Evaluated using **Brier Score**:
    $$\text{BS} = \frac{1}{N} \sum_{i=1}^N (p_i - y_i)^2$$
* **Post-Processing Calibration Techniques:**
  - **Platt Scaling:** Fits a logistic regression model on raw log-odds outputs: $P(y=1|f) = \frac{1}{1 + \exp(A \cdot f(x) + B)}$. Best for sigmoid-distorted outputs with moderate sample sizes.
  - **Isotonic Regression:** Fits a non-parametric piecewise constant monotonic step function. Highly flexible, but requires sufficient validation data to prevent overfitting.
* **Operational Impact:** Accurate probability calibration is essential in Astram because downstream utility functions directly weigh expected deployment costs against failure penalties.

---

### Q8: Hybrid Specialized Routing vs. Monolithic Modeling
**Question:** *"Why did you split your pipeline into two specialized CatBoost models (Planned vs. Incident) instead of training a single monolithic model?"*

* **Structural Distribution Divergence:**
  - **Planned Events** (VIP Transits, Marathons, Protests, Processions):
    - Closure rate: $>45\%$.
    - Drivers: Pre-scheduled routes, high jurisdictional coordination, calendar seasonality, fixed corridor paths.
  - **Unplanned Incidents** (Accidents, Vehicle Breakdowns, Waterlogging, Tree Falls):
    - Closure rate: $<6\%$.
    - Drivers: Stochastic spatial distribution, rush-hour volume surges, weather anomalies, road narrowness.
* **Negative Transfer in Monolithic Models:**
  - When trained jointly, the high volume of minor breakdowns ($>7,000$ rows) dilutes tree split choices, forcing tree algorithms to prioritize variance reduction on routine incidents at the expense of rare, high-impact planned events.
* **The Hybrid Router Solution:**
  - [PredictionService.predict](file:///d:/Projects/MLRound-2/Submission/astram-operations-api/backend/app/services/prediction_service.py#L50-L81) inspects event taxonomy and routes incoming payloads to:
    1. **Planned Model:** Trained strictly on scheduled operations, calibrated for maximum recall and detour impact.
    2. **Incident Model:** Calibrated for spatial density and rapid baseline triage.

---

## 🏛️ 6. Most-Asked ML Concepts for Product-Based Companies (Ion Group & Fintech Focus)

Product-based companies—especially high-performance financial systems providers like **ION Group** (as well as Bloomberg, BlackRock, Barclays, Citadel, and DE Shaw)—assess candidates on mathematical foundations, low-latency system design, time-series rigor, and production trade-offs.

---

### Category A: Mathematical Foundations & Supervised Learning

#### 1. Bias-Variance Trade-Off (Mathematical Derivation)
* **The Derivation:** For a regression problem $y = f(x) + \epsilon$ where $\mathbb{E}[\epsilon] = 0$ and $\text{Var}(\epsilon) = \sigma^2$:
  The expected squared test error of an estimator $\hat{f}(x)$ at point $x$ decomposes into:
  $$\mathbb{E}[(y - \hat{f}(x))^2] = \text{Bias}[\hat{f}(x)]^2 + \text{Var}[\hat{f}(x)] + \sigma^2$$
  where:
  - $\text{Bias}[\hat{f}(x)] = \mathbb{E}[\hat{f}(x)] - f(x)$ (error from erroneous model assumptions)
  - $\text{Var}[\hat{f}(x)] = \mathbb{E}[(\hat{f}(x) - \mathbb{E}[\hat{f}(x)])^2]$ (sensitivity to fluctuations in training set)
  - $\sigma^2$ is the irreducible noise in the ground-truth data.
* **Interview Talking Point:** High model complexity (deep unconstrained decision trees) minimizes bias but increases variance; simple linear models exhibit high bias but near-zero variance. Ensemble methods target specific components: Bagging reduces variance; Boosting reduces bias.

#### 2. L1 (Lasso) vs. L2 (Ridge) Regularization — Geometry & Sparsity
* **Loss Formulations:**
  - **Ridge (L2):** $\mathcal{L}_{\text{Ridge}} = \sum (y_i - w^T x_i)^2 + \lambda \sum w_j^2$
  - **Lasso (L1):** $\mathcal{L}_{\text{Lasso}} = \sum (y_i - w^T x_i)^2 + \lambda \sum |w_j|$
* **Why L1 Causes Feature Selection / Sparsity (Exact Zero Weights):**
  - **Geometric Intuition:** The L1 constraint region is a rotated hypercube (diamond/polytope with sharp corners on the coordinate axes), whereas L2 is a hypersphere (smooth circle). The elliptical contours of the unconstrained OLS loss function intersect the constraint region at the corners of the L1 diamond—which lie directly on the axis where $w_j = 0$.
  - **Gradient / Subgradient Intuition:**
    - In L2, gradient descent step is $w \leftarrow w(1 - 2\eta\lambda) - \eta \nabla \mathcal{L}$. The shrinkage is proportional to $w$: as $w \to 0$, shrinkage diminishes, never reaching exact 0.
    - In L1, the penalty derivative is $\lambda \cdot \text{sign}(w)$. It applies a constant downward force regardless of weight magnitude, driving weights directly to zero.
  - **Bayesian Prior Interpretation:**
    - Ridge regression is MAP (Maximum A Posteriori) estimation assuming a **Gaussian prior** on weights: $w \sim \mathcal{N}(0, \sigma_0^2)$.
    - Lasso regression is MAP estimation assuming a **Laplace (double-exponential) prior** on weights: $w \sim \text{Laplace}(0, b)$, which has a sharp probability density peak at zero.

#### 3. Logistic Regression & Loss Derivation from Maximum Likelihood Estimation (MLE)
* **The Formulation:** Given $P(y=1|x) = \sigma(w^T x) = \frac{1}{1 + e^{-w^T x}}$.
* **MLE Derivation:** Under the Bernoulli likelihood assumption:
  $$L(w) = \prod_{i=1}^N p_i^{y_i} (1 - p_i)^{1 - y_i}$$
  Taking the negative log-likelihood ($-\log L(w)$) yields the **Binary Cross-Entropy (Log-Loss)**:
  $$\mathcal{L}_{\text{BCE}}(w) = -\sum_{i=1}^N \left[ y_i \log(p_i) + (1 - y_i) \log(1 - p_i) \right]$$
* **Why Cross-Entropy over MSE for Classification:**
  - Using Mean Squared Error with a sigmoid activation results in a **non-convex** loss surface riddled with local minima and saddle points.
  - Furthermore, when the prediction is completely wrong ($y=1, p \approx 0$), the derivative of MSE approaches $0$ (vanishing gradient due to sigmoid saturation: $\sigma'(z) = \sigma(z)(1-\sigma(z)) \to 0$). With Log-Loss, the gradient is $(p_i - y_i) x_i$, which scales linearly with the prediction error, driving rapid convergence.

#### 4. Support Vector Machines (SVM) & The Kernel Trick
* **Margin Formulation:** SVM solves a convex quadratic programming problem to find the maximum margin separating hyperplane:
  $$\min_{w, b} \frac{1}{2} \|w\|^2 \quad \text{s.t.} \quad y_i(w^T x_i + b) \ge 1 - \xi_i$$
* **Primal vs. Dual:** By applying Lagrange multipliers $\alpha_i$, the dual formulation depends solely on the dot products of sample pairs: $\langle x_i, x_j \rangle$.
* **The Kernel Trick & Mercer's Theorem:** Rather than mapping data into an infinite-dimensional feature space $\phi(x)$ explicitly, a kernel function computes the inner product directly: $K(x_i, x_j) = \langle \phi(x_i), \phi(x_j) \rangle$. Valid kernels (e.g., RBF / Gaussian $K(x, z) = \exp(-\gamma \|x - z\|^2)$) must satisfy Mercer's condition (positive semi-definite Gram matrix).

#### 5. Optimization Algorithms: SGD, Momentum, RMSprop, and Adam
* **The Evolution:**
  - **SGD with Momentum:** Adds a fraction $\beta$ of previous update velocity: $v_t = \beta v_{t-1} + \eta g_t$. Helps dampen oscillations in high-curvature ravines and accelerate across flat plateaus.
  - **RMSprop:** Divides the gradient by the exponentially decaying root mean square of past gradients: $s_t = \beta s_{t-1} + (1-\beta) g_t^2$; $w_t = w_{t-1} - \frac{\eta}{\sqrt{s_t} + \epsilon} g_t$. Adapts learning rate per parameter.
  - **Adam (Adaptive Moment Estimation):** Combines Momentum (1st moment $m_t$) and RMSprop (2nd uncentered moment $v_t$) with **bias correction** for initial steps:
    $$\hat{m}_t = \frac{m_t}{1 - \beta_1^t}, \quad \hat{v}_t = \frac{v_t}{1 - \beta_2^t}, \quad \theta_t = \theta_{t-1} - \frac{\eta}{\sqrt{\hat{v}_t} + \epsilon} \hat{m}_t$$

---

### Category B: Tree-Based Algorithms & Boosting In-Depth

#### 1. Random Forest (Bagging) vs. Gradient Boosting (Boosting)

| Property | Random Forest (Bagging) | Gradient Boosting (GBM/XGB/CatBoost) |
| :--- | :--- | :--- |
| **Ensemble Philosophy** | Parallel independent trees | Sequential dependent trees |
| **Error Targeting** | Reduces **Variance** (averaging decorrelated trees) | Reduces **Bias** (each tree fits residual error) |
| **Tree Depth** | Deep, unpruned trees (low bias, high variance) | Shallow trees / stumps (high bias, low variance) |
| **Overfitting Risk** | Adding more trees *never* causes overfitting | Adding too many trees *can* overfit (requires early stopping) |
| **Feature Sampling** | Random subspace selection ($m = \sqrt{p}$) at every split | Optional column subsampling per tree or split |
| **Out-of-Bag (OOB)** | $\approx 36.8\%$ of data left out per bootstrap; acts as built-in CV | Requires separate validation set or $K$-fold splits |

#### 2. XGBoost vs. LightGBM vs. CatBoost Feature Comparison

| Mechanism | XGBoost | LightGBM | CatBoost |
| :--- | :--- | :--- | :--- |
| **Tree Growth Strategy** | Depth-wise (Level-wise) | Leaf-wise (Best-first) | Symmetric (Oblivious Trees) |
| **Categorical Support** | Partition-based (experimental) / One-hot | Integer encoding via Fisher exact splits | **Native Ordered Target Statistics** |
| **Splitting Algorithm** | Exact greedy & Approximate quantile | Histogram-based + GOSS | Minimal loss on symmetric bitwise splits |
| **Inference Latency** | Fast | Very fast | **Fastest on CPU (SIMD bitwise evaluation)** |
| **Handling Overfitting** | $\gamma$ (min split loss), $\lambda$ (L2), $\alpha$ (L1) | `max_depth`, `num_leaves`, `min_data_in_leaf` | Tree symmetry, permutation-based residuals |

---

### Category C: Time Series Analysis & Quantitative Finance ML (Ion Group Focus)

Because ION Group develops electronic trading engines, market connectivity, and risk calculation platforms, quantitative time-series mastery is heavily tested.

#### 1. Stationarity & Statistical Testing
* **Weak (Covariance) Stationarity Conditions:**
  1. Constant mean: $\mathbb{E}[X_t] = \mu$ for all $t$.
  2. Constant variance: $\text{Var}(X_t) = \sigma^2 < \infty$ for all $t$.
  3. Autocovariance depends only on lag $k$, not time $t$: $\text{Cov}(X_t, X_{t+k}) = \gamma(k)$.
* **Unit Root Tests:**
  - **Augmented Dickey-Fuller (ADF) Test:** Null hypothesis $H_0$: The series possesses a unit root (non-stationary). If $p < 0.05$, reject $H_0$ (series is stationary).
  - **KPSS Test:** Null hypothesis $H_0$: The series is trend-stationary. Used together with ADF to confirm stationarity.
* **Differencing:** First-order differencing $\Delta y_t = y_t - y_{t-1}$ removes linear trends; fractional differencing (López de Prado) preserves maximum memory while achieving stationarity.

#### 2. Autocorrelation & The ARIMA Framework
* **ACF vs. PACF Interpretation:**
  - **Autocorrelation Function (ACF):** Measures correlation between $y_t$ and $y_{t-k}$ including indirect path effects. Tail-off indicates an Autoregressive (AR) process; sharp cutoff at lag $q$ indicates a Moving Average $\text{MA}(q)$ process.
  - **Partial Autocorrelation Function (PACF):** Measures correlation between $y_t$ and $y_{t-k}$ after controlling for intervening lags. Sharp cutoff at lag $p$ indicates an $\text{AR}(p)$ process.
* **ARIMA$(p, d, q)$:**
  $$\phi(B)(1 - B)^d X_t = \theta(B) \epsilon_t$$
  where $B$ is the backshift operator ($B^k X_t = X_{t-k}$).

#### 3. Financial Volatility Clustering & GARCH Models
* **Stylized Facts of Financial Returns:** Asset returns exhibit heavy tails (leptokurtosis, excess kurtosis $>3$), volatility clustering ("large changes tend to be followed by large changes of either sign"), and absence of autocorrelation in raw returns but strong autocorrelation in squared returns.
* **$\text{GARCH}(1, 1)$ Formulation:**
  $$\sigma_t^2 = \omega + \alpha \epsilon_{t-1}^2 + \beta \sigma_{t-1}^2$$
  where $\epsilon_{t-1}^2$ is the past squared residual shock (ARCH term) and $\sigma_{t-1}^2$ is the previous modeled variance (GARCH term). Requires $\alpha + \beta < 1$ for covariance stationarity.

#### 4. Marcos López de Prado's Purged & Embargoed Cross-Validation
* **The Financial Leakage Problem:** Labels in financial machine learning often span multiple days (e.g., a 5-day forward return triple-barrier label). Standard $K$-fold CV causes adjacent folds to overlap in time, leaking ground truth.
* **Purging:** Removing training labels whose event window overlaps with the test set evaluation window.
* **Embargoing:** Removing training samples immediately *following* the test set to eliminate post-event auto-regressive contamination.

#### 5. Asymmetric & Custom Business Loss Functions
* **Why Symmetric Loss (MSE) Fails in Production:** In financial risk and trading execution, underestimating market volatility or tail risk can trigger liquidation or regulatory margin breach, while overestimating risk merely results in conservative capital utilization.
* **Quantile Loss (Pinball Loss) for Value-at-Risk (VaR):**
  $$\mathcal{L}_q(y, \hat{y}) = \max \left[ q(y - \hat{y}), (1 - q)(\hat{y} - y) \right]$$
  Allows predicting conditional percentiles (e.g., $99\%$ VaR risk cutoff) rather than the conditional mean.
* **LinEx Loss (Linear-Exponential Asymmetric Loss):**
  $$\mathcal{L}(\Delta) = b \left( e^{a \Delta} - a \Delta - 1 \right), \quad \Delta = \hat{y} - y$$
  Exhibits exponential penalties in one direction and linear in the other.

---

### Category D: Unsupervised Learning & Dimensionality Reduction

#### 1. Principal Component Analysis (PCA) — Covariance vs. SVD
* **The Goal:** Find orthogonal axes of maximum variance.
* **Covariance Matrix Eigendecomposition:**
  1. Center feature matrix $X \in \mathbb{R}^{n \times p}$ ($\mu = 0$).
  2. Compute sample covariance matrix: $\Sigma = \frac{1}{n-1} X^T X$.
  3. Solve characteristic equation: $\Sigma v_i = \lambda_i v_i$. Eigenvectors $v_i$ form principal component loadings; eigenvalues $\lambda_i$ represent variance explained.
* **Singular Value Decomposition (SVD) Approach (Used in Scikit-Learn):**
  - Factorize $X = U \Sigma V^T$. The columns of $V$ are precisely the eigenvectors of $X^T X$, avoiding the numerical instability of explicitly computing $X^T X$.
* **Interview Trap:** *"Why must you scale features before running PCA?"*
  - **Answer:** *"PCA maximizes variance. If one feature is measured in centimeters ($100-1000$) and another in meters ($1-10$), the unscaled feature with larger raw units will dominate the first principal component regardless of actual informative signal."*

#### 2. K-Means Clustering vs. DBSCAN vs. Gaussian Mixture Models (GMM)

| Property | K-Means | DBSCAN | GMM |
| :--- | :--- | :--- | :--- |
| **Geometry** | Spherical, equal-sized clusters | Arbitrary shapes (manifolds, rings) | Elliptical clusters (arbitrary covariances) |
| **Number of Clusters ($K$)** | Must be pre-specified | Determined automatically by $(\epsilon, \text{min\_pts})$ | Must be pre-specified |
| **Outlier Handling** | Highly sensitive to outliers | Explicitly isolates outliers as **noise points** | Soft probability assignments |
| **Algorithm Class** | Hard centroid partitioning (Lloyd's) | Density connectivity | Soft probabilistic clustering (EM Algorithm) |
| **Initialization** | Vulnerable to local minima (solved by K-Means++) | Deterministic given parameter ordering | Vulnerable to initialization |

* **K-Means++ Initialization Strategy:** Chooses the first center uniformly at random, then samples each subsequent center with probability proportional to the squared Euclidean distance to its closest existing center: $P(x) = \frac{D(x)^2}{\sum D(x')^2}$. Guarantees an $\mathcal{O}(\log K)$ competitive bound against optimal clustering.

---

### Category E: Deep Learning & Modern Transformer Architectures

#### 1. The Transformer Scaled Dot-Product Attention Mechanism
* **The Attention Equation:**
  $$\text{Attention}(Q, K, V) = \text{Softmax}\left( \frac{QK^T}{\sqrt{d_k}} \right) V$$
  where $Q$ (Query), $K$ (Key), $V$ (Value) are linear projections of input embeddings: $Q = X W_Q$, $K = X W_K$, $V = X W_V$.
* **Why Divide by $\sqrt{d_k}$?**
  - For large projection dimension $d_k$, the dot product $\sum_{i=1}^{d_k} q_i k_i$ has mean $0$ and variance $d_k$ (assuming independent components with zero mean and unit variance).
  - Without scaling, large dot products push the softmax function into regions of extremely tiny gradients (exponential saturation), causing **vanishing gradients** during backpropagation.
* **Computational Complexity:**
  - Standard self-attention has $\mathcal{O}(N^2 \cdot d)$ time and memory complexity with sequence length $N$ due to the $N \times N$ attention matrix $QK^T$.

#### 2. Batch Normalization (BatchNorm) vs. Layer Normalization (LayerNorm)
* **BatchNorm:** Normalizes across the batch dimension for each individual feature channel:
  $$\hat{x}_{b, c} = \frac{x_{b, c} - \mu_c^{(\text{batch})}}{\sqrt{(\sigma_c^{(\text{batch})})^2 + \epsilon}}$$
  - Requires large batch sizes ($>32$) for stable statistics. Fails on variable-length sequences or distributed streaming mini-batches.
* **LayerNorm:** Normalizes across all feature channels for a single data sample independently:
  $$\hat{x}_{b, c} = \frac{x_{b, c} - \mu_b^{(\text{sample})}}{\sqrt{(\sigma_b^{(\text{sample})})^2 + \epsilon}}$$
  - Does not depend on batch size or cross-sample dependencies. Highly suited for sequential models, time series, and Transformers.

---

### Category F: Low-Latency Inference & Production MLOps (Fintech SLAs)

#### 1. Achieving Sub-Millisecond & Low Latency in Production Inference
* **Techniques for High-Throughput Engines:**
  1. **Tree Compilation (Treelite / ONNX Runtime):** Compiles decision tree branches into static C code with nested `if-else` or binary lookup tables, eliminating Python interpreter overhead and pointer chasing.
  2. **Memory Layout & Cache Locality:** Using contiguous C-arrays (`np.ascontiguousarray`) to ensure CPU L1/L2 hardware cache line hits.
  3. **Zero-Copy Serialization:** Serving features via Apache Arrow or FlatBuffers instead of parsing JSON strings.
  4. **Vectorized Batching vs. Streaming:** For real-time execution desks, single-item inference with pre-allocated memory buffers eliminates dynamic allocation spikes.

#### 2. Detecting Data & Concept Drift in Production
* **Drift Terminology:**
  - **Covariate Shift (Data Drift):** $P(X)$ changes while $P(Y|X)$ remains constant.
  - **Concept Drift:** $P(Y|X)$ changes while $P(X)$ remains constant (e.g., changes in traffic laws or trader behavioral shifts under market stress).
  - **Prior Probability Shift (Label Drift):** $P(Y)$ changes.
* **Statistical Drift Detection Tests:**
  1. **Population Stability Index (PSI):**
     $$\text{PSI} = \sum_{b=1}^B \left( \% \text{Actual}_b - \% \text{Expected}_b \right) \times \ln\left( \frac{\% \text{Actual}_b}{\% \text{Expected}_b} \right)$$
     - $\text{PSI} < 0.1$: No significant shift.
     - $0.1 \le \text{PSI} < 0.25$: Moderate drift (flag for monitoring).
     - $\text{PSI} \ge 0.25$: Significant drift (trigger automated retraining).
  2. **Two-Sample Kolmogorov-Smirnov (KS) Test:** Non-parametric test comparing the cumulative empirical distributions of inference features against reference training data.
  3. **Wasserstein Distance (Earth Mover's Distance):** Measures minimum work required to transform one continuous distribution into another.

---

## 🎯 7. Quick Review: 10 Rapid-Fire Interview Questions & Elevator Responses

1. **Why is accuracy useless for our traffic problem?**
   > *"Because with 8.27% road closures, a naive majority classifier scores 91.73% accuracy while failing 100% of closures. PR-AUC and recall are the only metrics aligned with real-world cost asymmetry."*

2. **What is an oblivious decision tree?**
   > *"A symmetric decision tree used by CatBoost where the exact same split criterion is evaluated across all nodes at a given depth. It allows evaluation via bitwise operations and acts as a strong regularizer against overfitting."*

3. **What is the difference between L1 and L2 regularization?**
   > *"L1 uses absolute weight penalties, producing a diamond-shaped constraint region that creates sparse solutions (feature selection) at the axes. L2 uses squared penalties, shrinking weights uniformly without forcing exact zeros."*

4. **Why divide by $\sqrt{d_k}$ in self-attention?**
   > *"To prevent large dot products from driving the softmax function into regions of near-zero gradients (saturation), which would cause vanishing gradients during backpropagation."*

5. **What is data leakage and how did you prevent it?**
   > *"Data leakage occurs when features unavailable at prediction time contaminate training. We dropped post-event resolution columns (`closed_datetime`, `status`), stripped high-cardinality IDs, and used a strict chronological time split."*

6. **How does SHAP TreeExplainer achieve polynomial time complexity?**
   > *"By taking advantage of decision tree graph structures, recursively tracking conditional feature expectations down branches in $\mathcal{O}(T \cdot L \cdot D^2)$ time rather than evaluating exponential feature subsets."*

7. **What is stationarity and why does it matter in financial time series?**
   > *"A stationary time series has constant mean, constant variance, and autocovariance dependent only on lag. Most statistical estimators and ML models assume independent or stationary distributions; non-stationary trends cause spurious correlations."*

8. **What is the difference between bagging and boosting?**
   > *"Bagging trains independent models in parallel on bootstrap samples to reduce variance (e.g., Random Forest). Boosting trains models sequentially, each fitting the residual errors of the previous ensemble to reduce bias (e.g., CatBoost)."*

9. **Why is target encoding smoothed with Laplace prior?**
   > *"Without smoothing, rare categories with 1 positive instance receive an extreme encoded value of 1.0. Laplace smoothing pulls low-frequency estimates toward the global prior mean, eliminating low-sample noise."*

10. **How do you detect feature drift in real-time production?**
    > *"By computing the Population Stability Index (PSI) or running two-sample Kolmogorov-Smirnov tests comparing incoming production feature distributions against the training reference baseline."*

---

## 🏗️ 8. Enterprise Scaling Architecture: PySpark, Shell & Databricks Lakehouse

To scale Astram from our 8,173-row historical prototype to a city-scale intelligent transportation system processing millions of streaming pings and sensor logs daily, we implemented four production modules:

### 1. Module 1: Data Ingestion (`lakehouse_pipeline/ingestion/data_ingestion.py`)
- **Multi-Format Ingestion:** Ingests raw historical records from CSV and micro-batch incident streams from JSON.
- **Audit Lineage Metadata:** Appends `_ingestion_id`, `_ingested_at`, `_source_format`, and `_source_file` to every record.
- **Bronze Delta Lake:** Lands raw data into an append-only Delta table (`data/lakehouse/bronze/traffic_events`), preserving data fidelity without premature truncation.

### 2. Module 2: Distributed ETL Engine (`lakehouse_pipeline/etl/distributed_etl.py`)
- **Data Leakage & Hygiene:** Prunes 22 leakage columns (e.g. `closed_datetime`, `status`), zero-signal fields (`comment`, `map_file`), and un generalizable primary keys.
- **Geospatial & Rare Category Normalization:** Filters out-of-boundary GPS coordinates for Bengaluru and consolidates rare causes (`fog`, `debris`) into `others`.
- **PySpark Window Aggregations:** Computes distributed rolling corridor statistics (`count().over(Window.partitionBy('corridor'))`, `avg('requires_road_closure')`), jurisdiction incident volume, and rush-hour temporal flags.
- **Silver Delta Lake:** Writes schema-enforced, cleaned data partitioned by corridor (`data/lakehouse/silver/traffic_events_cleaned`).

### 3. Module 3: Medallion Lakehouse Manager (`lakehouse_pipeline/lakehouse/medallion_manager.py`)
- **Gold Corridor Vulnerability Mart:** Pre-computes vulnerability scores (0–100), baseline closure rates, and diversion capacity ratings ('High', 'Medium', 'Low') directly feeding the Decision Support Risk Engine.
- **Gold Historical Defensible Evidence Mart:** Indexes 8,178 events for sub-20ms similarity queries for the top-3 defensible incident matching engine.
- **Gold Hourly Risk Matrix:** Computes 47 diurnal temporal risk slices across weekdays and weekends for operational sandboxing.
- **Delta ACID & Time-Travel:** Supports Delta table version history inspection (`DESCRIBE HISTORY`) and schema evolution.

### 4. Module 4: Automation & Quality Monitoring (`automation/`)
- **PowerShell Orchestration (`run_pipeline.ps1`):** Native Windows runner bootstrapping portable JDK 17, Hadoop Winutils, and Python worker variables.
- **POSIX Bash Orchestration (`run_pipeline.sh`):** Cross-platform runner for Linux, Docker containers, and Databricks Jobs.
- **Pipeline Health Auditor (`pipeline_monitor.py`):** Automated scorecard auditing record counts, zero-leakage compliance, valid GPS coverage, and Delta storage health.

---


