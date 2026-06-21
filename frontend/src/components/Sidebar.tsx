"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
    LayoutDashboard,
    Play,
    Map,
    BarChart3,
    Shield,
    Activity
} from "lucide-react";

export default function Sidebar() {
    const pathname = usePathname();

    const menuItems = [
        { name: "Dashboard", href: "/", icon: LayoutDashboard },
        { name: "Event Simulator", href: "/simulator", icon: Play },
        { name: "Risk Map", href: "/map", icon: Map },
        { name: "History Log", href: "/history", icon: Shield },
        { name: "Analytics", href: "/analytics", icon: BarChart3 }
    ];

    return (
        <aside className="w-50 bg-slate-950 text-slate-100 flex flex-col border-r border-slate-800 h-screen sticky top-0">
            {/* Header */}
            <div className="p-6 border-b border-slate-800 flex items-center space-x-3">
                <div className="relative">
                    <Activity className="h-6 w-6 text-emerald-500 animate-pulse" />
                    <div className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-400 animate-ping"></div>
                </div>
                <div>
                    <h1 className="font-bold text-lg leading-tight tracking-wider text-slate-100 uppercase">
                        Astram AI
                    </h1>
                    <p className="text-[10px] text-slate-400 font-mono tracking-widest uppercase">
                        Traffic Ops Assistant
                    </p>
                </div>
            </div>

            {/* Navigation Links */}
            <nav className="flex-1 px-4 py-6 space-y-1">
                {menuItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = pathname === item.href;
                    return (
                        <Link
                            key={item.name}
                            href={item.href}
                            className={`flex items-center space-x-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 ${isActive
                                ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/30 font-semibold translate-x-1"
                                : "text-slate-400 hover:bg-slate-900 hover:text-slate-100 hover:translate-x-1"
                                }`}
                        >
                            <Icon className={`h-5 w-5 ${isActive ? "text-white" : "text-slate-400 group-hover:text-slate-100"}`} />
                            <span>{item.name}</span>
                        </Link>
                    );
                })}
            </nav>

            {/* Footer / Status Indicator */}
            <div className="p-4 border-t border-slate-800 bg-slate-950/50">
                <div className="flex items-center space-x-3 bg-slate-900/60 p-3 rounded-lg border border-slate-800/80">
                    <div className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-slate-200 font-mono">
                            Hybrid Model Routing
                        </p>
                        <p className="text-[10px] text-emerald-400 font-mono">
                            Status: Active & Loaded
                        </p>
                    </div>
                    <Shield className="h-4 w-4 text-emerald-500 opacity-80" />
                </div>
                <div className="mt-2 text-center">
                    <p className="text-[9px] text-slate-500 font-mono">
                        System Version: v1.0.0
                    </p>
                </div>
            </div>
        </aside>
    );
}
