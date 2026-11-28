import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  RefreshCw,
  ZoomIn,
  ZoomOut,
  Eye,
} from 'lucide-react';
import type { MindMapNode } from '../types/academic';

interface MindMapCanvasProps {
  rootNode: MindMapNode;
  chapterTitle: string;
  canDownload: boolean;
  onGenerateWithAi?: () => Promise<void>;
  isGenerating?: boolean;
  onRequestUpgrade?: () => void;
}

function categoryStyle(category: MindMapNode['category']) {
  switch (category) {
    case 'root':
      return 'bg-blue-600 text-white border-blue-700';
    case 'formula':
      return 'bg-purple-50 text-purple-900 border-purple-200 dark:bg-purple-950/50 dark:text-purple-100 dark:border-purple-800';
    case 'definition':
      return 'bg-sky-50 text-sky-900 border-sky-200 dark:bg-sky-950/50 dark:text-sky-100 dark:border-sky-800';
    case 'exam':
      return 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/40 dark:text-amber-100 dark:border-amber-800';
    default:
      return 'bg-white text-slate-900 border-slate-200 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700';
  }
}

function MindMapBranch({
  node,
  collapsedIds,
  onToggle,
  quickRevision,
  depth = 0,
}: {
  node: MindMapNode;
  collapsedIds: Set<string>;
  onToggle: (id: string) => void;
  quickRevision: boolean;
  depth?: number;
}) {
  const hasChildren = Boolean(node.children && node.children.length > 0);
  const isCollapsed = collapsedIds.has(node.id);

  return (
    <div className="flex flex-col items-start gap-3">
      <div className="flex items-start gap-2.5">
        {depth > 0 && (
          <div className="mt-4 h-px w-5 shrink-0 bg-slate-300 dark:bg-slate-700" aria-hidden="true" />
        )}
        <div
          className={`rounded-xl border px-4 py-2.5 transition-colors ${categoryStyle(node.category)} max-w-sm`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="font-display text-sm font-semibold leading-snug">{node.label}</span>
            {hasChildren && (
              <button
                type="button"
                onClick={() => onToggle(node.id)}
                aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} ${node.label}`}
                className="rounded-md p-1 hover:bg-black/10 dark:hover:bg-white/10 transition-colors shrink-0"
              >
                {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
            )}
          </div>
          {!quickRevision && node.summary && (
            <p
              className={`mt-1 text-xs leading-relaxed ${
                node.category === 'root' ? 'text-blue-100' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {node.summary}
            </p>
          )}
        </div>
      </div>

      {hasChildren && !isCollapsed && (
        <div className="ml-6 border-l border-slate-300 dark:border-slate-700 pl-3 flex flex-col gap-3">
          {node.children!.map((child) => (
            <MindMapBranch
              key={child.id}
              node={child}
              collapsedIds={collapsedIds}
              onToggle={onToggle}
              quickRevision={quickRevision}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function MindMapCanvas({
  rootNode,
  chapterTitle,
  canDownload,
  onGenerateWithAi,
  isGenerating = false,
  onRequestUpgrade,
}: MindMapCanvasProps) {
  const [zoom, setZoom] = useState(1);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [quickRevision, setQuickRevision] = useState(false);

  const toggleNode = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDownloadSvg = () => {
    if (!canDownload) {
      onRequestUpgrade?.();
      return;
    }
    const lines: string[] = [];
    const walk = (node: MindMapNode, level: number) => {
      lines.push(`${'  '.repeat(level)}• ${node.label}${node.summary ? ` — ${node.summary}` : ''}`);
      node.children?.forEach((c) => walk(c, level + 1));
    };
    walk(rootNode, 0);

    const escaped = lines
      .slice(0, 28)
      .map(
        (l, idx) =>
          `<text x="36" y="${78 + idx * 24}" font-family="sans-serif" font-size="13" fill="#0f172a">${l
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')}</text>`
      )
      .join('');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="${Math.max(
      420,
      120 + lines.length * 24
    )}" style="background:#ffffff"><rect width="100%" height="100%" fill="#f8fafc"/><text x="36" y="42" font-family="sans-serif" font-size="20" font-weight="bold" fill="#1d4ed8">Learn and Practice Easily — ${chapterTitle
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')}</text>${escaped}</svg>`;

    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${chapterTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-mindmap.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>Interactive Chapter Mind Map</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">Zoom {Math.round(zoom * 100)}%</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setQuickRevision((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              quickRevision
                ? 'bg-purple-600 text-white border-purple-600'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{quickRevision ? 'Full Details' : 'Quick Revision'}</span>
          </button>

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out mind map"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.45, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in mind map"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          {onGenerateWithAi && (
            <button
              type="button"
              onClick={onGenerateWithAi}
              disabled={isGenerating}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
              <span>{isGenerating ? 'Generating...' : 'AI Regenerate'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{canDownload ? 'Export SVG' : 'Export (Premium)'}</span>
          </button>
        </div>
      </div>

      <div className="p-6 overflow-x-auto">
        <div
          style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}
          className="transition-transform duration-150 min-w-[460px]"
        >
          <MindMapBranch
            node={rootNode}
            collapsedIds={collapsedIds}
            onToggle={toggleNode}
            quickRevision={quickRevision}
          />
        </div>
      </div>
    </div>
  );
}
