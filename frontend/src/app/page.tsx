"use client";

import { useEffect, useState } from "react";
import { API_BASE_URL } from "@/utils/config";
import {
    TrendingUp,
    AlertTriangle,
    Layers,
    Award,
    Route,
    ShieldAlert,
    Database,
    RefreshCw,
    Activity,
    CheckCircle,
    ArrowUpRight
} from "lucide-react";

interface DashboardStats {
    planned_closure_rate: number;
    unplanned_closure_rate: number;
    top_risk_event_type: string;
    model_pr_auc: number;
    total_logged_events?: number;
    avg_prediction_error?: number;
    avg_recommendation_accuracy?: number;
    model_accuracy_index?: number;
}

export default function Dashboard() {
    const [stats, setStats] = useState<DashboardStats>({
        planned_closure_rate: 0.362,
        unplanned_closure_rate: 0.066,
        top_risk_event_type: "VIP Movement",
        model_pr_auc: 0.577,
        total_logged_events: 0,
        avg_prediction_error: 0.0,
        avg_recommendation_accuracy: 1.0,
        model_accuracy_index: 1.0
    });
    const [loading, setLoading] = useState(true);
    const [retraining, setRetraining] = useState(false);
    const [retrainResult, setRetrainResult] = useState<string | null>(null);

    const fetchStats = () => {
        setTimeout(() => setLoading(true), 0);
        fetch(`${API_BASE_URL}/api/dashboard-stats`)
            .then(res => res.json())
            .then(data => {
                setStats(data);
                setLoading(false);
            })
            .catch(err => {
                console.error("Failed to fetch dashboard stats", err);
                setLoading(false);
            });
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchStats();
        }, 0);
        return () => clearTimeout(timer);
    }, []);

    const handleRetrain = async () => {
        setRetraining(true);
        setRetrainResult(null);
        try {
            const res = await fetch(`${API_BASE_URL}/api/retrain`, {
                method: "POST"
            });
            if (res.ok) {
                const data = await res.json();
                setRetrainResult(`Models successfully retrained! Appended ${data.new_samples_added} new operator feedback logs to ${data.total_training_samples - data.new_samples_added} historical baseline samples.`);
                fetchStats(); // refresh database stats
            } else {
                setRetrainResult("Failed to retrain models. Check server logs.");
            }
        } catch (err) {
            const errorMsg = err instanceof Error ? err.message : "Could not connect to training service";
            setRetrainResult(`Error: ${errorMsg}`);
        } finally {
            setRetraining(false);
        }
    };

    const cards = [
        {
            title: "Planned Closure Rate",
            value: `${(stats.planned_closure_rate * 100).toFixed(1)}%`,
            icon: Route,
            color: "text-amber-500",
            borderColor: "border-amber-500/20",
            bgGlow: "bg-amber-500/5",
            desc: "5.5x higher closure likelihood than unplanned events."
        },
        {
            title: "Unplanned Closure Rate",
            value: `${(stats.unplanned_closure_rate * 100).toFixed(1)}%`,
            icon: AlertTriangle,
            color: "text-sky-500",
            borderColor: "border-sky-500/20",
            bgGlow: "bg-sky-500/5",
            desc: "Lower baseline closure likelihood, highly erratic."
        },
        {
            title: "Top Risk Event Type",
            value: stats.top_risk_event_type,
            icon: ShieldAlert,
            color: "text-rose-500",
            borderColor: "border-rose-500/20",
            bgGlow: "bg-rose-500/5",
            desc: "VIP Movements and protests present highest closure risk."
        },
        {
            title: "Planned Model PR-AUC",
            value: stats.model_pr_auc.toString(),
            icon: Award,
            color: "text-emerald-500",
            borderColor: "border-emerald-500/20",
            bgGlow: "bg-emerald-500/5",
            desc: "PR-AUC improvement from 0.290 to 0.577 (+99%)."
        }
    ];

    return (
        <div className="space-y-8 max-w-6xl mx-auto">
            {/* Header */}
            <div>
                <p className="text-emerald-400 font-mono text-xs tracking-wider uppercase">
                    Operations Command Dashboard
                </p>
                <h1 className="text-3xl font-extrabold tracking-tight text-white mt-1">
                    Event-Driven Traffic Operations Assistant
                </h1>
            </div>

            {/* Judging Narrative Panel */}
            <div className="relative overflow-hidden rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-950/40 to-slate-950 p-6 md:p-8 shadow-xl shadow-emerald-950/10">
                <div className="absolute top-0 right-0 h-48 w-48 rounded-full bg-emerald-500/5 blur-3xl"></div>
                <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-6">
                    <div className="space-y-3 max-w-3xl">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                            Key Discovery & Narrative
                        </span>
                        <h2 className="text-xl font-bold text-slate-100">
                            Hybrid Intelligence Model Architecture
                        </h2>
                        <p className="text-sm text-slate-300 leading-relaxed italic">
                            &ldquo;We discovered that planned events and unplanned incidents behave fundamentally differently.
                            Instead of forcing one model to learn both behaviors, we designed a hybrid AI architecture
                            that routes events to specialized intelligence models, dramatically improving predictive
                            performance and enabling proactive traffic operations planning.&rdquo;
                        </p>
                    </div>
                    <div className="flex-shrink-0">
                        <div className="bg-emerald-500/10 border border-emerald-500/20 p-4 rounded-xl text-center">
                            <span className="block text-[10px] uppercase font-mono tracking-widest text-slate-400">
                                Predictive Performance
                            </span>
                            <span className="block text-3xl font-bold text-emerald-400 mt-1">
                                +99%
                            </span>
                            <span className="block text-[10px] text-slate-500 font-mono mt-1">
                                PR-AUC Increase
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Grid Metrics Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {cards.map((card) => {
                    const Icon = card.icon;
                    return (
                        <div
                            key={card.title}
                            className={`rounded-xl border ${card.borderColor} bg-slate-900/40 p-6 shadow-sm hover:shadow-md transition-all duration-300 ${card.bgGlow}`}
                        >
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-slate-400 font-mono tracking-wider uppercase">
                                    {card.title}
                                </span>
                                <Icon className={`h-5 w-5 ${card.color}`} />
                            </div>
                            <div className="mt-4 flex items-baseline">
                                <span className="text-3xl font-bold text-white tracking-tight">
                                    {card.value}
                                </span>
                            </div>
                            <p className="mt-2 text-xs text-slate-400 leading-normal">
                                {card.desc}
                            </p>
                        </div>
                    );
                })}
            </div>

            {/* AI Calibration and Online Learning Console */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/10 p-6 shadow-sm space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                    <div className="flex items-center space-x-3">
                        <Activity className="h-6 w-6 text-emerald-500" />
                        <div>
                            <h2 className="text-lg font-bold text-slate-100">
                                Model Calibration & Feedback Loop Console
                            </h2>
                            <p className="text-xs text-slate-500">
                                Direct integration with SQLite database, tracking post-event accuracy and executing live CatBoost retraining.
                            </p>
                        </div>
                    </div>
                    <div>
                        <button
                            onClick={handleRetrain}
                            disabled={retraining || stats.total_logged_events === 0}
                            className={`px-4 py-2.5 rounded-lg text-xs font-semibold flex items-center space-x-2 border transition duration-200 cursor-pointer ${stats.total_logged_events === 0
                                    ? "bg-slate-950 text-slate-600 border-slate-800 cursor-not-allowed"
                                    : "bg-emerald-600 border-emerald-500 hover:bg-emerald-500 text-white"
                                }`}
                        >
                            {retraining ? (
                                <>
                                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                    <span>Syncing & Fitting Models...</span>
                                </>
                            ) : (
                                <>
                                    <Database className="h-3.5 w-3.5" />
                                    <span>Sync & Retrain Models</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Left: Gauge & Retrain Status */}
                    <div className="lg:col-span-4 p-5 rounded-lg bg-slate-950 border border-slate-800 flex flex-col justify-between space-y-4">
                        <div>
                            <span className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">Live Calibration Score</span>
                            <div className="mt-2 flex items-baseline justify-between">
                                <span className="text-4xl font-extrabold text-white">
                                    {((stats.model_accuracy_index ?? 1.0) * 100).toFixed(1)}%
                                </span>
                                <span className="text-xs text-emerald-400 font-mono">System Aligned</span>
                            </div>
                            <div className="mt-4 h-2.5 w-full bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                                <div
                                    className="h-full bg-emerald-500 transition-all duration-1000"
                                    style={{ width: `${((stats.model_accuracy_index ?? 1.0) * 100)}%` }}
                                ></div>
                            </div>
                        </div>

                        {retrainResult && (
                            <div className="p-3 rounded border border-emerald-500/20 bg-emerald-500/5 text-xs text-slate-300 flex items-start space-x-2 leading-relaxed">
                                <CheckCircle className="h-4 w-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                                <span>{retrainResult}</span>
                            </div>
                        )}
                        {!retrainResult && stats.total_logged_events === 0 && (
                            <p className="text-[11px] text-slate-500 italic">
                                * Awaiting operator post-event logging in the Event Simulator to enable online feedback training.
                            </p>
                        )}
                    </div>

                    {/* Right: Feedback Stats Cards */}
                    <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-3 gap-4">
                        {/* Card 1: Completed Events */}
                        <div className="p-5 rounded-lg bg-slate-950 border border-slate-800 flex flex-col justify-between">
                            <span className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">Feedback Sample Size</span>
                            <span className="text-3xl font-extrabold text-white mt-2">
                                {stats.total_logged_events}
                            </span>
                            <span className="text-[10px] text-slate-400 mt-2">Operator outcomes saved in SQLite</span>
                        </div>

                        {/* Card 2: Prediction Error */}
                        <div className="p-5 rounded-lg bg-slate-950 border border-slate-800 flex flex-col justify-between">
                            <span className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">Average MAE</span>
                            <span className="text-3xl font-extrabold text-white mt-2">
                                {stats.avg_prediction_error?.toFixed(3) ?? "0.000"}
                            </span>
                            <span className="text-[10px] text-slate-400 mt-2">Mean Absolute Prediction Error</span>
                        </div>

                        {/* Card 3: Recommendation Accuracy */}
                        <div className="p-5 rounded-lg bg-slate-950 border border-slate-800 flex flex-col justify-between">
                            <span className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">Resource Accuracy</span>
                            <span className="text-3xl font-extrabold text-white mt-2">
                                {((stats.avg_recommendation_accuracy ?? 1.0) * 100).toFixed(0)}%
                            </span>
                            <span className="text-[10px] text-slate-400 mt-2">Officer deployment alignment score</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Explanatory Sections */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Section 1: The Business Case */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/20 p-6 space-y-4">
                    <h3 className="text-lg font-bold text-slate-100 flex items-center space-x-2">
                        <TrendingUp className="h-5 w-5 text-emerald-500" />
                        <span>Why Planned Events Need Separate Intelligence</span>
                    </h3>
                    <p className="text-sm text-slate-400 leading-relaxed">
                        Historically, cities run a single general model for all congestion events. However, our validation shows
                        that planned events (like public events, constructions, and VIP movements) have a **5.5x higher road closure
                        likelihood** (36.2%) compared to unplanned incidents (6.6%).
                    </p>
                    <p className="text-sm text-slate-400 leading-relaxed">
                        By routing events to a specialized planned model, we eliminate noise and capture route-specific features.
                        This increases our **PR-AUC from 0.290 to 0.577**, allowing transit operators to predict closures with
                        perfect recall (1.00) on critical events.
                    </p>
                </div>

                {/* Section 2: Routing Logic */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/20 p-6 space-y-4">
                    <h3 className="text-lg font-bold text-slate-100 flex items-center space-x-2">
                        <Layers className="h-5 w-5 text-emerald-500" />
                        <span>Hybrid Routing Architecture</span>
                    </h3>
                    <div className="space-y-3 font-mono text-xs">
                        <div className="flex items-center justify-between p-2 rounded bg-slate-950 border border-slate-800">
                            <span className="text-slate-400">1. Incoming Event Intake</span>
                            <span className="text-slate-500">API Endpoint</span>
                        </div>
                        <div className="flex items-center justify-between p-2 rounded bg-slate-950 border border-slate-800">
                            <span className="text-emerald-400 font-semibold">2. Smart Classifier Router</span>
                            <span className="text-slate-500">Intelligent Routing</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div className="p-2 rounded bg-emerald-950/20 border border-emerald-500/30 text-center">
                                <span className="block text-[10px] text-emerald-400 uppercase font-semibold">Planned Events</span>
                                <span className="block text-[9px] text-slate-400 mt-1">Planned Model</span>
                            </div>
                            <div className="p-2 rounded bg-sky-950/20 border border-sky-500/30 text-center">
                                <span className="block text-[10px] text-sky-400 uppercase font-semibold">Unplanned Incidents</span>
                                <span className="block text-[9px] text-slate-400 mt-1">Incident Model</span>
                            </div>
                        </div>
                        <div className="flex items-center justify-between p-2 rounded bg-slate-950 border border-slate-800">
                            <span className="text-slate-400">3. Risk & Resource Recommendation Engine</span>
                            <span className="text-slate-500">Outputs generated</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
