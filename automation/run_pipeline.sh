#!/usr/bin/env bash
# ==============================================================================
# Astram Operations Planner - End-to-End Lakehouse Pipeline Automation (Bash)
# Suitable for Linux, Docker containers, CI/CD runners, and Databricks Jobs
# ==============================================================================

set -eo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_ROOT"

STAGE="${1:-all}"
MODE="${2:-overwrite}"

echo "=========================================================================="
echo "   🚀 ASTRAM OPERATIONS PLANNER — AUTOMATED LAKEHOUSE PIPELINE (BASH)"
echo "   Stage: $STAGE | Mode: $MODE"
echo "=========================================================================="

# Environment configuration
export PYTHONPATH="$PROJECT_ROOT:${PYTHONPATH:-}"
PYTHON_CMD="python"
if [ -f "$PROJECT_ROOT/venv/bin/python" ]; then
    PYTHON_CMD="$PROJECT_ROOT/venv/bin/python"
elif [ -f "$PROJECT_ROOT/venv/Scripts/python.exe" ]; then
    PYTHON_CMD="$PROJECT_ROOT/venv/Scripts/python.exe"
fi

START_TIME=$(date +%s)

run_step() {
    local step_name="$1"
    local command="$2"
    echo -e "\n---> Starting Step: $step_name..."
    local step_start=$(date +%s)
    
    eval "$command"
    
    local step_end=$(date +%s)
    local step_duration=$((step_end - step_start))
    echo "✓ COMPLETED: $step_name in ${step_duration}s."
}

# STAGE 1: INGESTION
if [ "$STAGE" = "all" ] || [ "$STAGE" = "ingest" ]; then
    run_step "Module 1: Data Ingestion (CSV/JSON -> Bronze Delta)" \
        "$PYTHON_CMD -m lakehouse_pipeline.ingestion.data_ingestion --mode $MODE"
fi

# STAGE 2: DISTRIBUTED ETL
if [ "$STAGE" = "all" ] || [ "$STAGE" = "etl" ]; then
    run_step "Module 2: Distributed PySpark ETL (Bronze -> Silver Delta)" \
        "$PYTHON_CMD -m lakehouse_pipeline.etl.distributed_etl --mode $MODE"
fi

# STAGE 3: DATA LAKE MEDALLION (GOLD MARTS)
if [ "$STAGE" = "all" ] || [ "$STAGE" = "lakehouse" ]; then
    run_step "Module 3: Medallion Lakehouse (Silver -> Gold Data Marts)" \
        "$PYTHON_CMD -m lakehouse_pipeline.lakehouse.medallion_manager --mode $MODE"
fi

# STAGE 4: AUDIT & MONITORING
if [ "$STAGE" = "all" ] || [ "$STAGE" = "audit" ]; then
    run_step "Module 4: Health Audit & Monitoring Scorecard" \
        "$PYTHON_CMD -m automation.pipeline_monitor"
fi

END_TIME=$(date +%s)
TOTAL_DURATION=$((END_TIME - START_TIME))
echo -e "\n🎉 PIPELINE EXECUTION COMPLETED SUCCESSFULLY!"
echo "Total Pipeline Duration: ${TOTAL_DURATION}s."

