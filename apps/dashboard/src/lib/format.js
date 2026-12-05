export function formatRelativeTime(dateInput) {
  if (!dateInput) return '—';
  const ts = new Date(dateInput).getTime();
  if (Number.isNaN(ts)) return '—';

  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatAbsoluteTime(dateInput) {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function getShortSha(release) {
  if (!release) return 'none';
  if (release.shortSha) return release.shortSha;
  if (release.commitSha) return release.commitSha.slice(0, 7);
  if (release._id) return release._id.slice(-7);
  return 'none';
}

export function getPipelineStages(release) {
  const buildStatus = release?.status || 'queued';
  const deployStatus = release?.deployStatus || 'pending';
  const lifecycle = release?.lifecycle || 'pending';

  const stages = [
    { key: 'queued', label: 'queued' },
    { key: 'building', label: 'building' },
    { key: 'deploying', label: 'deploying' },
    { key: 'live', label: 'live' },
  ];

  const isFailed = buildStatus === 'failed' || deployStatus === 'failed' || lifecycle === 'failed';

  let activeIndex = 0;
  let failedIndex = -1;

  if (buildStatus === 'queued') {
    activeIndex = 0;
  } else if (buildStatus === 'building') {
    activeIndex = 1;
  } else if (buildStatus === 'failed') {
    failedIndex = 1;
  } else if (deployStatus === 'deploying' || deployStatus === 'pending') {
    activeIndex = 2;
  } else if (deployStatus === 'failed' || lifecycle === 'failed') {
    failedIndex = 2;
  } else if (deployStatus === 'deployed') {
    activeIndex = 3;
  }

  return stages.map((stage, idx) => {
    if (failedIndex === idx) {
      return { ...stage, state: 'failed' };
    }
    if (isFailed && idx < failedIndex) {
      return { ...stage, state: 'done' };
    }
    if (isFailed && idx > failedIndex) {
      return { ...stage, state: 'skipped' };
    }
    if (idx < activeIndex) {
      return { ...stage, state: 'done' };
    }
    if (idx === activeIndex) {
      return { ...stage, state: idx === 3 && deployStatus === 'deployed' ? 'done' : 'active' };
    }
    return { ...stage, state: 'pending' };
  });
}

const ANSI_REGEX = /\x1b\[([0-9;]*)m/g;

const SGR_COLORS = {
  30: 'muted',
  31: 'error',
  32: 'success',
  33: 'warn',
  34: 'info',
  35: 'accent',
  36: 'info',
  37: 'default',
  90: 'muted',
  91: 'error',
  92: 'success',
  93: 'warn',
  94: 'info',
  95: 'accent',
  96: 'info',
  97: 'default',
};

export function parseAnsiSegments(input) {
  if (!input) return [{ text: '', tone: 'default', bold: false }];
  const segments = [];
  let lastIndex = 0;
  let currentTone = 'default';
  let isBold = false;

  ANSI_REGEX.lastIndex = 0;
  let match;
  while ((match = ANSI_REGEX.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        text: input.slice(lastIndex, match.index),
        tone: currentTone,
        bold: isBold,
      });
    }
    const codes = (match[1] || '0').split(';').map((n) => parseInt(n, 10) || 0);
    for (const code of codes) {
      if (code === 0) {
        currentTone = 'default';
        isBold = false;
      } else if (code === 1) {
        isBold = true;
      } else if (code === 22) {
        isBold = false;
      } else if (SGR_COLORS[code]) {
        currentTone = SGR_COLORS[code];
      }
    }
    lastIndex = ANSI_REGEX.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({
      text: input.slice(lastIndex),
      tone: currentTone,
      bold: isBold,
    });
  }

  return segments.length > 0 ? segments : [{ text: input, tone: 'default', bold: false }];
}
