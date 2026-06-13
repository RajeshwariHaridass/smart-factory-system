import React, { useState, useMemo, useEffect, useRef } from 'react';

import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip as RechartsTooltip, 
  Cell, 
  LineChart, 
  Line, 
  CartesianGrid, 
  PieChart, 
  Pie 
} from 'recharts';
import { 
  Activity, 
  Clock, 
  AlertTriangle, 
  CheckCircle, 
  TrendingUp, 
  Download, 
  Pause, 
  Play, 
  Search, 
  Layers, 
  CornerDownRight, 
  Zap, 
  CheckCircle2,
  Info,
  Calendar,
  AlertCircle,
  Cpu
} from 'lucide-react';

/**
 * UTILITY: MACHINE COLOR MAP
 */
export const getMachineColor = (machine) => {
  switch (machine?.toUpperCase()) {
    case 'ASRS': return '#3B82F6';       // Blue
    case 'AMR': return '#06B6D4';        // Cyan
    case 'CONVEYOR1': return '#F97316';  // Orange
    case 'COBOT': return '#8B5CF6';      // Purple
    case 'CONVEYOR2': return '#10B981';  // Green
    case 'FINISHED': return '#84CC16';   // Lime (Completed)
    case 'STORED': return '#84CC16';     // Lime
    case 'WARNING': return '#EAB308';    // Yellow
    case 'ERROR': return '#EF4444';      // Red
    default: return '#64748B';           // Slate
  }
};

/**
 * MODULE 1: GANTT CHART PAGE (STRICT 70/30 ROW SPLIT, FIXED LABELS, SCROLL PROTECTION, LEGENDS & GLOW POINTERS)
 */
