"use client";

import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { API_BASE_URL } from "@/utils/config";
import {
    Radar,
    RadarChart,
    PolarGrid,
    PolarAngleAxis,
    PolarRadiusAxis,
    ResponsiveContainer,
    Tooltip,
    Legend
} from "recharts";

const MapComponent = dynamic(() => import("@/components/MapComponent"), {
    ssr: false,
    loading: () => (
        <div className="h-[350px] w-full bg-slate-900/50 flex flex-col items-center justify-center space-y-4 rounded-xl border border-slate-800">
            <div className="h-8 w-8 rounded-full border-4 border-slate-800 border-t-emerald-500 animate-spin"></div>
            <p className="text-slate-400 font-mono text-xs">Loading Interactive Mapping Engine...</p>
        </div>
    ),
});

import {
    Users,
    Shield,
    RefreshCw,
    Compass,
    AlertCircle,
    Play,
    GitBranch,
    MapPin,
    Navigation,
    CheckCircle,
    Sliders,
    Brain,
    Activity,
    Info,
    TrendingUp,
    FileText,
    ChevronDown,
    ChevronUp,
    Check,
    Lock
} from "lucide-react";

interface ScenarioComparison {
    scenario_name: string;
    strategy_name: string;
    description: string;
    closure_probability: number;
    risk_level: string;
    officers_required: number;
    barricades_required: number;
    diversion_required: boolean;
    operational_readiness: number;
    network_resilience: number;
    mitigation_confidence: string;
    cost_score: string;
    why_this_strategy: string[];
    benefits: string;
    tradeoffs: string;
    recommended: boolean;
    utility_score: number;
}

interface RouteDetails {
    coordinates: { lat: number; lng: number }[];
    distance_km: number;
    travel_time_min: number;
    name?: string;
}

interface DiversionRoutes {
    primary: RouteDetails;
    secondary: RouteDetails;
    tertiary: RouteDetails;
    added_distance_km: number;
    added_time_min: number;
    directions: string[];
}

interface SimilarHistoricalEvent {
    datetime: string;
    event_cause: string;
    corridor: string;
    requires_road_closure: boolean;
    officers_used?: number;
    barricades_used?: number;
    diversion_used?: boolean;
}

interface SimulationResult {
    closure_probability: number;
    risk_level: string;
    officers_required: number;
    barricades_required: number;
    diversion_required: boolean;
    event_type_routed: string;
    explanation: string[];
    latitude: number;
    longitude: number;
    scenarios: ScenarioComparison[];
    diversion_routes: DiversionRoutes | null;

    // Extended strategy variables
    vulnerability_score?: number;
    vulnerability_level?: string;
    alternate_routes_count?: number;
    diversion_capacity?: string;
    recommended_strategy_name?: string;
    comparison_summary?: string;
    similar_historical_events?: SimilarHistoricalEvent[];
}

interface DetailedStrategyInfo {
    strategy_name: string;
    description: string;
    operational_readiness: number;
    network_resilience: number;
    mitigation_confidence: string;
    cost_score: string;
    officers_required: number;
    barricades_required: number;
    diversion_required: boolean;
    why_this_strategy: string[];
    benefits: string;
    tradeoffs: string;
    recommended: boolean;
    utility_score: number;
}

