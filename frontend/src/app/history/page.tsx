"use client";

import { useEffect, useState } from "react";
import { API_BASE_URL } from "@/utils/config";
import { 
    Database, 
    Save, 
    RefreshCw, 
    CheckCircle, 
    AlertCircle, 
    History, 
    ListFilter, 
    TrendingUp, 
    FileSpreadsheet, 
    UserCheck,
    Clock
} from "lucide-react";

interface FeedbackLog {
    id: number;
    event_type: string;
    event_cause: string;
    corridor: string;
    police_station: string;
    datetime: string;
    latitude: number;
    longitude: number;
    predicted_closure_prob: number;
    actual_closure: number;
    actual_impact: string;
    actual_diversion_used: string;
    actual_officers_used: number;
    actual_barricades_used: number;
    prediction_error: number;
    recommendation_accuracy: number;
    created_at: string;
    recommended_officers?: number;
    recommended_barricades?: number;
}

export default function HistoryPage() {
    const [logs, setLogs] = useState<FeedbackLog[]>([]);
    const [stagedLogs, setStagedLogs] = useState<FeedbackLog[]>([]);
    const [selectedStagedId, setSelectedStagedId] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Form inputs state
    const [cause, setCause] = useState("public_event");
    const [corridor, setCorridor] = useState("Mysore Road");
    const [policeStation, setPoliceStation] = useState("Kengeri");
    const [datetime, setDatetime] = useState("2026-06-20T20:00:00");
    const [predictedProb, setPredictedProb] = useState(0.5);
    const [recOfficers, setRecOfficers] = useState(5);
    const [recBarricades, setRecBarricades] = useState(4);
    
    // Reality logging state
    const [actualClosure, setActualClosure] = useState(0); // 0 or 1
    const [actualImpact, setActualImpact] = useState("Medium Congestion");
    const [actualDiversionUsed, setActualDiversionUsed] = useState("Alternate Route A");
    const [actualOfficers, setActualOfficers] = useState(5);
    const [actualBarricades, setActualBarricades] = useState(4);
    
    // Form action status
    const [formLoading, setFormLoading] = useState(false);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);

    const fetchLogs = async () => {
        setTimeout(() => setLoading(true), 0);
        try {
            // Fetch completed logs
            const resComp = await fetch(`${API_BASE_URL}/api/feedback-logs?status=completed`);
            // Fetch staged logs
            const resStaged = await fetch(`${API_BASE_URL}/api/feedback-logs?status=staged`);
            
            if (resComp.ok && resStaged.ok) {
                const dataComp = await resComp.json();
                const dataStaged = await resStaged.json();
                setLogs(dataComp);
                setStagedLogs(dataStaged);
                setError(null);
            } else {
                throw new Error("Failed to load operations logs.");
            }
        } catch (err) {
            const errorMsg = err instanceof Error ? err.message : "Could not connect to operations database.";
            setError(errorMsg);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchLogs();
        }, 0);
        return () => clearTimeout(timer);
    }, []);

    const handleLoadStagedEvent = (log: FeedbackLog) => {
        setSelectedStagedId(log.id);
        setCause(log.event_cause);
        setCorridor(log.corridor);
        setPoliceStation(log.police_station);
        setDatetime(log.datetime);
        setPredictedProb(log.predicted_closure_prob);
        setRecOfficers(log.recommended_officers ?? 5);
        setRecBarricades(log.recommended_barricades ?? 4);
    };

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormLoading(true);
        setSuccessMessage(null);
        setError(null);

        // Approximate coordinates for SQLite entry
        let lat = 12.9716;
        let lon = 77.5946;
        if (corridor === "Mysore Road") { lat = 12.9123; lon = 77.4854; }
        else if (corridor === "Bellary Road") { lat = 13.0354; lon = 77.5978; }
        else if (corridor === "Hosur Road") { lat = 12.9226; lon = 77.6224; }

        try {
            const response = await fetch(`${API_BASE_URL}/api/feedback`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    id: selectedStagedId,
                    event_type: ["public_event", "vip_movement", "construction", "protest", "procession"].includes(cause) ? "planned" : "incident",
                    event_cause: cause,
                    corridor: corridor,
                    police_station: policeStation,
                    datetime: datetime,
                    latitude: lat,
                    longitude: lon,
                    predicted_closure_prob: predictedProb,
                    recommended_officers: recOfficers,
                    recommended_barricades: recBarricades,
                    actual_closure: actualClosure,
                    actual_impact: actualImpact,
                    actual_diversion_used: actualDiversionUsed,
                    actual_officers_used: actualOfficers,
                    actual_barricades_used: actualBarricades
                })
            });

            if (response.ok) {
                setSuccessMessage("Operational outcome logged successfully! Calibration updated.");
                fetchLogs(); // refresh tables
                
                // reset form fields
                setSelectedStagedId(null);
                setPredictedProb(0.5);
                setRecOfficers(5);
                setRecBarricades(4);
            } else {
                const errorData = await response.json();
                throw new Error(errorData.detail || "Failed to submit outcome.");
            }
        } catch (err) {
            const errorMsg = err instanceof Error ? err.message : "An error occurred.";
            setError(errorMsg);
        } finally {
            setFormLoading(false);
        }
    };

    // Preset dropdown configurations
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
        "Mysore Road", "Bellary Road", "Hosur Road", "Outer Ring Road", "Tumkur Road", "Old Madras Road"
    ];

    const stations = [
        "Kengeri", "Hebbal", "Chickpet", "Madivala", "Whitefield", "Yeshwanthpur", "Malleshwaram"
    ];

    return (
        <div className="space-y-8 max-w-7xl mx-auto px-4">
            {/* Header */}
            <div>
                <p className="text-emerald-400 font-mono text-xs tracking-wider uppercase">
                    Post-Event Intelligence Archive
                </p>
                <h1 className="text-3xl font-extrabold tracking-tight text-white mt-1">
                    Operation History & Logs
                </h1>
            </div>

            {/* Grid layout splitting Form and Table */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                
                {/* Left Column: Log outcome form (col-span-4) */}
                <div className="lg:col-span-4 rounded-xl border border-slate-800 bg-slate-900/30 p-6 shadow-md h-fit space-y-4">
                    <h2 className="text-sm font-bold text-slate-100 flex items-center space-x-2 border-b border-slate-800 pb-3 mb-2 font-mono uppercase tracking-wider">
                        <Save className="h-4.5 w-4.5 text-emerald-500" />
                        <span>Log Completed Event</span>
                    </h2>
                    
                    {successMessage && (
                        <div className="p-3 rounded border border-emerald-500/20 bg-emerald-500/5 text-xs text-emerald-400 flex items-start space-x-2">
                            <CheckCircle className="h-4 w-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                            <span>{successMessage}</span>
                        </div>
                    )}

                    <form onSubmit={handleFormSubmit} className="space-y-4 text-xs">
                        {/* Event details block */}
                        <div className="space-y-3.5 border-b border-slate-800/80 pb-3.5">
                            <span className="text-[10px] uppercase font-mono tracking-widest text-slate-500 block font-bold">1. Event Context</span>
                            <div>
                                <label className="block text-slate-400 mb-1">Event Cause</label>
                                <select
                                    value={cause}
                                    onChange={(e) => setCause(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-100"
                                >
                                    {causes.map((c) => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-slate-400 mb-1">Corridor</label>
                                    <select
                                        value={corridor}
                                        onChange={(e) => setCorridor(e.target.value)}
                                        className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-100"
                                    >
                                        {corridors.map((c) => (
                                            <option key={c} value={c}>{c}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-slate-400 mb-1">Police Station</label>
                                    <select
                                        value={policeStation}
                                        onChange={(e) => setPoliceStation(e.target.value)}
                                        className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-100"
                                    >
                                        {stations.map((s) => (
                                            <option key={s} value={s}>{s}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div>
                                <label className="block text-slate-400 mb-1">Date & Time</label>
                                <input
                                    type="datetime-local"
                                    value={datetime}
                                    onChange={(e) => setDatetime(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-100"
                                />
                            </div>
                        </div>

                        {/* Predicted details block */}
                        <div className="grid grid-cols-3 gap-2.5 border-b border-slate-800/80 pb-3.5 text-xs">
                            <div className="col-span-3">
                                <span className="text-[10px] uppercase font-mono tracking-widest text-slate-500 block font-bold">2. Simulated Values</span>
                            </div>
                            <div>
                                <label className="block text-slate-400 mb-1">Closure Prob</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max="1"
                                    value={predictedProb}
                                    onChange={(e) => setPredictedProb(Number(e.target.value))}
                                    className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-100"
                                />
                            </div>
                            <div>
                                <label className="block text-slate-400 mb-1">Rec Officers</label>
                                <input
                                    type="number"
                                    value={recOfficers}
                                    onChange={(e) => setRecOfficers(Number(e.target.value))}
                                    className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-100"
                                    min={0}
                                />
                            </div>
                            <div>
                                <label className="block text-slate-400 mb-1">Rec Barriers</label>
                                <input
                                    type="number"
                                    value={recBarricades}
                                    onChange={(e) => setRecBarricades(Number(e.target.value))}
                                    className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-100"
                                    min={0}
                                />
                            </div>
                        </div>

                        {/* Actual outcome block */}
                        <div className="space-y-3 pb-2">
                            <span className="text-[10px] uppercase font-mono tracking-widest text-slate-500 block font-bold">3. Actual Realized Outcomes</span>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-slate-400 mb-1">Actual Closure</label>
                                    <select 
                                        value={actualClosure}
                                        onChange={(e) => setActualClosure(Number(e.target.value))}
                                        className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-100"
                                    >
                                        <option value={0}>No Closure (Open)</option>
                                        <option value={1}>Closed Corridor</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-slate-400 mb-1">Traffic Impact</label>
                                    <select 
                                        value={actualImpact}
                                        onChange={(e) => setActualImpact(e.target.value)}
                                        className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-100"
                                    >
                                        <option value="Clean Flow">Clean Flow</option>
                                        <option value="Low Congestion">Low Congestion</option>
                                        <option value="Medium Congestion">Medium Congestion</option>
                                        <option value="Severe Gridlock">Severe Gridlock</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-slate-400 mb-1">Deployed Officers</label>
                                    <input 
                                        type="number"
                                        value={actualOfficers}
                                        onChange={(e) => setActualOfficers(Number(e.target.value))}
                                        className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-100"
                                        min={0}
                                    />
                                </div>
                                <div>
                                    <label className="block text-slate-400 mb-1">Deployed Barricades</label>
                                    <input 
                                        type="number"
                                        value={actualBarricades}
                                        onChange={(e) => setActualBarricades(Number(e.target.value))}
                                        className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-100"
                                        min={0}
                                    />
                                </div>
                                <div className="col-span-2">
                                    <label className="block text-slate-400 mb-1">Bypass Route Implemented</label>
                                    <select 
                                        value={actualDiversionUsed}
                                        onChange={(e) => setActualDiversionUsed(e.target.value)}
                                        className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-100"
                                    >
                                        <option value="None">None (Kept original routes)</option>
                                        <option value="Alternate Route A">Alternate Route A (Primary Bypass)</option>
                                        <option value="Alternate Route B">Alternate Route B (Secondary Bypass)</option>
                                        <option value="Custom Bypass">Custom Officer Bypass</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={formLoading}
                            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-semibold transition flex items-center justify-center space-x-2 cursor-pointer"
                        >
                            {formLoading ? (
                                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <>
                                    <Save className="h-3.5 w-3.5" />
                                    <span>Log Operations brief</span>
                                </>
                            )}
                        </button>
                    </form>
                </div>

                {/* Right Column: Historical logs table (col-span-8) */}
                <div className="lg:col-span-8 space-y-6">
                    {/* Staged / Pending Events Queue */}
                    <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/10 p-5 space-y-4">
                        <h3 className="text-xs font-bold text-slate-200 font-mono tracking-wider uppercase border-b border-slate-800 pb-2 flex items-center space-x-2">
                            <Clock className="h-4 w-4 text-amber-500 animate-pulse" />
                            <span>Staged Operations Queue (Pending Outcomes)</span>
                        </h3>
                        
                        {stagedLogs.length === 0 ? (
                            <p className="text-xs text-slate-500 italic">
                                No pending staged plans. Select and stage a plan in the Event Simulator to populate this queue.
                            </p>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {stagedLogs.map((log) => (
                                    <div key={log.id} className="p-4 rounded-lg bg-slate-950 border border-slate-800 flex flex-col justify-between space-y-3 shadow-sm">
                                        <div>
                                            <div className="flex justify-between items-start">
                                                <span className="text-[9px] uppercase font-mono tracking-widest text-amber-400 bg-amber-950/40 px-2 py-0.5 rounded border border-amber-900">
                                                    Staged Plan
                                                </span>
                                                <span className="text-[9px] text-slate-500 font-mono">
                                                    {new Date(log.created_at).toLocaleDateString()}
                                                </span>
                                            </div>
                                            <h4 className="text-xs font-bold text-slate-200 capitalize mt-2">
                                                {log.event_cause.replace("_", " ")}
                                            </h4>
                                            <p className="text-[10px] text-slate-400 mt-1">
                                                {log.corridor} / {log.police_station}
                                            </p>
                                            <p className="text-[10px] text-slate-500 font-mono mt-1">
                                                Pred Closure: {(log.predicted_closure_prob * 100).toFixed(0)}% | Rec: {log.recommended_officers} off
                                            </p>
                                        </div>
                                        <button
                                            onClick={() => handleLoadStagedEvent(log)}
                                            className="w-full py-1.5 bg-amber-600/10 hover:bg-amber-600/25 border border-amber-500/20 text-amber-400 rounded text-[10px] font-bold transition flex items-center justify-center space-x-1 cursor-pointer"
                                        >
                                            <UserCheck className="h-3.5 w-3.5" />
                                            <span>Load to Outcome Form</span>
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                            <h2 className="text-sm font-bold text-slate-100 flex items-center space-x-2 font-mono uppercase tracking-wider">
                                <History className="h-4.5 w-4.5 text-emerald-500" />
                                <span>Completed Events Archive</span>
                            </h2>
                        
                        <button
                            onClick={fetchLogs}
                            className="p-1 text-slate-400 hover:text-slate-200 transition"
                            title="Refresh database records"
                        >
                            <RefreshCw className="h-4 w-4" />
                        </button>
                    </div>

                    {error && (
                        <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-4 text-xs text-red-400 flex items-center space-x-3">
                            <AlertCircle className="h-5 w-5 flex-shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    {loading ? (
                        <div className="h-[400px] w-full bg-slate-900/10 border border-slate-800/80 rounded-xl flex flex-col items-center justify-center space-y-3">
                            <RefreshCw className="h-6 w-6 text-emerald-500 animate-spin" />
                            <span className="text-xs text-slate-500 font-mono">Loading Operations logs...</span>
                        </div>
                    ) : logs.length === 0 ? (
                        <div className="h-[400px] w-full bg-slate-900/10 border border-slate-800 rounded-xl flex flex-col items-center justify-center space-y-3 text-center p-6">
                            <FileSpreadsheet className="h-10 w-10 text-slate-700 animate-bounce" />
                            <h3 className="text-sm font-bold text-slate-400">Database Empty</h3>
                            <p className="text-xs text-slate-600 max-w-sm">
                                No completed outcomes logged in SQLite database yet. Fill out the form on the left sidebar to log your first event!
                            </p>
                        </div>
                    ) : (
                        <div className="border border-slate-800 bg-slate-900/10 rounded-xl overflow-hidden">
                            <div className="overflow-x-auto max-h-[500px]">
                                <table className="w-full text-left text-xs">
                                    <thead className="sticky top-0 bg-slate-950 border-b border-slate-800 text-slate-500 uppercase font-mono tracking-wider text-[10px] z-10">
                                        <tr>
                                            <th className="py-3 px-4">Event Details</th>
                                            <th className="py-3 px-2">Closure P vs Act</th>
                                            <th className="py-3 px-2">Resources (Rec/Act)</th>
                                            <th className="py-3 px-2">Deviation Index</th>
                                            <th className="py-3 px-2">Routing Used</th>
                                            <th className="py-3 px-4 text-right">Log Date</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-800/50">
                                        {logs.map((log) => {
                                            const closureDiff = Math.abs(log.actual_closure - log.predicted_closure_prob);
                                            return (
                                                <tr key={log.id} className="hover:bg-slate-950/20 transition">
                                                    {/* Event Details */}
                                                    <td className="py-3.5 px-4 pr-2">
                                                        <span className="block font-semibold text-slate-200 capitalize">
                                                            {log.event_cause.replace("_", " ")}
                                                        </span>
                                                        <span className="block text-[10px] text-slate-500 mt-0.5">
                                                            {log.corridor} / {log.police_station}
                                                        </span>
                                                    </td>
                                                    
                                                    {/* Closure P vs Act */}
                                                    <td className="py-3.5 px-2 font-mono">
                                                        <span className="block text-slate-300">
                                                            {(log.predicted_closure_prob * 100).toFixed(0)}% predicted
                                                        </span>
                                                        <span className={`block text-[10px] font-semibold mt-0.5 ${
                                                            log.actual_closure === 1 ? "text-rose-400" : "text-emerald-400"
                                                        }`}>
                                                            {log.actual_closure === 1 ? "Closed corridor" : "Open corridor"}
                                                        </span>
                                                    </td>

                                                    {/* Resources */}
                                                    <td className="py-3.5 px-2 text-slate-300 font-mono">
                                                        <span className="block">
                                                            Rec: {log.recommended_officers ?? 0} off {log.recommended_barricades !== undefined ? `/ ${log.recommended_barricades} bar` : ""}
                                                        </span>
                                                        <span className="block text-[10px] text-slate-500 mt-0.5">
                                                            Act: {log.actual_officers_used} off / {log.actual_barricades_used} bar
                                                        </span>
                                                    </td>

                                                    {/* Deviation Index */}
                                                    <td className="py-3.5 px-2">
                                                        <span className="block font-semibold text-slate-300">
                                                            MAE: {log.prediction_error.toFixed(2)}
                                                        </span>
                                                        <span className={`block text-[10px] mt-0.5 ${
                                                            log.recommendation_accuracy >= 0.8 ? "text-emerald-400" : "text-amber-500"
                                                        }`}>
                                                            Rec Match: {(log.recommendation_accuracy * 100).toFixed(0)}%
                                                        </span>
                                                    </td>

                                                    {/* Routing Used */}
                                                    <td className="py-3.5 px-2 pr-2">
                                                        <span className="block text-slate-200">{log.actual_diversion_used}</span>
                                                        <span className="block text-[10px] text-slate-500 mt-0.5 italic">{log.actual_impact}</span>
                                                    </td>

                                                    {/* Date */}
                                                    <td className="py-3.5 px-4 text-right text-slate-500 font-mono text-[10px]">
                                                        {new Date(log.created_at).toLocaleDateString()}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                    </div>
                </div>
            </div>
        </div>
    );
}
