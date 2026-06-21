"use client";

import dynamic from "next/dynamic";

const MapComponent = dynamic(() => import("@/components/MapComponent"), {
  ssr: false,
  loading: () => (
    <div className="h-[600px] w-full bg-slate-900/50 flex flex-col items-center justify-center space-y-4 rounded-xl border border-slate-800">
      <div className="h-10 w-10 rounded-full border-4 border-slate-800 border-t-emerald-500 animate-spin"></div>
      <p className="text-slate-400 font-mono text-xs">Loading Interactive Mapping Engine...</p>
    </div>
  ),
});

export default function MapPage() {
  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div>
        <p className="text-emerald-400 font-mono text-xs tracking-wider uppercase">
          Hotspot Analysis Map
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight text-white mt-1">
          Risk Map
        </h1>
      </div>
      <MapComponent />
    </div>
  );
}
