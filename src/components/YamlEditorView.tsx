import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileCode2,
  FilePlus2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { parse, parseDocument, stringify } from 'yaml';
import type { YamlDocumentDraft } from '../types.ts';

const YAML_STORAGE_KEY = 'archipelago_yaml_drafts_v1';

export function buildGameYamlTemplate(gameTitle = 'Your Game Name', playerName = 'Player1'): string {
  const safeKey = gameTitle.trim() || 'Your Game Name';
  const safeName = playerName.trim().slice(0, 16) || 'Player1';
  return [
    `# Archipelago Player Options YAML`,
    `name: ${safeName}`,
    `game: ${JSON.stringify(safeKey)}`,
    `description: "Custom player options for ${safeKey.replace(/"/g, '\\"')}"`,
    ``,
    `requires:`,
    `  version: 0.5.0`,
    ``,
    `${safeKey.includes(':') || safeKey.includes('#') ? JSON.stringify(safeKey) : safeKey}:`,
    `  progression_balancing: 50`,
    `  accessibility: full`,
    `  local_items: []`,
    `  non_local_items: []`,
    `  start_inventory: {}`,
    `  start_hints: []`,
    `  exclude_locations: []`,
    `  priority_locations: []`,
    `  triggers: []`,
    ``,
  ].join('\n');
}

