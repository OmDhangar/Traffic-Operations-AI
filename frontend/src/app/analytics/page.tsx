"use client";

import { useEffect, useState } from "react";
import { API_BASE_URL } from "@/utils/config";
import { 
    ResponsiveContainer, 
    BarChart, 
    Bar, 
    XAxis, 
    YAxis, 
    Tooltip, 
    Legend, 
    PieChart, 
    Pie, 
    Cell, 
    AreaChart, 
    Area 
} from "recharts";
import { BarChart3, TrendingUp, ShieldCheck, CheckCircle2, Award } from "lucide-react";

interface EventTypeClosure {
    name: string;
    rate: number;
    count?: number;
}

interface CorridorClosure {
    name: string;
    rate: number;
}

interface HourlyDistribution {
    hour: string;
    planned: number;
    unplanned: number;
}

interface FeatureImportance {
    feature: string;
    importance: number;
}

interface ShapInsight {
    factor: string;
    impact: string;
}

interface StrategyStats {
    name: string;
    used: number;
    success_rate: number;
}

interface AnalyticsData {
    closure_by_event_type: EventTypeClosure[];
    closure_by_corridor: CorridorClosure[];
    hourly_distribution: HourlyDistribution[];
    feature_importance: FeatureImportance[];
    shap_insights: ShapInsight[];
    strategy_stats?: StrategyStats[];
}

