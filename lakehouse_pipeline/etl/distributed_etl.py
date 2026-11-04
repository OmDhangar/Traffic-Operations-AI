"""
Module 2: Distributed ETL Engine (PySpark)
Performs distributed cleaning, leakage prevention, spatial-temporal feature engineering,
and windowed corridor aggregations on the Bronze Delta Layer, writing results to the Silver Layer.
"""

from pathlib import Path
from pyspark.sql import functions as F
from pyspark.sql.window import Window
from pyspark.sql.types import (
    DoubleType,
    IntegerType,
    StringType,
    TimestampType,
    BooleanType,
)

from lakehouse_pipeline.spark_session import get_spark_session
from lakehouse_pipeline.config import (
    BRONZE_DELTA_PATH,
    SILVER_DELTA_PATH,
    DROP_LEAKAGE_COLS,
    DROP_ZERO_SIGNAL_COLS,
    DROP_IDENTIFIER_COLS,
    DROP_BIAS_COLS,
    BENGALURU_GEO_BOUNDS,
)


class DistributedETLEngine:
    def __init__(self, spark=None):
        self.spark = spark or get_spark_session("Astram-Distributed-ETL")

    def run_etl(self, mode: str = "overwrite") -> int:
        """
        Executes end-to-end distributed PySpark ETL:
        1. Read raw Bronze Delta table
        2. Timestamp normalization and type casting
        3. Feature hygiene & leakage removal
        4. Outlier & rare category consolidation
        5. Temporal and spatial feature engineering
        6. PySpark windowed corridor aggregations
        7. Save into Silver Delta Lake partitioned by corridor
        """
        print("[Module 2: Distributed ETL] Starting PySpark transformation pipeline...")
        if not BRONZE_DELTA_PATH.exists():
            raise FileNotFoundError(f"Bronze Delta table not found at {BRONZE_DELTA_PATH}. Run Ingestion first.")

        # 1. Read Bronze Delta Table
        bronze_df = self.spark.read.format("delta").load(str(BRONZE_DELTA_PATH))
        total_input = bronze_df.count()
        print(f"[Module 2: Distributed ETL] Ingested {total_input:,} records from Bronze Delta.")

        # 2. Type Casting & Timestamp Normalization
        # Handling mixed timestamps and converting target to binary integer
        typed_df = (
            bronze_df
            # Parse start_datetime with fallback formats
            .withColumn(
                "start_timestamp",
                F.coalesce(
                    F.to_timestamp("start_datetime", "yyyy-MM-dd HH:mm:ss.SSSSSSX"),
                    F.to_timestamp("start_datetime", "yyyy-MM-dd HH:mm:ss.SSSX"),
                    F.to_timestamp("start_datetime", "yyyy-MM-dd HH:mm:ssX"),
                    F.to_timestamp("start_datetime"),
                ),
            )
            # Binary target casting
            .withColumn(
                "requires_road_closure",
                F.when(F.upper(F.col("requires_road_closure")).isin(["TRUE", "1", "T"]), 1).otherwise(0),
            )
            # Coordinates casting
            .withColumn("latitude", F.col("latitude").cast(DoubleType()))
            .withColumn("longitude", F.col("longitude").cast(DoubleType()))
        )

        # 3. Data Leakage & Zero-Signal Column Pruning
        cols_to_drop = (
            DROP_LEAKAGE_COLS
            + DROP_ZERO_SIGNAL_COLS
            + DROP_IDENTIFIER_COLS
            + DROP_BIAS_COLS
        )
        existing_cols = typed_df.columns
        safe_drop_cols = [c for c in cols_to_drop if c in existing_cols]

        print(f"[Module 2: Distributed ETL] Pruning {len(safe_drop_cols)} leakage/zero-signal columns...")
        cleaned_df = typed_df.drop(*safe_drop_cols)

        # 4. Rare Category Consolidation & Text Standardization
        # Categorize rare causes into 'others' to regularize tree splits
        rare_causes = ["fog / low visibility", "test_demo", "debris", "drainage_work", "pothole"]
        cleaned_df = (
            cleaned_df.withColumn(
                "event_cause_clean",
                F.when(F.lower(F.col("event_cause")).isin(rare_causes), "others")
                .when(F.col("event_cause").isNull(), "others")
                .otherwise(F.lower(F.trim(F.col("event_cause")))),
            )
            .withColumn(
                "corridor_clean",
                F.when(F.col("corridor").isNull(), "Non-corridor")
                .when(F.trim(F.col("corridor")) == "", "Non-corridor")
                .otherwise(F.trim(F.col("corridor"))),
            )
            .withColumn(
                "police_station_clean",
                F.when(F.col("police_station").isNull(), "Unknown")
                .otherwise(F.trim(F.col("police_station"))),
            )
        )

        # 5. Temporal Feature Engineering (Vectorized PySpark Functions)
        enriched_df = (
            cleaned_df
            .withColumn("hour", F.hour("start_timestamp"))
            .withColumn("day_of_week", F.dayofweek("start_timestamp"))
            .withColumn("month", F.month("start_timestamp"))
            .withColumn("is_weekend", F.when(F.dayofweek("start_timestamp").isin([1, 7]), 1).otherwise(0))
            .withColumn("is_rush_hour", F.when(F.col("hour").isin([8, 9, 10, 11, 17, 18, 19, 20]), 1).otherwise(0))
            .withColumn("planned_flag", F.when(F.lower(F.col("event_type")) == "planned", 1).otherwise(0))
        )

        # 6. Geospatial Validation
        bounds = BENGALURU_GEO_BOUNDS
        valid_geo_df = enriched_df.withColumn(
            "is_valid_coordinates",
            F.when(
                (F.col("latitude") >= bounds["min_lat"])
                & (F.col("latitude") <= bounds["max_lat"])
                & (F.col("longitude") >= bounds["min_lon"])
                & (F.col("longitude") <= bounds["max_lon"]),
                1,
            ).otherwise(0),
        )

        # 7. Distributed Window Aggregations (PySpark Window API)
        corridor_window = Window.partitionBy("corridor_clean")
        police_window = Window.partitionBy("police_station_clean")

        silver_transformed_df = (
            valid_geo_df
            # Rolling corridor frequency and closure rate
            .withColumn("corridor_total_incidents", F.count("id").over(corridor_window))
            .withColumn("corridor_closure_rate", F.round(F.avg("requires_road_closure").over(corridor_window), 4))
            # Jurisdiction incident volume
            .withColumn("police_station_total_incidents", F.count("id").over(police_window))
            # Lineage tracking
            .withColumn("_silver_processed_at", F.current_timestamp())
        )

        # 8. Write to Silver Delta Lake Table
        print(f"[Module 2: Distributed ETL] Writing Silver Delta table at: {SILVER_DELTA_PATH} (mode={mode})")
        (
            silver_transformed_df.write.format("delta")
            .mode(mode)
            .option("mergeSchema", "true")
            .save(str(SILVER_DELTA_PATH))
        )

        silver_count = silver_transformed_df.count()
        print(f"[Module 2: Distributed ETL] Successfully processed and wrote {silver_count:,} records into Silver Delta.")
        return silver_count

    def get_silver_stats(self):
        """Returns row count and metrics from Silver Delta table."""
        if not SILVER_DELTA_PATH.exists():
            return {"exists": False, "count": 0}

        silver_df = self.spark.read.format("delta").load(str(SILVER_DELTA_PATH))
        count = silver_df.count()
        closure_rate = silver_df.select(F.round(F.avg("requires_road_closure") * 100, 2)).first()[0]
        corridors_count = silver_df.select("corridor_clean").distinct().count()

        return {
            "exists": True,
            "total_count": count,
            "closure_rate_percent": closure_rate,
            "distinct_corridors": corridors_count,
        }


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Astram Distributed PySpark ETL Engine")
    parser.add_argument("--mode", type=str, default="overwrite", choices=["overwrite", "append"], help="Write mode")
    args = parser.parse_args()

    etl = DistributedETLEngine()
    etl.run_etl(mode=args.mode)
    stats = etl.get_silver_stats()
    print(f"[Module 2: Distributed ETL] Silver Stats: {stats}")

