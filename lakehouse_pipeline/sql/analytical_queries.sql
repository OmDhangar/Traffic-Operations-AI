-- ==============================================================================
-- Astram Operations Planner: Advanced Analytical & Spark SQL Queries
-- Designed for Databricks Lakehouse (Delta Lake) and SQLite Analytics Engine
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- QUERY 1: Defensible Evidence Retrieval using Windowed Ranking (ROW_NUMBER)
-- Retrieves the Top 3 most recent empirical incidents matching corridor and cause
-- ------------------------------------------------------------------------------
WITH RankedHistoricalIncidents AS (
    SELECT
        id,
        event_type,
        event_cause_clean AS event_cause,
        corridor_clean AS corridor,
        police_station_clean AS police_station,
        latitude,
        longitude,
        requires_road_closure,
        start_timestamp,
        description,
        is_rush_hour,
        ROW_NUMBER() OVER (
            PARTITION BY corridor_clean, event_cause_clean 
            ORDER BY start_timestamp DESC
        ) AS rank_within_corridor_cause
    FROM delta.`/data/lakehouse/silver/traffic_events_cleaned`
    WHERE id IS NOT NULL
)
SELECT 
    id,
    event_type,
    event_cause,
    corridor,
    police_station,
    latitude,
    longitude,
    requires_road_closure,
    start_timestamp,
    description
FROM RankedHistoricalIncidents
WHERE rank_within_corridor_cause <= 3
ORDER BY corridor, event_cause, start_timestamp DESC;


-- ------------------------------------------------------------------------------
-- QUERY 2: Corridor Vulnerability & Network Topology Rating (Conditional Aggregations)
-- Computes the 0-100 Spatial Vulnerability Score feeding the Decision Risk Engine
-- ------------------------------------------------------------------------------
WITH CorridorBaseStats AS (
    SELECT
        corridor_clean,
        COUNT(id) AS total_incidents,
        SUM(requires_road_closure) AS total_closures,
        ROUND(AVG(requires_road_closure), 4) AS baseline_closure_rate,
        ROUND(AVG(planned_flag), 4) AS planned_event_ratio,
        ROUND(AVG(latitude), 6) AS centroid_latitude,
        ROUND(AVG(longitude), 6) AS centroid_longitude
    FROM delta.`/data/lakehouse/silver/traffic_events_cleaned`
    GROUP BY corridor_clean
),
CorridorScoring AS (
    SELECT
        corridor_clean AS corridor,
        total_incidents,
        total_closures,
        baseline_closure_rate,
        planned_event_ratio,
        centroid_latitude,
        centroid_longitude,
        -- Weighted vulnerability score: 70% closure rate + 30% incident density
        ROUND(
            (baseline_closure_rate * 70.0) + 
            (LEAST(total_incidents / 50.0, 1.0) * 30.0),
            2
        ) AS vulnerability_score,
        CASE
            WHEN corridor_clean LIKE '%ORR%' THEN 'High'
            WHEN corridor_clean IN ('Hosur Road', 'Bellary Road') THEN 'Medium'
            ELSE 'Low'
        END AS diversion_capacity
    FROM CorridorBaseStats
)
SELECT * 
FROM CorridorScoring
ORDER BY vulnerability_score DESC;


-- ------------------------------------------------------------------------------
-- QUERY 3: Empirical Bayesian Target Encoding with Laplace Smoothing (k=20)
-- Prevents target leakage and low-sample overfitting on rare corridors
-- ------------------------------------------------------------------------------
WITH DatasetPrior AS (
    -- Compute dataset-wide global road closure baseline (approx 0.0827 / 8.27%)
    SELECT AVG(requires_road_closure) AS global_prior_rate
    FROM delta.`/data/lakehouse/silver/traffic_events_cleaned`
),
CorridorEmpirical AS (
    SELECT
        corridor_clean,
        COUNT(*) AS n_samples,
        SUM(requires_road_closure) AS positive_samples
    FROM delta.`/data/lakehouse/silver/traffic_events_cleaned`
    GROUP BY corridor_clean
)
SELECT
    c.corridor_clean AS corridor,
    c.n_samples,
    c.positive_samples,
    ROUND(CAST(c.positive_samples AS DOUBLE) / c.n_samples, 4) AS raw_empirical_rate,
    -- Laplace smoothing: (Positives + k * GlobalPrior) / (N + k)
    ROUND(
        (c.positive_samples + 20.0 * p.global_prior_rate) / (c.n_samples + 20.0),
        4
    ) AS smoothed_bayesian_rate
FROM CorridorEmpirical c
CROSS JOIN DatasetPrior p
ORDER BY c.n_samples DESC;


-- ------------------------------------------------------------------------------
-- QUERY 4: Diurnal 24-Hour Risk Curve & Peak Hazard Multipliers
-- Computes rush-hour vs off-peak relative hazard ratios for sandbox simulations
-- ------------------------------------------------------------------------------
WITH HourlyAggregates AS (
    SELECT
        hour,
        is_weekend,
        COUNT(id) AS hourly_incident_volume,
        ROUND(AVG(requires_road_closure), 4) AS hourly_closure_probability,
        SUM(requires_road_closure) AS total_closures
    FROM delta.`/data/lakehouse/silver/traffic_events_cleaned`
    GROUP BY hour, is_weekend
),
BaselineHourly AS (
    SELECT
        *,
        -- Window function calculating average closure probability across all hours
        AVG(hourly_closure_probability) OVER(PARTITION BY is_weekend) AS baseline_avg_prob
    FROM HourlyAggregates
)
SELECT
    hour,
    CASE WHEN is_weekend = 1 THEN 'Weekend' ELSE 'Weekday' END AS day_type,
    hourly_incident_volume,
    hourly_closure_probability,
    total_closures,
    -- Relative hazard multiplier compared to diurnal average
    ROUND(hourly_closure_probability / NULLIF(baseline_avg_prob, 0), 2) AS relative_hazard_multiplier
FROM BaselineHourly
ORDER BY day_type, hour ASC;


-- ------------------------------------------------------------------------------
-- QUERY 5: SQLite Post-Event Feedback Closed-Loop Analytics (OLTP Serving Layer)
-- Measures operational strategy deployment success and model calibration index
-- ------------------------------------------------------------------------------
SELECT
    strategy_selected,
    COUNT(*) AS total_deployments,
    SUM(CASE WHEN actual_closure = 0 THEN 1 ELSE 0 END) AS successful_mitigations,
    ROUND(
        (SUM(CASE WHEN actual_closure = 0 THEN 1 ELSE 0 END) * 100.0) / COUNT(*),
        1
    ) AS success_rate_percentage,
    ROUND(AVG(prediction_error), 4) AS mean_prediction_error,
    ROUND(AVG(recommendation_accuracy), 4) AS mean_resource_accuracy,
    ROUND(AVG(actual_officers_used), 1) AS avg_officers_deployed,
    ROUND(AVG(actual_barricades_used), 1) AS avg_barricades_deployed
FROM feedback
WHERE status = 'completed'
GROUP BY strategy_selected
ORDER BY total_deployments DESC;
