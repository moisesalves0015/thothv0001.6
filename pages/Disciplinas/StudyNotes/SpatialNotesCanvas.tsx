import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  GitBranch,
  Link2,
  Move,
  Network,
  Pin,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  StudyNote,
  StudyNoteConnection,
  StudyNoteRelationLabel,
} from '../../../types';
import { NOTE_COLOR_META, NOTE_STATUS_META } from './study-notes.tokens';
import {
  exportNotesAsJsonCanvas,
  triggerFileDownload,
} from '../../../modules/study-preview/study-export.utils';
import { SpatialCanvasService } from '../../../modules/study-notes/spatial-canvas.service';

interface SpatialNotesCanvasProps {
  userId: string;
  scopeKey: string;
  notes: StudyNote[];
  selectedNoteId: string | null;
  onSelectNote: (noteId: string) => void;
}

type NodePos = { x: number; y: number; width?: number; height?: number };

const RELATIONS: StudyNoteRelationLabel[] = [
  'apoia',
  'contrasta',
  'é exemplo de',
  'causa',
  'depende de',
];

function loadSpatialData(key: string): {
  positions: Record<string, NodePos>;
  connections: StudyNoteConnection[];
} {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { positions: {}, connections: [] };
    const parsed = JSON.parse(raw);
    return {
      positions: parsed?.positions || {},
      connections: Array.isArray(parsed?.connections) ? parsed.connections : [],
    };
  } catch {
    return { positions: {}, connections: [] };
  }
}

function saveSpatialData(
  key: string,
  positions: Record<string, NodePos>,
  connections: StudyNoteConnection[]
): void {
  try {
    localStorage.setItem(key, JSON.stringify({ positions, connections }));
  } catch {
    // ignore quota
  }
}

/**
 * Canvas Espacial Infinito do Toffee Minhas Notas:
 * - Pan + Zoom contínuo
 * - Cartões movíveis livremente em coordenadas X/Y
 * - Conexões direcionadas em SVG com rótulo semântico manual (apoia, contrasta, é exemplo de, causa, depende de)
 * - Auto-organização em modo Mindmap hierárquico
 * - Exportação padrão JSON Canvas v1.0 (.canvas)
 */