export default function Simulator() {
    // Input Form States
    const [cause, setCause] = useState("public_event");
    const [corridor, setCorridor] = useState("Mysore Road");
    const [policeStation, setPoliceStation] = useState("Kengeri");
    const [datetime, setDatetime] = useState("2026-06-20T20:00:00");
    const [eventType, setEventType] = useState("");

    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState<SimulationResult | null>(null);
    const [error, setError] = useState<string | null>(null);

    // Selected Scenario State (null means baseline, "custom" means user manual, otherwise index of sc)
    const [selectedScenarioIdx, setSelectedScenarioIdx] = useState<number | null | "custom">(null);

    // Left Console Active Tab State
    const [activeLeftTab, setActiveLeftTab] = useState<"brief" | "sandbox">("brief");

    // Dynamic UI Accordion States
    const [isHistoricalOpen, setIsHistoricalOpen] = useState(false);
    const [isShapOpen, setIsShapOpen] = useState(false);

    // Strategy deployment success message banner
    const [deploymentConfirmation, setDeploymentConfirmation] = useState<string | null>(null);

    // Collapsible rationale details state
    const [showRationale, setShowRationale] = useState(false);

    // Interactive Sandbox Custom States
    const [customOfficers, setCustomOfficers] = useState(0);
    const [customBarricades, setCustomBarricades] = useState(0);
    const [customDiversion, setCustomDiversion] = useState(false);
    const [customReadiness, setCustomReadiness] = useState<number | null>(null);
    const [customResilience, setCustomResilience] = useState<number | null>(null);
    const [customConfidence, setCustomConfidence] = useState<string | null>(null);
    const [customCost, setCustomCost] = useState<string | null>(null);
    const [sandboxInsights, setSandboxInsights] = useState<string[]>([]);
    const [sandboxLoading, setSandboxLoading] = useState(false);

    // Dropdowns configuration
    const causes = [
        { id: "public_event", name: "Public Event (Planned)" },
        { id: "vip_movement", name: "VIP Movement (Planned)" },
        { id: "construction", name: "Construction (Planned)" },
        { id: "protest", name: "Protest (Planned)" },
        { id: "procession", name: "Procession (Planned)" },
        { id: "vehicle_breakdown", name: "Vehicle Breakdown (Incident)" },
        { id: "accident", name: "Accident (Incident)" },
        { id: "tree_fall", name: "Tree Fall (Incident)" },
        { id: "congestion", name: "Congestion (Incident)" }
    ];

    const corridors = [
        "Mysore Road", "Bellary Road", "Hosur Road", "Outer Ring Road", "Tumkur Road", "Old Madras Road", "Unknown"
    ];

    const stations = [
        "Kengeri", "Hebbal", "Chickpet", "Madivala", "Whitefield", "Yeshwanthpur", "Malleshwaram"
    ];

    // Presets loaders
    const loadScenario1 = () => {
        setCause("public_event");
        setCorridor("Mysore Road");
        setPoliceStation("Kengeri");
        setDatetime("2026-06-20T20:00:00"); // Saturday 8 PM
        setEventType("");
        setResult(null);
        setSelectedScenarioIdx(null);
        resetSandbox();
        setDeploymentConfirmation(null);
    };

    const loadScenario2 = () => {
        setCause("vehicle_breakdown");
        setCorridor("Bellary Road");
        setPoliceStation("Hebbal");
        setDatetime("2026-06-19T10:00:00"); // Friday 10 AM
        setEventType("");
        setResult(null);
        setSelectedScenarioIdx(null);
        resetSandbox();
        setDeploymentConfirmation(null);
    };

    const resetSandbox = () => {
        setCustomOfficers(0);
        setCustomBarricades(0);
        setCustomDiversion(false);
        setCustomReadiness(null);
        setCustomResilience(null);
        setCustomConfidence(null);
        setCustomCost(null);
        setSandboxInsights([]);
    };

    const handleSetOfficers = (val: number) => {
        setCustomOfficers(val);
        setSelectedScenarioIdx("custom");
        setActiveLeftTab("sandbox");
    };

    const handleSetBarricades = (val: number) => {
        setCustomBarricades(val);
        setSelectedScenarioIdx("custom");
        setActiveLeftTab("sandbox");
    };

    const handleSetDiversion = (val: boolean) => {
        setCustomDiversion(val);
        setSelectedScenarioIdx("custom");
        setActiveLeftTab("sandbox");
    };

    // Debounced Custom Sandbox updates
    useEffect(() => {
        if (!result) return;

        const recalculateCustom = async () => {
            setSandboxLoading(true);
            try {
                const hr = new Date(datetime).getHours();
                const response = await fetch(`${API_BASE_URL}/api/simulate-custom`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        base_probability: result.closure_probability,
                        base_risk: result.risk_level,
                        rec_officers: result.officers_required,
                        rec_barricades: result.barricades_required,
                        rec_diversion: result.diversion_required,
                        officers: customOfficers,
                        barricades: customBarricades,
                        diversion: customDiversion,
                        event_cause: cause,
                        corridor: corridor,
                        hour: hr
                    })
                });

                if (response.ok) {
                    const data = await response.json();
                    setCustomReadiness(data.operational_readiness);
                    setCustomResilience(data.network_resilience);
                    setCustomConfidence(data.mitigation_confidence);
                    setCustomCost(data.cost_score);
                    setSandboxInsights(data.sandbox_insights);
                }
            } catch (err) {
                console.error("Failed to simulate custom sandbox:", err);
            } finally {
                setSandboxLoading(false);
            }
        };

        const timer = setTimeout(recalculateCustom, 250);
        return () => clearTimeout(timer);
    }, [customOfficers, customBarricades, customDiversion, result]);

    const handleSelectPlan = async (idx: number | null | "custom") => {
        setSelectedScenarioIdx(idx);
        if (!result) return;

        let prob = result.closure_probability;
        let officers = result.officers_required;
        let barricades = result.barricades_required;
        let stratSelected = "Balanced Plan";

        if (idx === "custom") {
            officers = customOfficers;
            barricades = customBarricades;
            stratSelected = "Custom Plan";
        } else if (idx !== null) {
            const sc = result.scenarios[idx];
            prob = sc.closure_probability;
            officers = sc.officers_required;
            barricades = sc.barricades_required;
            stratSelected = sc.strategy_name || sc.scenario_name || "Plan";
        }

        const lat = result.latitude || 12.9716;
        const lon = result.longitude || 77.5946;

        try {
            const res = await fetch(`${API_BASE_URL}/api/stage`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    event_type: result.event_type_routed,
                    event_cause: cause,
                    corridor: corridor,
                    police_station: policeStation,
                    datetime: datetime,
                    latitude: lat,
                    longitude: lon,
                    predicted_closure_prob: prob,
                    recommended_officers: officers,
                    recommended_barricades: barricades,
                    strategy_selected: stratSelected
                })
            });
            if (res.ok) {
                setDeploymentConfirmation(stratSelected);
                // Clear confirmation banner after 5 seconds
                setTimeout(() => setDeploymentConfirmation(null), 5000);
            }
        } catch (err) {
            console.error("Failed to stage event plan in SQLite database:", err);
        }
    };

    const handleStageHistorical = async (evt: SimilarHistoricalEvent) => {
        if (!result) return;
        const officers = evt.officers_used ?? 5;
        const barricades = evt.barricades_used ?? 4;
        const diversion = evt.diversion_used ?? false;
        const stratSelected = `Historical Strategy (${evt.datetime})`;

        const lat = result.latitude || 12.9716;
        const lon = result.longitude || 77.5946;

        try {
            const res = await fetch(`${API_BASE_URL}/api/stage`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    event_type: result.event_type_routed,
                    event_cause: cause,
                    corridor: corridor,
                    police_station: policeStation,
                    datetime: datetime,
                    latitude: lat,
                    longitude: lon,
                    predicted_closure_prob: result.closure_probability,
                    recommended_officers: officers,
                    recommended_barricades: barricades,
                    strategy_selected: stratSelected
                })
            });
            if (res.ok) {
                setDeploymentConfirmation(stratSelected);
                // Sync sandbox values
                setCustomOfficers(officers);
                setCustomBarricades(barricades);
                setCustomDiversion(diversion);
                setSelectedScenarioIdx("custom");
                // Clear confirmation banner after 5 seconds
                setTimeout(() => setDeploymentConfirmation(null), 5000);
            }
        } catch (err) {
            console.error("Failed to stage historical event plan:", err);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        setResult(null);
        setSelectedScenarioIdx(null);
        resetSandbox();
        setActiveLeftTab("brief");
        setDeploymentConfirmation(null);

        try {
            const response = await fetch(`${API_BASE_URL}/api/simulate-event`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    event_cause: cause,
                    corridor: corridor,
                    police_station: policeStation,
                    datetime: datetime,
                    event_type: eventType || null
                })
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.detail || "Failed to generate simulation.");
            }

            const data = await response.json();
            setResult(data);

            // Seed initial sandbox values from the baseline recommendation
            setCustomOfficers(data.officers_required);
            setCustomBarricades(data.barricades_required);
            setCustomDiversion(data.diversion_required);
        } catch (err) {
            const errorMsg = err instanceof Error ? err.message : "An unexpected error occurred.";
            setError(errorMsg);
        } finally {
            setLoading(false);
        }
    };

    // Color mappers
    const getRiskStyles = (risk: string) => {
        switch (risk) {
            case "Low":
                return { badge: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25", glow: "shadow-emerald-950/20", border: "border-emerald-500/20", bar: "bg-emerald-500" };
            case "Medium":
                return { badge: "bg-yellow-500/10 text-yellow-400 border-yellow-500/25", glow: "shadow-yellow-950/20", border: "border-yellow-500/20", bar: "bg-yellow-500" };
            case "High":
                return { badge: "bg-amber-500/10 text-amber-400 border-amber-500/25", glow: "shadow-amber-950/20", border: "border-amber-500/20", bar: "bg-amber-500" };
            case "Critical":
                return { badge: "bg-rose-500/10 text-rose-400 border-rose-500/25", glow: "shadow-rose-950/20", border: "border-rose-500/20", bar: "bg-rose-500" };
            default:
                return { badge: "bg-slate-500/10 text-slate-400 border-slate-500/25", glow: "shadow-slate-950/20", border: "border-slate-800", bar: "bg-slate-500" };
        }
    };

    const getVulnerabilityStyles = (level: string) => {
        switch (level) {
            case "Low":
                return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
            case "Medium":
                return "bg-amber-500/10 text-amber-400 border-amber-500/20";
            case "High":
                return "bg-rose-500/10 text-rose-400 border-rose-500/20";
            default:
                return "bg-slate-500/10 text-slate-400 border-slate-800";
        }
    };

    const getCostStyles = (cost: string) => {
        switch (cost) {
            case "Low":
                return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
            case "Medium":
                return "bg-sky-500/10 text-sky-400 border-sky-500/20";
            case "High":
                return "bg-rose-500/10 text-rose-400 border-rose-500/20";
            default:
                return "bg-slate-500/10 text-slate-400 border-slate-800";
        }
    };

    const getConfidenceStyles = (confidence: string) => {
        switch (confidence) {
            case "Very High":
                return "bg-emerald-500/10 text-emerald-400 border-emerald-500/30";
            case "High":
                return "bg-teal-500/10 text-teal-400 border-teal-500/20";
            case "Medium":
                return "bg-amber-500/10 text-amber-400 border-amber-500/20";
            case "Low":
                return "bg-rose-500/10 text-rose-400 border-rose-500/30 animate-pulse";
            default:
                return "bg-slate-500/10 text-slate-400 border-slate-800";
        }
    };

    const riskStyles = result ? getRiskStyles(result.risk_level) : null;

    // Determine current displayed resources based on selected scenario
    const getActiveDeployment = () => {
        if (!result) return null;
        if (selectedScenarioIdx === "custom") {
            return {
                officers: customOfficers,
                barricades: customBarricades,
                diversion: customDiversion,
                name: "Custom Plan"
            };
        }
        if (selectedScenarioIdx === null) {
            return {
                officers: result.officers_required,
                barricades: result.barricades_required,
                diversion: result.diversion_required,
                name: "Baseline Plan"
            };
        }
        const sc = result.scenarios[selectedScenarioIdx];
        return {
            officers: sc.officers_required,
            barricades: sc.barricades_required,
            diversion: sc.diversion_required,
            name: sc.strategy_name
        };
    };

    const activeDeployment = getActiveDeployment();

    // Compile recharts Radar Data
    const getRadarData = () => {
        if (!result || !result.scenarios) return [];

        const metrics = [
            { key: "Cost", name: "Budget Cost" },
            { key: "Readiness", name: "Readiness Index" },
            { key: "Resilience", name: "Traffic Flow" },
            { key: "ResourceUsage", name: "Resource Vol" },
            { key: "Confidence", name: "Mitigation Conf." }
        ];

        const mapCost = (c: string) => c === "Low" ? 25 : c === "Medium" ? 60 : 95;
        const mapConf = (c: string) => c === "Low" ? 20 : c === "Medium" ? 50 : c === "High" ? 80 : 100;

        return metrics.map(m => {
            const row: Record<string, string | number> = { subject: m.name };

            result.scenarios.forEach(sc => {
                let val = 0;
                if (m.key === "Cost") val = mapCost(sc.cost_score);
                else if (m.key === "Readiness") val = sc.operational_readiness;
                else if (m.key === "Resilience") val = sc.network_resilience;
                else if (m.key === "ResourceUsage") val = Math.min(100, (sc.officers_required + sc.barricades_required) * 5);
                else if (m.key === "Confidence") val = mapConf(sc.mitigation_confidence);

                row[sc.strategy_name || sc.scenario_name] = val;
            });

            if (customReadiness !== null && customResilience !== null) {
                let customVal = 0;
                if (m.key === "Cost") customVal = mapCost(customCost || "Medium");
                else if (m.key === "Readiness") customVal = customReadiness;
                else if (m.key === "Resilience") customVal = customResilience;
                else if (m.key === "ResourceUsage") customVal = Math.min(100, (customOfficers + customBarricades) * 5);
                else if (m.key === "Confidence") customVal = mapConf(customConfidence || "Medium");

                row["Custom Sandbox"] = customVal;
            }

            return row;
        });
    };

    const radarData = getRadarData();

    // Find the currently displayed strategy in details card
    const getDetailedStrategy = (): DetailedStrategyInfo | null => {
        if (!result) return null;
        if (selectedScenarioIdx === "custom") {
            const costWeight = (customCost === "High" ? 0.4 : customCost === "Medium" ? 0.7 : 1.0);
            const calculatedUtility = Math.round((customReadiness || 50) * 0.45 + (customResilience || 50) * 0.35 + costWeight * 20.0);
            return {
                strategy_name: "Custom Strategy Playground",
                description: "Manually overridden parameters mapped using the interactive sandbox panel.",
                operational_readiness: customReadiness || 50,
                network_resilience: customResilience || 50,
                mitigation_confidence: customConfidence || "Medium",
                cost_score: customCost || "Medium",
                officers_required: customOfficers,
                barricades_required: customBarricades,
                diversion_required: customDiversion,
                why_this_strategy: ["Custom configuration overrides.", ...sandboxInsights],
                benefits: "Tailored to direct local operations feedback.",
                tradeoffs: "Resource levels deviate from ML recommendation profiles.",
                recommended: false,
                utility_score: calculatedUtility
            };
        }
        if (selectedScenarioIdx === null) {
            // Find Balanced Plan in list, or return a synthesized baseline
            const balanced = result.scenarios.find(s => (s.strategy_name || s.scenario_name) === "Balanced Plan");
            if (balanced) return {
                ...balanced,
                strategy_name: "Baseline Plan (Recommended)"
            };
            return {
                strategy_name: "Baseline Plan (Recommended)",
                description: "Deploy recommended baseline resources computed by the ML models.",
                operational_readiness: 100,
                network_resilience: 50,
                mitigation_confidence: "High",
                cost_score: "Medium",
                officers_required: result.officers_required,
                barricades_required: result.barricades_required,
                diversion_required: result.diversion_required,
                why_this_strategy: ["Standard deployment footprint based on predicted risk level."],
                benefits: "Balanced risk protection vs deployment footprint.",
                tradeoffs: "Standard personnel footprints may struggle under extreme anomalies.",
                recommended: true,
                utility_score: 75
            };
        }
        const strat = result.scenarios[selectedScenarioIdx];
        if (strat) {
            return {
                ...strat,
                strategy_name: strat.strategy_name || strat.scenario_name
            };
        }
        return null;
    };

    const detailedStrategy = getDetailedStrategy();

    return (
        <div className="space-y-6 max-w-7xl mx-auto px-4">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                    <p className="text-emerald-400 font-mono text-[10px] tracking-wider uppercase flex items-center space-x-1.5">
                        <Activity className="h-3.5 w-3.5 animate-pulse" />
                        <span>AI Operations Planner Dashboard</span>
                    </p>
                    <h1 className="text-xl font-black tracking-tight text-white mt-0.5">
                        Operations Strategy Simulator
                    </h1>
                </div>
                {/* Presets Button bar */}
                <div className="flex items-center space-x-3">
                    <button
                        onClick={loadScenario1}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 hover:bg-emerald-500/20 transition duration-200 cursor-pointer"
                    >
                        Load Preset 1 (Planned Event)
                    </button>
                    <button
                        onClick={loadScenario2}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/25 hover:bg-sky-500/20 transition duration-200 cursor-pointer"
                    >
                        Load Preset 2 (Traffic Breakdown)
                    </button>
                    <Link
                        href="/history"
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white transition duration-200 flex items-center space-x-1.5 cursor-pointer"
                    >
                        <Shield className="h-3.5 w-3.5 text-emerald-500" />
                        <span>Stage Logs</span>
                    </Link>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Left Column: Input Configuration Form & Mission Brief (Column Span 3) */}
                <div className="lg:col-span-3 space-y-4">
                    {/* Simulator Form Panel */}
                    <div className="rounded-xl border border-slate-800 bg-slate-900/30 p-4 shadow-md h-fit">
                        <h2 className="text-sm font-bold text-slate-100 flex items-center space-x-2 border-b border-slate-800 pb-2 mb-3">
                            <Play className="h-4 w-4 text-emerald-500" />
                            <span>Input Configuration</span>
                        </h2>

                        <form onSubmit={handleSubmit} className="space-y-3">
                            {/* Event Cause */}
                            <div>
                                <label className="block text-[10px] font-semibold text-slate-400 font-mono tracking-wider uppercase mb-1">
                                    Event Cause / Context
                                </label>
                                <select
                                    value={cause}
                                    onChange={(e) => setCause(e.target.value)}
                                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                                >
                                    {causes.map((c) => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </select>
                            </div>

                            {/* Corridor */}
                            <div>
                                <label className="block text-[10px] font-semibold text-slate-400 font-mono tracking-wider uppercase mb-1">
                                    Major Corridor
                                </label>
                                <select
                                    value={corridor}
                                    onChange={(e) => setCorridor(e.target.value)}
                                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                                >
                                    {corridors.map((c) => (
                                        <option key={c} value={c}>{c}</option>
                                    ))}
                                </select>
                            </div>

                            {/* Police Station */}
                            <div>
                                <label className="block text-[10px] font-semibold text-slate-400 font-mono tracking-wider uppercase mb-1">
                                    Police Jurisdiction
                                </label>
                                <select
                                    value={policeStation}
                                    onChange={(e) => setPoliceStation(e.target.value)}
                                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                                >
                                    {stations.map((s) => (
                                        <option key={s} value={s}>{s}</option>
                                    ))}
                                </select>
                            </div>

                            {/* Datetime */}
                            <div>
                                <label className="block text-[10px] font-semibold text-slate-400 font-mono tracking-wider uppercase mb-1">
                                    Date & Time
                                </label>
                                <input
                                    type="datetime-local"
                                    value={datetime}
                                    onChange={(e) => setDatetime(e.target.value)}
                                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                                />
                            </div>

                            {/* Run Simulation Button */}
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition duration-200 flex items-center justify-center space-x-1.5 cursor-pointer mt-1"
                            >
                                {loading ? (
                                    <>
                                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                        <span>Running Predictions...</span>
                                    </>
                                ) : (
                                    <span>Run Simulation</span>
                                )}
                            </button>
                        </form>
                    </div>

                    {/* Left Sidebar Tabbed Console: Mission Brief & Sandbox Overrides */}
                    {result && (
                        <div className="rounded-xl border border-slate-800 bg-slate-900/20 p-4 shadow-sm space-y-3 animate-fade-in">
                            {/* Tab Switcher Headers */}
                            <div className="flex border-b border-slate-800 pb-1.5 justify-between items-center">
                                <div className="flex space-x-2">
                                    <button
                                        type="button"
                                        onClick={() => setActiveLeftTab("brief")}
                                        className={`px-2 py-1 rounded text-[10px] font-mono uppercase tracking-wider font-bold transition flex items-center space-x-1.5 focus:outline-none ${activeLeftTab === "brief"
                                            ? "bg-slate-800 text-emerald-400 border border-slate-700"
                                            : "text-slate-500 hover:text-slate-300"
                                            }`}
                                    >
                                        <FileText className="h-3 w-3" />
                                        <span>Brief</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setActiveLeftTab("sandbox");
                                            setSelectedScenarioIdx("custom");
                                        }}
                                        className={`px-2 py-1 rounded text-[10px] font-mono uppercase tracking-wider font-bold transition flex items-center space-x-1.5 focus:outline-none ${activeLeftTab === "sandbox"
                                            ? "bg-slate-800 text-yellow-400 border border-slate-700"
                                            : "text-slate-500 hover:text-slate-300"
                                            }`}
                                    >
                                        <Sliders className="h-3 w-3" />
                                        <span>Sandbox</span>
                                    </button>
                                </div>
                                <span className="text-[8px] font-mono text-slate-600 tracking-wider">CONSOLE</span>
                            </div>

                            {/* Tab Content 1: Mission Brief */}
                            {activeLeftTab === "brief" && (
                                <div className="space-y-3 animate-fade-in">
                                    {result.diversion_routes ? (
                                        <div className="space-y-2.5 text-xs">
                                            <div>
                                                <span className="block text-[8px] uppercase tracking-wider text-slate-500 font-mono font-bold">Primary Route</span>
                                                <span className="text-slate-200 font-semibold block leading-tight mt-0.5 truncate">
                                                    {corridor} → Ring Road
                                                </span>
                                            </div>
                                            <div className="grid grid-cols-2 gap-2.5">
                                                <div>
                                                    <span className="block text-[8px] uppercase tracking-wider text-slate-500 font-mono font-bold">Delay</span>
                                                    <span className="text-amber-400 font-extrabold font-mono text-xs block mt-0.5">
                                                        +{result.diversion_routes.added_time_min} min
                                                    </span>
                                                </div>
                                                <div>
                                                    <span className="block text-[8px] uppercase tracking-wider text-slate-500 font-mono font-bold">Affected Corridors</span>
                                                    <span className="text-slate-200 font-bold text-xs block mt-0.5">
                                                        {result.alternate_routes_count || 3} corridors
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-2 gap-2.5">
                                                <div>
                                                    <span className="block text-[8px] uppercase tracking-wider text-slate-500 font-mono font-bold">Spillover</span>
                                                    <span className="text-slate-200 font-semibold block mt-0.5">
                                                        Medium
                                                    </span>
                                                </div>
                                                <div>
                                                    <span className="block text-[8px] uppercase tracking-wider text-slate-500 font-mono font-bold">Alt Capacity</span>
                                                    <span className="text-emerald-400 font-bold block mt-0.5">
                                                        High
                                                    </span>
                                                </div>
                                            </div>
                                            <div>
                                                <span className="block text-[8px] uppercase tracking-wider text-slate-500 font-mono font-bold">Deployment Window</span>
                                                <span className="text-amber-400 font-bold block mt-0.5">
                                                    {result.event_type_routed === "planned" ? "T-2 Hours" : "Immediate"}
                                                </span>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="text-slate-500 font-mono text-[10px] italic">
                                            No diversion route active. Original path maintained.
                                        </div>
                                    )}

                                    {/* Dispatch directions */}
                                    {result.diversion_routes && (
                                        <div className="border-t border-slate-850 pt-2.5">
                                            <span className="block text-[8px] uppercase tracking-wider text-slate-500 font-mono font-bold mb-1.5">Dispatch Orders Summary</span>
                                            <div className="max-h-[70px] overflow-y-auto pr-1 space-y-1 text-[10px] text-slate-400 scrollbar-thin">
                                                {result.diversion_routes.directions.slice(0, 2).map((step, idx) => (
                                                    <div key={idx} className="flex gap-1.5 items-start leading-tight">
                                                        <span className="text-emerald-500 font-bold font-mono">{idx + 1}.</span>
                                                        <span>{step}</span>
                                                    </div>
                                                ))}
                                                {result.diversion_routes.directions.length > 2 && (
                                                    <div className="text-[9px] text-slate-600 italic pl-3 mt-0.5">
                                                        +{result.diversion_routes.directions.length - 2} more turns
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Tab Content 2: Sandbox Overrides */}
                            {activeLeftTab === "sandbox" && (
                                <div className="space-y-3.5 animate-fade-in text-xs">
                                    {/* Officers Slider */}
                                    <div>
                                        <div className="flex justify-between text-[10px] font-mono mb-1">
                                            <span className="text-slate-400">Officers Override:</span>
                                            <span className="text-white font-bold">{customOfficers} / 25</span>
                                        </div>
                                        <input
                                            type="range"
                                            min="1"
                                            max="25"
                                            value={customOfficers}
                                            onChange={(e) => handleSetOfficers(parseInt(e.target.value))}
                                            className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                                        />
                                    </div>

                                    {/* Barricades Slider */}
                                    <div>
                                        <div className="flex justify-between text-[10px] font-mono mb-1">
                                            <span className="text-slate-400">Barriers Override:</span>
                                            <span className="text-white font-bold">{customBarricades} / 20</span>
                                        </div>
                                        <input
                                            type="range"
                                            min="0"
                                            max="20"
                                            value={customBarricades}
                                            onChange={(e) => handleSetBarricades(parseInt(e.target.value))}
                                            className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                                        />
                                    </div>

                                    {/* Diversion Toggle */}
                                    <div className="flex justify-between items-center py-0.5">
                                        <span className="text-[10px] text-slate-400 font-mono">Diversion Toggle:</span>
                                        <button
                                            type="button"
                                            onClick={() => handleSetDiversion(!customDiversion)}
                                            className={`w-10 h-5 rounded-full transition-colors relative cursor-pointer focus:outline-none ${customDiversion ? "bg-emerald-500" : "bg-slate-850"}`}
                                        >
                                            <span className={`absolute top-0.5 left-0.5 bg-white w-4 h-4 rounded-full transition-transform ${customDiversion ? "translate-x-5" : ""}`} />
                                        </button>
                                    </div>

                                    {/* Sandbox dials */}
                                    {customReadiness !== null && customResilience !== null && (
                                        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-850">
                                            <div className="p-1.5 rounded bg-slate-950/60 border border-slate-850 text-center">
                                                <span className="block text-[6px] text-slate-500 uppercase tracking-wider font-mono">Readiness Index</span>
                                                <span className="block text-sm font-black text-white mt-0.5">{customReadiness.toFixed(0)}%</span>
                                                <span className="block text-[6px] text-yellow-400 font-mono mt-0.5 uppercase">{customConfidence} Conf</span>
                                            </div>
                                            <div className="p-1.5 rounded bg-slate-950/60 border border-slate-850 text-center">
                                                <span className="block text-[6px] text-slate-500 uppercase tracking-wider font-mono">Net Resilience</span>
                                                <span className="block text-sm font-black text-white mt-0.5">{customResilience.toFixed(0)}%</span>
                                                <span className="block text-[6px] text-emerald-400 font-mono mt-0.5 uppercase">{customCost} Cost</span>
                                            </div>
                                        </div>
                                    )}

                                    {/* Delta Logs */}
                                    {sandboxInsights.length > 0 && (
                                        <div className="bg-slate-950/50 rounded border border-slate-850 p-2 space-y-0.5 text-slate-400 max-h-[75px] overflow-y-auto scrollbar-thin">
                                            <span className="text-[7px] text-slate-500 font-mono uppercase font-bold tracking-widest block mb-0.5">Sandbox Delta Logs</span>
                                            <ul className="space-y-0.5 text-[9px] font-mono leading-tight">
                                                {sandboxInsights.map((insight, idx) => (
                                                    <li key={idx} className="flex items-start space-x-1">
                                                        <span className="h-1 w-1 bg-yellow-500 rounded-full mt-1.5 flex-shrink-0"></span>
                                                        <span>{insight}</span>
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                    {/* Grid container for Rationale & Advanced Analytics side-by-side on large screens */}
                    {result && detailedStrategy && (
                        <div className="grid grid-cols-1 xl:grid-cols-1 gap-6">
                            {/* ROW 8: ADVANCED ANALYTICS (Collapsible explainers, SHAP, radar chart) */}
                            <div className="rounded-xl border border-slate-800 bg-slate-900/20 shadow-sm overflow-hidden self-start h-fit">
                                <button
                                    onClick={() => setIsShapOpen(!isShapOpen)}
                                    className="w-full p-4 flex justify-between items-center text-xs font-bold text-slate-300 font-mono uppercase tracking-wider hover:bg-slate-850/30 transition focus:outline-none cursor-pointer"
                                >
                                    <span className="flex items-center space-x-2">
                                        <TrendingUp className="h-4 w-4 text-emerald-500" />
                                        <span>📊 Advanced Analytics & Machine Learning Explainers</span>
                                    </span>
                                    {isShapOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                                </button>

                                {isShapOpen && (
                                    <div className="p-5 border-t border-slate-850 bg-slate-950/40 space-y-6 animate-slide-down">

                                        {/* Radar chart secondary metric comparison */}
                                        <div className="space-y-3">
                                            <h4 className="text-[10px] font-bold text-slate-400 font-mono uppercase tracking-wider">
                                                Multi-Metric Plan Resilience Space
                                            </h4>
                                            <div className="h-60 w-full bg-slate-950/30 rounded-xl p-2 border border-slate-850 flex items-center justify-center">
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <RadarChart cx="50%" cy="50%" outerRadius="75%" data={radarData}>
                                                        <PolarGrid stroke="#1e293b" />
                                                        <PolarAngleAxis dataKey="subject" stroke="#94a3b8" fontSize={9} />
                                                        <PolarRadiusAxis angle={30} domain={[0, 100]} stroke="#334155" fontSize={8} />

                                                        <Radar name="Budget Plan" dataKey="Budget Plan" stroke="#78716c" fill="#78716c" fillOpacity={0.03} />
                                                        <Radar name="Balanced Plan" dataKey="Balanced Plan" stroke="#38bdf8" fill="#38bdf8" fillOpacity={0.05} />
                                                        <Radar name="Maximum Safety" dataKey="Maximum Safety" stroke="#f43f5e" fill="#f43f5e" fillOpacity={0.05} />
                                                        <Radar name="Smart Diversion" dataKey="Smart Diversion" stroke="#10b981" fill="#10b981" fillOpacity={0.05} />
                                                        {customReadiness !== null && (
                                                            <Radar name="Custom Sandbox" dataKey="Custom Sandbox" stroke="#fbbf24" fill="#fbbf24" fillOpacity={0.15} />
                                                        )}
                                                        <Legend verticalAlign="bottom" height={24} iconType="circle" wrapperStyle={{ fontSize: '9px' }} />
                                                        <Tooltip contentStyle={{ backgroundColor: '#020617', borderColor: '#1e293b', fontSize: '10px', color: '#f8fafc' }} />
                                                    </RadarChart>
                                                </ResponsiveContainer>
                                            </div>
                                        </div>

                                        {/* SHAP Explanations list */}
                                        {result.explanation && result.explanation.length > 0 && (
                                            <div className="space-y-3">
                                                <h4 className="text-[10px] font-bold text-slate-400 font-mono uppercase tracking-wider">
                                                    SHAP Mitigation Impact Drivers
                                                </h4>
                                                <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-[10px] bg-slate-950/20 p-3 rounded-lg border border-slate-850">
                                                    {result.explanation.map((item, idx) => (
                                                        <li key={idx} className="text-slate-400 flex items-start space-x-2 leading-relaxed">
                                                            <span className="h-1 w-1 rounded-full bg-emerald-500 mt-1.5 flex-shrink-0"></span>
                                                            <span>{item}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Right Column: Main Operations Command Center Dashboard (Column Span 9) */}
                <div className="lg:col-span-9 space-y-6">
                    {error && (
                        <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-400 flex items-center space-x-3">
                            <AlertCircle className="h-5 w-5 flex-shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    {deploymentConfirmation && (
                        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-400 flex items-center space-x-3 animate-bounce">
                            <CheckCircle className="h-5 w-5 flex-shrink-0" />
                            <span>Response Protocol staged successfully: <strong>{deploymentConfirmation}</strong> active. Protocol synced to operations logs database.</span>
                        </div>
                    )}

                    {!result && !loading && !error && (
                        <div className="rounded-xl border border-slate-800 bg-slate-900/10 p-12 text-center h-[400px] flex flex-col items-center justify-center space-y-3">
                            <Compass className="h-12 w-12 text-slate-600 animate-bounce" />
                            <h3 className="text-base font-bold text-slate-300">Awaiting Simulation</h3>
                            <p className="text-xs text-slate-500 max-w-sm">
                                Configure the event variables on the left panel or click one of the scenario presets at the top to compute predictions.
                            </p>
                        </div>
                    )}

                    {loading && (
                        <div className="rounded-xl border border-slate-800 bg-slate-900/10 p-12 text-center h-[400px] flex flex-col items-center justify-center space-y-4">
                            <div className="relative">
                                <div className="h-12 w-12 rounded-full border-4 border-slate-800 border-t-emerald-500 animate-spin"></div>
                            </div>
                            <div>
                                <h3 className="text-base font-bold text-slate-300 font-mono">Quantifying Congestion Probability</h3>
                                <p className="text-xs text-slate-500 mt-1">Executing hybrid model inference & spatial routing...</p>
                            </div>
                        </div>
                    )}

                    {result && riskStyles && activeDeployment && detailedStrategy && (
                        <div className="space-y-6 animate-fade-in">                            {/* ROW 2: UNIFIED SITUATION AND COMMAND DECISION CONSOLE */}
                            <div className="rounded-xl border border-emerald-500/30 bg-slate-900/60 backdrop-blur-md p-4 shadow-lg relative overflow-hidden flex flex-col space-y-3.5 transition-all duration-300 ease-out transform animate-fade-in">
                                <div className="absolute top-0 right-0 h-32 w-32 rounded-full bg-emerald-500/5 blur-2xl pointer-events-none"></div>

                                {/* Dynamic Event Summary Header */}
                                {(() => {
                                    const hr = new Date(datetime).getHours();
                                    const formattedTime = new Date(datetime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
                                    const formattedDate = new Date(datetime).toLocaleDateString([], { weekday: 'long' });
                                    const eventCauseDisplayName = causes.find(c => c.id === cause)?.name || cause;
                                    const eventTelemetryString = `${eventCauseDisplayName} • ${corridor} • ${formattedDate}, ${formattedTime}`.toUpperCase();

                                    return (
                                        <div className="text-[10px] font-mono tracking-widest text-slate-400 uppercase font-bold border-b border-slate-800/80 pb-2 flex flex-wrap items-center justify-between gap-2">
                                            <span>🚨 OPERATIONS BRIEF: {eventTelemetryString}</span>
                                            <span className="text-rose-400 font-extrabold flex items-center space-x-1 animate-pulse">
                                                <span>Predicted Closure Risk:</span>
                                                <span className="text-[11px] font-black font-mono">{(result.closure_probability * 100).toFixed(1)}%</span>
                                            </span>
                                        </div>
                                    );
                                })()}

                                {/* Strategy Title, Description & Utility Score Row */}
                                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                                    <div className="flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h2 className="text-base font-black tracking-tight text-white uppercase flex items-center space-x-2">
                                                <span>{detailedStrategy.strategy_name}</span>
                                                {detailedStrategy.recommended && (
                                                    <span className="bg-emerald-950 text-emerald-400 border border-emerald-800 px-2 py-0.5 rounded text-[8px] font-black tracking-wider uppercase animate-pulse">
                                                        ★ RECOMMENDED
                                                    </span>
                                                )}
                                            </h2>
                                        </div>
                                        <p className="text-[11px] leading-snug mt-1 text-slate-400 max-w-3xl">
                                            {detailedStrategy.description}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-3 flex-shrink-0 self-start md:self-center">
                                        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950/40 border border-slate-850 rounded-lg min-w-[170px]">
                                            <div className="p-1.5 rounded bg-white-650/60 border border-slate-850 text-center">
                                                <span className="block text-[9px] text-white-500 uppercase tracking-wider font-mono">Readiness Index</span>
                                                <span className="block text-md font-black text-white mt-0.5">{detailedStrategy.operational_readiness.toFixed(0)}%</span>
                                                <span className="block text-[8px] text-yellow-400 font-mono mt-0.5 uppercase">{detailedStrategy.mitigation_confidence} Conf</span>
                                            </div>
                                            <div className="p-1.5 rounded bg-slate-650/60 border border-slate-850 text-center">
                                                <span className="block text-[9px] text-white-500 uppercase tracking-wider font-mono">Net Resilience</span>
                                                <span className="block text-md font-black text-white mt-0.5">{detailedStrategy.network_resilience.toFixed(0)}%</span>
                                                <span className="block text-[8px] text-emerald-400 font-mono mt-0.5 uppercase">{detailedStrategy.cost_score} Cost</span>
                                            </div>
                                        </div>
                                        <div className="bg-emerald-500/10 border border-emerald-500/20 px-4 py-2.5 rounded-lg text-center min-w-[90px]">
                                            <span className="block text-[8px] font-mono text-emerald-400 uppercase tracking-widest font-bold">Utility Score</span>
                                            <span className="text-2xl font-black text-emerald-400 font-mono tracking-tight animate-fade-in">
                                                {detailedStrategy.utility_score.toFixed(0)}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className="border-t border-slate-850/80"></div>

                                {/* Active Strategy Resources & Primary Deploy Button */}
                                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                                    {/* Prominent Resources Badge (No duplication) */}
                                    <div className="text-xs font-bold bg-slate-950/70 border border-slate-850 px-4 py-2.5 rounded-lg flex flex-wrap items-center gap-4 font-mono text-slate-200 max-w-xl">
                                        <span className="flex items-center space-x-1.5">
                                            <span className="text-slate-400">👥</span>
                                            <span>{detailedStrategy.officers_required} Officers</span>
                                        </span>
                                        <span className="text-slate-800 font-normal">|</span>
                                        <span className="flex items-center space-x-1.5">
                                            <span className="text-slate-400">🚧</span>
                                            <span>{detailedStrategy.barricades_required} Barriers</span>
                                        </span>
                                        <span className="text-slate-800 font-normal">|</span>
                                        <span className={`flex items-center space-x-1 ${detailedStrategy.diversion_required ? "text-emerald-400 font-extrabold" : "text-slate-400 font-medium"}`}>
                                            <span>🔄 Diversion:</span>
                                            <span className="uppercase">{detailedStrategy.diversion_required ? "ACTIVE" : "NONE"}</span>
                                        </span>
                                    </div>

                                    {/* Action button */}
                                    <button
                                        onClick={() => handleSelectPlan(selectedScenarioIdx)}
                                        className="w-full sm:w-auto py-2.5 px-6 bg-emerald-650 hover:bg-emerald-500 text-white rounded-lg text-xs font-black tracking-wider transition-all duration-200 transform active:scale-95 flex items-center justify-center space-x-2 shadow-lg shadow-emerald-950/30 cursor-pointer border border-emerald-500/50 flex-shrink-0"
                                    >
                                        <CheckCircle className="h-4.5 w-4.5 text-white" />
                                        <span>STAGE RESPONSE PROTOCOL</span>
                                    </button>
                                </div>
                            </div>

                            {/* ROW 2.5: STRATEGY SELECTOR HORIZONTAL TABS */}
                            <div className="space-y-2">
                                <h3 className="text-[9px] font-bold text-slate-400 font-mono uppercase tracking-wider pl-1">
                                    Select Strategy / Response Plan Configuration:
                                </h3>
                                <div className="flex flex-wrap gap-2.5">
                                    {/* Baseline Plan Selector Tab */}
                                    <button
                                        type="button"
                                        onClick={() => setSelectedScenarioIdx(null)}
                                        className={`flex-1 min-w-[140px] py-2 px-3 rounded-lg border text-center font-bold text-xs transition-all duration-200 transform active:scale-95 flex flex-col items-center justify-center gap-0.5 focus:outline-none ${selectedScenarioIdx === null
                                            ? "bg-emerald-950/30 border-emerald-500 text-white shadow-md shadow-emerald-950/40"
                                            : "bg-slate-950/40 border-slate-850 text-slate-400 hover:bg-slate-900/30 hover:text-slate-200"
                                            }`}
                                    >
                                        <div className="text-[7px] tracking-wider uppercase text-emerald-400 font-mono font-bold">★ ML Baseline</div>
                                        <div className="font-extrabold text-[10px] flex items-center gap-1.5">
                                            <span>Baseline Plan</span>
                                            <span className="px-1 py-0.2 bg-emerald-950 text-emerald-400 border border-emerald-800 rounded-sm text-[8px] font-black font-mono">75</span>
                                        </div>
                                    </button>

                                    {/* Strategy Scenario Options Tabs */}
                                    {result.scenarios && result.scenarios.map((sc, idx) => {
                                        const isActive = selectedScenarioIdx === idx;
                                        const name = sc.strategy_name || sc.scenario_name;
                                        const isRec = sc.recommended || name.toLowerCase().includes("smart") || name.toLowerCase().includes("optimal");
                                        return (
                                            <button
                                                key={idx}
                                                type="button"
                                                onClick={() => setSelectedScenarioIdx(idx)}
                                                className={`flex-1 min-w-[140px] py-2 px-3 rounded-lg border text-center font-bold text-xs transition-all duration-200 transform active:scale-95 flex flex-col items-center justify-center gap-0.5 focus:outline-none ${isActive
                                                    ? "bg-emerald-950/30 border-emerald-500 text-white shadow-md shadow-emerald-950/40"
                                                    : "bg-slate-950/40 border-slate-850 text-slate-400 hover:bg-slate-900/30 hover:text-slate-200"
                                                    }`}
                                            >
                                                <div className="text-[7px] tracking-wider uppercase text-slate-500 font-mono font-bold">
                                                    {isRec ? "★ Optimal Strategy" : "Alternative Strategy"}
                                                </div>
                                                <div className="font-extrabold text-[10px] flex items-center gap-1.5">
                                                    <span>{name}</span>
                                                    <span className={`px-1 py-0.2 border rounded-sm text-[8px] font-black font-mono ${isActive
                                                        ? "bg-emerald-950 text-emerald-400 border-emerald-800"
                                                        : "bg-slate-900 text-slate-400 border-slate-850"
                                                        }`}>
                                                        {sc.utility_score.toFixed(0)}
                                                    </span>
                                                </div>
                                            </button>
                                        );
                                    })}

                                    {/* Custom Sandbox Active Option Card */}
                                    {selectedScenarioIdx === "custom" && customReadiness !== null && customResilience !== null && (
                                        <button
                                            type="button"
                                            onClick={() => setSelectedScenarioIdx("custom")}
                                            className="flex-1 min-w-[140px] py-2 px-3 rounded-lg border border-yellow-500 bg-yellow-950/20 text-yellow-400 text-center font-bold text-xs transition-all duration-200 transform active:scale-95 flex flex-col items-center justify-center gap-0.5 focus:outline-none"
                                        >
                                            <div className="text-[7px] tracking-wider uppercase text-yellow-500 font-mono font-bold">Active Override</div>
                                            <div className="font-extrabold text-[10px] flex items-center gap-1.5">
                                                <span>Custom Sandbox</span>
                                                <span className="px-1 py-0.2 bg-yellow-950 text-yellow-400 border border-yellow-800 rounded-sm text-[8px] font-black font-mono">
                                                    {Math.round((customReadiness * 0.45) + (customResilience * 0.35) + ((customCost === "High" ? 0.4 : customCost === "Medium" ? 0.7 : 1.0) * 20.0))}
                                                </span>
                                            </div>
                                        </button>
                                    )}

                                </div>
                            </div>

                            {/* ROW 3: LIVE COMMAND MAP (Now takes full width and height) */}
                            <div className="rounded-xl border border-slate-800 bg-slate-900/20 p-5 shadow-lg h-[365px] flex flex-col justify-between transition-all duration-300 ease-out transform animate-fade-in">
                                <h3 className="text-xs font-bold text-slate-200 font-mono tracking-wider uppercase border-b border-slate-800 pb-2 flex items-center space-x-2">
                                    <Navigation className="h-4 w-4 text-emerald-500" />
                                    <span>LIVE COMMAND MAP</span>
                                </h3>
                                {result.diversion_routes ? (
                                    <div className="overflow-hidden rounded-xl border border-slate-800/85 bg-slate-950 flex-grow">
                                        <MapComponent
                                            showHotspots={false}
                                            eventLocation={{ lat: result.latitude, lng: result.longitude }}
                                            routeCoordinates={result.diversion_routes.primary.coordinates}
                                            alternativeRouteA={result.diversion_routes.secondary.coordinates}
                                            alternativeRouteB={result.diversion_routes.tertiary.coordinates}
                                            zoom={14}
                                            height="275px"
                                        />
                                    </div>
                                ) : (
                                    <div className="h-[275px] w-full bg-slate-950/40 rounded-xl border border-dashed border-slate-800 flex items-center justify-center text-slate-500 font-mono text-xs">
                                        Mapping coordinates unavailable
                                    </div>
                                )}
                            </div>

                            {/* ROW 4: Similar Historical Evidence Widget */}
                            {result.similar_historical_events && result.similar_historical_events.length > 0 && (
                                <div className="rounded-xl border border-slate-800 bg-slate-900/20 p-5 shadow-sm space-y-4 font-sans transition-all duration-300 ease-out transform animate-fade-in">
                                    <h3 className="text-xs font-bold text-slate-200 font-mono tracking-wider uppercase border-b border-slate-800 pb-2 flex items-center space-x-2">
                                        <FileText className="h-4 w-4 text-emerald-500" />
                                        <span>📋 Empirical Historical Evidence (Matching Past Events)</span>
                                    </h3>
                                    <p className="text-[10px] text-slate-500 leading-normal">
                                        Empirical deployment metrics and realized outcomes compiled from actual historical events matching current descriptors:
                                    </p>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                        {result.similar_historical_events.slice(0, 3).map((evt, idx) => (
                                            <div key={idx} className="p-3 rounded-lg bg-slate-950 border border-slate-850 text-[10px] flex flex-col justify-between space-y-2.5 shadow-sm">
                                                <div className="flex justify-between items-center border-b border-slate-850 pb-1.5">
                                                    <span className="font-mono text-slate-400 font-semibold">{evt.datetime}</span>
                                                    <span className="text-[7px] text-slate-500 font-mono uppercase font-semibold">Realized Case</span>
                                                </div>

                                                {/* Promoted Realized Outcome */}
                                                <div className="my-1.5 text-center py-2 px-3 rounded bg-slate-900 border border-slate-850">
                                                    <span className="block text-[7px] uppercase tracking-wider text-slate-500 font-mono font-bold mb-0.5">Outcome Status</span>
                                                    {evt.requires_road_closure ? (
                                                        <span className="text-[11px] font-black text-rose-400 flex items-center justify-center gap-1.5 animate-pulse font-mono uppercase">
                                                            ❌ Road Closure Occurred
                                                        </span>
                                                    ) : (
                                                        <span className="text-[11px] font-black text-emerald-400 flex items-center justify-center gap-1.5 font-mono uppercase">
                                                            ✅ Road Remained Open
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Resources Deployed */}
                                                <div className="grid grid-cols-3 gap-1 text-center text-[9px] font-mono text-slate-300 bg-slate-900/20 py-1.5 px-2 rounded border border-slate-850">
                                                    <div className="flex flex-col justify-center">
                                                        <span className="text-[6px] text-slate-500 font-mono uppercase">Officers</span>
                                                        <span className="font-bold text-white text-xs mt-0.5">👥 {evt.officers_used}</span>
                                                    </div>
                                                    <div className="flex flex-col justify-center">
                                                        <span className="text-[6px] text-slate-500 font-mono uppercase">Barriers</span>
                                                        <span className="font-bold text-white text-xs mt-0.5">🚧 {evt.barricades_used}</span>
                                                    </div>
                                                    <div className="flex flex-col justify-center">
                                                        <span className="text-[6px] text-slate-500 font-mono uppercase">Diversion</span>
                                                        <span className={`font-bold text-[8px] mt-0.5 ${evt.diversion_used ? "text-emerald-400 font-extrabold" : "text-slate-500"}`}>
                                                            {evt.diversion_used ? "ACTIVE" : "NONE"}
                                                        </span>
                                                    </div>
                                                </div>

                                                <div className="flex justify-between text-slate-500 font-mono text-[8px] pt-1 border-t border-slate-900/60">
                                                    <span className="truncate">Cause: {evt.event_cause}</span>
                                                    <span className="truncate">Corridor: {evt.corridor}</span>
                                                </div>

                                                {/* Stage Historical Strategy Button */}
                                                <button
                                                    type="button"
                                                    onClick={() => handleStageHistorical(evt)}
                                                    className="w-full py-1.5 bg-emerald-600/10 hover:bg-emerald-600 border border-emerald-500/20 text-emerald-400 hover:text-white rounded text-[9px] font-bold tracking-wide transition flex items-center justify-center space-x-1 cursor-pointer"
                                                >
                                                    <Check className="h-3.5 w-3.5" />
                                                    <span>APPLY & STAGE SETUP</span>
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* ROW 5: WHY THIS RESPONSE PLAN? (Collapsible Rationale details) */}
                            <div className="rounded-xl border border-slate-800 bg-slate-900/15 p-5 shadow-sm space-y-4 self-start h-fit">
                                <button
                                    type="button"
                                    onClick={() => setShowRationale(!showRationale)}
                                    className="flex items-center justify-between w-full text-left text-xs font-semibold text-slate-300 font-mono uppercase tracking-wider hover:text-slate-200 focus:outline-none"
                                >
                                    <span className="flex items-center space-x-1.5">
                                        <Brain className="h-4 w-4 text-emerald-500" />
                                        <span>EXPLANATORY RATIO & PLAN RATIONALE DETAILS</span>
                                    </span>
                                    {showRationale ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                                </button>

                                {showRationale && (
                                    <div className="space-y-4 text-xs animate-slide-down border-t border-slate-800 pt-4">
                                        {/* Brief summary explanation */}
                                        {result.comparison_summary && (
                                            <p className="text-xs text-slate-400 leading-relaxed italic">
                                                &ldquo;{result.comparison_summary}&rdquo;
                                            </p>
                                        )}

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div className="bg-slate-950/40 border border-slate-850 p-4 rounded-lg">
                                                <span className="font-mono text-[9px] uppercase tracking-wider text-emerald-400 font-black block mb-1">
                                                    ✓ Operational Strengths & Benefits
                                                </span>
                                                <p className="leading-relaxed text-slate-300">{detailedStrategy.benefits}</p>
                                            </div>
                                            <div className="bg-slate-950/40 border border-slate-850 p-4 rounded-lg">
                                                <span className="font-mono text-[9px] uppercase tracking-wider text-rose-400 font-black block mb-1">
                                                    ⚠ Risks, Liabilities & Tradeoffs
                                                </span>
                                                <p className="leading-relaxed text-slate-300">{detailedStrategy.tradeoffs}</p>
                                            </div>
                                        </div>

                                        {detailedStrategy.why_this_strategy && detailedStrategy.why_this_strategy.length > 0 && (
                                            <div className="bg-slate-950/50 rounded border border-slate-850 p-3 text-slate-400">
                                                <span className="font-mono text-[9px] uppercase tracking-wider text-slate-500 font-bold block mb-1.5">
                                                    Heuristic Rationale Drivers
                                                </span>
                                                <ul className="list-disc pl-4 space-y-1 text-[10px] leading-relaxed">
                                                    {detailedStrategy.why_this_strategy.map((item, idx) => (
                                                        <li key={idx}>{item}</li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
