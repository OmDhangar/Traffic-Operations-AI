"""
Module 1: Data Ingestion Engine
Imports historical traffic datasets from CSV/JSON into the Lakehouse Bronze Layer (Delta Lake).
Preserves raw payload integrity while appending lineage and audit metadata.
"""

import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path
from pyspark.sql import functions as F
from pyspark.sql.types import StringType, TimestampType

from lakehouse_pipeline.spark_session import get_spark_session
from lakehouse_pipeline.config import (
    HISTORICAL_CSV_PATH,
    SAMPLE_STREAM_JSON_PATH,
    BRONZE_DELTA_PATH,
)


class DataIngestionEngine:
    def __init__(self, spark=None):
        self.spark = spark or get_spark_session("Astram-Ingestion-Engine")

    def ingest_csv(self, csv_path: str = None, mode: str = "append") -> int:
        """
        Ingests raw historical CSV data into the Bronze Delta table.
        Adds audit metadata: _ingestion_id, _ingested_at, _source_format, _source_file.
        """
        source_file = Path(csv_path) if csv_path else HISTORICAL_CSV_PATH
        if not source_file.exists():
            raise FileNotFoundError(f"Source CSV not found: {source_file}")

        print(f"[Module 1: Ingestion] Reading raw CSV from: {source_file.name}")
        batch_id = str(uuid.uuid4())
        ingest_time = datetime.now(timezone.utc)

        # Read CSV with Spark DataFrame reader
        raw_df = (
            self.spark.read.format("csv")
            .option("header", "true")
            .option("inferSchema", "false")  # Keep as string in Bronze to prevent raw truncation
            .option("multiLine", "true")
            .option("escape", '"')
            .load(str(source_file))
        )

        initial_count = raw_df.count()
        print(f"[Module 1: Ingestion] Loaded {initial_count:,} raw rows from CSV.")

        # Enrich with Bronze audit lineage metadata
        bronze_df = (
            raw_df.withColumn("_ingestion_id", F.lit(batch_id))
            .withColumn("_ingested_at", F.current_timestamp())
            .withColumn("_source_format", F.lit("CSV"))
            .withColumn("_source_file", F.lit(source_file.name))
        )

        # Write to Bronze Delta Lake Table
        print(f"[Module 1: Ingestion] Writing to Bronze Delta table at: {BRONZE_DELTA_PATH} (mode={mode})")
        bronze_df.write.format("delta").mode(mode).option("mergeSchema", "true").save(str(BRONZE_DELTA_PATH))

        print(f"[Module 1: Ingestion] Successfully wrote {initial_count:,} records to Bronze Delta Lake.")
        return initial_count

    def ingest_json(self, json_path: str = None, mode: str = "append") -> int:
        """
        Ingests live or micro-batch JSON incident feeds into the Bronze Delta table.
        Demonstrates incremental ingestion / streaming landing.
        """
        source_file = Path(json_path) if json_path else SAMPLE_STREAM_JSON_PATH
        if not source_file.exists():
            raise FileNotFoundError(f"Source JSON not found: {source_file}")

        print(f"[Module 1: Ingestion] Reading incident JSON stream from: {source_file.name}")
        batch_id = str(uuid.uuid4())

        # Read JSON file and cast raw values to string to match Bronze raw ingestion format
        json_df = (
            self.spark.read.format("json")
            .option("multiLine", "true")
            .load(str(source_file))
        )

        for col_name in json_df.columns:
            json_df = json_df.withColumn(col_name, F.col(col_name).cast(StringType()))

        stream_count = json_df.count()
        print(f"[Module 1: Ingestion] Ingesting {stream_count:,} incoming events from JSON stream.")

        # Enrich with Bronze audit lineage metadata
        bronze_stream_df = (
            json_df.withColumn("_ingestion_id", F.lit(batch_id))
            .withColumn("_ingested_at", F.current_timestamp())
            .withColumn("_source_format", F.lit("JSON_STREAM"))
            .withColumn("_source_file", F.lit(source_file.name))
        )

        # Append to Bronze Delta Lake Table
        bronze_stream_df.write.format("delta").mode(mode).option("mergeSchema", "true").save(str(BRONZE_DELTA_PATH))
        print(f"[Module 1: Ingestion] Successfully appended {stream_count:,} stream records to Bronze Delta.")
        return stream_count

    def get_bronze_stats(self):
        """Returns row count and ingestion summary from Bronze Delta table."""
        if not BRONZE_DELTA_PATH.exists():
            return {"exists": False, "count": 0}

        bronze_df = self.spark.read.format("delta").load(str(BRONZE_DELTA_PATH))
        count = bronze_df.count()
        sources = bronze_df.groupBy("_source_format").count().collect()
        source_breakdown = {row["_source_format"]: row["count"] for row in sources}
        return {
            "exists": True,
            "total_count": count,
            "sources": source_breakdown,
        }


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Astram Data Ingestion Engine")
    parser.add_argument("--csv", type=str, default=None, help="Path to raw CSV file")
    parser.add_argument("--json", type=str, default=None, help="Path to JSON incident stream")
    parser.add_argument("--mode", type=str, default="overwrite", choices=["overwrite", "append"], help="Write mode")
    args = parser.parse_args()

    engine = DataIngestionEngine()
    if args.json:
        engine.ingest_json(args.json, mode=args.mode)
    else:
        engine.ingest_csv(args.csv, mode=args.mode)
        # Also ingest sample JSON stream to demonstrate multi-format ingestion
        if SAMPLE_STREAM_JSON_PATH.exists():
            engine.ingest_json(str(SAMPLE_STREAM_JSON_PATH), mode="append")

    stats = engine.get_bronze_stats()
    print(f"[Module 1: Ingestion] Completed Bronze Ingestion. Stats: {stats}")
