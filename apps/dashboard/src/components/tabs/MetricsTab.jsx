import React from 'react';
import { Activity, Cpu, HardDrive, Shield, Server, CheckCircle2, Clock } from 'lucide-react';

export default function MetricsTab({ app, slug }) {
  return (
    <div className="space-y-6">
      {/* Cluster Allocation Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span className="font-semibold uppercase tracking-wider">Memory Limit</span>
            <HardDrive className="w-4 h-4 text-brand-400" />
          </div>
          <div className="text-2xl font-bold text-white font-mono">512 MiB</div>
          <p className="text-[11px] text-slate-400 mt-1">Request: 128 MiB (LimitRange)</p>
          <div className="w-full bg-slate-950 h-1.5 rounded-full mt-3 overflow-hidden">
            <div className="bg-brand-500 h-full rounded-full w-1/4"></div>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span className="font-semibold uppercase tracking-wider">CPU Limit</span>
            <Cpu className="w-4 h-4 text-violet-400" />
          </div>
          <div className="text-2xl font-bold text-white font-mono">500 mCPU</div>
          <p className="text-[11px] text-slate-400 mt-1">Request: 100 mCPU (LimitRange)</p>
          <div className="w-full bg-slate-950 h-1.5 rounded-full mt-3 overflow-hidden">
            <div className="bg-violet-500 h-full rounded-full w-1/5"></div>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span className="font-semibold uppercase tracking-wider">Active Replicas</span>
            <Server className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-white font-mono">2 / 2 Pods</div>
          <p className="text-[11px] text-emerald-400/90 mt-1 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            <span>High availability ready</span>
          </p>
          <div className="w-full bg-slate-950 h-1.5 rounded-full mt-3 overflow-hidden">
            <div className="bg-emerald-500 h-full rounded-full w-full"></div>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span className="font-semibold uppercase tracking-wider">Tenant Isolation</span>
            <Shield className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-bold text-white font-mono">Enforced</div>
          <p className="text-[11px] text-slate-400 mt-1">NetworkPolicy: apps-{slug}</p>
          <div className="w-full bg-slate-950 h-1.5 rounded-full mt-3 overflow-hidden">
            <div className="bg-sky-500 h-full rounded-full w-full"></div>
          </div>
        </div>
      </div>

      {/* Pod Specification Details */}
      <div className="glass-panel rounded-2xl p-6">
        <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
          <Activity className="w-4 h-4 text-brand-400" />
          <span>Workload Security & Container Telemetry</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
          <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Security Context:</span>
              <span className="text-emerald-400 font-bold">runAsNonRoot: true</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Process UID / GID:</span>
              <span className="text-slate-200">1000 / 1000</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Privilege Escalation:</span>
              <span className="text-emerald-400">allowPrivilegeEscalation: false</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Root Filesystem:</span>
              <span className="text-emerald-400">readOnlyRootFilesystem: true</span>
            </div>
          </div>

          <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Kubernetes Namespace:</span>
              <span className="text-brand-300">apps-{slug}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Rolling Strategy:</span>
              <span className="text-slate-200">maxSurge: 1, maxUnavail: 0</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Health Probes:</span>
              <span className="text-slate-200">/health (HTTP 200, 3s)</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Out-Of-Memory Defense:</span>
              <span className="text-amber-400">cgroup OOMKill isolated</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
