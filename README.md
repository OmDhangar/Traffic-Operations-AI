# Astram Operations Planner — Intelligent Traffic Operations Support Platform

Welcome to the **Astram Operations Planner**, a state-of-the-art decision-support system designed to empower urban traffic management authorities. 

While typical traffic tools only predict *if* a closure will happen, Astram goes a step further: it dynamically models and recommends **4 distinct operational strategies**, quantifies **Operational Readiness** and **Network Resilience**, hosts a real-time **Interactive Sandbox playground**, and closes the loop with a **Post-Event Learning System**.

---

## 🏗️ System Architecture & Telemetry Flow

The platform utilizes a multi-tier Hybrid AI Architecture:

```
                  ┌──────────────────────────────┐
                  │      Event / Incident Input  │
                  └──────────────┬───────────────┘
                                 │
                                 ▼
                  ┌──────────────────────────────┐
                  │       Hybrid ML Router       │
                  │   (Planned vs. Unplanned)    │
                  └──────────────┬───────────────┘
                                 │
                                 ▼
                  ┌──────────────────────────────┐
                  │    Baseline Closure Risk     │
                  └──────────────┬───────────────┘
                                 │
                                 ▼
                  ┌──────────────────────────────┐
                  │ Corridor Vulnerability Layer │
                  └──────────────┬───────────────┘
                                 │
                                 ▼
                  ┌──────────────────────────────┐
                  │ Operational Strategy Gen.    │
                  │  (Budget, Balanced, Safety,  │
                  │       Smart Diversion)       │
                  └──────────────┬───────────────┘
                                 │
                                 ▼
                  ┌──────────────────────────────┐
                  │  Network Resilience Engine   │
                  └──────────────┬───────────────┘
                                 │
                                 ▼
                  ┌──────────────────────────────┐
                  │ Decision Intelligence Engine │
                  │  (Utility Rank, CSV Evidence,│
                  │    Rationales, Sandbox)      │
                  └──────────────┬───────────────┘
                                 │
                                 ▼
                  ┌──────────────────────────────┐
                  │    Post-Event Learning Loop  │
                  │  (SQLite + Strategy Stats)   │
                  └──────────────────────────────┘
```

### 1. Hybrid ML Routing
Inference requests are routed to specific CatBoost models based on type:
- **Planned Event Model**: Trained to identify risks for VIP movements, public events, construction, processions, and protests.
- **Incident Model**: Analyzes unexpected events like vehicle breakdowns, accidents, congestion, and tree falls.
- Output: **Baseline Road Closure Probability** (this represents the raw predicted probability of closure and is kept constant across mitigation strategies).

### 2. Corridor Vulnerability Layer
Before generating strategies, the system evaluates the target corridor:
- **Vulnerability Score (0-100)**: Derived from historical road closures and alternate path counts.
- **Diversion Capacity**: Rates the network topology (Low, Medium, High). Wide loops like the *Outer Ring Road* support high diversion capacity, while narrow grids like *Mysore Road* have low capacity.

### 3. Operational Strategy Generator
Instead of a single plan, Astram automatically computes 4 deployment strategies:
1. **Budget Plan**: 50% fewer officers and barricades, no diversion. (High cost-efficiency, lower readiness).
2. **Balanced Plan**: Deploys the recommended baseline resources computed by the ML models.
3. **Maximum Safety**: Maximizes checkpoints (+4 officers, +4 barricades) and activates diversions.
4. **Smart Diversion**: Shifts personnel to routing intersections, increases barricades, and detour routing is active.

### 4. Decision Intelligence & Defensible Evidence
- **Utility Scoring & Strategy Ranking**: Ranks the plans by balancing resource footprint cost against operational readiness:
  $$\text{Utility} = (\text{Readiness} \times 0.45) + (\text{Resilience} \times 0.35) + (\text{CostFactor} \times 20)$$
- **Defensible Similar Events**: Surfaces up to 3 similar completed events matching the corridor and cause directly from the **actual 8,173-row baseline CSV dataset**, providing empirical evidence to justify operational decisions.
- **Sandbox "What Changed" Insights**: Detects and alerts on risk/staffing deltas when users modify playground sliders.

---

## 🚀 Quick Start Guide for Evaluators

Follow these instructions to start the backend and frontend servers on your local Windows system.

### Prerequisites
- Python 3.10+ (with virtual environment capability)
- Node.js 18+ and npm

---

### Step 1: Start the Backend API Server

1. Open PowerShell or Command Prompt at the root of the project directory `d:\Projects\MLRound-2`.
2. Activate the Python virtual environment:
   ```powershell
   venv\Scripts\activate
   ```
3. Run the FastAPI application using Uvicorn:
   ```powershell
   python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
   ```
4. Verify the server is running by opening `http://127.0.0.1:8000/` in your browser. You should see `{"status":"online", ...}`.

---

### Step 2: Start the Frontend Application

1. Open a new terminal window or tab.
2. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```
3. Install dependencies:
   ```bash
   npm install
   ```
4. Run the Next.js development server:
   ```bash
   npm run dev
   ```
5. Open your browser and navigate to `http://localhost:3000`.

---

## 🕹️ Primary Evaluation Demo Workflow

Follow these steps to experience the complete operations lifecycle:

### Step 1: Scenario Configuration & Prediction
1. On the left panel of the **Simulator** page, select a cause (e.g., **VIP Movement**), choose **Mysore Road**, and set a peak traffic time (e.g., **Saturday 20:00**).
2. Click **Run Simulation**.
3. View the results:
   - **Baseline Closure Likelihood Gauge** (Critical / High risk).
   - **Corridor Vulnerability card** indicating Mysore Road's High vulnerability (91/100) and Low Alternate paths.
   - **Similar Historical Evidence widget** showcasing matching records pulled from the 8,173-row CSV file.

### Step 2: Strategy Evaluation & Radar Comparison
1. Scroll down to inspect the **Operational Strategy Comparison Matrix** Radar Chart. Compare the coverage shapes of **Balanced Plan**, **Maximum Safety**, and **Smart Diversion**.
2. Select different strategies from the grid to update the **Active Strategy** card at the top. Note the detailed comparison text showing benefits and tradeoffs.

### Step 3: Interactive Sandbox playground
1. Adjust the **Custom Strategy Sandbox** sliders to add or subtract officers/barriers, and toggle routing diversion.
2. Observe the **Operational Readiness** and **Network Resilience** metrics recalculating in real time.
3. Review the **Sandbox Simulation Logs** displaying "what changed" delta insights.
4. Click **Stage Custom Playground Plan** to write this custom configuration to the SQLite database.

### Step 4: Post-Event Learning & Analytics
1. Go to the **Staged Logs / History** page.
2. Click **Log Outcome** on your staged custom plan.
3. Enter the actual post-event outcome (e.g. Deployed 6 officers, road remained open, actual diversion used).
4. Go to the **System Analytics** dashboard page.
5. Watch the **Operational Strategy Learning Analytics** dashboard update dynamically to increment the strategy's usage count and success rate!
