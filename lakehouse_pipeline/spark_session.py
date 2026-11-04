"""
Unified Spark Session Factory with Delta Lake Support
Works transparently on local developer machines, Windows workstations,
Docker containers, and Databricks clusters.
"""

import os
import sys
from pathlib import Path
from pyspark.sql import SparkSession
from lakehouse_pipeline.config import JDK17_DIR, HADOOP_DIR


def configure_environment():
    """Configure JVM and Hadoop environment variables for Windows local execution."""
    # Ensure current python executable is used for PySpark workers
    python_exe = sys.executable
    os.environ["PYSPARK_PYTHON"] = python_exe
    os.environ["PYSPARK_DRIVER_PYTHON"] = python_exe

    # Set JAVA_HOME if local JDK 17 is available and JAVA_HOME not already pointing to 11/17
    if JDK17_DIR.exists():
        os.environ["JAVA_HOME"] = str(JDK17_DIR)
        java_bin = str(JDK17_DIR / "bin")
        if java_bin not in os.environ.get("PATH", ""):
            os.environ["PATH"] = f"{java_bin};{os.environ.get('PATH', '')}"

    # Set HADOOP_HOME if local winutils hadoop directory exists
    if HADOOP_DIR.exists():
        os.environ["HADOOP_HOME"] = str(HADOOP_DIR)
        hadoop_bin = str(HADOOP_DIR / "bin")
        if hadoop_bin not in os.environ.get("PATH", ""):
            os.environ["PATH"] = f"{hadoop_bin};{os.environ.get('PATH', '')}"


def get_spark_session(app_name: str = "Astram-Lakehouse-Engine") -> SparkSession:
    """
    Creates or retrieves an active SparkSession configured for Delta Lake.
    Works seamlessly on Databricks or local developer environments.
    """
    # 1. Check if running inside Databricks Runtime
    if "DATABRICKS_RUNTIME_VERSION" in os.environ:
        return SparkSession.builder.appName(app_name).getOrCreate()

    # 2. Local environment setup
    configure_environment()

    # Configure Delta Lake integration
    try:
        from delta import configure_spark_with_delta_pip
        builder = (
            SparkSession.builder.appName(app_name)
            .master("local[*]")
            .config("spark.sql.extensions", "io.delta.sql.DeltaSparkSessionExtension")
            .config("spark.sql.catalog.spark_catalog", "org.apache.spark.sql.delta.catalog.DeltaCatalog")
            .config("spark.sql.warehouse.dir", str(Path(__file__).parent.parent / "spark-warehouse"))
            .config("spark.driver.memory", "4g")
            .config("spark.executor.memory", "4g")
            .config("spark.sql.shuffle.partitions", "4")
            .config("spark.ui.showConsoleProgress", "false")
        )
        spark = configure_spark_with_delta_pip(builder).getOrCreate()
    except Exception as exc:
        # Fallback to standard PySpark session if Delta pip config fails
        builder = (
            SparkSession.builder.appName(app_name)
            .master("local[*]")
            .config("spark.driver.memory", "4g")
            .config("spark.sql.shuffle.partitions", "4")
            .config("spark.ui.showConsoleProgress", "false")
        )
        spark = builder.getOrCreate()

    # Set log level to WARN to reduce clutter in console
    spark.sparkContext.setLogLevel("WARN")
    return spark

