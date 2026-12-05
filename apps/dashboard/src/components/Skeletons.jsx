import React from 'react';

export function AppsTableSkeleton() {
  return (
    <div className="panel-surface rounded-md overflow-hidden" aria-busy="true" aria-label="Loading applications">
      <div className="px-4 py-2.5 border-b border-hairline bg-elevated flex items-center justify-between">
        <div className="h-3 w-32 bg-hairline rounded-sm animate-pulse" />
        <div className="h-3 w-20 bg-hairline rounded-sm animate-pulse" />
      </div>
      <div className="divide-y divide-hairline">
        {[1, 2, 3, 4].map((row) => (
          <div key={row} className="px-4 py-3 flex items-center gap-4">
            <div className="h-3.5 w-36 bg-elevated rounded-sm animate-pulse" />
            <div className="h-3.5 w-48 bg-elevated rounded-sm animate-pulse hidden sm:block" />
            <div className="h-5 w-16 bg-elevated rounded-sm animate-pulse" />
            <div className="h-4 w-16 bg-elevated rounded-sm animate-pulse ml-auto" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function TimelineSkeleton() {
  return (
    <div className="panel-surface rounded-md p-5 space-y-5" aria-busy="true" aria-label="Loading releases">
      {[1, 2, 3].map((item) => (
        <div key={item} className="flex gap-4">
          <div className="w-2.5 h-2.5 mt-1.5 rounded-full bg-hairline-strong shrink-0 animate-pulse" />
          <div className="flex-1 space-y-2 pb-4 border-b border-hairline">
            <div className="flex items-center justify-between gap-4">
              <div className="h-4 w-40 bg-elevated rounded-sm animate-pulse" />
              <div className="h-6 w-20 bg-elevated rounded-sm animate-pulse" />
            </div>
            <div className="h-6 w-72 bg-elevated rounded-sm animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EnvTableSkeleton() {
  return (
    <div className="panel-surface rounded-md overflow-hidden" aria-busy="true" aria-label="Loading environment configuration">
      <div className="px-4 py-3 border-b border-hairline bg-elevated">
        <div className="h-3.5 w-44 bg-hairline rounded-sm animate-pulse" />
      </div>
      <div className="divide-y divide-hairline">
        {[1, 2, 3].map((row) => (
          <div key={row} className="px-4 py-3 flex items-center justify-between gap-4">
            <div className="h-3.5 w-36 bg-elevated rounded-sm animate-pulse" />
            <div className="h-3.5 w-52 bg-elevated rounded-sm animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}
