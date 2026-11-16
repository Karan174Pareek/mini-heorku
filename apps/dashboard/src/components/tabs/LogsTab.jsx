import React, { useState, useEffect, useRef } from 'react';
import { Terminal, Trash2, ArrowDown, Search, Pause, Play, Download, Copy, Check } from 'lucide-react';

export default function LogsTab({ slug, token, onToast }) {
  const [logs, setLogs] = useState([]);
  const [isPaused, setIsPaused] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [copied, setCopied] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('connecting'); // 'connecting' | 'connected' | 'closed'
  const logContainerRef = useRef(null);
  const sseRef = useRef(null);

  useEffect(() => {
    setLogs([`[Client] Establishing live Server-Sent Events connection to /api/apps/${slug}/logs...`]);
    setConnectionStatus('connecting');

    const es = new EventSource(`/api/apps/${slug}/logs?tail=100`);
    sseRef.current = es;

    es.onopen = () => {
      setConnectionStatus('connected');
    };

    es.onmessage = (event) => {
      if (isPaused) return;
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.log) {
          setLogs((prev) => [...prev, parsed.log]);
        } else if (parsed.message) {
          setLogs((prev) => [...prev, parsed.message]);
        }
      } catch (_) {
        setLogs((prev) => [...prev, event.data]);
      }
    };

    es.onerror = () => {
      setConnectionStatus('closed');
      setLogs((prev) => [...prev, '[Pushr Logs] Connection interrupted or waiting for pods to output logs...']);
    };

    return () => {
      if (sseRef.current) {
        sseRef.current.close();
      }
    };
  }, [slug, isPaused]);

  useEffect(() => {
    if (autoScroll && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const handleCopyLogs = () => {
    navigator.clipboard.writeText(logs.join('\n'));
    setCopied(true);
    if (onToast) onToast('All logs copied to clipboard!', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadLogs = () => {
    const blob = new Blob([logs.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${slug}-logs-${new Date().toISOString().substring(0, 19).replace(/:/g, '-')}.log`;
    link.click();
    URL.revokeObjectURL(url);
    if (onToast) onToast('Log file downloaded!', 'success');
  };

  const filteredLogs = searchTerm
    ? logs.filter((l) => l.toLowerCase().includes(searchTerm.toLowerCase()))
    : logs;

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col h-[620px]">
      {/* Terminal Title Bar */}
      <div className="p-3.5 bg-slate-900/90 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
        {/* Window dots & Command */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-rose-500/80 border border-rose-600/50"></span>
            <span className="w-3 h-3 rounded-full bg-amber-500/80 border border-amber-600/50"></span>
            <span className="w-3 h-3 rounded-full bg-emerald-500/80 border border-emerald-600/50"></span>
          </div>

          <div className="flex items-center gap-2 text-slate-300 font-mono text-[11px] bg-slate-950/80 px-3 py-1 rounded-lg border border-slate-800">
            <span className={`w-2 h-2 rounded-full ${
              connectionStatus === 'connected' ? 'bg-emerald-400 animate-pulse' :
              connectionStatus === 'connecting' ? 'bg-amber-400 animate-ping' : 'bg-rose-400'
            }`}></span>
            <span>kubectl logs -f -n apps-{slug} -l app={slug}</span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {/* Search Filter */}
          <div className="relative">
            <Search className="w-3 h-3 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filter logs..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-7 pr-2.5 py-1 bg-slate-950 border border-slate-800 rounded-lg text-slate-200 placeholder-slate-600 text-[11px] font-mono focus:outline-none focus:border-brand-500 w-36 sm:w-44"
            />
          </div>

          {/* Pause/Resume */}
          <button
            onClick={() => setIsPaused(!isPaused)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-sans font-medium flex items-center gap-1 transition-colors ${
              isPaused
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
            }`}
            title={isPaused ? 'Resume live streaming' : 'Pause streaming'}
          >
            {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            <span className="hidden sm:inline">{isPaused ? 'Resume' : 'Pause'}</span>
          </button>

          {/* Auto Scroll Toggle */}
          <button
            onClick={() => setAutoScroll(!autoScroll)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-sans font-medium flex items-center gap-1 transition-colors ${
              autoScroll
                ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
                : 'bg-slate-800 text-slate-400'
            }`}
            title="Auto-scroll to latest log output"
          >
            <ArrowDown className="w-3 h-3" />
            <span className="hidden sm:inline">Auto-scroll</span>
          </button>

          {/* Copy Logs */}
          <button
            onClick={handleCopyLogs}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-[11px] transition-colors"
            title="Copy logs to clipboard"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          {/* Download Logs */}
          <button
            onClick={handleDownloadLogs}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-[11px] transition-colors"
            title="Download log file"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          {/* Clear Logs */}
          <button
            onClick={() => setLogs([])}
            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-[11px] transition-colors flex items-center gap-1"
            title="Clear local buffer"
          >
            <Trash2 className="w-3 h-3" />
            <span>Clear Log</span>
          </button>
        </div>
      </div>

      {/* Terminal Output Area */}
      <div
        ref={logContainerRef}
        className="flex-1 p-4 overflow-y-auto font-mono text-[11px] leading-relaxed space-y-0.5 text-slate-300 select-text bg-[#080d16]"
      >
        {filteredLogs.length === 0 ? (
          <div className="text-slate-600 italic py-8 text-center">
            {searchTerm ? `No log lines matching "${searchTerm}"` : 'Waiting for container log output...'}
          </div>
        ) : (
          filteredLogs.map((line, idx) => {
            // Distinguish log levels
            let colorClass = 'text-slate-300';
            if (line.includes('[ERROR]') || line.includes('error') || line.includes('fail') || line.includes('Exception')) {
              colorClass = 'text-rose-400 bg-rose-950/20';
            } else if (line.includes('[WARN]') || line.includes('warning')) {
              colorClass = 'text-amber-300';
            } else if (line.includes('[SUCCESS]') || line.includes('success') || line.includes('Ready') || line.includes('Listening')) {
              colorClass = 'text-emerald-300';
            } else if (line.startsWith('[Pushr') || line.startsWith('[Client]')) {
              colorClass = 'text-brand-300 font-semibold';
            }

            return (
              <div
                key={idx}
                className={`whitespace-pre-wrap break-all px-1.5 py-0.5 rounded hover:bg-slate-800/40 transition-colors ${colorClass}`}
              >
                {line}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
