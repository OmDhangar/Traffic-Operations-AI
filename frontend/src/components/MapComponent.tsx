"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { API_BASE_URL } from "@/utils/config";

// Leaflet CSS needs to be loaded. We can import it or rely on global layout.
// Since leaflet is installed, we can construct standard markers.
import "leaflet/dist/leaflet.css";

interface Hotspot {
    cluster_id: number;
    center_latitude: number;
    center_longitude: number;
    cluster_size: number;
    avg_closure_probability: number;
    density_score: number;
    hotspot_risk_score: number;
    corridors: string[];
    police_stations: string[];
}

interface MapComponentProps {
    center?: [number, number];
    zoom?: number;
    showHotspots?: boolean;
    routeCoordinates?: { lat: number; lng: number }[];
    alternativeRouteA?: { lat: number; lng: number }[];
    alternativeRouteB?: { lat: number; lng: number }[];
    eventLocation?: { lat: number; lng: number } | null;
    height?: string;
}

export default function MapComponent({
    center = [12.9716, 77.5946],
    zoom = 12,
    showHotspots = true,
    routeCoordinates,
    alternativeRouteA,
    alternativeRouteB,
    eventLocation,
    height = "550px"
}: MapComponentProps) {
    const mapRef = useRef<HTMLDivElement>(null);
    const mapInstanceRef = useRef<L.Map | null>(null);
    const layersRef = useRef<L.Layer[]>([]);

    // States for Hotspots
    const [hotspots, setHotspots] = useState<Hotspot[]>([]);
    const [loading, setLoading] = useState(showHotspots);
    const [selectedHour, setSelectedHour] = useState<number | null>(null); // null means All Day

    // Fetch hotspots (for risk map view)
    useEffect(() => {
        if (!showHotspots) return;

        const timer = setTimeout(() => setLoading(true), 0);
        const url = selectedHour !== null
            ? `${API_BASE_URL}/api/hotspots?hour=${selectedHour}`
            : `${API_BASE_URL}/api/hotspots`;

        fetch(url)
            .then((res) => res.json())
            .then((data) => {
                setHotspots(data);
                setLoading(false);
            })
            .catch((err) => {
                console.error("Failed to load hotspots for map", err);
                setLoading(false);
            });

        return () => clearTimeout(timer);
    }, [selectedHour, showHotspots]);

    // 1. Initialize Map Instance (Once on mount)
    useEffect(() => {
        if (!mapRef.current || mapInstanceRef.current) return;

        // Initialize leaflet map
        const map = L.map(mapRef.current).setView(center, zoom);
        mapInstanceRef.current = map;

        // Premium CartoDB Dark Matter tile overlay
        L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
            subdomains: "abcd",
            maxZoom: 20,
        }).addTo(map);

        // Standard Leaflet Icon fix for bundlers
        // @ts-expect-error - delete prototype _getIconUrl is not in Leaflet types
        delete L.Icon.Default.prototype._getIconUrl;
        L.Icon.Default.mergeOptions({
            iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png",
            iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png",
            shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
        });

        return () => {
            if (mapInstanceRef.current) {
                mapInstanceRef.current.remove();
                mapInstanceRef.current = null;
            }
        };
    }, []);

    // 2. Redraw Dynamic Layers (When hotspots, routes, or eventLocation changes)
    useEffect(() => {
        const map = mapInstanceRef.current;
        if (!map) return;

        // Clear previous dynamic layers
        layersRef.current.forEach((layer) => layer.remove());
        layersRef.current = [];

        // CASE A: Render routing details (Simulator View)
        if (!showHotspots) {
            const polylineGroup: L.LatLng[] = [];

            // A. Draw Event Location Marker
            if (eventLocation) {
                const eventMarker = L.circleMarker([eventLocation.lat, eventLocation.lng], {
                    radius: 12,
                    color: "#f43f5e",
                    fillColor: "#f43f5e",
                    fillOpacity: 0.6,
                    weight: 3
                }).addTo(map);

                eventMarker.bindPopup(`
                    <div style="font-family: monospace; color: #f1f5f9; background-color: #0f172a; padding: 6px; border-radius: 4px; border: 1px solid #e2e8f0;">
                        <strong style="color: #f43f5e;">EVENT BLOCKAGE POINT</strong>
                    </div>
                `);

                layersRef.current.push(eventMarker);
                polylineGroup.push(L.latLng(eventLocation.lat, eventLocation.lng));
            }

            // B. Draw Primary Blocked Segment (Red line)
            if (routeCoordinates && routeCoordinates.length > 0) {
                const latlngs = routeCoordinates.map(c => L.latLng(c.lat, c.lng));
                const primaryLine = L.polyline(latlngs, {
                    color: "#ef4444",
                    weight: 5,
                    opacity: 0.8,
                    dashArray: "5, 10"
                }).addTo(map);

                primaryLine.bindPopup("<strong>Closed Corridor segment</strong>");
                layersRef.current.push(primaryLine);
                polylineGroup.push(...latlngs);
            }

            // C. Draw Secondary Route (Green line)
            if (alternativeRouteA && alternativeRouteA.length > 0) {
                const latlngs = alternativeRouteA.map(c => L.latLng(c.lat, c.lng));
                const secondaryLine = L.polyline(latlngs, {
                    color: "#10b981",
                    weight: 5,
                    opacity: 0.9
                }).addTo(map);

                secondaryLine.bindPopup("<strong style='color:#10b981;'>Primary Diversion (Route A)</strong>");
                layersRef.current.push(secondaryLine);
                polylineGroup.push(...latlngs);
            }

            // D. Draw Tertiary Route (Yellow line)
            if (alternativeRouteB && alternativeRouteB.length > 0) {
                const latlngs = alternativeRouteB.map(c => L.latLng(c.lat, c.lng));
                const tertiaryLine = L.polyline(latlngs, {
                    color: "#f59e0b",
                    weight: 4,
                    opacity: 0.7,
                    dashArray: "2, 5"
                }).addTo(map);

                tertiaryLine.bindPopup("<strong style='color:#f59e0b;'>Secondary Diversion (Route B)</strong>");
                layersRef.current.push(tertiaryLine);
                polylineGroup.push(...latlngs);
            }

            // E. Auto-fit bounds to display all lines
            if (polylineGroup.length > 0) {
                const bounds = L.latLngBounds(polylineGroup);
                map.fitBounds(bounds, { padding: [50, 50] });
            }
        }
        // CASE B: Render Hotspots (Risk Map View)
        else {
            hotspots.forEach((hs) => {
                let color = "#10b981"; // Low (Green)
                let fillColor = "#10b981";
                let riskLabel = "Low";

                if (hs.hotspot_risk_score >= 75.0) {
                    color = "#f43f5e"; // Critical (Red)
                    fillColor = "#f43f5e";
                    riskLabel = "Critical";
                } else if (hs.hotspot_risk_score >= 50.0) {
                    color = "#f59e0b"; // High (Orange)
                    fillColor = "#f59e0b";
                    riskLabel = "High";
                } else if (hs.hotspot_risk_score >= 25.0) {
                    color = "#eab308"; // Medium (Yellow)
                    fillColor = "#eab308";
                    riskLabel = "Medium";
                }

                const radius = Math.max(250, Math.min(1000, hs.cluster_size * 5));

                const circle = L.circle([hs.center_latitude, hs.center_longitude], {
                    color: color,
                    fillColor: fillColor,
                    fillOpacity: 0.35,
                    weight: 2,
                    radius: radius,
                }).addTo(map);

                const popupContent = `
                    <div style="font-family: monospace; color: #f1f5f9; background-color: #0f172a; padding: 10px; border-radius: 8px; border: 1px solid #334155; min-width: 220px;">
                        <div style="font-size: 11px; font-weight: bold; text-transform: uppercase; color: #34d399; margin-bottom: 6px;">
                            Hotspot Zone ID: ${hs.cluster_id}
                        </div>
                        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                            <span>Risk Rating:</span>
                            <span style="font-weight: bold; color: ${color};">${riskLabel} (${hs.hotspot_risk_score})</span>
                        </div>
                        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                            <span>Cluster Size:</span>
                            <span style="font-weight: bold; color: #ffffff;">${hs.cluster_size} events</span>
                        </div>
                        <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                            <span>Avg Closure P:</span>
                            <span style="font-weight: bold; color: #ffffff;">${(hs.avg_closure_probability * 100).toFixed(1)}%</span>
                        </div>
                        <div style="border-top: 1px solid #334155; padding-top: 6px; font-size: 10px; color: #94a3b8;">
                            <strong>Stations:</strong> ${hs.police_stations.join(", ")}<br/>
                            <strong>Corridors:</strong> ${hs.corridors.join(", ")}
                        </div>
                    </div>
                `;

                circle.bindPopup(popupContent);
                layersRef.current.push(circle);
            });
        }
    }, [hotspots, showHotspots, routeCoordinates, alternativeRouteA, alternativeRouteB, eventLocation, loading]);

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                {/* Info panel */}
                {showHotspots && (
                    <div className="lg:col-span-1 p-5 rounded-xl border border-slate-800 bg-slate-900/30 space-y-5 h-fit">
                        <div>
                            <h3 className="text-sm font-bold text-slate-200 font-mono tracking-wider uppercase border-b border-slate-800 pb-2">
                                Map Legend
                            </h3>
                            <div className="space-y-3 mt-3">
                                <div className="flex items-center space-x-2.5">
                                    <div className="h-3 w-3 rounded-full bg-rose-500"></div>
                                    <span className="text-xs text-slate-400">Critical Risk (&ge;75)</span>
                                </div>
                                <div className="flex items-center space-x-2.5">
                                    <div className="h-3 w-3 rounded-full bg-amber-500"></div>
                                    <span className="text-xs text-slate-400">High Risk (50 - 75)</span>
                                </div>
                                <div className="flex items-center space-x-2.5">
                                    <div className="h-3 w-3 rounded-full bg-yellow-500"></div>
                                    <span className="text-xs text-slate-400">Medium Risk (25 - 50)</span>
                                </div>
                                <div className="flex items-center space-x-2.5">
                                    <div className="h-3 w-3 rounded-full bg-emerald-500"></div>
                                    <span className="text-xs text-slate-400">Low Risk (&lt;25)</span>
                                </div>
                            </div>
                        </div>

                        {/* Temporal Hour Slider */}
                        <div className="border-t border-slate-800 pt-4 space-y-3">
                            <h3 className="text-sm font-bold text-slate-200 font-mono tracking-wider uppercase border-b border-slate-800 pb-2 flex items-center justify-between">
                                <span>Time Timeline</span>
                                <span className="text-[10px] text-emerald-400 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-900">
                                    {selectedHour === null ? "All Day" : `${selectedHour.toString().padStart(2, "0")}:00`}
                                </span>
                            </h3>
                            <div className="space-y-2 mt-2">
                                <input
                                    type="range"
                                    min="-1"
                                    max="23"
                                    value={selectedHour === null ? -1 : selectedHour}
                                    onChange={(e) => {
                                        const val = Number(e.target.value);
                                        setSelectedHour(val === -1 ? null : val);
                                    }}
                                    className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                                />
                                <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                                    <span>All Day</span>
                                    <span>08:00</span>
                                    <span>12:00</span>
                                    <span>18:00</span>
                                    <span>23:00</span>
                                </div>
                            </div>
                            <p className="text-[10px] text-slate-500 leading-normal italic mt-2">
                                * Slide the timeline to animate and observe how risk clusters expand or contract hourly.
                            </p>
                        </div>
                    </div>
                )}

                <div className={showHotspots ? "lg:col-span-3" : "w-full col-span-4"}>
                    <div
                        ref={mapRef}
                        style={{ height }}
                        className="w-full rounded-xl border border-slate-800 shadow-lg relative z-0"
                    ></div>
                </div>
            </div>
        </div>
    );
}