const SpatialNotesCanvas: React.FC<SpatialNotesCanvasProps> = ({
  userId,
  scopeKey,
  notes,
  selectedNoteId,
  onSelectNote,
}) => {
  const initial = useMemo(() => SpatialCanvasService.loadLocal(userId, scopeKey), [userId, scopeKey]);

  const [positions, setPositions] = useState<Record<string, NodePos>>(initial.positions);
  const [connections, setConnections] = useState<StudyNoteConnection[]>(initial.connections);

  // Hidrata do Firestore (`users/{uid}/studyCanvas/{scopeKey}`) preservando versão mais recente
  useEffect(() => {
    let mounted = true;
    SpatialCanvasService.load(userId, scopeKey).then((docData) => {
      if (!mounted) return;
      setPositions(docData.positions || {});
      setConnections(docData.connections || []);
    });
    return () => {
      mounted = false;
    };
  }, [userId, scopeKey]);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 32, y: 32 });

  const [connectingFromId, setConnectingFromId] = useState<string | null>(null);
  const [pendingRelation, setPendingRelation] = useState<StudyNoteRelationLabel>('apoia');

  const panDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const cardDragRef = useRef<{
    noteId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const getCardPos = (note: StudyNote, idx: number): { x: number; y: number } => {
    const saved = positions[note.id];
    if (saved) return { x: saved.x, y: saved.y };
    return {
      x: (idx % 3) * 290 + 24,
      y: Math.floor(idx / 3) * 200 + 24,
    };
  };

  const persist = (nextPos: Record<string, NodePos>, nextConns: StudyNoteConnection[]) => {
    setPositions(nextPos);
    setConnections(nextConns);
    SpatialCanvasService.save(userId, scopeKey, nextPos, nextConns);
  };

  const handleBackgroundPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-spatial-card]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    panDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (cardDragRef.current) {
      const { noteId, startX, startY, origX, origY } = cardDragRef.current;
      const dx = (e.clientX - startX) / zoom;
      const dy = (e.clientY - startY) / zoom;
      setPositions((prev) => ({
        ...prev,
        [noteId]: { x: Math.round(origX + dx), y: Math.round(origY + dy), width: 256, height: 156 },
      }));
      return;
    }
    if (panDragRef.current) {
      const { startX, startY, origX, origY } = panDragRef.current;
      setPan({
        x: origX + (e.clientX - startX),
        y: origY + (e.clientY - startY),
      });
    }
  };

  const handlePointerUp = () => {
    if (cardDragRef.current) {
      cardDragRef.current = null;
      SpatialCanvasService.save(userId, scopeKey, positions, connections);
    }
    panDragRef.current = null;
  };

  const handleConnectCard = (targetId: string) => {
    if (!connectingFromId) return;
    if (connectingFromId === targetId) {
      setConnectingFromId(null);
      return;
    }
    const newConn: StudyNoteConnection = {
      id: `conn_${Date.now()}`,
      fromNoteId: connectingFromId,
      toNoteId: targetId,
      label: pendingRelation,
      style: pendingRelation === 'contrasta' ? 'dashed' : 'solid',
    };
    persist(positions, [...connections, newConn]);
    setConnectingFromId(null);
    toast.success(`Conexão "${pendingRelation}" criada!`);
  };

  const handleMindmapLayout = () => {
    if (notes.length === 0) return;
    const nextPos: Record<string, NodePos> = {};
    const rootNote = notes.find((n) => n.isPinned) || notes[0];
    nextPos[rootNote.id] = { x: 40, y: 180, width: 256, height: 156 };

    const others = notes.filter((n) => n.id !== rootNote.id);
    others.forEach((n, idx) => {
      const col = Math.floor(idx / 3) + 1;
      const row = idx % 3;
      nextPos[n.id] = {
        x: 40 + col * 320,
        y: 40 + row * 195,
        width: 256,
        height: 156,
      };
    });
    persist(nextPos, connections);
    setPan({ x: 24, y: 24 });
    setZoom(0.92);
    toast.success('Cartões organizados em hierarquia Mindmap!');
  };

  const handleExportJsonCanvas = () => {
    const json = exportNotesAsJsonCanvas(notes, positions, connections);
    triggerFileDownload(
      new Blob([json], { type: 'application/json;charset=utf-8' }),
      `toffee_canvas_${scopeKey}.canvas`
    );
    toast.success('JSON Canvas (.canvas) exportado!');
  };

  const posMap = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    notes.forEach((n, idx) => map.set(n.id, getCardPos(n, idx)));
    return map;
  }, [notes, positions]);

  return (
    <div className="flex flex-col gap-2.5 h-[72dvh] min-h-[460px]">
      {/* Barra compacta do Canvas Espacial */}
      <div className="flex items-center justify-between gap-2 flex-wrap px-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          {connectingFromId ? (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300/70 text-xs text-emerald-900 dark:text-emerald-200">
              <Link2 size={13} />
              <span>Clique no cartão de destino:</span>
              <select
                value={pendingRelation}
                onChange={(e) => setPendingRelation(e.target.value as StudyNoteRelationLabel)}
                className="h-6 px-1.5 rounded bg-white dark:bg-slate-900 text-[11px] font-semibold"
              >
                {RELATIONS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setConnectingFromId(null)}
                className="p-0.5 hover:text-rose-500"
                aria-label="Cancelar conexão"
              >
                <X size={13} />
              </button>
            </div>
          ) : (
            <span className="text-[11.5px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
              <Move size={13} />
              <span>Arraste o fundo para navegar ou mova os cartões livremente</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleMindmapLayout}
            className="h-8 px-2.5 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-[11.5px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
          >
            <Network size={13} className="text-[#006c55] dark:text-emerald-400" />
            <span>Mindmap</span>
          </button>

          <button
            type="button"
            onClick={handleExportJsonCanvas}
            className="h-8 px-2.5 rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 text-[11.5px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
          >
            <Download size={13} />
            <span>.canvas</span>
          </button>

          <div className="inline-flex items-center rounded-xl bg-white dark:bg-[#1C212C] border border-black/[0.08] dark:border-white/10 p-0.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.15).toFixed(2)))}
              aria-label="Diminuir zoom do canvas"
              className="w-7 h-7 rounded-lg hover:bg-black/[0.05] flex items-center justify-center"
            >
              <ZoomOut size={13} />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 32, y: 32 });
              }}
              className="px-1.5 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.8, +(z + 0.15).toFixed(2)))}
              aria-label="Aumentar zoom do canvas"
              className="w-7 h-7 rounded-lg hover:bg-black/[0.05] flex items-center justify-center"
            >
              <ZoomIn size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Superfície Espacial Infinita */}
      <div
        onPointerDown={handleBackgroundPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        style={{
          touchAction: 'none',
          backgroundImage: 'radial-gradient(rgba(15,23,42,0.12) 1px, transparent 1px)',
          backgroundSize: `${Math.round(22 * zoom)}px ${Math.round(22 * zoom)}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }}
        className="relative flex-1 rounded-2xl border border-black/[0.08] dark:border-white/10 bg-[#F7F7F9] dark:bg-[#0D1117] overflow-hidden cursor-grab active:cursor-grabbing select-none"
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
          }}
          className="absolute inset-0"
        >
          {/* Camada SVG de conexões direcionadas entre cartões */}
          <svg
            className="absolute inset-0 overflow-visible pointer-events-none"
            width="2400"
            height="1800"
          >
            <defs>
              <marker
                id="toti-arrow"
                markerWidth="8"
                markerHeight="8"
                refX="7"
                refY="3"
                orient="auto"
              >
                <path d="M0,0 L0,6 L7,3 z" fill="#006c55" />
              </marker>
            </defs>
            {connections.map((conn) => {
              const from = posMap.get(conn.fromNoteId);
              const to = posMap.get(conn.toNoteId);
              if (!from || !to) return null;
              const x1 = from.x + 128;
              const y1 = from.y + 76;
              const x2 = to.x + 128;
              const y2 = to.y + 76;
              const midX = (x1 + x2) / 2;
              const midY = (y1 + y2) / 2;
              return (
                <g key={conn.id} className="pointer-events-auto cursor-pointer" onClick={() => {
                  persist(positions, connections.filter((c) => c.id !== conn.id));
                  toast.success('Conexão removida.');
                }}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#006c55"
                    strokeWidth="2"
                    strokeDasharray={conn.style === 'dashed' ? '6 4' : undefined}
                    markerEnd="url(#toti-arrow)"
                    opacity="0.72"
                  />
                  <rect
                    x={midX - 42}
                    y={midY - 11}
                    width="84"
                    height="20"
                    rx="10"
                    fill="#ffffff"
                    stroke="rgba(0,108,85,0.35)"
                  />
                  <text
                    x={midX}
                    y={midY + 2.5}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="600"
                    fill="#006c55"
                  >
                    {conn.label}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Cartões posicionados livremente */}
          {notes.map((note, idx) => {
            const pos = posMap.get(note.id) || { x: 24, y: 24 };
            const colorMeta = NOTE_COLOR_META[note.color || 'cream'];
            const statusMeta = NOTE_STATUS_META[note.status || 'to_study'];
            const isSelected = selectedNoteId === note.id;
            const isConnectSource = connectingFromId === note.id;

            return (
              <div
                key={note.id}
                data-spatial-card="true"
                style={{ left: `${pos.x}px`, top: `${pos.y}px`, width: '256px' }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (connectingFromId) {
                    handleConnectCard(note.id);
                  } else {
                    onSelectNote(note.id);
                  }
                }}
                className={`absolute rounded-2xl border p-3 shadow-[0_6px_20px_rgba(15,23,42,0.08)] transition-shadow cursor-pointer ${
                  colorMeta.cardBg
                } ${colorMeta.cardBorder} ${
                  isSelected || isConnectSource
                    ? 'ring-2 ring-[#006c55] dark:ring-emerald-400'
                    : ''
                }`}
              >
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    cardDragRef.current = {
                      noteId: note.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: pos.x,
                      origY: pos.y,
                    };
                  }}
                  className="flex items-center justify-between gap-1.5 mb-1.5 cursor-grab active:cursor-grabbing"
                >
                  <span className={`px-2 py-0.5 rounded-md text-[9.5px] font-bold ${statusMeta.badgeClass}`}>
                    {statusMeta.label}
                  </span>
                  <div className="flex items-center gap-1">
                    {note.isPinned && <Pin size={11} className="text-[#006c55]" />}
                    <button
                      type="button"
                      title="Conectar a outro cartão"
                      aria-label={`Conectar ${note.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setConnectingFromId(isConnectSource ? null : note.id);
                      }}
                      className={`p-1 rounded-lg transition-colors ${
                        isConnectSource
                          ? 'bg-[#006c55] text-white'
                          : 'text-slate-400 hover:text-[#006c55] hover:bg-black/[0.05]'
                      }`}
                    >
                      <GitBranch size={12} />
                    </button>
                  </div>
                </div>

                <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                  {note.title || 'Nota sem título'}
                </h4>
                {note.content && (
                  <p className="mt-1 text-[11.5px] text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                    {note.content}
                  </p>
                )}

                <div className="mt-2 pt-1.5 border-t border-black/[0.06] dark:border-white/[0.08] text-[10px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                  <BookOpen size={10.5} className="shrink-0 text-[#006c55]" />
                  <span className="truncate">
                    {note.source?.itemTitle || 'Sem fonte vinculada'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default SpatialNotesCanvas;