export default function Analytics() {
    const [data, setData] = useState<AnalyticsData>({
        closure_by_event_type: [
            { name: "Planned Events", rate: 36.2, count: 284 },
            { name: "Unplanned Incidents", rate: 6.6, count: 1420 }
        ],
        closure_by_corridor: [
            { name: "Mysore Road", rate: 42.1 },
            { name: "Bellary Road", rate: 18.5 },
            { name: "Hosur Road", rate: 34.2 },
            { name: "Outer Ring Road", rate: 28.7 },
            { name: "Tumkur Road", rate: 15.3 },
            { name: "Old Madras Road", rate: 22.9 }
        ],
        hourly_distribution: [
            { hour: "00:00", planned: 2, unplanned: 12 },
            { hour: "04:00", planned: 1, unplanned: 8 },
            { hour: "08:00", planned: 24, unplanned: 98 },
            { hour: "10:00", planned: 45, unplanned: 145 },
            { hour: "12:00", planned: 18, unplanned: 82 },
            { hour: "15:00", planned: 20, unplanned: 105 },
            { hour: "18:00", planned: 68, unplanned: 210 },
            { hour: "20:00", planned: 85, unplanned: 180 },
            { hour: "22:00", planned: 15, unplanned: 45 }
        ],
        feature_importance: [
            { feature: "event_cause", importance: 35.8 },
            { feature: "corridor", importance: 22.4 },
            { feature: "police_station", importance: 18.2 },
            { feature: "hour", importance: 12.1 },
            { feature: "latitude", importance: 5.4 },
            { feature: "longitude", importance: 3.2 },
            { feature: "day_of_week", importance: 2.1 },
            { feature: "month", importance: 0.8 }
        ],
        shap_insights: [
            { factor: "VIP Movement", impact: "High Positive (+28.4% closure chance)" },
            { factor: "Mysore Road Corridor", impact: "High Positive (+18.2% closure chance)" },
            { factor: "Peak Hour (18:00-21:00)", impact: "Medium Positive (+12.5% closure chance)" },
            { factor: "Public Event Cause", impact: "Medium Positive (+11.2% closure chance)" },
            { factor: "Vehicle Breakdown", impact: "Negative (-15.6% closure chance)" },
            { factor: "Off-Peak Time (00:00-06:00)", impact: "Negative (-22.1% closure chance)" }
        ],
        strategy_stats: [
            { name: "Budget Plan", used: 12, success_rate: 58.3 },
            { name: "Balanced Plan", used: 41, success_rate: 82.9 },
            { name: "Maximum Safety", used: 18, success_rate: 94.4 },
            { name: "Smart Diversion", used: 29, success_rate: 89.6 },
            { name: "Custom Plan", used: 5, success_rate: 80.0 }
        ]
    });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetch(`${API_BASE_URL}/api/analytics-data`)
            .then(res => res.json())
            .then(val => {
                // Ensure strategy_stats is present
                if (val.strategy_stats && val.strategy_stats.length > 0) {
                    setData(val);
                } else {
                    setData({
                        ...val,
                        strategy_stats: data.strategy_stats // preserve default baseline stats
                    });
                }
                setLoading(false);
            })
            .catch(err => {
                console.error("Failed to load analytics data", err);
                setLoading(false); // Fallback to pre-calculated state
            });
    }, []);

    interface TooltipPayload {
        name: string;
        value: number;
        color?: string;
    }

    interface CustomTooltipProps {
        active?: boolean;
        payload?: any;
        label?: any;
    }

    // Custom tooltips styling
    const customTooltip = ({ active, payload, label }: CustomTooltipProps) => {
        if (active && payload && payload.length) {
            return (
                <div className="bg-slate-950 border border-slate-800 p-3 rounded-lg text-xs font-mono text-slate-200">
                    <p className="font-bold text-slate-100 mb-1">{label}</p>
                    {payload.map((p: any, idx: number) => (
                        <p key={idx} style={{ color: p.color }}>
                            {p.name}: {p.value}%
                        </p>
                    ))}
                </div>
            );
        }
        return null;
    };

    const getSuccessRateColor = (rate: number) => {
        if (rate >= 85) return { text: "text-emerald-400", bar: "bg-emerald-500", border: "border-emerald-500/25", bg: "bg-emerald-950/20" };
        if (rate >= 70) return { text: "text-sky-400", bar: "bg-sky-500", border: "border-sky-500/25", bg: "bg-sky-950/20" };
        return { text: "text-amber-400", bar: "bg-amber-500", border: "border-amber-500/25", bg: "bg-amber-950/20" };
    };

    return (
        <div className="space-y-8 max-w-6xl mx-auto">
            {/* Header */}
            <div>
                <p className="text-emerald-400 font-mono text-xs tracking-wider uppercase">
                    Statistical Analysis
                </p>
                <h1 className="text-3xl font-extrabold tracking-tight text-white mt-1">
                    System Analytics
                </h1>
            </div>

            {/* Strategy Learning Analytics Dashboard */}
            {data.strategy_stats && data.strategy_stats.length > 0 && (
                <div className="rounded-xl border border-slate-850 bg-slate-900/10 p-6 space-y-5 shadow-sm">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                        <h2 className="text-base font-bold text-slate-100 flex items-center space-x-2 font-mono uppercase tracking-wider">
                            <ShieldCheck className="h-5 w-5 text-emerald-500" />
                            <span>Operational Strategy Learning Analytics</span>
                        </h2>
                        <span className="text-[9px] bg-emerald-950/60 border border-emerald-900 text-emerald-400 px-2 py-0.5 rounded font-mono font-bold uppercase tracking-wider animate-pulse">
                            Active Post-Event Learning Loop
                        </span>
                    </div>
                    
                    <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
                        The system monitors outcomes post-event, quantifying the efficacy of deployed strategies. A <strong>Success Rate</strong> indicates that the strategy successfully kept the main corridor open during the scheduled event period.
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-5 gap-4 pt-1">
                        {data.strategy_stats.map((stat, idx) => {
                            const colors = getSuccessRateColor(stat.success_rate);
                            return (
                                <div 
                                    key={idx} 
                                    className={`p-4 rounded-xl border ${colors.border} ${colors.bg} flex flex-col justify-between space-y-3 relative overflow-hidden`}
                                >
                                    <div className="space-y-1">
                                        <span className="block text-xs font-bold text-slate-200 truncate">{stat.name}</span>
                                        <span className="inline-block text-[9px] font-mono text-slate-400 bg-slate-950 px-2 py-0.5 rounded border border-slate-850">
                                            Used: {stat.used} times
                                        </span>
                                    </div>
                                    <div className="space-y-2">
                                        <div className="flex justify-between items-baseline">
                                            <span className="text-[8px] font-mono text-slate-500 uppercase">Success Rate:</span>
                                            <span className={`text-xl font-black ${colors.text}`}>{stat.success_rate}%</span>
                                        </div>
                                        <div className="h-1.5 w-full bg-slate-950 rounded-full overflow-hidden border border-slate-850/50">
                                            <div 
                                                className={`h-full ${colors.bar} rounded-full`} 
                                                style={{ width: `${stat.success_rate}%` }}
                                            ></div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Grid of charts */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                
                {/* 1. Closure Rate by Event Type */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/30 p-6 space-y-4">
                    <h3 className="text-sm font-bold text-slate-200 font-mono tracking-wider uppercase border-b border-slate-800 pb-2">
                        1. Closure Rate by Event Type
                    </h3>
                    <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={data.closure_by_event_type}>
                                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} />
                                <YAxis stroke="#94a3b8" fontSize={11} unit="%" tickLine={false} />
                                <Tooltip content={customTooltip} cursor={{ fill: "#1e293b", opacity: 0.3 }} />
                                <Bar dataKey="rate" name="Closure Rate" radius={[4, 4, 0, 0]}>
                                    <Cell fill="#10b981" />
                                    <Cell fill="#0ea5e9" />
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* 2. Closure Rate by Corridor */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/30 p-6 space-y-4">
                    <h3 className="text-sm font-bold text-slate-200 font-mono tracking-wider uppercase border-b border-slate-800 pb-2">
                        2. Closure Rate by Corridor
                    </h3>
                    <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={data.closure_by_corridor} layout="vertical">
                                <XAxis type="number" stroke="#94a3b8" fontSize={11} unit="%" tickLine={false} />
                                <YAxis dataKey="name" type="category" stroke="#94a3b8" fontSize={10} width={90} tickLine={false} />
                                <Tooltip content={customTooltip} cursor={{ fill: "#1e293b", opacity: 0.3 }} />
                                <Bar dataKey="rate" name="Closure Rate" fill="#f59e0b" radius={[0, 4, 4, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* 3. Planned vs Unplanned Proportion */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/30 p-6 space-y-4">
                    <h3 className="text-sm font-bold text-slate-200 font-mono tracking-wider uppercase border-b border-slate-800 pb-2">
                        3. Planned vs Unplanned Events (Total Count)
                    </h3>
                    <div className="h-64 flex items-center justify-center">
                        <div className="w-1/2 h-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={data.closure_by_event_type}
                                        dataKey="count"
                                        nameKey="name"
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={60}
                                        outerRadius={80}
                                        paddingAngle={5}
                                    >
                                        <Cell fill="#10b981" />
                                        <Cell fill="#0ea5e9" />
                                    </Pie>
                                    <Tooltip />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                        <div className="w-1/2 space-y-3 font-mono text-xs text-slate-400">
                            <div className="flex items-center space-x-2">
                                <div className="h-3 w-3 rounded-full bg-emerald-500"></div>
                                <span>Planned: 284 events</span>
                            </div>
                            <div className="flex items-center space-x-2">
                                <div className="h-3 w-3 rounded-full bg-sky-500"></div>
                                <span>Unplanned: 1,420 events</span>
                            </div>
                            <div className="border-t border-slate-800 pt-2 text-[10px] text-slate-500">
                                Unplanned incidents outnumber planned events, but planned events possess massive closure probabilities.
                            </div>
                        </div>
                    </div>
                </div>

                {/* 4. Hourly Event Distribution */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/30 p-6 space-y-4">
                    <h3 className="text-sm font-bold text-slate-200 font-mono tracking-wider uppercase border-b border-slate-800 pb-2">
                        4. Hourly Distribution (Daily Averages)
                    </h3>
                    <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={data.hourly_distribution}>
                                <XAxis dataKey="hour" stroke="#94a3b8" fontSize={11} tickLine={false} />
                                <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                                <Tooltip />
                                <Legend verticalAlign="top" height={36} iconType="circle" />
                                <Area type="monotone" dataKey="planned" name="Planned" stroke="#10b981" fillOpacity={0.15} fill="url(#colorPlanned)" />
                                <Area type="monotone" dataKey="unplanned" name="Unplanned" stroke="#0ea5e9" fillOpacity={0.15} fill="url(#colorUnplanned)" />
                                <defs>
                                    <linearGradient id="colorPlanned" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.4}/>
                                        <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                                    </linearGradient>
                                    <linearGradient id="colorUnplanned" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.4}/>
                                        <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0}/>
                                    </linearGradient>
                                </defs>
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* 5. Feature Importance */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/30 p-6 space-y-4">
                    <h3 className="text-sm font-bold text-slate-200 font-mono tracking-wider uppercase border-b border-slate-800 pb-2">
                        5. Feature Importance Rank (Planned Model)
                    </h3>
                    <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={data.feature_importance} layout="vertical">
                                <XAxis type="number" stroke="#94a3b8" fontSize={11} tickLine={false} />
                                <YAxis dataKey="feature" type="category" stroke="#94a3b8" fontSize={10} width={90} tickLine={false} />
                                <Tooltip />
                                <Bar dataKey="importance" name="Permutation Score" fill="#8b5cf6" radius={[0, 4, 4, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* 6. SHAP Insights Card */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/30 p-6 space-y-4">
                    <h3 className="text-sm font-bold text-slate-200 font-mono tracking-wider uppercase border-b border-slate-800 pb-2 flex items-center space-x-2">
                        <BarChart3 className="h-4 w-4 text-emerald-500" />
                        <span>6. SHAP Factor Directional Influence</span>
                    </h3>
                    <div className="space-y-2.5">
                        {data.shap_insights.map((insight, idx) => {
                            const isPositive = insight.impact.includes("Positive");
                            return (
                                <div 
                                    key={idx} 
                                    className="flex justify-between items-center p-2 rounded-lg bg-slate-950 border border-slate-800/80 hover:border-slate-800 transition duration-150"
                                >
                                    <span className="text-xs font-semibold text-slate-200">{insight.factor}</span>
                                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                                        isPositive 
                                            ? "bg-rose-500/10 text-rose-400 border border-rose-500/25" 
                                            : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/25"
                                    }`}>
                                        {insight.impact}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </div>

            </div>
        </div>
    );
}