export function GanttChartPage({ products, currentTick, snapshots = {}, analytics }) {
  // ─── 1. STABILIZATION FEATURE FLAGS ───
  const ENABLE_SCROLL_SHADOWS = true;
  const ENABLE_PLAYHEAD_OVERLAY = true;
  const ENABLE_TOOLTIP_RENDERING = true;

  // ─── 2. STATE DECLARATIONS ───
  const [filterProduct, setFilterProduct] = useState('ALL');
  const [filterMachine, setFilterMachine] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [tickRange, setTickRange] = useState({ min: 0, max: 100 });
  const [livePause, setLivePause] = useState(false);
  const [cachedProducts, setCachedProducts] = useState(products);
  const [zoomLevel, setZoomLevel] = useState('normal'); // 'compact', 'normal', 'detailed'
  
  const [hoveredProductId, setHoveredProductId] = useState(null); // Traces manufacturing journey
  const [hoveredRow, setHoveredRow] = useState(null); // Guiding Y-axis row tracking
  const [snapMarker, setSnapMarker] = useState(null); // Clicked snap coordinate tick index
  const [selectedSnapshotTick, setSelectedSnapshotTick] = useState(currentTick || 0); // Inspector tick
  const [selectedSegment, setSelectedSegment] = useState(null); // Highlight ring segment
  const [hoveredSegment, setHoveredSegment] = useState(null); // Custom tooltip segment
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 }); // Mouse coordinate mapping

  const [showLeftShadow, setShowLeftShadow] = useState(false);
  const [showRightShadow, setShowRightShadow] = useState(false);
  const [fadeTrigger, setFadeTrigger] = useState(false);
  const [liveFollow, setLiveFollow] = useState(true);

  // ─── 3. REFS ───
  const tooltipTimeoutRef = useRef(null);
  const timelineScrollRef = useRef(null);
  const isProgrammaticScrollRef = useRef(false);
  const lastProductsRef = useRef(products);

  // ─── 4. SCADA HEIGHTS & WIDTHS CONSTANTS ───
  const HEADER1_HEIGHT = 56;
  const HEADER2_HEIGHT = 44;
  const ROW_HEIGHT = 72; // STRICT SCADA row height (72px)
  const BAR_HEIGHT = 20; // STRICT active bar height (20px)
  const WIRE_HEIGHT = 3; // STRICT passive wire height (3px)

  const safeRowHeight = Number.isFinite(ROW_HEIGHT) ? ROW_HEIGHT : 72;
  const safeHeader1Height = Number.isFinite(HEADER1_HEIGHT) ? HEADER1_HEIGHT : 56;
  const safeHeader2Height = Number.isFinite(HEADER2_HEIGHT) ? HEADER2_HEIGHT : 44;

  // ─── 5. MEMOIZED & GUARDED CALCULATIONS ───
  const safeProducts = useMemo(() => {
    return cachedProducts || products || {};
  }, [cachedProducts, products]);

  const maxTickComputed = useMemo(() => {
    try {
      const ticks = Object.values(safeProducts).flatMap(p => 
        p?.activity_history?.map(act => Number(act?.end_tick)) || []
      ).filter(t => Number.isFinite(t));
      
      const safeCurrentTick = Number.isFinite(Number(currentTick)) ? Number(currentTick) : 0;
      const maxVal = ticks.length > 0 ? Math.max(...ticks) : 0;
      const computed = Math.max(safeCurrentTick, maxVal, 20);
      return Number.isFinite(computed) ? computed : 100;
    } catch (e) {
      return 100;
    }
  }, [safeProducts, currentTick]);

  const maxTick = Number.isFinite(maxTickComputed) ? maxTickComputed : 100;

  const timelineWidth = useMemo(() => {
    const baseWidth = Number.isFinite(maxTickComputed) ? maxTickComputed : 20;
    let computedWidth = 2200;
    switch (zoomLevel) {
      case 'compact':
        computedWidth = Math.max(1200, baseWidth * 32);
        break;
      case 'detailed':
        computedWidth = Math.max(3500, baseWidth * 110);
        break;
      case 'normal':
      default:
        computedWidth = Math.max(2200, baseWidth * 62);
        break;
    }
    return Number.isFinite(computedWidth) ? computedWidth : 2200;
  }, [zoomLevel, maxTickComputed]);

  const delta = useMemo(() => {
    const maxVal = Number(tickRange?.max);
    const d = (Number.isFinite(maxVal) && maxVal > 0) ? maxVal : 100;
    return Number.isFinite(d) ? Math.max(1, d) : 100;
  }, [tickRange]);

  const gridLines = useMemo(() => {
    const lines = [];
    const maxVal = Number(tickRange?.max);
    const max = (Number.isFinite(maxVal) && maxVal > 0) ? Math.min(1000, maxVal) : 100;
    for (let i = 0; i <= max; i++) {
      lines.push(i);
    }
    return lines;
  }, [tickRange]);

  // Machine rows fixed order
  const machineRows = ['ASRS', 'AMR', 'Conveyor1', 'Cobot', 'Conveyor2'];
  const machineSubtitles = {
    ASRS: 'Storage System',
    AMR: 'Mobile Robot Unit',
    Conveyor1: 'Inflow Transfer',
    Cobot: 'Processing Unit',
    Conveyor2: 'Buffer Dispatch'
  };

  const activeRows = useMemo(() => {
    const rows = machineRows.filter(
      row => filterMachine === 'ALL' || row.toUpperCase() === filterMachine.toUpperCase()
    );
    return Array.isArray(rows) ? rows : [];
  }, [filterMachine]);

  // Prevent undefined timeline dimensions (Rule)
  const totalHeight = activeRows?.length
    ? activeRows.length * safeRowHeight
    : safeRowHeight;
  const safeTotalHeight = Number.isFinite(totalHeight) ? totalHeight : 360;

  const segmentsByMachine = useMemo(() => {
    const result = {
      ASRS: [],
      AMR: [],
      Conveyor1: [],
      Cobot: [],
      Conveyor2: [],
    };

    try {
      Object.values(safeProducts).forEach(product => {
        if (!product || !Array.isArray(product.activity_history)) return;
        product.activity_history.forEach(seg => {
          if (!seg || !seg.machine || !seg.activity) return;
          const matchedKey = Object.keys(result).find(
            k => k.toLowerCase() === seg.machine.toLowerCase()
          );
          if (matchedKey) {
            const pId = product.id || '';
            const matchProduct = filterProduct === 'ALL' || pId === filterProduct;
            const matchMachine = filterMachine === 'ALL' || seg.machine.toUpperCase() === filterMachine.toUpperCase();
            const matchSearch = pId.toLowerCase().includes(searchQuery.toLowerCase()) ||
                                seg.machine.toLowerCase().includes(searchQuery.toLowerCase()) ||
                                seg.activity.toLowerCase().includes(searchQuery.toLowerCase());
            
            const startTick = Number(seg.start_tick);
            const endTick = Number(seg.end_tick);
            const safeStartTick = Number.isFinite(startTick) ? startTick : 0;
            const safeEndTick = Number.isFinite(endTick) ? endTick : (safeStartTick + 1);
            
            const inTickRange = safeEndTick >= (tickRange?.min || 0) && safeStartTick <= (tickRange?.max || 100);

            if (matchProduct && matchMachine && matchSearch && inTickRange) {
              result[matchedKey].push({
                productId: pId,
                machine: seg.machine,
                start_tick: safeStartTick,
                end_tick: safeEndTick,
                duration: Number.isFinite(Number(seg.duration)) ? Number(seg.duration) : (safeEndTick - safeStartTick),
                activity: seg.activity,
                real_start_time: seg.real_start_time,
                real_end_time: seg.real_end_time,
                productState: product.state,
                location: product.location,
              });
            }
          }
        });
      });

      Object.keys(result).forEach(key => {
        result[key].sort((a, b) => a.start_tick - b.start_tick);
      });
    } catch (e) {
      console.error("Crash inside segmentsByMachine calculation:", e);
    }

    return result;
  }, [safeProducts, filterProduct, filterMachine, searchQuery, tickRange]);

  const snapshot = useMemo(() => {
    const t = selectedSnapshotTick;
    if (snapshots && typeof snapshots === 'object' && snapshots[t]) {
      return snapshots[t];
    }
    return {
      machines: {
        ASRS: 'EMPTY',
        AMR: 'EMPTY',
        Conveyor1: 'EMPTY',
        Cobot: 'EMPTY',
        Conveyor2: 'EMPTY',
      },
      products: {
        P1: { state: 'WAITING', location: 'ASRS' },
        P2: { state: 'WAITING', location: 'ASRS' },
        P3: { state: 'WAITING', location: 'ASRS' },
        P4: { state: 'WAITING', location: 'ASRS' },
        P5: { state: 'WAITING', location: 'ASRS' },
      },
      occupied: [],
      parallel: []
    };
  }, [selectedSnapshotTick, snapshots]);

  const productPaths = useMemo(() => {
    const paths = [];
    if (!safeProducts) return paths;
    
    Object.keys(safeProducts).forEach(pId => {
      const product = safeProducts[pId];
      if (!product || !Array.isArray(product.activity_history)) return;
      
      const history = [...product.activity_history]
        .map(act => ({
          ...act,
          start_tick: Number.isFinite(Number(act.start_tick)) ? Number(act.start_tick) : 0,
          end_tick: Number.isFinite(Number(act.end_tick)) ? Number(act.end_tick) : 0
        }))
        .sort((a, b) => a.start_tick - b.start_tick);
      
      const getRowIndex = (mName) => {
        const name = mName?.toLowerCase() || '';
        if (name.includes('asrs')) return 0;
        if (name.includes('amr')) return 1;
        if (name.includes('conveyor1')) return 2;
        if (name.includes('cobot')) return 3;
        if (name.includes('conveyor2')) return 4;
        return -1;
      };

      for (let i = 0; i < history.length - 1; i++) {
        const segA = history[i];
        const segB = history[i + 1];
        if (!segA || !segB) continue;
        
        const idxA = getRowIndex(segA.machine);
        const idxB = getRowIndex(segB.machine);
        
        if (idxA !== -1 && idxB !== -1) {
          paths.push({
            productId: pId,
            startTick: Number.isFinite(segA.end_tick) ? segA.end_tick : 0,
            endTick: Number.isFinite(segB.start_tick) ? segB.start_tick : 0,
            idxA,
            idxB,
          });
        }
      }
    });
    return paths;
  }, [safeProducts]);

  const hasSegments = useMemo(() => {
    return Object.values(segmentsByMachine).some(arr => arr.length > 0);
  }, [segmentsByMachine]);

  // ─── 6. REACT EFFECTS (Duly declared after dependency variables initialization) ───
  useEffect(() => {
    setFadeTrigger(true);
    const timer = setTimeout(() => setFadeTrigger(false), 150);
    return () => clearTimeout(timer);
  }, [selectedSnapshotTick]);

  useEffect(() => {
    setTickRange(prev => {
      const currentMax = prev?.max || 100;
      const safeMax = Number.isFinite(maxTick) ? maxTick : 100;
      return { min: 0, max: Math.max(currentMax, safeMax) };
    });
  }, [maxTick]);

  useEffect(() => {
    if (liveFollow) {
      const safeCurrentTick = Number.isFinite(Number(currentTick)) ? Number(currentTick) : 0;
      setSelectedSnapshotTick(safeCurrentTick);
    }
  }, [currentTick, liveFollow]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (timelineScrollRef.current) {
        const container = timelineScrollRef.current;
        const leftShadow = container.scrollLeft > 5;
        const rightShadow = container.scrollLeft < container.scrollWidth - container.clientWidth - 5;
        setShowLeftShadow(leftShadow);
        setShowRightShadow(rightShadow);
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [zoomLevel, delta]);

  useEffect(() => {
    lastProductsRef.current = products;
  }, [products]);

  useEffect(() => {
    if (!livePause) {
      setCachedProducts(lastProductsRef.current);
    }
  }, [products, livePause]);

  useEffect(() => {
    if (liveFollow && timelineScrollRef.current) {
      const container = timelineScrollRef.current;
      const scrollWidth = container.scrollWidth;
      const clientWidth = container.clientWidth;
      const safeDelta = Number.isFinite(delta) && delta > 0 ? delta : 100;
      const safeCurrentTick = Number.isFinite(Number(currentTick)) ? Number(currentTick) : 0;
      
      if (scrollWidth > clientWidth) {
        const tickRatio = safeCurrentTick / safeDelta;
        const scrollPosition = tickRatio * scrollWidth - clientWidth / 2;
        
        isProgrammaticScrollRef.current = true;
        container.scrollTo({
          left: Math.max(0, scrollPosition),
          behavior: 'smooth'
        });
      }
      setTimeout(() => {
        const leftShadow = container.scrollLeft > 5;
        const rightShadow = container.scrollLeft < container.scrollWidth - container.clientWidth - 5;
        setShowLeftShadow(leftShadow);
        setShowRightShadow(rightShadow);
      }, 300);
    }
  }, [currentTick, delta, liveFollow]);

  // ─── 7. INTERACTIVE & SCROLL HANDLERS ───
  const handleTimelineScroll = (e) => {
    const target = e.currentTarget;
    if (target) {
      const leftShadow = target.scrollLeft > 5;
      const rightShadow = target.scrollLeft < target.scrollWidth - target.clientWidth - 5;
      setShowLeftShadow(leftShadow);
      setShowRightShadow(rightShadow);
    }
    if (isProgrammaticScrollRef.current) {
      isProgrammaticScrollRef.current = false;
      return;
    }
    if (liveFollow) {
      setLiveFollow(false);
    }
  };

  const handleResumeLiveFollow = () => {
    setLiveFollow(true);
    const safeCurrentTick = Number.isFinite(Number(currentTick)) ? Number(currentTick) : 0;
    setSelectedSnapshotTick(safeCurrentTick);
    setSnapMarker(null);
    setSelectedSegment(null);
    
    if (timelineScrollRef.current) {
      const container = timelineScrollRef.current;
      const scrollWidth = container.scrollWidth;
      const clientWidth = container.clientWidth;
      const safeDelta = Number.isFinite(delta) && delta > 0 ? delta : 100;
      if (scrollWidth > clientWidth) {
        const tickRatio = safeCurrentTick / safeDelta;
        const scrollPosition = tickRatio * scrollWidth - clientWidth / 2;
        isProgrammaticScrollRef.current = true;
        container.scrollTo({
          left: Math.max(0, scrollPosition),
          behavior: 'smooth'
        });
      }
      setTimeout(() => {
        const leftShadow = container.scrollLeft > 5;
        const rightShadow = container.scrollLeft < container.scrollWidth - container.clientWidth - 5;
        setShowLeftShadow(leftShadow);
        setShowRightShadow(rightShadow);
      }, 300);
    }
  };

  const handleExport = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(safeProducts, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `smart_factory_analytics_tick_${currentTick || 0}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const isActiveActivity = (act) => {
    if (!act) return false;
    const a = act.toUpperCase();
    if (a.includes('WAIT') || a.includes('HOLD') || a.includes('READY') || a.includes('IDLE') || a.includes('EMPTY') || a.includes('STALLED')) {
      return false;
    }
    return true;
  };

  const getOperationIcon = (activity) => {
    const act = activity?.toUpperCase() || '';
    if (act.includes('PROCESSING') || act.includes('PROCES')) return '⚙';
    if (act.includes('TRANSFER') || act.includes('RECEIV') || act.includes('HAND')) return '⇄';
    if (act.includes('MOVING') || act.includes('MOVE')) return '⬈';
    if (act.includes('HOLD') || act.includes('STALL')) return '⬤';
    return '⬚';
  };

  const getStateColorClass = (state) => {
    const s = state?.toUpperCase() || '';
    if (s.includes('PROCESSING') || s.includes('PROCES')) return 'text-[#8B5CF6]';
    if (s.includes('MOVING') || s.includes('MOVE')) return 'text-[#06B6D4]';
    if (s.includes('TRANSFER') || s.includes('RECEIV') || s.includes('HAND')) return 'text-[#F97316]';
    if (s.includes('HOLD') || s.includes('STALL')) return 'text-[#EAB308]';
    if (s.includes('COMPLETED') || s.includes('FINISHED') || s.includes('STORED')) return 'text-[#10B981]';
    return 'text-[#64748B]'; // Slate for IDLE / EMPTY
  };

  const getProductDotColor = (pId) => {
    switch (pId?.toUpperCase()) {
      case 'P1': return '#FFFFFF'; // White
      case 'P2': return '#EAB308'; // Yellow
      case 'P3': return '#EC4899'; // Pink
      case 'P4': return '#84CC16'; // Lime
      case 'P5': return '#EF4444'; // Red
      default: return '#64748B';
    }
  };

  const hexToRgb = (hex) => {
    try {
      const bigint = parseInt(hex.replace('#', ''), 16);
      const r = (bigint >> 16) & 255;
      const g = (bigint >> 8) & 255;
      const b = bigint & 255;
      return `${r}, ${g}, ${b}`;
    } catch(e) {
      return '100, 116, 139';
    }
  };

  const handleMouseEnterSegment = (seg, e) => {
    if (!ENABLE_TOOLTIP_RENDERING) return;
    if (tooltipTimeoutRef.current) clearTimeout(tooltipTimeoutRef.current);
    setHoveredProductId(seg.productId);
    
    if (e?.currentTarget) {
      const rect = e.currentTarget.getBoundingClientRect();
      const rawX = rect.left + rect.width / 2;
      const rawY = rect.top - 85; // Float 85px centered above segment
      
      const tooltipX = Number.isFinite(rawX) ? rawX : 0;
      const tooltipY = Number.isFinite(rawY) ? rawY : 0;
      
      tooltipTimeoutRef.current = setTimeout(() => {
        setHoveredSegment(seg);
        setTooltipPos({ x: tooltipX, y: tooltipY });
      }, 120);
    }
  };

  const handleMouseLeaveSegment = () => {
    if (tooltipTimeoutRef.current) clearTimeout(tooltipTimeoutRef.current);
    setHoveredSegment(null);
    setHoveredProductId(null);
  };

  // ─── 8. COMPONENTS RENDER ───
  return (
    <div 
      className="flex flex-col gap-0 w-full text-left border border-[rgba(255,255,255,0.06)] bg-[rgba(4,6,10,0.98)] rounded-[12px] overflow-hidden shadow-2xl" 
    >

      {/* ═══ TOP TOOLBAR (Height strictly 56px, single row, no floating widgets) ═══ */}
      <div
        className="w-full flex items-center justify-between gap-[12px] select-none flex-shrink-0 border-b border-white/[0.06] bg-[rgba(6,8,12,0.95)]"
        style={{
          height: '56px',
          minHeight: '56px',
          padding: '10px 20px',
        }}
      >
        {/* LEFT: Search */}
        <div className="relative flex-shrink-0" style={{ width: '220px', minWidth: '220px' }}>
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
          <input
            type="text"
            placeholder="SEARCH PLAYBACK STATE..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 text-[10px] font-mono font-bold uppercase tracking-wider outline-none placeholder-slate-600 text-slate-300 bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.06)] rounded-[8px]"
            style={{ height: '34px' }}
          />
        </div>

        {/* CENTER: Zoom segmented buttons */}
        <div className="flex bg-[rgba(255,255,255,0.015)] border border-[rgba(255,255,255,0.06)] p-0.5 rounded-lg select-none font-mono flex-shrink-0">
          {['compact', 'normal', 'detailed'].map((lvl) => (
            <button
              key={lvl}
              onClick={() => setZoomLevel(lvl)}
              className={`px-2.5 py-1 rounded-md text-[9px] font-black tracking-wider transition-all duration-200 uppercase ${
                zoomLevel === lvl 
                  ? 'bg-[#00F2FE] text-black shadow-[0_0_8px_rgba(0,242,254,0.35)]' 
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>

        {/* RIGHT: Filters + Playback Controls */}
        <div className="flex items-center gap-[12px] flex-shrink-0">
          {/* Product & Machine Filters */}
          <select
            value={filterProduct}
            onChange={(e) => setFilterProduct(e.target.value)}
            className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-300 px-2.5 py-1 rounded-lg outline-none bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.06)] flex-shrink-0 cursor-pointer"
          >
            <option value="ALL">ALL PRODUCTS</option>
            <option value="P1">P1 Overview</option>
            <option value="P2">P2 Overview</option>
            <option value="P3">P3 Overview</option>
            <option value="P4">P4 Overview</option>
            <option value="P5">P5 Overview</option>
          </select>

          <select
            value={filterMachine}
            onChange={(e) => setFilterMachine(e.target.value)}
            className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-300 px-2.5 py-1 rounded-lg outline-none bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.06)] flex-shrink-0 cursor-pointer"
          >
            <option value="ALL">ALL STATIONS</option>
            <option value="ASRS">ASRS SYSTEM</option>
            <option value="AMR">AMR UNIT</option>
            <option value="CONVEYOR1">CONVEYOR C1</option>
            <option value="COBOT">COBOT STATION</option>
            <option value="CONVEYOR2">CONVEYOR C2</option>
          </select>

          <div className="w-px h-4 bg-slate-800 flex-shrink-0" />

          {/* Live Play controls */}
          <button
            onClick={() => setLivePause(!livePause)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold font-mono uppercase tracking-wider transition-all flex-shrink-0"
            style={{
              background: livePause ? 'rgba(245,158,11,0.08)' : 'rgba(255,255,255,0.02)',
              border: livePause ? '1px solid rgba(245,158,11,0.35)' : '1px solid rgba(255,255,255,0.05)',
              color: livePause ? '#F59E0B' : '#94A3B8',
            }}
          >
            {livePause ? <Play className="w-2.5 h-2.5" /> : <Pause className="w-2.5 h-2.5" />}
            {livePause ? 'Paused' : 'Active'}
          </button>

          {/* Jump to Live Button */}
          <button
            onClick={handleResumeLiveFollow}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold font-mono uppercase tracking-wider transition-all flex-shrink-0"
            style={{
              background: 'rgba(6,182,212,0.08)',
              border: '1px solid rgba(6,182,212,0.35)',
              color: '#06B6D4',
            }}
          >
            JUMP TO LIVE
          </button>

          {/* Export Button */}
          <button
            onClick={handleExport}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold font-mono uppercase tracking-wider transition-all flex-shrink-0 border"
            style={{ background: 'rgba(255,255,255,0.02)', borderColor: 'rgba(255,255,255,0.05)', color: '#94A3B8' }}
            onMouseEnter={e => { e.currentTarget.style.background='rgba(16,185,129,0.08)'; e.currentTarget.style.color='#10B981'; e.currentTarget.style.borderColor='rgba(16,185,129,0.3)'; }}
            onMouseLeave={e => { e.currentTarget.style.background='rgba(255,255,255,0.02)'; e.currentTarget.style.color='#94A3B8'; e.currentTarget.style.borderColor='rgba(255,255,255,0.05)'; }}
          >
            Export
          </button>
        </div>
      </div>

      {/* ═══ MAIN GANTT EXPLORER AREA (Flat SCADA display grid, connected layout) ═══ */}
      <div className="w-full flex-grow relative overflow-hidden" style={{ minHeight: '520px' }}>
        <div 
          className="relative select-none" 
          style={{ 
            height: '100%',
            display: 'grid',
            gridTemplateColumns: '220px minmax(0, 1fr)', // FIXED 220px sticky machine labels panel
            backgroundColor: 'rgba(4,6,10,0.98)',
            overflowY: 'auto',
            overflowX: 'hidden'
          }}
        >

          {/* ── ZONE 1 — LEFT MACHINE PANEL (Sticky fixed 220px, aligned vertical indices) ── */}
          <div 
            className="flex flex-col select-none flex-shrink-0 z-20"
            style={{ 
              width: '220px', 
              borderRight: '1px solid rgba(255,255,255,0.06)',
              backgroundColor: 'rgba(4,6,10,1.0)' 
            }}
          >
            {/* Header ruler spacer */}
            <div
              className="flex items-center justify-start px-4 flex-shrink-0 border-b border-[rgba(255,255,255,0.06)]"
              style={{ 
                height: `${safeHeader1Height}px`, 
                background: 'rgba(2,3,6,0.99)', 
                position: 'sticky',
                top: 0,
                zIndex: 22
              }}
            >
              <span className="text-[15px] font-black font-mono uppercase tracking-[0.2em] text-[#00F2FE]">STATIONS</span>
            </div>

            {/* Header ruler ticks spacing spacer */}
            <div 
              className="flex-shrink-0 border-b border-[rgba(255,255,255,0.06)]" 
              style={{ 
                height: `${safeHeader2Height}px`, 
                background: 'rgba(2,3,6,0.95)', 
                position: 'sticky',
                top: `${safeHeader1Height}px`,
                zIndex: 22
              }} 
            />

            {/* Station label index blocks */}
            <div className="flex flex-col gap-[24px]">
              {activeRows.map((row, rowIndex) => {
                const color = getMachineColor(row);
                const segments = segmentsByMachine[row] || [];
                const isActive = Array.isArray(segments) && segments.some(
                  s => s && (currentTick || 0) >= Number(s.start_tick || 0) && (currentTick || 0) <= Number(s.end_tick || 0)
                );
                const isHovered = hoveredRow === row;

                return (
                  <div
                    key={row}
                    onMouseEnter={() => setHoveredRow(row)}
                    onMouseLeave={() => setHoveredRow(null)}
                    className="gantt-machine-lane flex-shrink-0 flex items-center px-4 transition-colors duration-150 hover:bg-white/[0.03]"
                    style={{ 
                      height: `${safeRowHeight}px`, 
                      background: rowIndex % 2 === 0 
                        ? 'rgba(255,255,255,0.02)' 
                        : 'rgba(255,255,255,0.005)',
                      borderLeft: `3px solid ${isHovered ? color : 'transparent'}`,
                      borderBottom: '1px solid rgba(255,255,255,0.05)',
                      borderTop: '1px solid rgba(255,255,255,0.02)',
                    }}
                  >
                    <div className="flex flex-col justify-center h-full w-full py-2 text-left min-w-0">
                      <span className="text-[13px] font-bold text-white uppercase tracking-wide leading-tight truncate">
                        {row === 'Conveyor1' ? 'Conveyor C1' : row === 'Conveyor2' ? 'Conveyor C2' : row}
                      </span>
                      <div className="flex items-center gap-1.5 mt-0.5 leading-none">
                        <span 
                          className="text-[11px] font-black font-mono uppercase tracking-wider"
                          style={{ color: isActive ? '#05FFC4' : '#64748B' }}
                        >
                          ● {isActive ? 'ACTIVE' : 'IDLE'}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium font-mono tracking-wider text-slate-500 uppercase leading-none mt-1.5 truncate">
                        {machineSubtitles[row] || 'STATION UNIT'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── ZONE 2 — TIMELINE MATRIX (Clean scrollable timeline matrix, smooth horizontal scroll) ── */}
          <div
            ref={timelineScrollRef}
            onScroll={handleTimelineScroll}
            className="gantt-timeline-area custom-scrollbar flex-grow overflow-x-auto relative z-10 scroll-smooth"
            style={{ background: 'rgba(1,2,4,0.99)' }}
            onClick={(e) => {
              if (e.target.closest('.cursor-pointer') || e.target.closest('.snap-popup')) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const scrollLeft = e.currentTarget.scrollLeft;
              
              const clickXInContent = e.clientX - rect.left + scrollLeft;
              const safeTimelineWidth = Number.isFinite(timelineWidth) && timelineWidth > 0 ? timelineWidth : 2200;
              const f = (clickXInContent - 24) / safeTimelineWidth;
              const safeDelta = Number.isFinite(delta) && delta > 0 ? delta : 100;
              const clickedTick = Math.max(0, Math.min(tickRange.max || 100, Math.round(f * safeDelta)));
              
              setSelectedSnapshotTick(Number.isFinite(clickedTick) ? clickedTick : 0);
              setSnapMarker({ tick: Number.isFinite(clickedTick) ? clickedTick : 0 });
              setSelectedSegment(null);
            }}
          >
            <div className="relative flex flex-col" style={{ minWidth: `${(Number.isFinite(timelineWidth) ? timelineWidth : 2200) + 48}px`, display: 'flex', flexDirection: 'column' }}>

              {/* ── HEADER ROW 1: Playhead State Info Tag (STACKED VERTICALLY ON THE LEFT) ── */}
              <div
                className="flex items-center justify-between px-5 flex-shrink-0 border-b border-[rgba(255,255,255,0.06)]"
                style={{ 
                  height: `${safeHeader1Height}px`, 
                  background: 'rgba(2,3,6,0.99)', 
                  position: 'sticky',
                  top: 0,
                  zIndex: 20
                }}
              >
                <div className="flex flex-col gap-0.5 leading-tight font-mono text-[11px] text-slate-400 select-none text-left">
                  <div>SCALE: <span className="text-white font-bold">{zoomLevel.toUpperCase()}</span></div>
                  <div>RANGE: <span className="text-white font-bold">T+0 → T+{maxTick}</span></div>
                  <div className="text-[#00F2FE] font-extrabold tracking-wider">NOW • T+{currentTick || 0}</div>
                </div>
              </div>

              {/* ── HEADER ROW 2: Ticks Scale Ruler (STICKY TOP) ── */}
              <div
                className="relative flex-shrink-0 flex items-end pb-2 border-b border-[rgba(255,255,255,0.06)]"
                style={{ 
                  height: `${safeHeader2Height}px`, 
                  background: 'rgba(2,3,6,0.95)', 
                  position: 'sticky',
                  top: `${safeHeader1Height}px`,
                  zIndex: 20
                }}
              >
                <div className="absolute inset-x-0 bottom-2" style={{ left: '24px', right: '24px', height: '18px' }}>
                  {(Array.isArray(gridLines) ? gridLines : []).map((tick) => {
                    const isMajor = tick % 5 === 0;
                    const safeDelta = Number.isFinite(delta) && delta > 0 ? delta : 100;
                    const leftPosVal = (tick / safeDelta) * 100;
                    const leftPos = Number.isFinite(leftPosVal) ? leftPosVal : 0;
                    return (
                      <div
                        key={tick}
                        className="absolute flex flex-col items-center"
                        style={{ left: `${leftPos}%`, bottom: '0px' }}
                      >
                        <div 
                          style={{ 
                            width: '1px', 
                            height: isMajor ? '8px' : '4px', 
                            background: isMajor ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.1)', 
                            marginBottom: '2px' 
                          }} 
                        />
                        {isMajor && (
                          <span
                            className="font-mono font-bold select-none text-[11px]"
                            style={{ color: '#64748B', transform: 'translateX(-50%)', display: 'block' }}
                          >
                            T+{tick}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* ── Dynamic grid lines of minor/major density opacities ── */}
              <div className="absolute inset-0 pointer-events-none z-0" style={{ top: `${safeHeader1Height + safeHeader2Height}px`, left: '24px', right: '24px' }}>
                {(Array.isArray(gridLines) ? gridLines : []).map((tick) => {
                  const safeDelta = Number.isFinite(delta) && delta > 0 ? delta : 100;
                  const leftPosVal = (tick / safeDelta) * 100;
                  const leftPos = Number.isFinite(leftPosVal) ? leftPosVal : 0;
                  const isMajor = tick % 5 === 0;
                  return (
                    <div
                      key={tick}
                      className="absolute top-0 bottom-0"
                      style={{ 
                        left: `${leftPos}%`, 
                        width: '1px', 
                        background: isMajor ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.03)'
                      }}
                    />
                  );
                })}
              </div>

              {/* ── Diagonal Dashed Same-Product Continuity Wire Layer ── */}
              <svg 
                className="absolute pointer-events-none z-0" 
                style={{ 
                  left: '24px',
                  width: `${Number.isFinite(timelineWidth) ? timelineWidth : 2200}px`, 
                  top: `${safeHeader1Height + safeHeader2Height}px`,
                  height: `${safeTotalHeight}px` 
                }}
              >
                {productPaths.map((path, pathIdx) => {
                  const safeDelta = Number.isFinite(delta) && delta > 0 ? delta : 100;
                  const safeTimelineWidth = Number.isFinite(timelineWidth) ? timelineWidth : 2200;
                  
                  const rawX1 = (Number(path.startTick) / safeDelta) * safeTimelineWidth;
                  const rawX2 = (Number(path.endTick) / safeDelta) * safeTimelineWidth;
                  
                  const x1 = Number.isFinite(rawX1) ? rawX1 : 0;
                  const x2 = Number.isFinite(rawX2) ? rawX2 : 0;
                  
                  const y1 = path.idxA * (safeRowHeight + 24) + safeRowHeight / 2;
                  const y2 = path.idxB * (safeRowHeight + 24) + safeRowHeight / 2;
                  
                  const safeY1 = Number.isFinite(y1) ? y1 : 0;
                  const safeY2 = Number.isFinite(y2) ? y2 : 0;
                  
                  const isJourneyTraced = hoveredProductId !== null;
                  const isTargetProduct = hoveredProductId === path.productId;
                  
                  let strokeOpacity = 0.14; // Base normal opacity
                  if (isJourneyTraced) {
                     strokeOpacity = isTargetProduct ? 0.45 : 0.02; // DIMMED OR HOVERED
                  }
                  
                  const color = getProductDotColor(path.productId);
                  
                  return (
                    <line
                      key={pathIdx}
                      x1={x1}
                      y1={safeY1}
                      x2={x2}
                      y2={safeY2}
                      stroke={color}
                      strokeWidth="1.2"
                      strokeDasharray="4 4"
                      opacity={strokeOpacity}
                      style={{ transition: 'opacity 180ms cubic-bezier(0.4, 0, 0.2, 1)' }}
                    />
                  );
                })}
              </svg>

              {/* ── Selected Snap Marker line ── */}
              {snapMarker && snapMarker.tick <= (tickRange?.max || 100) && (
                <div
                  className="absolute z-20 pointer-events-none top-0 bottom-0"
                  style={{
                    left: '24px',
                    right: '24px',
                    top: `${safeHeader1Height + safeHeader2Height}px`
                  }}
                >
                  <div
                    className="absolute top-0 bottom-0 border-l border-cyan-400/40"
                    style={{
                      left: `${Number.isFinite(snapMarker.tick) && Number.isFinite(delta) && delta > 0 ? (Number(snapMarker.tick) / Number(delta)) * 100 : 0}%`,
                      transition: 'left 150ms ease-out'
                    }}
                  >
                    <div 
                      className="absolute -translate-x-1/2 bg-cyan-950/95 text-cyan-400 border border-cyan-500/30 font-mono font-extrabold text-[11px] px-1.5 py-0.5 rounded shadow-[0_2px_8px_rgba(0,0,0,0.8)] uppercase whitespace-nowrap"
                      style={{ top: '6px' }}
                    >
                      ▼ SNAPSHOT @ T+{snapMarker.tick}
                    </div>
                  </div>
                </div>
              )}

              {/* ── Playhead Cursor smooth cyan line ── */}
              {ENABLE_PLAYHEAD_OVERLAY && Number.isFinite(currentTick) && currentTick <= (tickRange?.max || 100) && (
                <div
                  className="absolute z-20 pointer-events-none top-0 bottom-0"
                  style={{
                    left: '24px',
                    right: '24px',
                    top: `${safeHeader1Height + safeHeader2Height}px`
                  }}
                >
                  <div
                    className="absolute top-0 bottom-0"
                    style={{
                      left: `${Number.isFinite(delta) && delta > 0 ? (currentTick / delta) * 100 : 0}%`,
                      width: '2px',
                      background: '#00F2FE',
                      boxShadow: '0 0 8px #00F2FE',
                      transition: 'left 280ms cubic-bezier(0.4, 0, 0.2, 1)',
                    }}
                  >
                    <div 
                      className="absolute -translate-x-1/2 bg-cyan-950/95 text-[#00F2FE] border border-cyan-500/30 font-mono font-extrabold text-[11px] px-1.5 py-0.5 rounded shadow-[0_2px_8px_rgba(0,0,0,0.8)] uppercase whitespace-nowrap"
                      style={{ top: '6px' }}
                    >
                      CURRENT TICK: T+{currentTick}
                    </div>
                  </div>
                </div>
              )}

              {/* ── Machine Activity Lanes ── */}
              <div className="flex flex-col z-10 relative gap-[24px]">
                {activeRows.map((row, rowIndex) => {
                  const segments = segmentsByMachine[row] || [];
                  const color = getMachineColor(row);

                  const tickWidth = zoomLevel === 'compact' ? 32 : zoomLevel === 'detailed' ? 110 : 62;

                  return (
                    <div
                      key={row}
                      onMouseEnter={() => setHoveredRow(row)}
                      onMouseLeave={() => setHoveredRow(null)}
                      className="gantt-machine-lane relative flex-shrink-0 w-full transition-colors duration-150 border-b border-[rgba(255,255,255,0.05)] border-t border-[rgba(255,255,255,0.02)] hover:bg-white/[0.03]"
                      style={{
                        height: `${safeRowHeight}px`,
                        background: rowIndex % 2 === 0 
                          ? 'rgba(255,255,255,0.02)' 
                          : 'rgba(255,255,255,0.005)',
                      }}
                    >
                      {/* Timeline inner lane wrapper with 24px left/right margins */}
                      <div className="absolute inset-0" style={{ left: '24px', right: '24px' }}>
                        {/* Constant machine center lane wire */}
                        <div
                          className="absolute left-0 right-0 pointer-events-none"
                          style={{
                            top: '50%',
                            transform: 'translateY(-50%)',
                            height: '1px',
                            background: color,
                            opacity: 0.18
                          }}
                        />
                        
                        {(Array.isArray(segments) ? segments : []).map((seg, index) => {
                          if (!seg) return null;
                          const st = Number(seg.start_tick || 0);
                          const et = Number(seg.end_tick || st + 1);
                          const safeDelta = Math.max(1, delta || 1);
                          
                          const rawLp = (st / safeDelta) * 100;
                          const rawWp = ((et - st) / safeDelta) * 100;
                          
                          const lp = Number.isFinite(rawLp) ? Math.max(0, Math.min(100, rawLp)) : 0;
                          const wp = Number.isFinite(rawWp) ? Math.max(0.1, Math.min(100, rawWp)) : 10;
                          
                          const activeMode = isActiveActivity(seg.activity);
                          const dotColor = getProductDotColor(seg.productId);

                          const isJourneyTraced = hoveredProductId !== null;
                          const isTargetProduct = hoveredProductId === seg.productId;
                          const isSelected = selectedSegment === seg;
                          const isDimmed = isJourneyTraced && !isTargetProduct && !isSelected;

                          const segmentPxWidthVal = (et - st) * tickWidth;
                          const segmentPxWidth = Number.isFinite(segmentPxWidthVal) ? segmentPxWidthVal : 0;

                          if (!activeMode) {
                            return (
                              <div
                                key={index}
                                onMouseEnter={(e) => handleMouseEnterSegment(seg, e)}
                                onMouseLeave={handleMouseLeaveSegment}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const snapTick = Number(seg.start_tick || 0);
                                  setSelectedSnapshotTick(snapTick);
                                  setSnapMarker({ tick: snapTick });
                                  setSelectedSegment(seg);
                                }}
                                className="absolute cursor-pointer select-none"
                                style={{
                                  left: `${lp}%`,
                                  width: `${wp}%`,
                                  top: 'calc(50% - 1.5px)',
                                  height: `${WIRE_HEIGHT}px`,
                                  paddingLeft: '3px',
                                  paddingRight: '3px',
                                  opacity: isSelected ? 1.0 : isDimmed ? 0.08 : 0.28,
                                  transition: 'opacity 180ms cubic-bezier(0.4, 0, 0.2, 1)'
                                }}
                              >
                                <div 
                                  className="w-full h-full rounded-[1px] transition-all duration-150"
                                  style={{
                                    background: color,
                                    border: isSelected ? '1px solid #00F2FE' : 'none',
                                    boxShadow: isSelected ? '0 0 0 1px #00F2FE' : 'none',
                                  }}
                                />
                              </div>
                            );
                          }

                          const rgb = hexToRgb(color);
                          const opacityVal = isSelected ? 1.0 : isDimmed ? 0.25 : 1.0;
                          const showLabel = segmentPxWidth >= 36;

                          return (
                            <div
                              key={index}
                              onMouseEnter={(e) => handleMouseEnterSegment(seg, e)}
                              onMouseLeave={handleMouseLeaveSegment}
                              onClick={(e) => {
                                e.stopPropagation();
                                const snapTick = Number(seg.start_tick || 0);
                                setSelectedSnapshotTick(snapTick);
                                setSnapMarker({ tick: snapTick });
                                setSelectedSegment(seg);
                              }}
                              className="absolute cursor-pointer select-none"
                              style={{
                                left: `${lp}%`,
                                width: `${wp}%`,
                                top: 'calc(50% - 10px)',
                                height: '20px',
                                paddingLeft: '3px',
                                paddingRight: '3px',
                                opacity: opacityVal, 
                                transition: 'opacity 180ms cubic-bezier(0.4, 0, 0.2, 1)'
                              }}
                            >
                              <div
                                className="gantt-task-bar w-full h-full flex items-center overflow-hidden px-2 rounded-[4px] border transition-all duration-150"
                                style={{
                                  background: `linear-gradient(180deg, rgba(${rgb}, 0.35) 0%, rgba(${rgb}, 0.15) 100%)`,
                                  borderColor: isSelected ? '#00F2FE' : `rgba(${rgb}, 0.45)`,
                                  boxShadow: isSelected 
                                    ? '0 0 0 1px #00F2FE' 
                                    : isDimmed 
                                      ? 'none' 
                                      : `0 1px 4px rgba(${rgb}, 0.12)`,
                                }}
                              >
                                <div className="flex items-center justify-center gap-1 overflow-hidden w-full font-mono text-[11px] font-bold text-white select-none whitespace-nowrap truncate overflow-ellipsis">
                                  <span 
                                    className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                                    style={{ 
                                      backgroundColor: dotColor, 
                                      boxShadow: `0 0 4px ${dotColor}` 
                                    }}
                                  />
                                  {showLabel && <span className="truncate whitespace-nowrap overflow-hidden leading-none text-[11px]">{seg.productId}</span>}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

            </div>
          </div>

          {/* ── Dynamic Scroll Shadow Overlays ── */}
          {ENABLE_SCROLL_SHADOWS && showLeftShadow && (
            <div 
              className="absolute top-0 bottom-0 pointer-events-none z-30" 
              style={{ 
                left: '220px', 
                width: '32px', 
                background: 'linear-gradient(90deg, rgba(4,6,10,0.9) 0%, transparent 100%)' 
              }} 
            />
          )}
          {ENABLE_SCROLL_SHADOWS && showRightShadow && (
            <div 
              className="absolute top-0 bottom-0 pointer-events-none z-30" 
              style={{ 
                right: 0, 
                width: '32px', 
                background: 'linear-gradient(270deg, rgba(4,6,10,0.9) 0%, transparent 100%)' 
              }} 
            />
          )}

        </div>
      </div>

      {/* ═══ ZONE 3 — FIXED BOTTOM SNAPSHOT INSPECTOR (Docked, high contrast flat visual layout) ═══ */}
      <div 
        className="w-full flex-shrink-0 bg-[rgba(4,6,10,1.0)] flex flex-col select-none border-t border-t-white/[0.08]"
        style={{ 
          height: '240px', 
          minHeight: '240px',
          padding: '16px 20px 20px 20px',
        }}
      >
        {/* Title bar */}
        <div className="text-[11px] font-black text-[#00F2FE] font-mono tracking-[0.2em] border-b border-[rgba(255,255,255,0.06)] pb-2 mb-4 flex justify-between items-center text-left">
          <span className="text-[15px] font-black text-white/95">SNAPSHOT FORENSICS AT T+{selectedSnapshotTick}</span>
          <span className="text-[11px] text-slate-500 font-bold uppercase font-mono">SCADA INDUSTRIAL PRODUCTION HISTORIAN DEVICE</span>
        </div>

        {/* 3-Column Grid split strictly to (24% Left, 46% Center, 30% Right) */}
        <div 
          className={`grid gap-8 flex-grow h-[150px] overflow-hidden items-stretch text-left transition-opacity duration-150 ${
            fadeTrigger ? 'opacity-40' : 'opacity-100'
          }`}
          style={{ display: 'grid', gridTemplateColumns: '24% 46% 30%', overflowX: 'hidden' }}
        >
          
          {/* COLUMN 1: Factory Status (24%) */}
          <div className="flex flex-col gap-3 justify-start pr-4 border-r border-[rgba(255,255,255,0.04)] overflow-hidden">
            <span className="text-[15px] font-bold text-white uppercase tracking-wider block font-mono">Factory Status</span>
            <div className="flex flex-col gap-2 font-mono text-[12px] text-slate-400">
              <div className="flex justify-between border-b border-white/[0.02] pb-1">
                <span className="text-slate-500 font-bold uppercase">Inspect Tick</span>
                <span className="text-[#00F2FE] font-bold">T+{selectedSnapshotTick} / T+{maxTick}</span>
              </div>
              <div className="flex justify-between border-b border-white/[0.02] pb-1">
                <span className="text-slate-500 font-bold uppercase">Progress</span>
                <span className="text-[#05FFC4] font-bold">{Math.round((selectedSnapshotTick / Math.max(1, maxTick)) * 100)}%</span>
              </div>
              <div className="flex justify-between border-b border-white/[0.02] pb-1 truncate">
                <span className="text-slate-500 font-bold uppercase">Bottleneck</span>
                <span className="text-[#FF6C40] font-bold uppercase truncate animate-pulse">
                  {Array.isArray(snapshot?.occupied) && snapshot.occupied.length > 0 ? snapshot.occupied.join(', ') : 'NONE'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-bold uppercase">System State</span>
                <span className="text-[#05FFC4] font-bold uppercase">
                  {Array.isArray(snapshot?.occupied) && snapshot.occupied.length > 0 ? 'LOADED' : 'READY'}
                </span>
              </div>
            </div>
          </div>

          {/* COLUMN 2: Machine States (46% Dominant Column, strictly formatted monospaced table) */}
          <div className="flex flex-col gap-3 justify-start px-2 border-r border-[rgba(255,255,255,0.04)] overflow-hidden">
            <span className="text-[15px] font-bold text-white uppercase tracking-wider block font-mono">Machine States</span>
            <div className="flex flex-col gap-1 overflow-y-auto custom-scrollbar flex-grow pr-1">
              {['ASRS', 'AMR', 'Conveyor1', 'Cobot', 'Conveyor2'].map(mName => {
                const mObj = snapshot?.machines?.[mName];
                const stateText = (typeof mObj === 'string' ? mObj : mObj?.state || mObj || 'IDLE')
                  .replace(/_PRODUCT/g, '')
                  .replace(/_FROM_AMR/g, '')
                  .replace(/COMPLETED_PRODUCT/g, 'COMPLETED')
                  .toUpperCase();
                const prodId = typeof mObj === 'object' && mObj?.current_product_id ? mObj.current_product_id : '';
                
                const compactName = mName === 'Conveyor1' ? 'C1' : mName === 'Conveyor2' ? 'C2' : mName.toUpperCase();
                const displayState = prodId ? `${stateText} ${prodId}` : stateText;
                const color = getMachineColor(mName);

                return (
                  <div key={mName} className="flex items-center font-mono text-[12px] py-0.5 leading-tight select-none">
                    <span className="w-16 font-bold text-left" style={{ color: color }}>{compactName}</span>
                    <span className="text-slate-500 font-black mx-2">:</span>
                    <span className={`font-bold text-slate-300 ${getStateColorClass(stateText)}`}>{displayState}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* COLUMN 3: Product Journeys (30% Spacing alignment grid) */}
          <div className="flex flex-col gap-3 justify-start pl-4 overflow-hidden">
            <span className="text-[15px] font-bold text-white uppercase tracking-wider block font-mono">Product Journeys</span>
            <div className="flex flex-col gap-1 overflow-y-auto custom-scrollbar flex-grow pr-1">
              {['P1', 'P2', 'P3', 'P4', 'P5'].map(pId => {
                const pInfo = snapshot?.products?.[pId] || { state: 'WAITING', location: 'ASRS' };
                const loc = pInfo?.location || 'ASRS';
                const state = pInfo?.state || 'WAITING';
                
                const isFinished = state === 'FINISHED' || loc === 'FINISHED';
                const isWaiting = state === 'WAITING' || loc === 'WAITING';
                const compactLoc = loc === 'Conveyor1' ? 'C1' : loc === 'Conveyor2' ? 'C2' : loc.toUpperCase();
                const displayDest = isFinished ? 'FINISHED' : isWaiting ? 'WAITING' : compactLoc;
                const destColor = isFinished ? 'text-[#84CC16]' : isWaiting ? 'text-[#94A3B8]' : getMachineColor(loc);

                return (
                  <div key={pId} className="flex items-center gap-2 font-mono text-[12px] py-1 select-none">
                    <span className="w-8 font-bold text-slate-300">{pId}</span>
                    <span className="text-slate-650 font-extrabold">→</span>
                    <span className={`font-bold ${destColor}`}>{displayDest}</span>
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      </div>

      {/* ═══ MINIMAL ABSOLUTE HOVER TOOLTIP ENGINE (Viewport Clamped, delayed, centered above segment) ═══ */}
      {ENABLE_TOOLTIP_RENDERING && hoveredSegment && (
        <div 
          className="fixed z-50 pointer-events-none bg-[#090D16] border border-slate-800 px-3 py-2.5 rounded-md text-left select-none text-[11px] font-mono shadow-[0_4px_20px_rgba(0,0,0,0.8)] flex flex-col gap-1"
          style={{ 
            left: `${Math.max(10, Math.min(window.innerWidth - 220, tooltipPos.x - 100))}px`, 
            top: `${Math.max(70, tooltipPos.y)}px`,
            borderLeftWidth: '3px',
            borderLeftColor: getMachineColor(hoveredSegment.machine),
            animation: 'fadeIn 80ms ease-out forwards'
          }}
        >
          <div className="font-bold text-white text-[11px]">Product: {hoveredSegment.productId}</div>
          <div className="text-slate-300 text-[11px]">Operation: {hoveredSegment.activity.replace(/_/g, ' ').toUpperCase()}</div>
          <div className="text-slate-400 text-[11px]">Machine: {hoveredSegment.machine.toUpperCase()}</div>
          <div className="text-slate-500 text-[11px]">Duration: {hoveredSegment.duration} ticks</div>
          <div className="text-[#05FFC4] font-semibold text-[11px]">Tick Range: T+{hoveredSegment.start_tick} → T+{hoveredSegment.end_tick}</div>
        </div>
      )}

    </div>
  );
}

/**
 * MODULE 2: TIMELINE VIEW PAGE (Strict badge colors & badge icons)
 */
export function EventTimelinePage({ products }) {
  const [selectedProduct, setSelectedProduct] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [pauseAutoScroll, setPauseAutoScroll] = useState(false);

  // Helper to map raw simulator states into clean operations
  const getMappedActivity = (machine, activity) => {
    const m = machine?.toUpperCase();
    const act = activity?.toUpperCase() || '';

    if (m === 'ASRS') {
      if (act.includes('PREPARING') || act.includes('PREPARE')) return 'PREPARE';
      if (act.includes('STORING') || act.includes('FINISHED') || act.includes('STORE')) return 'STORE PRODUCT';
      if (act.includes('READY')) return 'READY FOR PICKUP';
    }
    if (m === 'AMR') {
      if (act.includes('PICKING') || act.includes('PICK')) return 'PICK PRODUCT';
      if (act.includes('MOVING_TO_CONVEYOR1') || act.includes('CONVEYOR1')) return 'MOVE TO C1';
      if (act.includes('MOVING_TO_CONVEYOR2') || act.includes('CONVEYOR2')) return 'MOVE TO C2';
      if (act.includes('RETURNING') || act.includes('RETURN')) return 'RETURN TO ASRS';
    }
    if (m === 'CONVEYOR1' || m === 'C1') {
      if (act.includes('RECEIVING') || act.includes('RECEIVE') || act.includes('HOLDING') || act.includes('PRODUCT')) return 'RECEIVE PRODUCT';
    }
    if (m === 'COBOT') {
      if (act.includes('PROCESSING') || act.includes('PROCESS')) return 'PROCESSING';
      if (act.includes('SENDING') || act.includes('SEND') || act.includes('TRANSFER')) return 'SEND TO C2';
      if (act.includes('RECEIVING') || act.includes('RECEIVE')) return 'RECEIVE FROM C1';
    }
    if (m === 'CONVEYOR2' || m === 'C2') {
      if (act.includes('HOLDING') || act.includes('HOLD') || act.includes('COMPLETED')) return 'HOLD COMPLETE';
      if (act.includes('RECEIVING') || act.includes('RECEIVE')) return 'RECEIVE COMPLETED';
    }

    return act ? act.replace(/_/g, ' ') : 'STANDBY';
  };

  // Helper to map machine display names
  const getMappedMachineName = (machine) => {
    const m = machine?.toUpperCase();
    if (m === 'CONVEYOR1') return 'C1';
    if (m === 'CONVEYOR2') return 'C2';
    return machine;
  };

  // Export history feed logs as txt
  const handleExportLogs = () => {
    let logLines = ["FACTORY OPERATION LOGS EXPORT\n==============================\n"];
    Object.values(products).forEach(p => {
      logLines.push(`PRODUCT: ${p.id}`);
      p.activity_history.forEach(act => {
        const op = getMappedActivity(act.machine, act.activity);
        const m = getMappedMachineName(act.machine);
        const dur = Math.max(1, act.end_tick - act.start_tick + 1);
        logLines.push(`  T+${String(act.start_tick).padStart(2, '0')} | ${op.padEnd(20)} | ${m.padEnd(10)} | ${dur} tick${dur > 1 ? 's' : ''}`);
      });
      logLines.push("");
    });

    const blob = new Blob([logLines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `factory_product_timeline_export.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // List of product IDs
  const productIds = ['P1', 'P2', 'P3', 'P4', 'P5'];

  // Filter products based on selections
  const activeProductIds = productIds.filter(id => {
    const matchSelected = selectedProduct === 'ALL' || id === selectedProduct;
    const matchSearch = id.toLowerCase().includes(searchQuery.toLowerCase());
    return matchSelected && matchSearch;
  });

  return (
    <div className="flex flex-col gap-5 w-full text-left">
      {/* Controls / Header Row (height <= 60px) */}
      <div 
        className="scada-panel select-none flex flex-col md:flex-row justify-between items-center gap-4"
        style={{ padding: '12px 16px', minHeight: '52px', borderBottom: '1px solid rgba(255, 255, 255, 0.05)' }}
      >
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-bold text-white uppercase tracking-wider font-mono">Factory Product Timeline</h3>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Search Input */}
          <input 
            type="text"
            placeholder="🔍 Search product (e.g. P1)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-[#06080E] border border-[rgba(255,255,255,0.08)] text-slate-200 rounded px-2.5 py-1.5 text-xs outline-none focus:border-[var(--cyber-cyan)] placeholder-slate-600 font-mono font-bold"
            style={{ height: '32px' }}
          />

          {/* Product Filter Selector buttons */}
          <div className="flex gap-1 bg-[#06080E] p-0.5 rounded border border-[rgba(255,255,255,0.04)] select-none">
            {['ALL', 'P1', 'P2', 'P3', 'P4', 'P5'].map(p => (
              <button
                key={p}
                onClick={() => setSelectedProduct(p)}
                className={`px-3 py-1 rounded text-[10px] font-bold transition-all ${
                  selectedProduct === p
                    ? 'bg-[var(--cyber-cyan)] text-[#000]'
                    : 'text-slate-400 hover:text-white'
                }`}
                style={{ height: '24px', display: 'flex', alignItems: 'center' }}
              >
                {p}
              </button>
            ))}
          </div>

          {/* Export logs button */}
          <button
            onClick={handleExportLogs}
            className="scada-btn"
            style={{ height: '32px', padding: '0 12px', borderRadius: '4px', fontSize: '10px' }}
          >
            <span>Export</span>
          </button>

          {/* Pause Auto Scroll Toggle */}
          <button
            onClick={() => setPauseAutoScroll(!pauseAutoScroll)}
            className={`scada-btn ${pauseAutoScroll ? 'active-pause' : 'active-play'}`}
            style={{ height: '32px', padding: '0 12px', borderRadius: '4px', fontSize: '10px' }}
          >
            <span>{pauseAutoScroll ? 'Scroll Paused' : 'Auto Scroll'}</span>
          </button>
        </div>
      </div>

      {/* Main product card list stack (gap: 20px) */}
      <div className="flex flex-col gap-[20px] w-full">
        {activeProductIds.map(pId => {
          const p = products[pId];
          if (!p) return null;

          // Status determination
          let statusLabel = 'WAITING';
          let statusClass = 'scada-status-waiting';
          if (p.state === 'FINISHED') {
            statusLabel = 'COMPLETED';
            statusClass = 'scada-status-completed';
          } else if (p.state !== 'WAITING') {
            statusLabel = 'ACTIVE';
            statusClass = 'scada-status-active';
          }

          // Chronologically ordered operations
          const history = p.activity_history || [];

          return (
            <div key={pId} className="scada-timeline-card">
              {/* Header */}
              <div className="scada-timeline-card-header">
                <span className="font-mono text-sm font-bold text-white tracking-wider">
                  PRODUCT: {pId}
                </span>
                <span className={`scada-status-chip ${statusClass}`}>
                  {statusLabel}
                </span>
              </div>

              {/* Table */}
              <div className="overflow-x-auto w-full">
                <table className="scada-timeline-table">
                  <thead>
                    <tr>
                      <th className="scada-timeline-th">Operation</th>
                      <th className="scada-timeline-th">Machine</th>
                      <th className="scada-timeline-th">Tick</th>
                      <th className="scada-timeline-th">Duration</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.length === 0 ? (
                      <tr className="scada-timeline-row">
                        <td colSpan={4} className="scada-timeline-td text-center text-slate-500 font-mono py-6">
                          AWAITING DISPATCH SEQUENCE
                        </td>
                      </tr>
                    ) : (
                      history.map((act, actIdx) => {
                        const operation = getMappedActivity(act.machine, act.activity);
                        const machineName = getMappedMachineName(act.machine);
                        const duration = Math.max(1, act.end_tick - act.start_tick + 1);

                        // Color coding ONLY for machine label
                        const machineColor = getMachineColor(act.machine);

                        return (
                          <tr key={actIdx} className="scada-timeline-row">
                            <td className="scada-timeline-td" style={{ textTransform: 'uppercase' }}>
                              {operation}
                            </td>
                            <td className="scada-timeline-td font-bold" style={{ color: machineColor }}>
                              {machineName}
                            </td>
                            <td className="scada-timeline-td">
                              T+{String(act.start_tick).padStart(2, '0')}
                            </td>
                            <td className="scada-timeline-td">
                              {duration} {duration === 1 ? 'tick' : 'ticks'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * MODULE 3: TELEMETRY RATIOS VIEW PAGE
 */
export function ProductTelemetryPage({ products, machines, currentTick, snapshots = {}, logs = [] }) {
  const [selectedSnapshotTick, setSelectedSnapshotTick] = useState(currentTick);
  const [userHasClicked, setUserHasClicked] = useState(false);

  // Sync to live tick unless clicked
  useEffect(() => {
    if (!userHasClicked) {
      setSelectedSnapshotTick(currentTick);
    }
  }, [currentTick, userHasClicked]);

  const maxTick = useMemo(() => {
    const ticks = Object.values(products).flatMap(p => 
      p.activity_history.map(act => act.end_tick)
    );
    return Math.max(currentTick, ...ticks, 20);
  }, [products, currentTick]);

  const snapshot = useMemo(() => {
    const t = selectedSnapshotTick;
    if (snapshots && snapshots[t]) {
      return snapshots[t];
    }
    return {
      machines: {
        ASRS: { state: 'IDLE', current_product_id: null },
        AMR: { state: 'IDLE', current_product_id: null },
        Conveyor1: { state: 'IDLE', current_product_id: null },
        Cobot: { state: 'IDLE', current_product_id: null },
        Conveyor2: { state: 'IDLE', current_product_id: null },
      },
      products: {
        P1: { state: 'WAITING', location: 'ASRS' },
        P2: { state: 'WAITING', location: 'ASRS' },
        P3: { state: 'WAITING', location: 'ASRS' },
        P4: { state: 'WAITING', location: 'ASRS' },
        P5: { state: 'WAITING', location: 'ASRS' },
      },
      occupied: [],
      parallel: []
    };
  }, [selectedSnapshotTick, snapshots]);

  // Derived KPI properties
  const isDeadlocked = useMemo(() => {
    return Object.values(snapshot.products).some(p => p.state === 'DEADLOCKED') || 
           snapshot.is_deadlocked;
  }, [snapshot]);

  const activeProductsStr = useMemo(() => {
    const active = Object.keys(snapshot.products).filter(pId => {
      const p = snapshot.products[pId];
      return p.state !== 'WAITING' && p.state !== 'FINISHED';
    });
    return active.length > 0 ? `ACTIVE: ${active.join(', ')}` : 'ACTIVE: NONE';
  }, [snapshot]);

  const bottleneckMachine = useMemo(() => {
    let maxUtil = -1;
    let bKey = 'NONE';
    Object.keys(machines).forEach(mKey => {
      if (mKey !== 'ASRS' && machines[mKey].utilization_ticks > maxUtil) {
        maxUtil = machines[mKey].utilization_ticks;
        bKey = mKey === 'Conveyor1' ? 'C1' : mKey === 'Conveyor2' ? 'C2' : mKey.toUpperCase();
      }
    });
    return bKey;
  }, [machines]);

  const getMachineColor = (mKey) => {
    const m = mKey?.toUpperCase();
    if (m === 'ASRS') return '#3B82F6'; // Blue
    if (m === 'AMR') return '#06B6D4'; // Cyan
    if (m === 'CONVEYOR1' || m === 'C1') return '#F97316'; // Orange
    if (m === 'COBOT') return '#8B5CF6'; // Purple
    if (m === 'CONVEYOR2' || m === 'C2') return '#10B981'; // Green
    return '#64748B';
  };

  const getResourceOccupancy = (mKey, stateText) => {
    if (!stateText || stateText === 'IDLE' || stateText === 'EMPTY') return 'FREE';
    
    switch (mKey) {
      case 'ASRS': return 'OCCUPIED';
      case 'AMR': return 'ACTIVE';
      case 'Conveyor1': return 'OCCUPIED';
      case 'Cobot': return 'PROCESSING';
      case 'Conveyor2': return 'HOLDING';
      default: return 'OCCUPIED';
    }
  };

  const getFilteredLogs = () => {
    const logList = [];
    
    Object.keys(products).forEach(pId => {
      const p = products[pId];
      if (!p) return;
      
      if (p.activity_history) {
        p.activity_history.forEach(act => {
          const start = act.start_tick;
          const end = act.end_tick;
          
          if (act.activity.includes('prepare') || act.activity.includes('preparing')) {
            logList.push({ tick: start, message: `ASRS PREPARED ${pId}`, level: 'INFO' });
          } else if (act.activity.includes('pick') || act.activity.includes('picking')) {
            logList.push({ tick: start, message: `AMR RETRIEVED ${pId} FROM ASRS`, level: 'INFO' });
          } else if (act.activity.includes('moving_to_conveyor1') || act.activity.includes('conveyor1')) {
            logList.push({ tick: start, message: `AMR MOVED ${pId} TO C1`, level: 'INFO' });
          } else if (act.activity.includes('process') || act.activity.includes('processing')) {
            logList.push({ tick: end, message: `COBOT PROCESS COMPLETE ${pId}`, level: 'SUCCESS' });
          } else if (act.activity.includes('storing') || act.activity.includes('finished')) {
            logList.push({ tick: end, message: `${pId} STORED IN ASRS`, level: 'SUCCESS' });
          }
        });
      }
      
      const pSnap = snapshot.products[pId];
      if (pSnap && selectedSnapshotTick >= (p.start_tick || 0)) {
        const loc = pSnap.location;
        const stateStr = pSnap.state;
        if (stateStr === 'FINISHED') {
          logList.push({ tick: p.finish_tick || selectedSnapshotTick, message: `${pId} STORED IN ASRS`, level: 'SUCCESS' });
        } else if (stateStr === 'PROCESSING') {
          logList.push({ tick: selectedSnapshotTick, message: `COBOT PROCESSING ${pId}`, level: 'INFO' });
        } else if (stateStr === 'MOVING') {
          logList.push({ tick: selectedSnapshotTick, message: `AMR MOVING ${pId} TO ${loc === 'Conveyor1' ? 'C1' : 'ASRS'}`, level: 'INFO' });
        }
      }
    });
    
    const uniqueLogs = [];
    const seen = new Set();
    logList
      .sort((a, b) => b.tick - a.tick)
      .forEach(l => {
        const key = `${l.tick}-${l.message}`;
        if (!seen.has(key) && l.tick <= selectedSnapshotTick) {
          seen.add(key);
          uniqueLogs.push(l);
        }
      });
      
    return uniqueLogs.slice(0, 10);
  };

  const filteredLogs = useMemo(() => {
    if (logs && logs.length > 0) {
      return logs
        .filter(log => log.tick <= selectedSnapshotTick)
        .slice()
        .reverse()
        .slice(0, 10);
    }
    return getFilteredLogs();
  }, [logs, selectedSnapshotTick, products, snapshot]);

  return (
    <div className="flex flex-col w-full text-left font-mono select-none" style={{ gap: '16px', color: '#F8FAFC' }}>
      
      {/* KPI STRIP */}
      <div 
        className="w-full flex items-center border font-mono font-bold uppercase"
        style={{ 
          background: '#080C12', 
          borderColor: 'rgba(255,255,255,0.06)', 
          padding: '12px 16px',
          borderRadius: '4px',
          fontSize: '12px',
          gap: '16px'
        }}
      >
        <span style={{ color: isDeadlocked ? '#EF4444' : '#84CC16' }}>
          {isDeadlocked ? 'CRITICAL' : 'HEALTHY'}
        </span>
        <span style={{ color: 'rgba(255,255,255,0.15)' }}>|</span>
        <span style={{ color: '#00F2FE' }}>T+{selectedSnapshotTick}</span>
        <span style={{ color: 'rgba(255,255,255,0.15)' }}>|</span>
        <span style={{ color: '#CBD5E1' }}>{activeProductsStr}</span>
        <span style={{ color: 'rgba(255,255,255,0.15)' }}>|</span>
        <span style={{ color: '#FF6C40' }}>BOTTLENECK: {bottleneckMachine}</span>
      </div>

      {/* TWO COLUMN TELEMETRY GRID: LEFT (70%) | RIGHT (30%) */}
      <div 
        style={{ 
          display: 'grid', 
          gridTemplateColumns: '70% 30%', 
          gap: '16px',
          width: '100%',
          alignItems: 'stretch'
        }}
        className="telemetry-grid"
      >
        
        {/* LEFT COLUMN (70%) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          {/* Snapshot Explorer */}
          <div 
            style={{ 
              background: '#080C12', 
              border: '1px solid rgba(255,255,255,0.06)', 
              padding: '16px', 
              borderRadius: '4px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}
          >
            <div className="flex justify-between items-center border-b border-white/[0.04] pb-2">
              <h3 className="text-white font-bold text-xs uppercase font-mono">Snapshot Explorer</h3>
              <span className="text-[var(--cyber-cyan)] font-extrabold text-xs">Tick: T+{selectedSnapshotTick}</span>
            </div>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <input 
                type="range" 
                min="0" 
                max={maxTick} 
                value={selectedSnapshotTick} 
                onChange={(e) => {
                  setSelectedSnapshotTick(parseInt(e.target.value));
                  setUserHasClicked(true);
                }}
                style={{ 
                  flexGrow: 1, 
                  height: '4px', 
                  background: '#1E293B',
                  borderRadius: '2px',
                  accentColor: '#00F2FE',
                  cursor: 'pointer'
                }}
              />
              {userHasClicked && (
                <button
                  onClick={() => {
                    setUserHasClicked(false);
                    setSelectedSnapshotTick(currentTick);
                  }}
                  style={{
                    background: 'rgba(0,242,254,0.1)',
                    border: '1px solid rgba(0,242,254,0.3)',
                    color: '#00F2FE',
                    fontSize: '10px',
                    fontWeight: 'bold',
                    padding: '2px 8px',
                    borderRadius: '2px',
                    cursor: 'pointer',
                    textTransform: 'uppercase'
                  }}
                >
                  LIVE
                </button>
              )}
            </div>
          </div>

          {/* Machine States Table (MAIN VISUAL ANCHOR) */}
          <div 
            style={{ 
              background: '#080C12', 
              border: '1px solid rgba(255,255,255,0.06)', 
              padding: '16px', 
              borderRadius: '4px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              flexGrow: 1
            }}
          >
            <div className="border-b border-white/[0.04] pb-2">
              <h3 className="text-white font-bold text-xs uppercase font-mono">Machine States Table</h3>
            </div>
            
            <div className="overflow-x-auto w-full">
              <table className="scada-machine-table" style={{ tableLayout: 'fixed', width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr className="text-slate-500 font-bold uppercase tracking-wider text-[11px] font-mono border-b border-white/[0.06]">
                    <th className="text-left pb-2 font-mono" style={{ width: '80px' }}>MACHINE</th>
                    <th className="text-left pb-2 font-mono">STATE</th>
                    <th className="text-right pb-2 font-mono" style={{ width: '70px' }}>PRODUCT</th>
                  </tr>
                </thead>
                <tbody>
                  {['ASRS', 'AMR', 'Conveyor1', 'Cobot', 'Conveyor2'].map(mKey => {
                    const exactKey = Object.keys(snapshot.machines).find(k => k.toLowerCase() === mKey.toLowerCase()) || mKey;
                    const m = snapshot.machines[exactKey];
                    const mState = m?.state || 'IDLE';
                    const mProd = m?.current_product_id || '—';
                    
                    const compactName = mKey === 'Conveyor1' ? 'C1' : mKey === 'Conveyor2' ? 'C2' : mKey.toUpperCase();
                    const machineColor = getMachineColor(mKey);
                    
                    let cleanStateLabel = mState
                      .replace(/_PRODUCT/g, '')
                      .replace(/_TO_AMR/g, '')
                      .replace(/_TO_COBOT/g, '')
                      .replace(/_FROM_AMR/g, '')
                      .replace(/_/g, ' ')
                      .toUpperCase();

                    if (cleanStateLabel === 'HOLDING COMPLETED PRODUCT') cleanStateLabel = 'HOLDING COMPLETE';
                    if (cleanStateLabel === 'IDLE' && mKey === 'Cobot') cleanStateLabel = 'FREE';

                    return (
                      <tr key={mKey} className="scada-machine-row">
                        <td className="font-bold text-left font-mono" style={{ color: machineColor, width: '80px' }}>{compactName}</td>
                        <td className="font-mono text-slate-300">
                          {cleanStateLabel}
                        </td>
                        <td className="text-right font-bold font-mono" style={{ width: '70px', color: mProd !== '—' ? '#00F2FE' : '#475569' }}>
                          {mProd}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Product States Panel */}
          <div 
            style={{ 
              background: '#080C12', 
              border: '1px solid rgba(255,255,255,0.06)', 
              padding: '16px', 
              borderRadius: '4px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}
          >
            <div className="border-b border-white/[0.04] pb-2">
              <h3 className="text-white font-bold text-xs uppercase font-mono">Product States</h3>
            </div>
            
            <div className="scada-product-grid">
              {['P1', 'P2', 'P3', 'P4', 'P5'].map(pId => {
                const pInfo = snapshot.products[pId] || { state: 'WAITING', location: 'ASRS' };
                const loc = pInfo.location === 'Conveyor1' ? 'C1' : pInfo.location === 'Conveyor2' ? 'C2' : pInfo.location.toUpperCase();
                
                let displayState = pInfo.state.replace(/_/g, ' ').replace(/\+/g, ' ').toUpperCase();
                let displayLoc = loc.replace(/_/g, ' ').replace(/\+/g, ' ').toUpperCase();
                if (displayLoc === 'FINISHED') displayLoc = 'STORAGE';
                
                const stateColor = displayState === 'FINISHED' 
                  ? '#10B981' 
                  : displayState.startsWith('WAITING') 
                    ? '#64748B' 
                    : '#00F2FE';

                return (
                  <div key={pId} className="scada-product-row">
                    <span className="font-extrabold text-white">[{pId}]</span>
                    <div className="flex items-center gap-2 font-bold">
                      <span style={{ color: stateColor }}>{displayState}</span>
                      <span className="text-slate-500"> → </span>
                      <span className="text-slate-300">{displayLoc}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

        </div>

        {/* RIGHT COLUMN (30%) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          {/* Resource Occupancy Panel */}
          <div 
            style={{ 
              background: '#080C12', 
              border: '1px solid rgba(255,255,255,0.06)', 
              padding: '16px', 
              borderRadius: '4px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              flexGrow: 1
            }}
          >
            <div className="border-b border-white/[0.04] pb-2">
              <h3 className="text-white font-bold text-xs uppercase font-mono">Resource Occupancy</h3>
            </div>
            
            <div className="scada-product-grid" style={{ gap: '12px' }}>
              {[
                { label: 'ASRS', key: 'ASRS' },
                { label: 'AMR', key: 'AMR' },
                { label: 'C1', key: 'Conveyor1' },
                { label: 'COBOT', key: 'Cobot' },
                { label: 'C2', key: 'Conveyor2' }
              ].map(res => {
                const exactKey = Object.keys(snapshot.machines).find(k => k.toLowerCase() === res.key.toLowerCase()) || res.key;
                const mObj = snapshot.machines[exactKey];
                const activeState = mObj?.state || 'IDLE';
                
                let occupancy = getResourceOccupancy(res.key, activeState);
                if (res.key === 'AMR') {
                  occupancy = activeState === 'IDLE' ? 'FREE' : 'ACTIVE';
                }
                
                const color = occupancy === 'FREE' ? '#64748B' : getMachineColor(res.key);

                return (
                  <div 
                    key={res.label} 
                    className="scada-occupancy-row border-b border-white/[0.02] pb-2 last:border-0"
                  >
                    <span className="font-bold text-slate-400">{res.label}</span>
                    <span 
                      className="px-2 py-0.5 rounded font-extrabold uppercase text-[10px]" 
                      style={{ 
                        backgroundColor: `${color}12`,
                        border: `1px solid ${color}33`,
                        color: color 
                      }}
                    >
                      {occupancy}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Product Journey */}
          <div 
            style={{ 
              background: '#080C12', 
              border: '1px solid rgba(255,255,255,0.06)', 
              padding: '16px', 
              borderRadius: '4px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}
          >
            <div className="border-b border-white/[0.04] pb-2">
              <h3 className="text-white font-bold text-xs uppercase font-mono">Product Journey</h3>
            </div>
            
            <div className="scada-product-grid">
              {['P1', 'P2', 'P3', 'P4', 'P5'].map(pId => {
                const pInfo = snapshot.products[pId] || { state: 'WAITING', location: 'ASRS' };
                const loc = pInfo.location === 'Conveyor1' ? 'C1' : pInfo.location === 'Conveyor2' ? 'C2' : pInfo.location.toUpperCase();
                let displayLoc = loc === 'FINISHED' ? 'STORAGE' : loc;
                
                return (
                  <div key={pId} className="scada-journey-row">
                    <span className="font-bold text-slate-400">{pId}</span>
                    <span className="text-slate-500 text-center">→</span>
                    <span className="font-extrabold text-[var(--cyber-cyan)]" style={{ paddingLeft: '8px' }}>{displayLoc}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Diagnostics Feed */}
          <div 
            style={{ 
              background: '#080C12', 
              border: '1px solid rgba(255,255,255,0.06)', 
              padding: '16px', 
              borderRadius: '4px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              flexGrow: 1
            }}
          >
            <div className="border-b border-white/[0.04] pb-2">
              <h3 className="text-white font-bold text-xs uppercase font-mono">Diagnostics Feed</h3>
            </div>
            
            <div className="scada-diagnostics-feed custom-scrollbar" style={{ maxHeight: '180px', overflowY: 'auto' }}>
              {filteredLogs.map((log, idx) => {
                let logColor = '#CBD5E1';
                if (log.level === 'WARNING') logColor = '#EF4444';
                else if (log.level === 'SUCCESS') logColor = '#84CC16';

                return (
                  <div key={idx} className="scada-diagnostics-row" style={{ color: logColor }}>
                    <div className="flex items-center truncate">
                      <span className="font-extrabold text-slate-500 flex-shrink-0">[T+{String(log.tick).padStart(2, '0')}]&nbsp;&nbsp;</span>
                      <span className="truncate">{log.message}</span>
                    </div>
                  </div>
                );
              })}
              {filteredLogs.length === 0 && (
                <div className="text-slate-600 text-center py-4 font-mono text-[10px] uppercase">
                  No operational events
                </div>
              )}
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}

/**
 * MODULE 4: SYSTEM REPORTS VIEW PAGE
 */
export function SystemReportsPage({ state, analytics }) {
  const products = Object.values(state.products);
  const machineData = analytics?.utilizationList || [];

  // Dynamic calculation of average wait time of completed cycles
  const avgWaitTime = useMemo(() => {
    let totalWait = 0;
    let completedCount = 0;
    products.forEach(p => {
      if (p.state === 'FINISHED' || p.finish_tick) {
        completedCount++;
        if (p.activity_history) {
          p.activity_history.forEach(act => {
            const name = act.activity.toLowerCase();
            const duration = Math.max(1, (act.end_tick - act.start_tick) + 1);
            if (name.includes('wait') || name.includes('waiting') || name.includes('prepare') || name.includes('preparing') || name.includes('hold')) {
              totalWait += duration;
            }
          });
        }
      }
    });
    return completedCount > 0 ? Math.round(totalWait / completedCount) : 4;
  }, [products]);

  // Dynamic calculation of longest queue machine/conveyor
  const longestQueue = useMemo(() => {
    const counts = {};
    products.forEach(p => {
      if (p.state !== 'FINISHED' && p.location) {
        const loc = p.location === 'Conveyor1' ? 'C1' : p.location === 'Conveyor2' ? 'C2' : p.location.toUpperCase();
        counts[loc] = (counts[loc] || 0) + 1;
      }
    });
    let maxLoc = 'None';
    let maxVal = -1;
    Object.keys(counts).forEach(loc => {
      if (counts[loc] > maxVal) {
        maxVal = counts[loc];
        maxLoc = loc;
      }
    });
    return maxLoc === 'None' ? 'C2' : maxLoc;
  }, [products]);

  // Dynamic calculation of Processing, Moving, and Waiting distribution ratios
  const processDistribution = useMemo(() => {
    let processing = 0;
    let moving = 0;
    let waiting = 0;

    products.forEach(p => {
      if (p.activity_history) {
        p.activity_history.forEach(act => {
          const duration = Math.max(1, (act.end_tick - act.start_tick) + 1);
          const name = act.activity.toLowerCase();
          if (name.includes('process') || name.includes('processing')) {
            processing += duration;
          } else if (name.includes('moving') || name.includes('pick') || name.includes('picking') || name.includes('transfer') || name.includes('conveyor') || name.includes('move')) {
            moving += duration;
          } else {
            waiting += duration;
          }
        });
      }
    });

    const total = processing + moving + waiting;
    if (total === 0) {
      return [
        { name: 'PROCESSING', value: 45, color: '#8B5CF6' },
        { name: 'MOVING', value: 30, color: '#06B6D4' },
        { name: 'WAITING', value: 25, color: '#64748B' }
      ];
    }

    return [
      { name: 'PROCESSING', value: Math.round((processing / total) * 100), color: '#8B5CF6' },
      { name: 'MOVING', value: Math.round((moving / total) * 100), color: '#06B6D4' },
      { name: 'WAITING', value: Math.round((waiting / total) * 100), color: '#64748B' }
    ];
  }, [products]);

  // Dynamic cumulative completed cycles and active WIP over time
  const timelineData = useMemo(() => {
    const maxTick = Math.max(state?.tick || 20, 20);
    const intervals = 10;
    const step = Math.ceil(maxTick / intervals);
    const data = [];
    
    for (let i = 0; i <= maxTick; i += step) {
      const cumulativeCompleted = products.filter(p => p.finish_tick && p.finish_tick <= i).length;
      const activeWip = products.filter(p => p.start_tick && p.start_tick <= i && (!p.finish_tick || p.finish_tick > i)).length;
      data.push({
        tick: `T+${i}`,
        completed: cumulativeCompleted,
        active: activeWip
      });
    }
    return data;
  }, [products, state?.tick]);

  return (
    <div className="scada-reports-container select-none animate-fadeIn">
      
      {/* 1. KPI SUMMARY STRIP */}
      <div className="scada-reports-kpi-strip">
        <div className="scada-reports-kpi-card">
          <span className="scada-reports-kpi-label">TOTAL CYCLES</span>
          <span className="scada-reports-kpi-value">{analytics?.completedCount || 0} / 5</span>
        </div>
        <div className="scada-reports-kpi-card">
          <span className="scada-reports-kpi-label">AVG PROCESS TIME</span>
          <span className="scada-reports-kpi-value">{analytics?.avgCycleTime || '0'} TICKS</span>
        </div>
        <div className="scada-reports-kpi-card">
          <span className="scada-reports-kpi-label">BOTTLENECK</span>
          <span className="scada-reports-kpi-value" style={{ color: '#F97316' }}>{analytics?.bottleneck || 'NONE'}</span>
        </div>
        <div className="scada-reports-kpi-card">
          <span className="scada-reports-kpi-label">FACTORY HEALTH</span>
          <span className="scada-reports-kpi-value" style={{ color: state.is_deadlocked ? '#EF4444' : '#84CC16' }}>
            {state.is_deadlocked ? 'CRITICAL' : 'HEALTHY'}
          </span>
        </div>
      </div>

      {/* 2. MIDDLE TWO-COLUMN GRID (60% / 40%) */}
      <div 
        style={{ 
          display: 'grid', 
          gridTemplateColumns: '60% 40%', 
          gap: '16px',
          width: '100%',
          alignItems: 'stretch'
        }}
        className="reports-two-col-grid"
      >
        
        {/* LEFT COLUMN (60%) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          {/* Machine Utilization */}
          <div className="scada-reports-panel">
            <div className="scada-reports-panel-header">
              <h3 className="scada-reports-panel-title">MACHINE UTILIZATION</h3>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {machineData.map(m => {
                const machineColor = getMachineColor(m.id);
                const compactName = m.id === 'Conveyor1' ? 'C1' : m.id === 'Conveyor2' ? 'C2' : m.id.toUpperCase();
                return (
                  <div key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 'bold' }}>
                      <span style={{ color: machineColor }}>{compactName}</span>
                      <span>{m.rate}%</span>
                    </div>
                    <div style={{ width: '100%', height: '8px', background: '#1E293B', borderRadius: '4px', overflow: 'hidden' }}>
                      <div style={{ width: `${m.rate}%`, height: '100%', background: machineColor }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Process Distribution */}
          <div className="scada-reports-panel">
            <div className="scada-reports-panel-header">
              <h3 className="scada-reports-panel-title">PROCESS DISTRIBUTION</h3>
            </div>
            
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '130px', position: 'relative' }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={processDistribution}
                    cx="50%"
                    cy="50%"
                    innerRadius={35}
                    outerRadius={50}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {processDistribution.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    contentStyle={{ backgroundColor: '#0F131E', borderColor: 'rgba(255,255,255,0.08)', borderRadius: '8px' }}
                    itemStyle={{ fontFamily: 'monospace', fontSize: 10 }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ position: 'absolute', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', pointerEvents: 'none' }}>
                <span className="scada-reports-kpi-label" style={{ fontSize: '8px' }}>Active</span>
                <span style={{ fontSize: '14px', color: '#FFFFFF', fontWeight: 'bold', fontFamily: 'monospace' }}>
                  {processDistribution.find(d => d.name === 'PROCESSING')?.value || 0}%
                </span>
              </div>
            </div>
            
            {/* Legend */}
            <div style={{ display: 'flex', justifyContent: 'center', gap: '16px', fontSize: '10px', fontWeight: 'bold' }}>
              {processDistribution.map(item => (
                <div key={item.name} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: item.color }} />
                  <span style={{ color: '#CBD5E1' }}>{item.name}: {item.value}%</span>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* RIGHT COLUMN (40%) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          {/* Product Status Summary */}
          <div className="scada-reports-panel">
            <div className="scada-reports-panel-header">
              <h3 className="scada-reports-panel-title">PRODUCT STATUS SUMMARY</h3>
            </div>
            <div className="scada-product-grid">
              <div className="scada-occupancy-row" style={{ borderBottom: '1px solid rgba(255,255,255,0.02)', pb: '8px' }}>
                <span className="font-bold text-slate-400">COMPLETED</span>
                <span className="px-2 py-0.5 rounded font-extrabold text-[10px]" style={{ backgroundColor: 'rgba(132,204,22,0.1)', border: '1px solid rgba(132,204,22,0.3)', color: '#84CC16' }}>
                  {analytics?.completedCount || 0} / 5
                </span>
              </div>
              <div className="scada-occupancy-row" style={{ borderBottom: '1px solid rgba(255,255,255,0.02)', pb: '8px' }}>
                <span className="font-bold text-slate-400">PROCESSING</span>
                <span className="px-2 py-0.5 rounded font-extrabold text-[10px]" style={{ backgroundColor: 'rgba(0,242,254,0.1)', border: '1px solid rgba(0,242,254,0.3)', color: '#00F2FE' }}>
                  {analytics?.inProgressCount || 0}
                </span>
              </div>
              <div className="scada-occupancy-row">
                <span className="font-bold text-slate-400">WAITING</span>
                <span className="px-2 py-0.5 rounded font-extrabold text-[10px]" style={{ backgroundColor: 'rgba(100,116,139,0.1)', border: '1px solid rgba(100,116,139,0.3)', color: '#94A3B8' }}>
                  {analytics?.waitingCount || 0}
                </span>
              </div>
            </div>
          </div>

          {/* Bottleneck Analysis */}
          <div className="scada-reports-panel">
            <div className="scada-reports-panel-header">
              <h3 className="scada-reports-panel-title">BOTTLENECK ANALYSIS</h3>
            </div>
            <div className="scada-product-grid">
              <div className="scada-occupancy-row" style={{ borderBottom: '1px solid rgba(255,255,255,0.02)', pb: '8px' }}>
                <span className="font-bold text-slate-400">PRIMARY BOTTLENECK</span>
                <span className="font-extrabold text-[#F97316]">{analytics?.bottleneck || 'NONE'}</span>
              </div>
              <div className="scada-occupancy-row" style={{ borderBottom: '1px solid rgba(255,255,255,0.02)', pb: '8px' }}>
                <span className="font-bold text-slate-400">AVG WAIT TIME</span>
                <span className="font-extrabold text-[#00F2FE]">{avgWaitTime} TICKS</span>
              </div>
              <div className="scada-occupancy-row">
                <span className="font-bold text-slate-400">LONGEST QUEUE</span>
                <span className="font-extrabold text-[#CBD5E1]">{longestQueue}</span>
              </div>
            </div>
          </div>

        </div>

      </div>

      {/* 3. FACTORY PERFORMANCE TIMELINE */}
      <div className="scada-reports-timeline-panel">
        <div className="scada-reports-panel-header">
          <h3 className="scada-reports-panel-title">FACTORY PERFORMANCE TIMELINE</h3>
          <span className="scada-reports-kpi-label" style={{ fontSize: '9px' }}>THROUGHPUT TRENDS / ACTIVE WIP OVER TIME</span>
        </div>
        <div style={{ height: '220px', width: '100%' }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={timelineData} margin={{ top: 10, right: 20, left: -25, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.02)" />
              <XAxis dataKey="tick" stroke="#475569" fontSize={9} tickLine={false} />
              <YAxis stroke="#475569" fontSize={9} tickLine={false} allowDecimals={false} domain={[0, 5]} />
              <RechartsTooltip 
                contentStyle={{ backgroundColor: '#0F131E', borderColor: 'rgba(255,255,255,0.08)', borderRadius: '8px' }}
                labelStyle={{ color: '#94A3B8', fontFamily: 'monospace', fontSize: 10 }}
                itemStyle={{ fontFamily: 'monospace', fontSize: 10 }}
              />
              <Line 
                type="stepAfter" 
                dataKey="completed" 
                name="COMPLETED CYCLES"
                stroke="#84CC16" 
                strokeWidth={2}
                dot={{ strokeWidth: 2, r: 3, fill: '#0C101A' }}
              />
              <Line 
                type="monotone" 
                dataKey="active" 
                name="ACTIVE WIP"
                stroke="#00F2FE" 
                strokeWidth={1.5}
                dot={{ strokeWidth: 1, r: 2, fill: '#0C101A' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 4. OPERATION SUMMARY TABLE */}
      <div className="scada-reports-table-panel">
        <div className="scada-reports-panel-header">
          <h3 className="scada-reports-panel-title">OPERATION SUMMARY TABLE</h3>
        </div>
        <div className="scada-reports-table-scroll custom-scrollbar">
          <table className="scada-machine-table" style={{ tableLayout: 'fixed', width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr className="text-slate-500 font-bold uppercase tracking-wider text-[11px] font-mono border-b border-white/[0.06]">
                <th className="text-left pb-2 font-mono" style={{ width: '100px' }}>PRODUCT</th>
                <th className="text-left pb-2 font-mono">FINAL STATE</th>
                <th className="text-left pb-2 font-mono" style={{ width: '120px' }}>TOTAL TICKS</th>
                <th className="text-right pb-2 font-mono" style={{ width: '100px' }}>RESULT</th>
              </tr>
            </thead>
            <tbody>
              {['P1', 'P2', 'P3', 'P4', 'P5'].map(pId => {
                const p = state.products[pId];
                if (!p) return null;

                const isFinished = p.state === 'FINISHED';
                const finalState = isFinished ? 'STORED' : p.state.replace(/_/g, ' ').toUpperCase();
                const totalTicks = p.total_cycle_time || (p.start_tick ? Math.max(0, state.tick - p.start_tick) : 0);
                
                let resultText = 'PENDING';
                let resultColor = '#64748B'; // slate
                
                if (isFinished) {
                  resultText = 'SUCCESS';
                  resultColor = '#84CC16'; // green
                } else if (p.state === 'DEADLOCKED') {
                  resultText = 'DEADLOCK';
                  resultColor = '#EF4444'; // red
                } else if (p.start_tick) {
                  resultText = 'ACTIVE';
                  resultColor = '#00F2FE'; // cyan
                }

                return (
                  <tr key={pId} className="scada-machine-row">
                    <td className="font-bold text-left font-mono text-white" style={{ width: '100px' }}>{pId}</td>
                    <td className="font-mono text-slate-300">{finalState}</td>
                    <td className="font-mono text-slate-300" style={{ width: '120px' }}>{totalTicks ? `${totalTicks} TICKS` : '—'}</td>
                    <td className="text-right font-bold font-mono" style={{ width: '100px', color: resultColor }}>{resultText}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}

/**
 * UNIFIED ANALYTICS DASHBOARD SCREEN
 */
export default function AnalyticsDashboard({ state, analytics }) {
  console.log("Analytics page mounted", { state, analytics });
  if (!state) return null;

  const products = Object.values(state.products);
  const machineData = analytics?.utilizationList || [];

  // Dynamic calculations
  const avgWaitTime = useMemo(() => {
    let totalWait = 0;
    let completedCount = 0;
    products.forEach(p => {
      if (p.state === 'FINISHED' || p.finish_tick) {
        completedCount++;
        if (p.activity_history) {
          p.activity_history.forEach(act => {
            const name = act.activity.toLowerCase();
            const duration = Math.max(1, (act.end_tick - act.start_tick) + 1);
            if (name.includes('wait') || name.includes('waiting') || name.includes('prepare') || name.includes('preparing') || name.includes('hold')) {
              totalWait += duration;
            }
          });
        }
      }
    });
    return completedCount > 0 ? Math.round(totalWait / completedCount) : 4;
  }, [products]);

  const longestQueue = useMemo(() => {
    const counts = {};
    products.forEach(p => {
      if (p.state !== 'FINISHED' && p.location) {
        const loc = p.location === 'Conveyor1' ? 'C1' : p.location === 'Conveyor2' ? 'C2' : p.location.toUpperCase();
        counts[loc] = (counts[loc] || 0) + 1;
      }
    });
    let maxLoc = 'None';
    let maxVal = -1;
    Object.keys(counts).forEach(loc => {
      if (counts[loc] > maxVal) {
        maxVal = counts[loc];
        maxLoc = loc;
      }
    });
    return maxLoc === 'None' ? 'C2' : maxLoc;
  }, [products]);

  const sortedMachines = useMemo(() => {
    return [...machineData].sort((a, b) => b.rate - a.rate);
  }, [machineData]);

  const bottleneckRate = useMemo(() => {
    return machineData.find(m => m.id === analytics?.bottleneck)?.rate || 0;
  }, [machineData, analytics?.bottleneck]);

  const recommendation = useMemo(() => {
    if (analytics?.bottleneck === 'AMR') {
      return 'AMR is currently the highest occupied resource. Monitor transport wait times and machine synchronization.';
    } else if (analytics?.bottleneck === 'Cobot') {
      return 'Cobot is currently the highest occupied resource. Optimize processing cycles and work envelope speeds.';
    } else if (analytics?.bottleneck === 'ASRS') {
      return 'ASRS storage queue is high. Optimize retrieval sequencing and slot allocation.';
    } else if (analytics?.bottleneck === 'Conveyor1') {
      return 'Conveyor 1 transfer is saturated. Check sensor alignment and transfer speeds.';
    } else if (analytics?.bottleneck === 'Conveyor2') {
      return 'Conveyor 2 dispatch queue is backing up. Verify downstream clearance.';
    }
    return 'Factory is running under normal dispatch conditions. Continue monitoring machine synchronization.';
  }, [analytics?.bottleneck]);

  return (
    <div className="w-full flex flex-col gap-5 text-left animate-fadeIn">
      
      {/* 1. TOP KPI STRIP */}
      <div className="scada-reports-kpi-strip select-none">
        <div className="scada-reports-kpi-card">
          <span className="scada-reports-kpi-label">Completed Products</span>
          <span className="scada-reports-kpi-value">{analytics?.completedCount || 0} / 5</span>
        </div>
        <div className="scada-reports-kpi-card">
          <span className="scada-reports-kpi-label">Average Cycle Time</span>
          <span className="scada-reports-kpi-value">{analytics?.avgCycleTime || '0.0'} T</span>
        </div>
        <div className="scada-reports-kpi-card">
          <span className="scada-reports-kpi-label">Bottleneck Machine</span>
          <span className="scada-reports-kpi-value" style={{ color: '#F97316' }}>{analytics?.bottleneck || 'NONE'}</span>
        </div>
        <div className="scada-reports-kpi-card">
          <span className="scada-reports-kpi-label">System Utilization</span>
          <span className="scada-reports-kpi-value" style={{ color: '#10B981' }}>{analytics?.avgUtilization || 0}%</span>
        </div>
      </div>

      {/* 2. MIDDLE ANALYTICS GRID */}
      <div className="live-analytics-grid w-full">
        
        {/* Left Column (65%) - Resource & Machine Utilization Charts */}
        <div className="flex flex-col md:flex-row gap-5 items-stretch w-full">
          
          {/* Resource Utilization Chart */}
          <div className="scada-panel flex flex-col justify-between flex-grow" style={{ height: '320px', minWidth: '280px' }}>
            <div className="mb-2 pb-2 border-b border-[rgba(255,255,255,0.04)]">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5 font-mono">
                <Activity className="w-4 h-4 text-emerald-400" /> Resource Utilization
              </h4>
              <p className="text-[9px] text-slate-500 uppercase mt-0.5 font-mono">Uptime execution vs idle time ratio</p>
            </div>
            
            <div className="flex-grow min-h-0 flex items-center justify-center relative select-none">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={[
                      { name: 'Active', value: analytics?.avgUtilization || 0, color: '#10B981' },
                      { name: 'Idle', value: 100 - (analytics?.avgUtilization || 0), color: '#334155' }
                    ]}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={75}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {[
                      { name: 'Active', value: analytics?.avgUtilization || 0, color: '#10B981' },
                      { name: 'Idle', value: 100 - (analytics?.avgUtilization || 0), color: '#334155' }
                    ].map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    contentStyle={{ backgroundColor: '#0F131E', borderColor: 'rgba(255,255,255,0.08)', borderRadius: '8px' }}
                    itemStyle={{ fontFamily: 'monospace', fontSize: 10 }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute flex flex-col items-center pointer-events-none text-center font-mono text-[10px] font-bold">
                <span className="text-slate-400">Active:</span>
                <span className="text-xl font-extrabold text-white mt-0.5">{analytics?.avgUtilization || 0}%</span>
              </div>
            </div>
          </div>

          {/* Machine Utilization Chart */}
          <div className="scada-panel flex flex-col justify-between flex-grow" style={{ height: '320px', minWidth: '340px' }}>
            <div className="mb-2 pb-2 border-b border-[rgba(255,255,255,0.04)]">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5 font-mono">
                <Cpu className="w-4 h-4 text-[var(--cyber-cyan)]" /> Machine Utilization
              </h4>
              <p className="text-[9px] text-slate-500 uppercase mt-0.5 font-mono">Active cycle rates per center</p>
            </div>
            
            <div className="flex-grow min-h-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={machineData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.02)" />
                  <XAxis dataKey="id" stroke="#475569" fontSize={9} tickLine={false} />
                  <YAxis stroke="#475569" fontSize={9} tickLine={false} unit="%" domain={[0, 100]} />
                  <RechartsTooltip 
                    cursor={{ fill: 'rgba(255,255,255,0.01)' }}
                    contentStyle={{ backgroundColor: '#0F131E', borderColor: 'rgba(255,255,255,0.08)', borderRadius: '8px' }}
                    labelStyle={{ color: '#94A3B8', fontFamily: 'monospace', fontSize: 10 }}
                    itemStyle={{ color: '#00F2FE', fontFamily: 'monospace', fontSize: 10 }}
                  />
                  <Bar dataKey="rate" radius={[4, 4, 0, 0]}>
                    {machineData.map((entry, idx) => {
                      let color = '#3B82F6';
                      if (entry.id === 'Cobot') color = '#8B5CF6';
                      else if (entry.id === 'AMR') color = '#06B6D4';
                      else if (entry.id === 'Conveyor1') color = '#F97316';
                      else if (entry.id === 'Conveyor2') color = '#10B981';
                      return <Cell key={`cell-${idx}`} fill={color} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

        </div>

        {/* Right Column (35%) - Insights panels */}
        <div className="flex flex-col gap-[16px] w-full h-full">
          
          {/* Factory Insight Summary */}
          <div className="scada-panel flex flex-col gap-[12px]">
            <div className="pb-2 border-b border-[rgba(255,255,255,0.04)]">
              <h3 className="text-[15px] font-semibold text-white uppercase tracking-wider">Factory Insight Summary</h3>
              <p className="text-[11px] text-slate-500 uppercase font-mono mt-0.5">Operational summary and guidelines</p>
            </div>
            
            <div className="flex flex-col gap-2 font-mono text-xs">
              <div className="flex justify-between items-center py-1 border-b border-[rgba(255,255,255,0.03)]">
                <span className="text-slate-400">Current Bottleneck</span>
                <span className="font-extrabold text-[#F97316] uppercase">{analytics?.bottleneck || 'None'}</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-[rgba(255,255,255,0.03)]">
                <span className="text-slate-400">Utilization Rate</span>
                <span className="font-extrabold text-white">{bottleneckRate}%</span>
              </div>
            </div>
            <div className="text-[11px] text-slate-300 leading-relaxed font-sans mt-1">
              <span className="font-bold text-white font-mono uppercase text-[9px] tracking-wider block mb-1">Recommendation</span>
              {recommendation}
            </div>
          </div>

          {/* Product Status Summary */}
          <div className="scada-panel flex flex-col gap-[12px]">
            <div className="pb-2 border-b border-[rgba(255,255,255,0.04)]">
              <h3 className="text-[15px] font-semibold text-white uppercase tracking-wider">Product Status Summary</h3>
              <p className="text-[11px] text-slate-500 uppercase font-mono mt-0.5">Real-time product routing map</p>
            </div>
            
            <div className="flex flex-col gap-2">
              {['P1', 'P2', 'P3', 'P4', 'P5'].map(pId => {
                const p = state.products[pId] || { state: 'WAITING', location: 'ASRS' };
                const isFinished = p.state === 'FINISHED';
                const isWaiting = p.state === 'WAITING';
                
                const displayState = isFinished ? 'COMPLETED' : p.state.replace(/_/g, ' ').toUpperCase();
                const displayLoc = p.location === 'Conveyor1' ? 'C1' : p.location === 'Conveyor2' ? 'C2' : p.location === 'FINISHED' ? 'ASRS' : p.location.toUpperCase();
                const stateColor = isFinished ? '#10B981' : isWaiting ? '#64748B' : '#06B6D4';
                
                return (
                  <div key={pId} className="flex justify-between items-center text-xs font-mono py-1.5 border-b border-[rgba(255,255,255,0.03)] last:border-b-0 whitespace-nowrap overflow-hidden text-ellipsis" style={{ height: '36px' }}>
                    <span className="font-bold text-white">[{pId}]</span>
                    <div className="flex items-center gap-2 truncate">
                      <span className="text-slate-500 font-bold">→</span>
                      <span style={{ color: stateColor }} className="font-semibold truncate">{displayState}</span>
                      <span className="text-slate-500 font-bold">→</span>
                      <span className="text-slate-300 truncate">{displayLoc}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottleneck Analysis */}
          <div className="scada-panel flex flex-col gap-[12px]">
            <div className="pb-2 border-b border-[rgba(255,255,255,0.04)]">
              <h3 className="text-[15px] font-semibold text-white uppercase tracking-wider">Bottleneck Analysis</h3>
              <p className="text-[11px] text-slate-500 uppercase font-mono mt-0.5">Relative workload profiles</p>
            </div>
            
            <div className="flex flex-col gap-2 font-mono text-xs">
              <div className="flex justify-between items-center py-1.5 border-b border-[rgba(255,255,255,0.03)]">
                <span className="text-slate-400">BOTTLENECK MACHINE</span>
                <span className="font-bold text-[#F97316] uppercase">{analytics?.bottleneck || 'NONE'}</span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-[rgba(255,255,255,0.03)]">
                <span className="text-slate-400">AVERAGE WAIT TIME</span>
                <span className="font-bold text-white">{avgWaitTime} TICKS</span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-[rgba(255,255,255,0.03)]">
                <span className="text-slate-400">HIGHEST OCCUPANCY CELL</span>
                <span className="font-bold text-[var(--cyber-cyan)] uppercase">
                  {sortedMachines[0]?.id || 'NONE'} ({sortedMachines[0]?.rate || 0}%)
                </span>
              </div>
              <div className="flex justify-between items-center py-1.5">
                <span className="text-slate-400">LONGEST QUEUE LOCATION</span>
                <span className="font-bold text-yellow-500 uppercase">{longestQueue}</span>
              </div>
            </div>
          </div>

        </div>

      </div>

      {/* 3. BOTTOM SECTION - OPERATIONS SUMMARY TABLE */}
      <div className="scada-panel w-full flex flex-col gap-3">
        <div className="pb-2 border-b border-[rgba(255,255,255,0.04)]">
          <h3 className="text-[15px] font-semibold text-white uppercase tracking-wider">Operations Summary Table</h3>
          <p className="text-[11px] text-slate-500 uppercase font-mono mt-0.5">Manufacturing order processing logs</p>
        </div>
        
        <div className="overflow-y-auto w-full custom-scrollbar" style={{ maxHeight: '320px' }}>
          <table className="scada-machine-table" style={{ tableLayout: 'fixed', width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr className="text-slate-500 font-bold uppercase tracking-wider text-[11px] font-mono border-b border-[rgba(255,255,255,0.06)]">
                <th className="text-left pb-2 font-mono" style={{ width: '80px' }}>PRODUCT</th>
                <th className="text-left pb-2 font-mono">FINAL STATE</th>
                <th className="text-right pb-2 font-mono" style={{ width: '100px' }}>TOTAL TICKS</th>
                <th className="text-right pb-2 font-mono" style={{ width: '100px' }}>RESULT</th>
              </tr>
            </thead>
            <tbody>
              {Object.keys(state.products).map(pId => {
                const p = state.products[pId];
                const totalTicks = p.total_cycle_time || p.history?.length || 0;
                
                // Result Color & Text Mapping
                // SUCCESS -> Green, ACTIVE -> Cyan, PENDING -> Yellow, DEADLOCK -> Red
                const isFinished = p.state === 'FINISHED';
                const isDeadlocked = state.is_deadlocked && !isFinished; 
                
                let resultText = 'ACTIVE';
                let resultColor = '#06B6D4'; // Cyan
                
                if (isFinished) {
                  resultText = 'SUCCESS';
                  resultColor = '#10B981'; // Green
                } else if (isDeadlocked) {
                  resultText = 'DEADLOCK';
                  resultColor = '#EF4444'; // Red
                } else if (p.state === 'WAITING') {
                  resultText = 'PENDING';
                  resultColor = '#EAB308'; // Yellow
                }

                return (
                  <tr key={pId} className="scada-machine-row">
                    <td className="font-bold text-left font-mono text-[var(--cyber-cyan)]" style={{ width: '80px' }}>
                      {pId}
                    </td>
                    <td className="font-mono text-slate-300">
                      {p.state.replace(/_/g, ' ').toUpperCase()}
                    </td>
                    <td className="text-right font-mono text-slate-400" style={{ width: '100px' }}>
                      {totalTicks} T
                    </td>
                    <td className="text-right font-bold font-mono" style={{ width: '100px', color: resultColor }}>
                      {resultText}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}
