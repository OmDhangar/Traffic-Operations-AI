"""
Lakehouse Pipeline Configuration for Astram Operations Planner
Defines paths, schema definitions, Delta Lake configurations, and business thresholds.
"""

from pathlib import Path
import os

# Root directory of the repository (handles being at root or inside Submission)
BASE_DIR = Path(__file__).resolve().parent.parent

# Resolve historical CSV dataset path flexibly
CSV_CANDIDATES = [
    BASE_DIR / "Submission" / "astram-operations-api" / "Astram event data_anonymized - Astram event data_anonymizedb40ac87.csv",
    BASE_DIR / "astram-operations-api" / "Astram event data_anonymized - Astram event data_anonymizedb40ac87.csv",
    BASE_DIR.parent / "Submission" / "astram-operations-api" / "Astram event data_anonymized - Astram event data_anonymizedb40ac87.csv",
]

HISTORICAL_CSV_PATH = next((p for p in CSV_CANDIDATES if p.exists()), CSV_CANDIDATES[0])
SAMPLE_STREAM_JSON_PATH = BASE_DIR / "lakehouse_pipeline" / "sample_data" / "live_incident_stream.json"
if not SAMPLE_STREAM_JSON_PATH.exists() and (Path(__file__).parent / "sample_data" / "live_incident_stream.json").exists():
    SAMPLE_STREAM_JSON_PATH = Path(__file__).parent / "sample_data" / "live_incident_stream.json"

# Data Lakehouse Base Storage (Medallion Architecture)
LAKEHOUSE_ROOT = BASE_DIR / "data" / "lakehouse"
BRONZE_DELTA_PATH = LAKEHOUSE_ROOT / "bronze" / "traffic_events"
SILVER_DELTA_PATH = LAKEHOUSE_ROOT / "silver" / "traffic_events_cleaned"
GOLD_CORRIDOR_VULNERABILITY_PATH = LAKEHOUSE_ROOT / "gold" / "corridor_vulnerability"
GOLD_HISTORICAL_EVIDENCE_PATH = LAKEHOUSE_ROOT / "gold" / "historical_evidence"
GOLD_HOURLY_RISK_PATH = LAKEHOUSE_ROOT / "gold" / "hourly_risk_matrix"

# Local environment dependencies (Windows JDK 17 & Hadoop winutils)
JDK_CANDIDATES = [
    BASE_DIR / "jdk-17" / "jdk-17.0.12+7",
    BASE_DIR.parent / "jdk-17" / "jdk-17.0.12+7",
]
JDK17_DIR = next((p for p in JDK_CANDIDATES if p.exists()), JDK_CANDIDATES[0])

HADOOP_CANDIDATES = [
    BASE_DIR / "hadoop",
    BASE_DIR.parent / "hadoop",
]
HADOOP_DIR = next((p for p in HADOOP_CANDIDATES if p.exists()), HADOOP_CANDIDATES[0])

# Feature Hygiene & Data Leakage Columns (Never available at dispatch time)
DROP_LEAKAGE_COLS = [
    "closed_datetime",
    "closed_by_id",
    "resolved_datetime",
    "resolved_by_id",
    "resolved_at_address",
    "resolved_at_latitude",
    "resolved_at_longitude",
    "status",
    "authenticated",
]

# Zero-signal columns (100% missing or unstructured non-signal data)
DROP_ZERO_SIGNAL_COLS = [
    "comment",
    "map_file",
    "meta_data",
    "direction",
    "route_path",
]

# High-cardinality primary keys / identifiers (Pruned to prevent memorization)
DROP_IDENTIFIER_COLS = [
    "kgid",
    "client_id",
    "created_by_id",
    "last_modified_by_id",
    "assigned_to_police_id",
    "citizen_accident_id",
    "gba_identifier",
]

# High priority pruned due to priority inversion paradox (Intervention bias)
DROP_BIAS_COLS = [
    "priority",
]

# Bangalore geographic boundaries for spatial validation
BENGALURU_GEO_BOUNDS = {
    "min_lat": 12.70,
    "max_lat": 13.30,
    "min_lon": 77.30,
    "max_lon": 77.90,
}

# Operational Decision Threshold
OPERATIONAL_THRESHOLD = 0.15