function loadDrafts(): YamlDocumentDraft[] {
  try {
    const raw = window.localStorage.getItem(YAML_STORAGE_KEY);
    if (!raw) {
      return [
        {
          id: 'default-template',
          filename: 'player-template.yaml',
          content: buildGameYamlTemplate('Hollow Knight', 'Player1'),
          updatedAt: new Date().toISOString(),
        },
      ];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter(
        (d): d is YamlDocumentDraft =>
          Boolean(d) &&
          typeof d === 'object' &&
          typeof (d as YamlDocumentDraft).id === 'string' &&
          typeof (d as YamlDocumentDraft).filename === 'string' &&
          typeof (d as YamlDocumentDraft).content === 'string'
      );
    }
  } catch {
    // Fallback below
  }
  return [
    {
      id: 'default-template',
      filename: 'player-template.yaml',
      content: buildGameYamlTemplate('Hollow Knight', 'Player1'),
      updatedAt: new Date().toISOString(),
    },
  ];
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

interface YamlEditorViewProps {
  pendingTemplateGame?: string | null;
  onConsumePendingTemplate?: () => void;
  onNotify: (msg: string) => void;
}

export function YamlEditorView({
  pendingTemplateGame,
  onConsumePendingTemplate,
  onNotify,
}: YamlEditorViewProps) {
  const [drafts, setDrafts] = useState<YamlDocumentDraft[]>(() => loadDrafts());
  const [activeId, setActiveId] = useState<string>(() => loadDrafts()[0]?.id || 'default-template');
  const [dragging, setDragging] = useState(false);
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lineNumRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(YAML_STORAGE_KEY, JSON.stringify(drafts));
    } catch {
      // Ignore quota errors
    }
  }, [drafts]);

  useEffect(() => {
    if (!pendingTemplateGame) return;
    const slug = pendingTemplateGame
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'game';
    const id = `tpl-${Date.now().toString(36)}`;
    const newDoc: YamlDocumentDraft = {
      id,
      filename: `${slug}.yaml`,
      content: buildGameYamlTemplate(pendingTemplateGame, 'Player1'),
      updatedAt: new Date().toISOString(),
    };
    setDrafts((prev) => [...prev, newDoc]);
    setActiveId(id);
    onConsumePendingTemplate?.();
    onNotify(`Created YAML template for ${pendingTemplateGame}.`);
  }, [pendingTemplateGame, onConsumePendingTemplate, onNotify]);

  const activeDoc = drafts.find((d) => d.id === activeId) || drafts[0];

  const updateActiveContent = (content: string) => {
    if (!activeDoc) return;
    setDrafts((prev) =>
      prev.map((d) => (d.id === activeDoc.id ? { ...d, content, updatedAt: new Date().toISOString() } : d))
    );
  };

  const updateActiveFilename = (filename: string) => {
    if (!activeDoc) return;
    setDrafts((prev) =>
      prev.map((d) => (d.id === activeDoc.id ? { ...d, filename: filename.slice(0, 80) } : d))
    );
  };

  // Real-time YAML syntax parsing & Archipelago-specific checks
  const analysis = useMemo(() => {
    const content = activeDoc?.content ?? '';
    try {
      const doc = parseDocument(content, { uniqueKeys: true });
      const errors = doc.errors.map((err) => ({
        message: err.message.split('\n')[0],
        line: err.linePos?.[0]?.line ?? null,
        col: err.linePos?.[0]?.col ?? null,
      }));
      const warnings: string[] = [];
      let parsed: Record<string, unknown> | null = null;

      if (errors.length === 0) {
        const raw = parse(content) as unknown;
        if (isPlainObject(raw)) {
          parsed = raw;
          if (!raw.name || typeof raw.name !== 'string') {
            warnings.push('Missing top-level "name" field for your player slot.');
          } else if (raw.name.length > 16) {
            warnings.push(`Player name "${raw.name}" exceeds Archipelago's 16-character limit.`);
          }
          if (!raw.game || (typeof raw.game !== 'string' && !isPlainObject(raw.game))) {
            warnings.push('Missing top-level "game" field.');
          } else if (typeof raw.game === 'string' && !(raw.game in raw)) {
            warnings.push(`No options section matching game "${raw.game}" found.`);
          }
        } else if (content.trim().length > 0) {
          warnings.push('Top-level YAML value should be a mapping (key: value pairs).');
        }
      }

      return { errors, warnings, parsed };
    } catch (err) {
      return {
        errors: [
          {
            message: err instanceof Error ? err.message : 'Invalid YAML syntax.',
            line: null,
            col: null,
          },
        ],
        warnings: [],
        parsed: null,
      };
    }
  }, [activeDoc?.content]);

  const lineCount = useMemo(
    () => Math.max(1, (activeDoc?.content || '').split('\n').length),
    [activeDoc?.content]
  );

  const handleScrollSync = () => {
    if (lineNumRef.current && textareaRef.current) {
      lineNumRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = `${target.value.slice(0, start)}  ${target.value.slice(end)}`;
      updateActiveContent(next);
      window.requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      });
    }
  };

  const handleNewBlank = () => {
    const id = `doc-${Date.now().toString(36)}`;
    const next: YamlDocumentDraft = {
      id,
      filename: `player-${drafts.length + 1}.yaml`,
      content: buildGameYamlTemplate('Game Title', `Player${drafts.length + 1}`),
      updatedAt: new Date().toISOString(),
    };
    setDrafts((prev) => [...prev, next]);
    setActiveId(id);
  };

  const handleCloseTab = (id: string) => {
    setDrafts((prev) => {
      if (prev.length <= 1) {
        const replacement: YamlDocumentDraft = {
          id: `doc-${Date.now().toString(36)}`,
          filename: 'player-template.yaml',
          content: buildGameYamlTemplate('Game Title', 'Player1'),
          updatedAt: new Date().toISOString(),
        };
        setActiveId(replacement.id);
        return [replacement];
      }
      const next = prev.filter((d) => d.id !== id);
      if (activeId === id) {
        setActiveId(next[next.length - 1].id);
      }
      return next;
    });
  };

  const importFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).slice(0, 10);
    const added: YamlDocumentDraft[] = [];
    for (const file of list) {
      if (!/\.(ya?ml|txt)$/i.test(file.name)) continue;
      if (file.size > 1_000_000) {
        onNotify(`${file.name} is larger than 1 MB and was skipped.`);
        continue;
      }
      const text = await file.text();
      added.push({
        id: `file-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        filename: file.name,
        content: text,
        updatedAt: new Date().toISOString(),
      });
    }
    if (added.length > 0) {
      setDrafts((prev) => [...prev, ...added]);
      setActiveId(added[added.length - 1].id);
      onNotify(`Opened ${added.length} YAML ${added.length === 1 ? 'file' : 'files'}.`);
    }
  };

  const handleFormat = () => {
    if (!analysis.parsed) {
      onNotify('Fix syntax errors before formatting.');
      return;
    }
    updateActiveContent(stringify(analysis.parsed, { lineWidth: 100 }));
    onNotify('Formatted YAML.');
  };

  const handleCopy = async () => {
    if (!activeDoc) return;
    try {
      await navigator.clipboard.writeText(activeDoc.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      onNotify('Could not access clipboard.');
    }
  };

  const handleDownload = () => {
    if (!activeDoc) return;
    const rawName = activeDoc.filename.trim() || 'player.yaml';
    const filename = /\.ya?ml$/i.test(rawName) ? rawName : `${rawName}.yaml`;
    const blob = new Blob([activeDoc.content], { type: 'text/yaml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Downloaded ${filename}.`);
  };

  // Visual inspector helper: update a top-level or active-game field safely
  const applyParsedMutation = (mutator: (obj: Record<string, unknown>) => void) => {
    if (!analysis.parsed) return;
    const copy = structuredClone(analysis.parsed) as Record<string, unknown>;
    mutator(copy);
    updateActiveContent(stringify(copy, { lineWidth: 100 }));
  };

  const activeGameName =
    typeof analysis.parsed?.game === 'string' ? analysis.parsed.game : null;
  const activeGameOptions =
    activeGameName && isPlainObject(analysis.parsed?.[activeGameName])
      ? (analysis.parsed[activeGameName] as Record<string, unknown>)
      : null;

  return (
    <main
      className="flex-1 flex flex-col min-h-[calc(100vh-3.5rem)] bg-[#0E1116]"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.files?.length) void importFiles(e.dataTransfer.files);
      }}
    >
      {/* File tab strip + primary actions */}
      <div className="bg-[#151A22] border-b border-[#252E3B] px-4 md:px-6 pt-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto max-w-full">
          {drafts.map((doc) => {
            const active = doc.id === activeDoc?.id;
            return (
              <div
                key={doc.id}
                className={`group flex items-center gap-2 px-3 py-2 text-xs rounded-t-md border-t border-x transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#0E1116] border-[#252E3B] text-white font-medium'
                    : 'bg-transparent border-transparent text-[#8B98AB] hover:text-[#E6ECF5] hover:bg-[#1B222C]/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveId(doc.id)}
                  className="inline-flex items-center gap-1.5"
                >
                  <FileCode2 className="w-3.5 h-3.5 text-[#3B9EEB]" />
                  <span>{doc.filename}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCloseTab(doc.id)}
                  aria-label={`Close ${doc.filename}`}
                  className="text-[#8B98AB] hover:text-white rounded p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            onClick={handleNewBlank}
            title="New YAML template"
            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-[#8B98AB] hover:text-[#E6ECF5] whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New</span>
          </button>
        </div>

        <div className="flex items-center gap-2 pb-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".yaml,.yml,.txt,text/yaml"
            multiple
            onChange={(e) => {
              if (e.target.files?.length) void importFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1B222C] hover:bg-[#252E3B] border border-[#252E3B] text-[#E6ECF5] rounded-md transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Open YAML</span>
          </button>
          <button
            type="button"
            onClick={handleFormat}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1B222C] hover:bg-[#252E3B] border border-[#252E3B] text-[#E6ECF5] rounded-md transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Format</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1B222C] hover:bg-[#252E3B] border border-[#252E3B] text-[#E6ECF5] rounded-md transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#3B9EEB] hover:bg-[#54AEF3] text-white rounded-md transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </button>
        </div>
      </div>

      {/* Main split workspace: Editor + Visual Inspector */}
      <div className="flex-1 grid lg:grid-cols-[1fr_360px] min-h-0 relative">
        {dragging && (
          <div className="absolute inset-0 z-20 bg-[#0E1116]/90 border-2 border-dashed border-[#3B9EEB] flex items-center justify-center">
            <p className="font-display text-lg font-semibold text-white">
              Drop .yaml files to open them
            </p>
          </div>
        )}

        {/* Code Editor pane */}
        <section className="flex flex-col min-h-[420px] border-b lg:border-b-0 lg:border-r border-[#252E3B]">
          <div className="px-4 py-2 bg-[#12161D] border-b border-[#252E3B] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <label htmlFor="yaml-filename" className="text-[#8B98AB]">
                Filename:
              </label>
              <input
                id="yaml-filename"
                type="text"
                value={activeDoc?.filename || ''}
                onChange={(e) => updateActiveFilename(e.target.value)}
                className="bg-[#0E1116] border border-[#252E3B] focus:border-[#3B9EEB] rounded px-2 py-1 text-xs font-mono text-[#E6ECF5] focus:outline-none w-48"
              />
            </div>

            <div className="font-mono tabular-nums text-[11px]">
              {analysis.errors.length === 0 ? (
                <span className="text-[#34D399]">Valid YAML · {lineCount} lines</span>
              ) : (
                <span className="text-[#F87171]">
                  {analysis.errors.length} syntax {analysis.errors.length === 1 ? 'error' : 'errors'}
                </span>
              )}
            </div>
          </div>

          <div className="flex-1 flex min-h-0 bg-[#0E1116] overflow-hidden">
            <div
              ref={lineNumRef}
              aria-hidden="true"
              className="w-12 py-4 pr-3 text-right font-mono text-xs leading-6 text-[#5E6C80] select-none overflow-hidden bg-[#10141B] border-r border-[#252E3B]/70 tabular-nums shrink-0"
            >
              {Array.from({ length: lineCount }).map((_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
            <textarea
              ref={textareaRef}
              value={activeDoc?.content || ''}
              onChange={(e) => updateActiveContent(e.target.value)}
              onScroll={handleScrollSync}
              onKeyDown={handleEditorKeyDown}
              spellCheck={false}
              aria-label="YAML editor"
              className="flex-1 p-4 bg-[#0E1116] text-[#E6ECF5] font-mono text-[13px] leading-6 focus:outline-none resize-none whitespace-pre overflow-auto"
            />
          </div>

          {/* Validation bar */}
          {(analysis.errors.length > 0 || analysis.warnings.length > 0) && (
            <div className="px-4 py-3 bg-[#151A22] border-t border-[#252E3B] space-y-1.5 text-xs">
              {analysis.errors.map((err, i) => (
                <div key={`e-${i}`} className="flex items-start gap-2 text-[#F87171]">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    {err.line ? `Line ${err.line}${err.col ? `:${err.col}` : ''} — ` : ''}
                    {err.message}
                  </span>
                </div>
              ))}
              {analysis.warnings.map((w, i) => (
                <div key={`w-${i}`} className="flex items-start gap-2 text-[#F59E0B]">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Visual Inspector pane */}
        <aside className="bg-[#151A22] overflow-y-auto p-5 space-y-6">
          <div>
            <h2 className="font-display text-base font-semibold text-white">Player Inspector</h2>
            <p className="text-xs text-[#8B98AB] mt-1">
              Edit top-level player fields and common options synced two-way with your YAML. Drafts save automatically in your browser.
            </p>
          </div>

          {!analysis.parsed ? (
            <p className="text-xs text-[#8B98AB] p-4 rounded-md bg-[#0E1116] border border-[#252E3B]">
              Fix the YAML syntax error on the left to inspect and edit fields visually.
            </p>
          ) : (
            <>
              <div className="space-y-3">
                <div>
                  <label htmlFor="yaml-name" className="block text-xs font-medium text-[#B4C0D2] mb-1">
                    Player Name (max 16 chars)
                  </label>
                  <input
                    id="yaml-name"
                    type="text"
                    value={typeof analysis.parsed.name === 'string' ? analysis.parsed.name : ''}
                    onChange={(e) =>
                      applyParsedMutation((obj) => {
                        obj.name = e.target.value;
                      })
                    }
                    className="w-full px-3 py-1.5 bg-[#0E1116] border border-[#252E3B] focus:border-[#3B9EEB] rounded-md text-sm text-[#E6ECF5] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="yaml-game" className="block text-xs font-medium text-[#B4C0D2] mb-1">
                    Game
                  </label>
                  <input
                    id="yaml-game"
                    type="text"
                    value={typeof analysis.parsed.game === 'string' ? analysis.parsed.game : ''}
                    onChange={(e) =>
                      applyParsedMutation((obj) => {
                        const prevGame = typeof obj.game === 'string' ? obj.game : null;
                        const nextGame = e.target.value;
                        if (prevGame && prevGame !== nextGame && prevGame in obj && !(nextGame in obj)) {
                          obj[nextGame] = obj[prevGame];
                          delete obj[prevGame];
                        }
                        obj.game = nextGame;
                      })
                    }
                    className="w-full px-3 py-1.5 bg-[#0E1116] border border-[#252E3B] focus:border-[#3B9EEB] rounded-md text-sm text-[#E6ECF5] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="yaml-desc" className="block text-xs font-medium text-[#B4C0D2] mb-1">
                    Description
                  </label>
                  <textarea
                    id="yaml-desc"
                    rows={2}
                    value={typeof analysis.parsed.description === 'string' ? analysis.parsed.description : ''}
                    onChange={(e) =>
                      applyParsedMutation((obj) => {
                        obj.description = e.target.value;
                      })
                    }
                    className="w-full px-3 py-1.5 bg-[#0E1116] border border-[#252E3B] focus:border-[#3B9EEB] rounded-md text-xs text-[#E6ECF5] focus:outline-none resize-y"
                  />
                </div>
              </div>

              {activeGameName && activeGameOptions && (
                <div className="pt-4 border-t border-[#252E3B] space-y-3">
                  <h3 className="text-xs font-semibold text-[#8B98AB]">
                    {activeGameName} Options
                  </h3>
                  <div className="space-y-3">
                    {Object.entries(activeGameOptions).map(([key, value]) => {
                      if (typeof value === 'boolean') {
                        return (
                          <div key={key} className="flex items-center justify-between text-xs">
                            <span className="font-mono text-[#B4C0D2] truncate pr-2">{key}</span>
                            <button
                              type="button"
                              onClick={() =>
                                applyParsedMutation((obj) => {
                                  const section = obj[activeGameName];
                                  if (isPlainObject(section)) section[key] = !value;
                                })
                              }
                              className={`px-2.5 py-1 rounded border text-[11px] font-medium ${
                                value
                                  ? 'bg-[#34D399]/15 border-[#34D399]/60 text-[#34D399]'
                                  : 'bg-[#0E1116] border-[#252E3B] text-[#8B98AB]'
                              }`}
                            >
                              {value ? 'true' : 'false'}
                            </button>
                          </div>
                        );
                      }

                      if (typeof value === 'number') {
                        return (
                          <div key={key} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-mono text-[#B4C0D2] truncate">{key}</span>
                              <span className="font-mono tabular-nums text-[#E6ECF5]">{value}</span>
                            </div>
                            <input
                              type="number"
                              value={value}
                              onChange={(e) => {
                                const num = Number(e.target.value);
                                if (!Number.isFinite(num)) return;
                                applyParsedMutation((obj) => {
                                  const section = obj[activeGameName];
                                  if (isPlainObject(section)) section[key] = num;
                                });
                              }}
                              className="w-full px-2.5 py-1 bg-[#0E1116] border border-[#252E3B] focus:border-[#3B9EEB] rounded text-xs font-mono text-[#E6ECF5] focus:outline-none"
                            />
                          </div>
                        );
                      }

                      if (typeof value === 'string') {
                        return (
                          <div key={key} className="space-y-1">
                            <label className="block font-mono text-[11px] text-[#B4C0D2] truncate">
                              {key}
                            </label>
                            <input
                              type="text"
                              value={value}
                              onChange={(e) =>
                                applyParsedMutation((obj) => {
                                  const section = obj[activeGameName];
                                  if (isPlainObject(section)) section[key] = e.target.value;
                                })
                              }
                              className="w-full px-2.5 py-1 bg-[#0E1116] border border-[#252E3B] focus:border-[#3B9EEB] rounded text-xs font-mono text-[#E6ECF5] focus:outline-none"
                            />
                          </div>
                        );
                      }

                      if (isPlainObject(value)) {
                        const entries = Object.entries(value);
                        if (entries.length === 0) return null;
                        const allNumeric = entries.every(([, v]) => typeof v === 'number');
                        if (!allNumeric) return null;
                        return (
                          <div key={key} className="p-2.5 rounded-md bg-[#0E1116] border border-[#252E3B] space-y-2">
                            <p className="font-mono text-[11px] text-[#B4C0D2]">{key} (weights)</p>
                            {entries.map(([optKey, weight]) => (
                              <div key={optKey} className="flex items-center justify-between gap-2 text-xs">
                                <span className="text-[#8B98AB] truncate">{optKey}</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={Number(weight)}
                                  onChange={(e) => {
                                    const num = Math.max(0, Number(e.target.value) || 0);
                                    applyParsedMutation((obj) => {
                                      const section = obj[activeGameName];
                                      if (isPlainObject(section) && isPlainObject(section[key])) {
                                        (section[key] as Record<string, unknown>)[optKey] = num;
                                      }
                                    });
                                  }}
                                  className="w-16 px-2 py-0.5 bg-[#151A22] border border-[#252E3B] rounded text-right font-mono tabular-nums text-[#E6ECF5] focus:outline-none focus:border-[#3B9EEB]"
                                />
                              </div>
                            ))}
                          </div>
                        );
                      }

                      return null;
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </aside>
      </div>
    </main>
  );
}
