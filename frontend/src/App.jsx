import React, { useState, useEffect, useRef, useMemo } from 'react';
import { apiService } from './services/api';
import FactoryFloor from './dashboard/FactoryFloor';
import MachinePanel from './components/MachinePanel';
import ProductPanel from './components/ProductPanel';
import AnalyticsDashboard, { 
  GanttChartPage, 
  EventTimelinePage, 
  ProductTelemetryPage, 
  SystemReportsPage,
  getMachineColor 
} from './components/AnalyticsDashboard';

// Lucide Icons
import {
  Play, 
  Pause, 
  RefreshCw, 
  Home, 
  Cpu, 
  Activity, 
  Calendar, 
  Clock, 
  BarChart3, 
  Settings, 
  AlertTriangle, 
  Shield, 
  CheckCircle, 
  Search, 
  Bell, 
  User, 
  ChevronLeft, 
  ChevronRight,
  Pin, 
  Clipboard, 
  Trash, 
  Terminal, 
  Database, 
  Wifi, 
  ArrowUpRight,
  Sparkles,
  Info,
  CheckCircle2,
  AlertCircle,
  Factory
} from 'lucide-react';

/**
 * COMPONENT: GLOWING SKELETON LOADER
 */
function SkeletonLoader() {
  return (
    <div className="flex flex-col gap-8 animate-pulse text-left">
      <div className="glass-panel p-6 border border-[rgba(255,255,255,0.03)] h-[120px] flex flex-col justify-between">
        <div className="h-6 w-1/3 skeleton-box" />
        <div className="h-4 w-1/2 skeleton-box" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="glass-panel h-[120px] skeleton-box" />
        ))}
      </div>
      <div className="glass-panel h-[320px] skeleton-box" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass-panel h-[300px] skeleton-box" />
        <div className="glass-panel h-[300px] skeleton-box" />
      </div>
    </div>
  );
}

const filterAndFormatLogs = (logs) => {
  if (!logs) return [];
  
  const filtered = logs.filter(log => {
    const msg = log.message.toLowerCase();
    
    // Remove tick status/progress logs (telemetry internals & debug spam)
    if (msg.includes("remaining:") && msg.includes("ticks")) return false;
    if (msg.includes("preparing product") && msg.includes("remaining")) return false;
    if (msg.includes("utilization") || msg.includes("snapshot") || msg.includes("heartbeat") || msg.includes("ping")) return false;
    
    // Remove coordinates & position logs
    if (/coordinate|position|coords|x:|y:|z:/i.test(msg)) return false;
    
    // Remove ROS/MQTT infrastructure logs & database telemetry
    if (/ros|mqtt|broker|subscribed|publish|postgres|database/i.test(msg)) return false;
    
    return true;
  });

  return filtered.map(log => {
    let msg = log.message;
    
    // Map backend messages to clean, operator-friendly, uppercase formats
    if (msg.includes("successfully stored in ASRS")) {
      const match = msg.match(/(P\d+)/);
      const pId = match ? match[1] : "Product";
      msg = `${pId} STORED IN ASRS`;
    } else if (msg.includes("finished processing") && msg.includes("Transferring to Conveyor2")) {
      const match = msg.match(/(P\d+)/);
      const pId = match ? match[1] : "Product";
      msg = `COBOT COMPLETED ${pId}`;
    } else if (msg.includes("Transferred product") && msg.includes("Conveyor1")) {
      const match = msg.match(/(P\d+)/);
      const pId = match ? match[1] : "Product";
      msg = `AMR MOVED ${pId} TO C1`;
    } else if (msg.includes("finished picking completed product") && msg.includes("Conveyor2")) {
      const match = msg.match(/(P\d+)/);
      const pId = match ? match[1] : "Product";
      msg = `AMR RETRIEVED ${pId} FROM C2`;
    } else if (msg.includes("finished picking") && msg.includes("from ASRS")) {
      const match = msg.match(/(P\d+)/);
      const pId = match ? match[1] : "Product";
      msg = `AMR RETRIEVED ${pId} FROM ASRS`;
    } else if (msg.includes("ASRS received")) {
      const match = msg.match(/(P\d+)/);
      const pId = match ? match[1] : "Product";
      msg = `ASRS RECEIVED ${pId}`;
    } else if (msg.includes("Conveyor1 transferring product")) {
      const match = msg.match(/(P\d+)/);
      const pId = match ? match[1] : "Product";
      msg = `C1 TRANSFERRED ${pId} TO COBOT`;
    } else if (msg.includes("starts preparing product")) {
      const match = msg.match(/(P\d+)/);
      const pId = match ? match[1] : "Product";
      msg = `ASRS PREPARING ${pId}`;
    } else if (msg.includes("Cobot starts processing")) {
      const match = msg.match(/(P\d+)/);
      const pId = match ? match[1] : "Product";
      msg = `COBOT PROCESSING ${pId}`;
    } else if (msg.includes("Conveyor1 now holding product")) {
      const match = msg.match(/(P\d+)/);
      const pId = match ? match[1] : "Product";
      msg = `C1 HOLDING ${pId}`;
    } else if (msg.includes("Conveyor2 now holding completed product")) {
      const match = msg.match(/(P\d+)/);
      const pId = match ? match[1] : "Product";
      msg = `C2 HOLDING COMPLETED ${pId}`;
    } else if (msg.includes("Auto-run simulation enabled")) {
      msg = `SIMULATION AUTO-RUN ENABLED`;
    } else if (msg.includes("Auto-run simulation paused")) {
      msg = `SIMULATION AUTO-RUN PAUSED`;
    } else if (msg.includes("Manual step triggered")) {
      msg = `MANUAL STEP TRIGGERED`;
    } else if (msg.includes("Simulation step delay adjusted")) {
      msg = `SIMULATION SPEED ADJUSTED`;
    } else if (msg.includes("Deadlock condition detected")) {
      msg = `DEADLOCK DETECTED IN ROUTING`;
    } else {
      msg = msg.toUpperCase();
    }

    return {
      ...log,
      message: msg
    };
  });
};

export default function App() {
  // Global states
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [speed, setSpeed] = useState(1000);
  
  // Navigation & Skeletons Loaders
  const [currentPage, setCurrentPage] = useState('home'); 
  const [screenLoading, setScreenLoading] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  
  // Right Diagnostics sidebar toggles
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [rightPanelPinned, setRightPanelPinned] = useState(true);

  // Event logger terminal variables
  const [logSearchQuery, setLogSearchQuery] = useState('');
  const [terminalCategory, setTerminalCategory] = useState('ALL'); 
  const [localLogs, setLocalLogs] = useState([]);

  // Mock MQTT published telemetries
  const [brokerMsgCount, setBrokerMsgCount] = useState(128);

  // Operational Preference States
  const [autoScrollLogs, setAutoScrollLogs] = useState(true);
  const [liveAnimation, setLiveAnimation] = useState(true);
  const [diagnosticsFeed, setDiagnosticsFeed] = useState(true);
  const [soundAlerts, setSoundAlerts] = useState(false);

  const consoleContainerRef = useRef(null);

  // Immutable Factory Snapshots store per simulation tick T
  const [snapshots, setSnapshots] = useState({});

  // Dynamic timestamp update stamps
  const lastUpdatedTime = useMemo(() => {
    const d = new Date();
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }, [state?.tick]);

  // Lazy loading delay loop
  const handlePageChange = (page) => {
    if (page === 'analytics' || page === 'gantt' || page === 'reports') {
      setScreenLoading(true);
      setCurrentPage(page);
      setTimeout(() => {
        setScreenLoading(false);
      }, 400); // smooth 400ms loading skeleton transition
    } else {
      setCurrentPage(page);
    }
  };

  // Sync logs buffer
  useEffect(() => {
    if (state?.logs) {
      setLocalLogs(state.logs);
    }
  }, [state?.logs]);

  // Poll state function
  const fetchState = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const data = await apiService.getState();
      setState(data);
      setSpeed(data.step_delay_ms);
      setError(null);
      
      if (data.auto_run) {
        setBrokerMsgCount(c => c + 3);
      }
    } catch (err) {
      console.error("API Fetch Error:", err);
      setError("Digital Twin server offline. Please make sure FastAPI backend is running on port 8000.");
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  // Initial Poll & Intervals
  useEffect(() => {
    fetchState(true);
  }, []);

  useEffect(() => {
    const pollInterval = state?.auto_run ? 400 : 2000;
    const timer = setInterval(() => {
      fetchState(false);
    }, pollInterval);

    return () => clearInterval(timer);
  }, [state?.auto_run]);

  // Auto-scroll logs
  useEffect(() => {
    if (autoScrollLogs && consoleContainerRef.current) {
      consoleContainerRef.current.scrollTop = consoleContainerRef.current.scrollHeight;
    }
  }, [localLogs, autoScrollLogs]);

  // Sync backend-recorded immutable snapshots
  useEffect(() => {
    if (state && state.snapshots) {
      setSnapshots(state.snapshots);
    }
  }, [state]);


  // Controls triggers
  const handleStep = async () => {
    try {
      const data = await apiService.step();
      setState(data);
    } catch (err) {
      alert("Error triggering simulation step.");
    }
  };

  const handleReset = async () => {
    if (window.confirm("Are you sure you want to reset the factory floor?")) {
      try {
        const data = await apiService.reset();
        setState(data);
      } catch (err) {
        alert("Error resetting simulation.");
      }
    }
  };

  const handleToggleAutoRun = async () => {
    if (!state) return;
    try {
      let data;
      if (state.auto_run) {
        data = await apiService.stopAutoRun();
      } else {
        data = await apiService.startAutoRun();
      }
      setState(data);
    } catch (err) {
      alert("Error toggling auto-run.");
    }
  };

  const handleSpeedChange = async (e) => {
    const newSpeed = parseInt(e.target.value);
    setSpeed(newSpeed);
    try {
      const data = await apiService.setSpeed(newSpeed);
      setState(data);
    } catch (err) {
      console.error("Error setting speed:", err);
    }
  };

  const handleSpeedPreset = async (presetSpeed) => {
    setSpeed(presetSpeed);
    try {
      const data = await apiService.setSpeed(presetSpeed);
      setState(data);
    } catch (err) {
      console.error("Error setting speed preset:", err);
    }
  };

  // Calculate high-fidelity metrics
  const analytics = useMemo(() => {
    if (!state) return null;

    const products = Object.values(state.products);
    const machines = Object.values(state.machines);

    const completed = products.filter(p => p.state === 'FINISHED');
    const inProgress = products.filter(p => p.state !== 'WAITING' && p.state !== 'FINISHED');
    const waiting = products.filter(p => p.state === 'WAITING');

    const totalCycle = completed.reduce((sum, p) => sum + (p.total_cycle_time || 0), 0);
    const avgCycleTime = completed.length > 0 ? (totalCycle / completed.length).toFixed(1) : '0';

    let maxUtil = -1;
    let bottleneck = 'None';
    machines.forEach(m => {
      if (m.utilization_ticks > maxUtil && m.id !== 'ASRS') {
        maxUtil = m.utilization_ticks;
        bottleneck = m.id;
      }
    });

    const activeUtilizationList = machines.map(m => ({
      id: m.id,
      rate: state.tick > 0 ? Math.round((m.utilization_ticks / state.tick) * 100) : 0
    }));

    const avgUtilization = activeUtilizationList.length > 0
      ? Math.round(activeUtilizationList.reduce((sum, item) => sum + item.rate, 0) / activeUtilizationList.length)
      : 0;

    return {
      completedCount: completed.length,
      inProgressCount: inProgress.length,
      waitingCount: waiting.length,
      avgCycleTime,
      bottleneck,
      utilizationList: activeUtilizationList,
      avgUtilization
    };
  }, [state]);
  
  const factoryHealth = useMemo(() => {
    if (!state) return { label: 'Offline', color: 'text-red-400 bg-red-950/20 border-red-500/20', dotBg: 'bg-red-500', pulse: false };
    if (state.is_deadlocked) return { label: 'Critical', color: 'text-red-400 bg-red-950/20 border-red-500/20', dotBg: 'bg-red-500', pulse: true };
    const hasWarnings = state.logs?.some(l => l.level === 'WARNING' && l.tick >= state.tick - 5);
    if (hasWarnings) return { label: 'Warning', color: 'text-yellow-400 bg-yellow-950/20 border-yellow-500/20', dotBg: 'bg-yellow-500', pulse: true };
    return { label: 'Stable', color: 'text-emerald-400 bg-emerald-950/20 border-emerald-500/20', dotBg: 'bg-emerald-500', pulse: true };
  }, [state]);

  const systemStatus = useMemo(() => {
    if (error) {
      return { label: 'Offline', colorClass: 'bg-red-500', textClass: 'text-red-400', pulse: false };
    }
    if (state?.is_deadlocked) {
      return { label: 'Warning', colorClass: 'bg-yellow-500', textClass: 'text-yellow-400', pulse: true };
    }
    return { label: 'Online', colorClass: 'bg-emerald-500', textClass: 'text-emerald-400', pulse: true };
  }, [error, state]);

  const getMachineStatusInfo = (mKey, mState) => {
    if (!mState || mState === 'IDLE' || mState === 'EMPTY') {
      return { label: 'IDLE', color: '#64748B', glow: 'none', bg: 'rgba(15,23,42,0.4)', border: 'rgba(255,255,255,0.03)' };
    }
    if (mState.includes('WAITING') || mState.includes('STANDBY')) {
      return { label: 'WAITING', color: '#EAB308', glow: '0 0 8px rgba(234,179,8,0.2)', bg: 'rgba(234,179,8,0.03)', border: 'rgba(234,179,8,0.2)' };
    }
    if (mState.includes('BLOCKED') || mState.includes('STALLED') || mState.includes('ERROR')) {
      return { label: 'BLOCKED', color: '#EF4444', glow: '0 0 12px rgba(239,68,68,0.3)', bg: 'rgba(239,68,68,0.05)', border: 'rgba(239,68,68,0.3)' };
    }
    if (mState.includes('COMPLETE') || mState.includes('FINISHED') || mState.includes('STORED')) {
      return { label: 'COMPLETE', color: '#10B981', glow: '0 0 8px rgba(16,185,129,0.2)', bg: 'rgba(16,185,129,0.03)', border: 'rgba(16,185,129,0.2)' };
    }
    
    let activeColor = '#3B82F6';
    if (mKey === 'AMR') activeColor = '#06B6D4';
    else if (mKey === 'Conveyor1') activeColor = '#F97316';
    else if (mKey === 'Cobot') activeColor = '#8B5CF6';
    else if (mKey === 'Conveyor2') activeColor = '#10B981';

    return { 
      label: mState.replace(/_PRODUCT/g, '').replace(/_TO_AMR/g, '').replace(/_TO_COBOT/g, '').replace(/_FROM_AMR/g, '').replace(/_/g, ' '), 
      color: activeColor, 
      glow: `0 0 12px ${activeColor}30`, 
      bg: `${activeColor}05`, 
      border: activeColor
    };
  };

  const getProductJourneyChips = (p) => {
    if (p.state === 'WAITING') {
      return ['ASRS', 'WAITING'];
    }
    
    const path = ['ASRS'];
    if (p.history && p.history.length > 0) {
      p.history.forEach(h => {
        const match = h.match(/Location=([a-zA-Z0-9_]+)/);
        if (match) {
          const loc = match[1];
          let mappedLoc = loc;
          if (loc === 'Conveyor1') mappedLoc = 'C1';
          if (loc === 'Conveyor2') mappedLoc = 'C2';
          if (loc === 'FINISHED') mappedLoc = 'ASRS (Stored)';
          
          if (path[path.length - 1] !== mappedLoc) {
            path.push(mappedLoc);
          }
        }
      });
    }
    
    if (path.length === 1 && p.state !== 'FINISHED') {
      return ['ASRS', 'NOT STARTED'];
    }

    let currLoc = p.location;
    if (currLoc === 'Conveyor1') currLoc = 'C1';
    if (currLoc === 'Conveyor2') currLoc = 'C2';
    if (currLoc === 'FINISHED') currLoc = 'ASRS (Stored)';
    
    if (path[path.length - 1] !== currLoc) {
      path.push(currLoc);
    }
    
    return path;
  };

  const getCurrentOperationText = () => {
    if (!state) return 'System standby';
    
    const amr = state.machines.AMR;
    const cobot = state.machines.Cobot;
    const asrs = state.machines.ASRS;
    const c1 = state.machines.Conveyor1;
    const c2 = state.machines.Conveyor2;

    // 1. Conveyor2 completed-product handling (highest)
    if (c2 && (c2.state === 'HOLDING_COMPLETED_PRODUCT' || c2.state === 'RECEIVING_PRODUCT')) {
      return `Conveyor2 holding completed product ${c2.current_product_id || ''}`;
    }
    
    // 2. Cobot processing
    if (cobot && (cobot.state === 'PROCESSING' || cobot.state === 'SENDING_TO_CONVEYOR2' || cobot.state === 'RECEIVING_PRODUCT')) {
      if (cobot.state === 'PROCESSING') return `Cobot processing product ${cobot.current_product_id || ''}`;
      return `Cobot transferring completed product ${cobot.current_product_id || ''}`;
    }
    
    // 3. AMR transport
    if (amr && amr.state !== 'IDLE') {
      if (amr.state === 'MOVING_TO_CONVEYOR2') {
        return `AMR moving to retrieve completed product ${amr.current_product_id || ''} from Conveyor2`;
      }
      if (amr.state === 'RETURNING_TO_ASRS') {
        return `AMR returning completed product ${amr.current_product_id || ''} to ASRS`;
      }
      if (amr.state === 'MOVING_TO_CONVEYOR1') {
        return `AMR transporting product ${amr.current_product_id || ''} to Conveyor1`;
      }
      if (amr.state === 'MOVING_TO_ASRS') {
        return `AMR moving toward ASRS to collect product ${amr.current_product_id || ''}`;
      }
      if (amr.state === 'WAITING') {
        return `AMR waiting for product ${amr.current_product_id || ''} at ASRS`;
      }
      if (amr.state === 'PICKING_PRODUCT') {
        return `AMR picking product ${amr.current_product_id || ''}`;
      }
      return `AMR state: ${amr.state.replace(/_/g, ' ')}`;
    }
    
    // 4. ASRS preparing
    if (asrs && asrs.state !== 'IDLE') {
      if (asrs.state === 'PREPARING_PRODUCT') return `ASRS preparing product ${asrs.current_product_id || ''}`;
      if (asrs.state === 'RECEIVING_PRODUCT') return `ASRS receiving product ${asrs.current_product_id || ''}`;
      if (asrs.state === 'STORING_PRODUCT') return `ASRS storing product ${asrs.current_product_id || ''} in vertical shelves`;
      return `ASRS state: ${asrs.state.replace(/_/g, ' ')}`;
    }

    // 5. Idle (lowest)
    return 'System is idle. Awaiting next dispatch sequence.';
  };

  const getNextOperationText = () => {
    if (!state) return 'System standby';
    
    const amr = state.machines.AMR;
    const cobot = state.machines.Cobot;
    const asrs = state.machines.ASRS;
    const c1 = state.machines.Conveyor1;
    const c2 = state.machines.Conveyor2;

    // Check Conveyor2Completed product drop-off
    if (c2 && c2.current_product_id && c2.state === 'HOLDING_COMPLETED_PRODUCT') {
      return `AMR retrieving completed product ${c2.current_product_id} for storage`;
    }

    // Check Cobot processing completion
    if (cobot && cobot.current_product_id && cobot.state === 'PROCESSING') {
      return `Conveyor2 buffering completed product ${cobot.current_product_id}`;
    }

    // Check Conveyor1 material transfer
    if (c1 && c1.current_product_id) {
      return `Cobot preparing to process ${c1.current_product_id}`;
    }

    // Check AMR transport
    if (amr && amr.current_product_id) {
      if (amr.state === 'MOVING_TO_CONVEYOR1') {
        return `Conveyor1 receiving product ${amr.current_product_id}`;
      }
      if (amr.state === 'MOVING_TO_ASRS' || amr.state === 'RETURNING_TO_ASRS') {
        return `ASRS storing completed product ${amr.current_product_id}`;
      }
    }

    // Check ASRS preparing or next product in waiting queue
    const nextWaiting = Object.values(state.products).find(p => p.state === 'WAITING');
    if (nextWaiting) {
      return `ASRS preparing dispatch for product ${nextWaiting.id}`;
    }

    return 'System standby. Awaiting next dispatch sequence.';
  };

  const handleCopyLogs = () => {
    const logText = localLogs.map(l => `T+${l.tick} [${l.timestamp}] ${l.message}`).join('\n');
    navigator.clipboard.writeText(logText);
    alert("Simulation logs copied to clipboard!");
  };

  const handleClearLogs = () => {
    setLocalLogs([]);
  };

  const filteredTerminalLogs = useMemo(() => {
    return localLogs.filter(log => {
      const matchCategory = terminalCategory === 'ALL' || log.level === terminalCategory;
      const matchSearch = log.message.toLowerCase().includes(logSearchQuery.toLowerCase()) || 
                          log.timestamp.includes(logSearchQuery) ||
                          `t+${log.tick}`.includes(logSearchQuery.toLowerCase());
      return matchCategory && matchSearch;
    });
  }, [localLogs, terminalCategory, logSearchQuery]);

  if (loading && !state) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#04060A] text-[#F8FAFC] gap-4">
        <div className="w-12 h-12 border-4 border-[var(--cyber-cyan)] border-t-transparent rounded-full animate-spin"></div>
        <div className="font-semibold text-sm tracking-wider uppercase">Loading industrial platform telemetry...</div>
      </div>
    );
  }

  if (!state && error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#04060A] text-[#F8FAFC] gap-6 p-6 text-center select-none">
        <div className="w-16 h-16 rounded-full bg-red-950/40 border border-red-500/30 flex items-center justify-center text-red-500 text-2xl select-none animate-pulse">
          ⚠️
        </div>
        <div className="flex flex-col gap-2 max-w-md">
          <h2 className="text-xl font-bold uppercase tracking-wider text-red-500">Telemetry Server Offline</h2>
          <p className="text-sm text-slate-400 leading-relaxed font-medium">{error}</p>
        </div>
        <button 
          onClick={() => fetchState(true)}
          className="px-5 py-2.5 rounded-xl bg-slate-900 border border-[rgba(255,255,255,0.06)] hover:bg-slate-800 hover:border-slate-700 text-xs font-bold uppercase tracking-wider font-mono text-white transition-all card-hover"
        >
          🔄 Retry Telemetry Connection
        </button>
      </div>
    );
  }

  const activeProds = state ? Object.values(state.products).filter(p => p.state !== 'FINISHED' && p.state !== 'WAITING') : [];
  const activeProdStr = activeProds.map(p => p.id).join(', ') || 'None';

  return (
    <div className={`layout-shell min-h-screen select-none font-sans ${currentPage === 'gantt' ? 'gantt-active' : ''}`}>
      
      {/* 2. LEFT FIXED SIDEBAR PANEL (260px expanded, 72px collapsed) */}
      <aside className={`sidebar-nav hidden md:flex flex-col select-none ${sidebarCollapsed ? 'collapsed' : ''}`}>
        
        {/* Sidebar Header - ONLY brand elements */}
        <div className="sidebar-header">
          <div className="flex items-center gap-3 w-full justify-start pl-1">
            <span className="bg-slate-950 border border-[rgba(255,255,255,0.06)] w-10 h-10 rounded-xl flex items-center justify-center select-none shadow-[0_0_12px_rgba(0,242,254,0.05)] flex-shrink-0">
              <Factory className="w-5 h-5 text-[var(--cyber-cyan)]" />
            </span>
            {!sidebarCollapsed && (
              <div className="text-left leading-tight">
                <h2 className="sidebar-header-title">Smart Factory</h2>
                <p className="sidebar-header-subtitle">Operations Control Center</p>
              </div>
            )}
          </div>
        </div>

        {/* Navigation group */}
        <div className="sidebar-section">
          <nav className="flex flex-col gap-3">
            
            <button
              onClick={() => handlePageChange('home')}
              className={`sidebar-link ${currentPage === 'home' ? 'active-link' : ''}`}
              title={sidebarCollapsed ? "Dashboard" : ""}
            >
              <Home className="w-[18px] h-[18px] flex-shrink-0" />
              <span className="sidebar-label">Dashboard</span>
            </button>

            <button
              onClick={() => handlePageChange('floor')}
              className={`sidebar-link ${currentPage === 'floor' ? 'active-link' : ''}`}
              title={sidebarCollapsed ? "Live Factory" : ""}
            >
              <Factory className="w-[18px] h-[18px] flex-shrink-0 text-[var(--cyber-cyan)]" />
              <span className="sidebar-label">Live Factory</span>
            </button>

            <button
              onClick={() => handlePageChange('analytics')}
              className={`sidebar-link ${currentPage === 'analytics' ? 'active-link' : ''}`}
              title={sidebarCollapsed ? "Analytics" : ""}
            >
              <Activity className="w-[18px] h-[18px] flex-shrink-0" />
              <span className="sidebar-label">Analytics</span>
            </button>

            <button
              onClick={() => handlePageChange('gantt')}
              className={`sidebar-link ${currentPage === 'gantt' ? 'active-link' : ''}`}
              title={sidebarCollapsed ? "Gantt" : ""}
            >
              <Calendar className="w-[18px] h-[18px] flex-shrink-0" />
              <span className="sidebar-label">Gantt</span>
            </button>

            <button
              onClick={() => handlePageChange('timeline')}
              className={`sidebar-link ${currentPage === 'timeline' ? 'active-link' : ''}`}
              title={sidebarCollapsed ? "Timeline" : ""}
            >
              <Clock className="w-[18px] h-[18px] flex-shrink-0" />
              <span className="sidebar-label">Timeline</span>
            </button>

            <button
              onClick={() => handlePageChange('telemetry')}
              className={`sidebar-link ${currentPage === 'telemetry' ? 'active-link' : ''}`}
              title={sidebarCollapsed ? "Telemetry" : ""}
            >
              <Shield className="w-[18px] h-[18px] flex-shrink-0" />
              <span className="sidebar-label">Telemetry</span>
            </button>

            <button
              onClick={() => handlePageChange('reports')}
              className={`sidebar-link ${currentPage === 'reports' ? 'active-link' : ''}`}
              title={sidebarCollapsed ? "Reports" : ""}
            >
              <BarChart3 className="w-[18px] h-[18px] flex-shrink-0" />
              <span className="sidebar-label">Reports</span>
            </button>

            <button
              onClick={() => handlePageChange('settings')}
              className={`sidebar-link ${currentPage === 'settings' ? 'active-link' : ''}`}
              title={sidebarCollapsed ? "Settings" : ""}
            >
              <Settings className="w-[18px] h-[18px] flex-shrink-0" />
              <span className="sidebar-label">Settings</span>
            </button>

          </nav>
        </div>

        {/* Bottom section with toggle and compact status */}
        <div className="mt-auto flex flex-col gap-3 w-full">
          <button 
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="sidebar-link text-slate-500 hover:text-white flex items-center justify-start bg-slate-950/20 border border-[rgba(255,255,255,0.03)] hover:bg-slate-900/40"
            title={sidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-[18px] h-[18px] flex-shrink-0" />
            ) : (
              <>
                <ChevronLeft className="w-[18px] h-[18px] flex-shrink-0" />
                <span className="sidebar-label">Collapse Menu</span>
              </>
            )}
          </button>

          <div className={`sidebar-status ${sidebarCollapsed ? 'collapsed' : 'expanded'}`}>
            <span className={`w-2.5 h-2.5 rounded-full ${systemStatus.colorClass} ${systemStatus.pulse ? 'animate-pulse' : ''}`} />
            {!sidebarCollapsed && (
              <span className="text-[11px] font-mono font-bold text-slate-400">
                System: <span className="text-white uppercase">{systemStatus.label}</span>
              </span>
            )}
          </div>
        </div>

      </aside>

      {/* Main workspace flex container - zero-overlap column layout */}
      <div className="main-workspace">
        
        {/* 1. TOP NAV WORKSPACE PANEL (70px) */}
        <header className="top-navbar flex items-center justify-between px-6 flex-shrink-0 select-none">
          
          {/* Global Simulation control center */}
          <div className="flex items-center gap-2">
            <button 
              onClick={handleToggleAutoRun} 
              className={`control-btn ${state?.auto_run ? 'active-pause' : 'active-play'}`}
            >
              {state?.auto_run ? (
                <>
                  <Pause className="w-3.5 h-3.5" /> Pause Sim
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" /> Run Sim
                </>
              )}
            </button>

            <button 
              onClick={handleStep} 
              disabled={state?.auto_run}
              className="control-btn"
            >
              <ChevronRight className="w-3.5 h-3.5" /> Step
            </button>
            
            <button 
              onClick={handleReset} 
              className="control-btn hover:text-white"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>

          {/* Telemetry diagnostics stats */}
          <div className="flex items-center gap-4">
            
            {/* Tick Indicator */}
            <div className="flex items-center bg-[#070A12] border border-[rgba(255,255,255,0.04)] rounded-xl px-3.5 py-1.5 gap-3 shadow-[inset_0_1px_3px_rgba(0,0,0,0.4)]">
              <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider select-none">Current Tick</span>
              <span className="text-sm font-extrabold text-[var(--cyber-cyan)] font-mono">{state?.tick || 0} T</span>
            </div>

            {/* System Status Indicator */}
            <div className="flex items-center bg-[#070A12] border border-[rgba(255,255,255,0.04)] rounded-xl px-3.5 py-1.5 gap-3 shadow-[inset_0_1px_3px_rgba(0,0,0,0.4)]">
              <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider select-none">System Status</span>
              <span className={`text-sm font-extrabold font-mono flex items-center gap-1.5 ${systemStatus.textClass}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${systemStatus.colorClass} ${systemStatus.pulse ? 'animate-pulse' : ''}`} />
                {systemStatus.label}
              </span>
            </div>

            <div className="w-px h-6 bg-slate-800" />
            
            <div className="flex items-center gap-3">
              <div className="relative">
                <Bell className="w-4 h-4 text-slate-400 cursor-pointer hover:text-white transition-colors" />
                <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-orange-500" />
              </div>
              <User className="w-4 h-4 text-slate-400 cursor-pointer hover:text-white transition-colors" />
            </div>

          </div>

        </header>

        {/* Workspace body layout wrapper */}
        <div className="workspace-body">

        {/* 3. DYNAMIC CONTENT AREA SHELL (Center Content area - Max width 1600px, padding 32px, gap 48px) */}
        <div className="content-area-shell custom-scrollbar">
          
          <div className="page-container">
            
            {/* If screen transition is in progress, render beautiful Skeleton Loaders */}
            {screenLoading ? (
              <SkeletonLoader />
            ) : (
              <>
                {/* PAGE: REDESIGNED 5-ROW HOME LANDING OVERVIEW SCREEN */}
                {state && currentPage === 'home' && (
                  <div className="scada-container select-none animate-fadeIn">
                    
                    {/* Top Control Bar (Siemens SCADA style) */}
                    <div className="scada-control-bar">
                      <button 
                        onClick={handleToggleAutoRun} 
                        className={`scada-btn ${state?.auto_run ? 'active-pause' : 'active-play'}`}
                      >
                        {state?.auto_run ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{state?.auto_run ? 'PAUSE SIM' : 'RUN SIM'}</span>
                      </button>

                      <button 
                        onClick={handleStep} 
                        disabled={state?.auto_run}
                        className="scada-btn"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                        <span>STEP</span>
                      </button>
                      
                      <button 
                        onClick={handleReset} 
                        className="scada-btn"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>RESET</span>
                      </button>
                    </div>

                    {/* KPI Grid Section */}
                    <div className="scada-kpi-grid">
                      {/* Row 1, Card 1: Factory Health */}
                      <div className="scada-kpi-card">
                        <div className="scada-label">Factory Health</div>
                        <div className="scada-value">{state?.is_deadlocked ? '0%' : '96%'}</div>
                        <div className="scada-subtext" style={{ color: state?.is_deadlocked ? '#EF4444' : '#84CC16', fontWeight: 600 }}>
                          {state?.is_deadlocked ? 'CRITICAL' : 'STABLE'}
                        </div>
                      </div>

                      {/* Row 1, Card 2: Current Tick */}
                      <div className="scada-kpi-card">
                        <div className="scada-label">Current Tick</div>
                        <div className="scada-value">T+{state.tick}</div>
                        <div className="scada-subtext" style={{ color: '#00F2FE', fontWeight: 600 }}>LIVE</div>
                      </div>

                      {/* Row 1, Card 3: Active Items */}
                      <div className="scada-kpi-card">
                        <div className="scada-label">Active Items</div>
                        <div className="scada-value" style={{ fontSize: '18px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          {Object.values(state.products).filter(p => p.state !== 'FINISHED' && p.state !== 'WAITING').map(p => (
                            <span key={p.id} style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', padding: '2px 6px', borderRadius: '4px', fontSize: '12px' }}>
                              {p.id}
                            </span>
                          ))}
                          {Object.values(state.products).filter(p => p.state !== 'FINISHED' && p.state !== 'WAITING').length === 0 && '-'}
                        </div>
                        <div className="scada-subtext">IN PIPELINE</div>
                      </div>

                      {/* Row 2, Card 1: Completed */}
                      <div className="scada-kpi-card" style={{ minHeight: '160px' }}>
                        <div className="scada-label">Completed</div>
                        <div className="scada-value">{analytics?.completedCount} / 5</div>
                        <div className="scada-subtext">Stored Products</div>
                      </div>

                      {/* Row 2, Card 2 & 3: Current Factory State */}
                      <div className="scada-kpi-card-state col-span-2" style={{ minHeight: '160px' }}>
                        <div className="scada-label">Current Factory State</div>
                        <div style={{ flexGrow: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                          <div className="font-semibold text-white" style={{ fontSize: '18px', lineHeight: '1.3', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {getCurrentOperationText()}
                          </div>
                        </div>
                        <div className="scada-subtext" style={{ fontSize: '13px', color: '#94A3B8' }}>
                          Next: {getNextOperationText()}
                        </div>
                      </div>
                    </div>

                    {/* Split Columns Section (Left 45% / Right 55%) */}
                    <div className="flex flex-col lg:flex-row gap-[20px] items-start w-full">
                      
                      {/* Left: Operations Panel (45% width) */}
                      <div className="w-full lg:w-[45%] flex flex-col gap-[16px]">
                                          {/* Section 1: Machine States (Visual Anchor) */}
                        <div className="scada-panel">
                          <div className="pb-2 border-b border-[rgba(255,255,255,0.04)] mb-3">
                            <h3 className="scada-label" style={{ fontWeight: 700 }}>Machine States</h3>
                          </div>
                          
                          <div className="overflow-x-auto w-full">
                            <table className="scada-machine-table">
                              <thead>
                                <tr className="text-slate-500 font-bold uppercase tracking-wider text-[11px] font-mono border-b border-[rgba(255,255,255,0.06)]">
                                  <th className="text-left pb-2 font-mono" style={{ width: '80px' }}>MACHINE</th>
                                  <th className="text-left pb-2 font-mono">STATE</th>
                                  <th className="text-right pb-2 font-mono" style={{ width: '70px' }}>PRODUCT</th>
                                </tr>
                              </thead>
                              <tbody>
                                {['ASRS', 'AMR', 'Conveyor1', 'Cobot', 'Conveyor2'].map(mKey => {
                                  const label = mKey === 'Conveyor1' ? 'C1' : mKey === 'Conveyor2' ? 'C2' : mKey.toUpperCase();
                                  const m = state.machines[mKey];
                                  const mState = m?.state || 'IDLE';
                                  const mProd = m?.current_product_id || '--';
                                  const stateInfo = getMachineStatusInfo(mKey, mState);
                                  
                                  // Clean operational state labels for SCADA style
                                  let cleanStateLabel = mState
                                    .replace(/_PRODUCT/g, '')
                                    .replace(/_TO_AMR/g, '')
                                    .replace(/_TO_COBOT/g, '')
                                    .replace(/_FROM_AMR/g, '')
                                    .replace(/_/g, ' ')
                                    .toUpperCase();

                                  if (cleanStateLabel === 'HOLDING COMPLETED PRODUCT') cleanStateLabel = 'HOLDING COMPLETED';
                                  
                                  return (
                                    <tr key={mKey} className="scada-machine-row">
                                      <td className="font-bold text-left font-mono" style={{ color: stateInfo.color, width: '80px' }}>{label}</td>
                                      <td className="font-mono" style={{ color: mState !== 'IDLE' && mState !== 'WAITING' ? stateInfo.color : '#64748B' }}>
                                        {cleanStateLabel}
                                      </td>
                                      <td className="text-right font-bold font-mono" style={{ width: '70px', color: mProd !== '--' ? 'var(--cyber-cyan)' : '#475569' }}>
                                        {mProd}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        {/* Section 2: Product States Grid (Compact) */}
                        <div className="scada-panel">
                          <div className="pb-2 border-b border-[rgba(255,255,255,0.04)] mb-3">
                            <h3 className="scada-label" style={{ fontWeight: 700 }}>Product States</h3>
                          </div>
                          
                          <div className="scada-product-grid">
                            {['P1', 'P2', 'P3', 'P4', 'P5'].map(pId => {
                              const p = state.products[pId] || { state: 'WAITING', location: 'ASRS' };
                              const isFinished = p.state === 'FINISHED';
                              const isWaiting = p.state === 'WAITING';
                              const loc = p.location === 'Conveyor1' ? 'C1' : p.location === 'Conveyor2' ? 'C2' : p.location.toUpperCase();
                              
                              const stateColor = isFinished 
                                ? '#10B981' 
                                : isWaiting 
                                  ? '#64748B' 
                                  : '#00F2FE';

                              let displayLoc = loc === 'FINISHED' ? 'ASRS' : loc;

                              return (
                                <div key={pId} className="scada-product-row">
                                  <span className="font-extrabold text-white font-mono">
                                    [{pId}]
                                  </span>
                                  <div className="flex items-center gap-2 font-bold font-mono">
                                    <span style={{ color: stateColor }}>
                                      {p.state.toUpperCase()}
                                    </span>
                                    <span className="text-slate-500">→</span>
                                    <span className="text-slate-300">
                                      {displayLoc}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Section 3: Diagnostics Feed */}
                        <div className="scada-panel">
                          <div className="pb-2 border-b border-[rgba(255,255,255,0.04)] mb-3">
                            <h3 className="scada-label" style={{ fontWeight: 700 }}>Diagnostics Feed</h3>
                          </div>
                          
                          <div className="scada-diagnostics-feed custom-scrollbar">
                            {filterAndFormatLogs(state.logs)
                              .slice() // Show all filtered logs chronologically
                              .reverse() // Newest first
                              .map((log, idx) => {
                                let logColor = '#E2E8F0';
                                if (log.level === 'WARNING') logColor = '#EF4444';
                                else if (log.level === 'SUCCESS') logColor = '#84CC16';
                                
                                return (
                                  <div key={idx} className="scada-diagnostics-row" style={{ color: logColor }}>
                                    <div className="flex items-center gap-2 truncate">
                                      <span className="font-extrabold text-slate-500 flex-shrink-0">T+{String(log.tick).padStart(2, '0')}</span>
                                      <span className="truncate">{log.message}</span>
                                    </div>
                                  </div>
                                );
                              })}
                            {filterAndFormatLogs(state.logs).length === 0 && (
                              <div className="text-slate-600 text-center py-4 font-mono text-[11px] uppercase">
                                No operational events recorded
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: Live Twin Preview Panel (55% width) - THE VISUAL HERO */}
                      <div className="w-full lg:w-[55%] flex flex-col items-stretch">
                        <div className="scada-preview-panel select-none relative">
                          <div className="flex justify-between items-center pb-2 border-b border-[rgba(255,255,255,0.04)] mb-3 text-[10px] text-slate-500 font-mono flex-shrink-0">
                            <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider">
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--cyber-cyan)] animate-ping" />
                              Live Operations Twin Monitor
                            </span>
                            <span 
                              onClick={() => handlePageChange('floor')} 
                              className="text-[9px] text-[var(--cyber-cyan)] font-bold uppercase tracking-widest hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              Full Screen View ↗
                            </span>
                          </div>
                          
                          <div className="flex-grow w-full flex items-center justify-center overflow-hidden rounded relative">
                            <FactoryFloor machines={state.machines} products={state.products} compact={true} />
                            
                            {/* Real-time status indicators floating at the bottom */}
                            <div className="absolute bottom-3 left-3 right-3 flex justify-between items-center bg-slate-950/85 border border-slate-800/80 backdrop-blur-md rounded p-2 gap-2 text-[8px] font-mono select-none pointer-events-none">
                              {['ASRS', 'AMR', 'Conveyor1', 'Cobot', 'Conveyor2'].map(mId => {
                                const m = state.machines[mId];
                                const mState = m?.state || 'IDLE';
                                const mProd = m?.current_product_id;
                                const label = mId === 'Conveyor1' ? 'C1' : mId === 'Conveyor2' ? 'C2' : mId;
                                
                                let displayState = mState.replace(/_PRODUCT/g, '').replace(/_TO_AMR/g, '').replace(/_TO_COBOT/g, '').replace(/_FROM_AMR/g, '').replace(/_/g, ' ');
                                if (displayState === 'HOLDING COMPLETED PRODUCT') displayState = 'HOLDING COMPLETED';
                                
                                return (
                                  <div key={mId} className="flex items-center gap-1 leading-none">
                                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: getMachineColor(mId) }} />
                                    <span className="text-slate-400 font-bold">{label}:</span>
                                    <span className="text-white uppercase font-extrabold">{displayState} {mProd ? `(${mProd})` : ''}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>

                    </div>
                  </div>
                )}

                {/* PAGE: STANDALONE DIGITAL TWIN FLOOR PAGE (LIVE OPERATIONS ONLY - NO ANALYTICS) */}
                {state && currentPage === 'floor' && (
                  <div className="scada-container select-none animate-fadeIn" style={{ gap: '16px', padding: '0 0 20px 0' }}>
                    
                    {/* Top Control Bar (Siemens SCADA style) */}
                    <div className="scada-control-bar" style={{ height: '50px', marginBottom: '4px' }}>
                      <button 
                        onClick={handleToggleAutoRun} 
                        className={`scada-btn ${state?.auto_run ? 'active-pause' : 'active-play'}`}
                      >
                        {state?.auto_run ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{state?.auto_run ? 'PAUSE SIM' : 'RUN SIM'}</span>
                      </button>

                      <button 
                        onClick={handleStep} 
                        disabled={state?.auto_run}
                        className="scada-btn"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                        <span>STEP</span>
                      </button>
                      
                      <button 
                        onClick={handleReset} 
                        className="scada-btn"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>RESET</span>
                      </button>
                    </div>

                    {/* Factory Digital Twin SVG Hero Section */}
                    <div className="live-factory-hero">
                      <FactoryFloor machines={state.machines} products={state.products} compact={false} />
                    </div>

                    {/* Bottom Operations Grid - 60% / 40% Split */}
                    <div className="live-factory-bottom-grid w-full">
                      
                      {/* Left Side (60%) - Machine States Table */}
                      <div className="scada-panel flex flex-col gap-[12px]" style={{ position: 'relative', zIndex: 1 }}>
                        <div className="pb-2 border-b border-[rgba(255,255,255,0.04)]">
                          <h3 className="text-[15px] font-semibold text-white uppercase tracking-wider">Machine States</h3>
                          <p className="text-[11px] text-slate-500 uppercase font-mono mt-0.5">Real-time status of manufacturing line hardware</p>
                        </div>
                        
                        <div className="overflow-x-auto w-full flex-grow">
                          <table className="scada-machine-table">
                            <thead>
                              <tr className="text-slate-500 font-bold uppercase tracking-wider text-[11px] font-mono border-b border-[rgba(255,255,255,0.06)]">
                                <th className="text-left pb-2 font-mono" style={{ width: '80px' }}>MACHINE</th>
                                <th className="text-left pb-2 font-mono">STATE</th>
                                <th className="text-right pb-2 font-mono" style={{ width: '80px' }}>PRODUCT</th>
                              </tr>
                            </thead>
                            <tbody>
                              {['ASRS', 'AMR', 'Conveyor1', 'Cobot', 'Conveyor2'].map(mKey => {
                                const label = mKey === 'Conveyor1' ? 'C1' : mKey === 'Conveyor2' ? 'C2' : mKey.toUpperCase();
                                const m = state.machines[mKey];
                                const mState = m?.state || 'IDLE';
                                const mProd = m?.current_product_id || '--';
                                
                                // Machine Identity Colors for Machine names
                                const machineColors = {
                                  ASRS: '#3B82F6', // Blue
                                  AMR: '#06B6D4', // Cyan
                                  Conveyor1: '#F97316', // Orange
                                  Cobot: '#8B5CF6', // Purple
                                  Conveyor2: '#10B981', // Green
                                };
                                const nameColor = machineColors[mKey] || '#FFFFFF';

                                // Clean operational state labels for SCADA style
                                let cleanStateLabel = mState
                                  .replace(/_PRODUCT/g, '')
                                  .replace(/_TO_AMR/g, '')
                                  .replace(/_TO_COBOT/g, '')
                                  .replace(/_FROM_AMR/g, '')
                                  .replace(/_/g, ' ')
                                  .toUpperCase();

                                if (cleanStateLabel === 'HOLDING COMPLETED PRODUCT') cleanStateLabel = 'HOLDING COMPLETED';
                                
                                return (
                                  <tr key={mKey} className="scada-machine-row">
                                    <td className="font-bold text-left font-mono" style={{ color: nameColor, width: '80px' }}>
                                      {label}
                                    </td>
                                    <td className="font-mono text-slate-300">
                                      {cleanStateLabel}
                                    </td>
                                    <td className="text-right font-bold font-mono text-[var(--cyber-cyan)]" style={{ width: '80px', color: mProd !== '--' ? 'var(--cyber-cyan)' : '#475569' }}>
                                      {mProd}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>

                        {/* Right Side (40%) - Product States & Diagnostics Feed */}
                      <div className="flex flex-col gap-[16px]">
                        <div className="scada-panel flex flex-col gap-[12px]">
                          <div className="pb-2 border-b border-[rgba(255,255,255,0.04)]">
                            <h3 className="text-[15px] font-semibold text-white uppercase tracking-wider">Product States</h3>
                            <p className="text-[11px] text-slate-500 uppercase font-mono mt-0.5">Current location and cycle status</p>
                          </div>
                          
                          <div className="flex flex-col gap-[8px]">
                            {['P1', 'P2', 'P3', 'P4', 'P5'].map(pId => {
                              const p = state.products[pId] || { state: 'WAITING', location: 'ASRS' };
                              const isFinished = p.state === 'FINISHED';
                              const isWaiting = p.state === 'WAITING';
                              
                              const displayState = isFinished ? 'STORED' : p.state.replace(/_/g, ' ').toUpperCase();
                              const displayLoc = p.location === 'Conveyor1' ? 'C1' : p.location === 'Conveyor2' ? 'C2' : p.location === 'FINISHED' ? 'ASRS' : p.location.toUpperCase();
                              
                              // Color states dynamically
                              const stateColor = isFinished ? '#10B981' : isWaiting ? '#64748B' : '#06B6D4';
                              
                              return (
                                <div 
                                  key={pId} 
                                  className="grid grid-cols-[40px_1fr_80px] items-center px-[8px] font-mono text-[12px] whitespace-nowrap overflow-hidden text-ellipsis"
                                  style={{ height: '36px', background: '#05080E', border: '1px solid rgba(255,255,255,0.04)', borderRadius: '4px' }}
                                >
                                  <span className="font-bold text-white">[{pId}]</span>
                                  <span style={{ color: stateColor }} className="truncate font-semibold">{displayState}</span>
                                  <span className="text-slate-400 text-right truncate">{displayLoc}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Diagnostics Feed Panel */}
                        <div className="scada-panel flex flex-col gap-[12px]">
                          <div className="pb-2 border-b border-[rgba(255,255,255,0.04)]">
                            <h3 className="text-[15px] font-semibold text-white uppercase tracking-wider">Diagnostics Feed</h3>
                            <p className="text-[11px] text-slate-500 uppercase font-mono mt-0.5">Real-time SCADA operational event stream</p>
                          </div>
                          
                          <div 
                            className="scada-diagnostics-feed custom-scrollbar" 
                            style={{ maxHeight: '220px', overflowY: 'auto' }}
                          >
                            {filterAndFormatLogs(state.logs)
                              .slice()
                              .reverse()
                              .map((log, idx) => {
                                let logColor = '#E2E8F0';
                                if (log.level === 'WARNING') logColor = '#EF4444';
                                else if (log.level === 'SUCCESS') logColor = '#84CC16';
                                
                                return (
                                  <div key={idx} className="scada-diagnostics-row" style={{ color: logColor }}>
                                    <div className="flex items-center gap-[8px] truncate">
                                      <span className="font-extrabold text-slate-500 flex-shrink-0">T+{String(log.tick).padStart(2, '0')}</span>
                                      <span className="truncate uppercase">{log.message}</span>
                                    </div>
                                  </div>
                                );
                              })}
                            {filterAndFormatLogs(state.logs).length === 0 && (
                              <div className="text-slate-600 text-center py-4 font-mono text-[11px] uppercase">
                                No operational events recorded
                              </div>
                            )}
                          </div>
                        </div>

                      </div>

                    </div>

                  </div>
                )}

                {/* PAGE: STANDALONE ANALYTICS DASHBOARD */}
                {state && currentPage === 'analytics' && (
                  <AnalyticsDashboard state={state} analytics={analytics} snapshots={snapshots} />
                )}

                {/* PAGE: STANDALONE GANTT VIEW SCREEN */}
                {state && currentPage === 'gantt' && (
                  <GanttChartPage 
                    products={state.products} 
                    currentTick={state.tick} 
                    snapshots={snapshots} 
                    analytics={analytics} 
                  />
                )}

                {/* PAGE: STANDALONE CHRONOLOGICAL TIMELINE SCREEN */}
                {state && currentPage === 'timeline' && (
                  <EventTimelinePage products={state.products} />
                )}

                {/* PAGE: STANDALONE PRODUCT TELEMETRY SUMMARY SCREEN */}
                {state && currentPage === 'telemetry' && (
                  <ProductTelemetryPage 
                    products={state.products} 
                    machines={state.machines} 
                    currentTick={state.tick} 
                    snapshots={snapshots} 
                    logs={filterAndFormatLogs(state.logs)}
                  />
                )}

                {/* PAGE: STANDALONE SYSTEM REPORTS SUMMARY SCREEN */}
                {state && currentPage === 'reports' && (
                  <SystemReportsPage state={state} analytics={analytics} />
                )}

                {/* PAGE: STANDALONE SYSTEM SETTINGS SCREEN */}
                {state && currentPage === 'settings' && (
                  <div className="flex flex-col gap-5 text-left">
                    
                    {/* TOP STATUS STRIP (4 KPI CARDS) */}
                    <div className="settings-status-strip">
                      
                      {/* SIMULATION CARD */}
                      <div className="settings-status-card">
                        <div className="flex flex-col min-w-0">
                          <span className="text-[11px] text-slate-500 font-bold uppercase tracking-wider truncate">Simulation</span>
                          <span className={`text-[18px] font-bold tracking-tight truncate ${state.auto_run ? 'text-[var(--cyber-emerald)]' : 'text-amber-500'}`}>
                            {state.auto_run ? "RUNNING" : "PAUSED"}
                          </span>
                        </div>
                        <Clock className={`w-5 h-5 flex-shrink-0 ${state.auto_run ? 'text-[var(--cyber-emerald)] animate-pulse' : 'text-amber-500'}`} />
                      </div>

                      {/* MQTT CARD */}
                      <div className="settings-status-card">
                        <div className="flex flex-col min-w-0">
                          <span className="text-[11px] text-slate-500 font-bold uppercase tracking-wider truncate">MQTT Broker</span>
                          <span className="text-[18px] font-bold tracking-tight text-[var(--cyber-emerald)] truncate">CONNECTED</span>
                        </div>
                        <Wifi className="w-5 h-5 text-[var(--cyber-emerald)] flex-shrink-0" />
                      </div>

                      {/* DATABASE CARD */}
                      <div className="settings-status-card">
                        <div className="flex flex-col min-w-0">
                          <span className="text-[11px] text-slate-500 font-bold uppercase tracking-wider truncate">Database</span>
                          <span className="text-[18px] font-bold tracking-tight text-[var(--cyber-emerald)] truncate">ONLINE</span>
                        </div>
                        <Database className="w-5 h-5 text-[var(--cyber-emerald)] flex-shrink-0" />
                      </div>

                      {/* ROS CARD */}
                      <div className="settings-status-card">
                        <div className="flex flex-col min-w-0">
                          <span className="text-[11px] text-slate-500 font-bold uppercase tracking-wider truncate">ROS Client</span>
                          <span className="text-[18px] font-bold tracking-tight text-[var(--cyber-emerald)] truncate">ACTIVE</span>
                        </div>
                        <Activity className="w-5 h-5 text-[var(--cyber-emerald)] flex-shrink-0" />
                      </div>

                    </div>

                    {/* MAIN SETTINGS GRID (60% / 40%) */}
                    <div className="settings-grid">
                      
                      {/* LEFT COLUMN (60%) */}
                      <div className="flex flex-col gap-5">
                        
                        {/* Simulation Controls Panel */}
                        <div className="settings-panel">
                          <div className="settings-panel-title">
                            <Clock className="w-4 h-4 text-[var(--cyber-cyan)]" />
                            <span>Simulation Controls</span>
                          </div>

                          <div className="flex flex-col gap-4">
                            {/* Speed Slider Row */}
                            <div className="settings-row">
                              <span className="text-xs text-slate-400 font-medium truncate">Speed Slider:</span>
                              <div className="flex items-center gap-4">
                                <input 
                                  type="range" 
                                  min="200" 
                                  max="4000" 
                                  step="100"
                                  value={speed} 
                                  onChange={handleSpeedChange}
                                  className="flex-grow accent-[var(--cyber-cyan)] cursor-pointer h-1 rounded-sm bg-slate-950 appearance-none"
                                />
                                <span className="text-xs text-[var(--cyber-cyan)] font-mono font-bold min-w-[65px] text-right">{speed} ms</span>
                              </div>
                            </div>

                            {/* Tick Delay Row */}
                            <div className="settings-row">
                              <span className="text-xs text-slate-400 font-medium truncate">Tick Delay:</span>
                              <span className="text-xs text-white font-mono">{speed} ms</span>
                            </div>

                            {/* Presets Row */}
                            <div className="settings-row">
                              <span className="text-xs text-slate-400 font-medium truncate">Preset Modes:</span>
                              <div className="flex gap-2">
                                <button 
                                  onClick={() => handleSpeedPreset(1500)}
                                  className={`px-3 py-1 text-xs font-bold border rounded-sm transition-colors ${speed === 1500 ? 'bg-[var(--cyber-cyan)] text-black border-[var(--cyber-cyan)]' : 'bg-transparent text-slate-400 border-[#1A2638] hover:border-slate-500'}`}
                                >
                                  Slow
                                </button>
                                <button 
                                  onClick={() => handleSpeedPreset(1000)}
                                  className={`px-3 py-1 text-xs font-bold border rounded-sm transition-colors ${speed === 1000 ? 'bg-[var(--cyber-cyan)] text-black border-[var(--cyber-cyan)]' : 'bg-transparent text-slate-400 border-[#1A2638] hover:border-slate-500'}`}
                                >
                                  Normal
                                </button>
                                <button 
                                  onClick={() => handleSpeedPreset(500)}
                                  className={`px-3 py-1 text-xs font-bold border rounded-sm transition-colors ${speed === 500 ? 'bg-[var(--cyber-cyan)] text-black border-[var(--cyber-cyan)]' : 'bg-transparent text-slate-400 border-[#1A2638] hover:border-slate-500'}`}
                                >
                                  Fast
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Factory Preferences Panel */}
                        <div className="settings-panel">
                          <div className="settings-panel-title">
                            <Settings className="w-4 h-4 text-[var(--cyber-cyan)]" />
                            <span>Factory Preferences</span>
                          </div>

                          <div className="settings-toggle-group">
                            {/* Auto Scroll Logs */}
                            <div className="settings-row-toggle">
                              <span className="text-xs text-slate-300 font-medium truncate">Auto Scroll Logs</span>
                              <label className="relative inline-flex items-center cursor-pointer">
                                <input 
                                  type="checkbox" 
                                  checked={autoScrollLogs} 
                                  onChange={(e) => setAutoScrollLogs(e.target.checked)}
                                  className="sr-only peer"
                                />
                                <div className="w-8 h-4 bg-slate-950 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-slate-400 peer-checked:after:bg-[var(--cyber-cyan)] after:rounded-full after:h-3 after:w-[14px] after:transition-all peer-checked:bg-[rgba(0,242,254,0.2)] border border-[#1A2638]"></div>
                              </label>
                            </div>

                            {/* Live Animation */}
                            <div className="settings-row-toggle">
                              <span className="text-xs text-slate-300 font-medium truncate">Live Animation</span>
                              <label className="relative inline-flex items-center cursor-pointer">
                                <input 
                                  type="checkbox" 
                                  checked={liveAnimation} 
                                  onChange={(e) => setLiveAnimation(e.target.checked)}
                                  className="sr-only peer"
                                />
                                <div className="w-8 h-4 bg-slate-950 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-slate-400 peer-checked:after:bg-[var(--cyber-cyan)] after:rounded-full after:h-3 after:w-[14px] after:transition-all peer-checked:bg-[rgba(0,242,254,0.2)] border border-[#1A2638]"></div>
                              </label>
                            </div>

                            {/* Diagnostics Feed */}
                            <div className="settings-row-toggle">
                              <span className="text-xs text-slate-300 font-medium truncate">Diagnostics Feed</span>
                              <label className="relative inline-flex items-center cursor-pointer">
                                <input 
                                  type="checkbox" 
                                  checked={diagnosticsFeed} 
                                  onChange={(e) => setDiagnosticsFeed(e.target.checked)}
                                  className="sr-only peer"
                                />
                                <div className="w-8 h-4 bg-slate-950 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-slate-400 peer-checked:after:bg-[var(--cyber-cyan)] after:rounded-full after:h-3 after:w-[14px] after:transition-all peer-checked:bg-[rgba(0,242,254,0.2)] border border-[#1A2638]"></div>
                              </label>
                            </div>

                            {/* Sound Alerts */}
                            <div className="settings-row-toggle">
                              <span className="text-xs text-slate-300 font-medium truncate">Sound Alerts</span>
                              <label className="relative inline-flex items-center cursor-pointer">
                                <input 
                                  type="checkbox" 
                                  checked={soundAlerts} 
                                  onChange={(e) => setSoundAlerts(e.target.checked)}
                                  className="sr-only peer"
                                />
                                <div className="w-8 h-4 bg-slate-950 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-slate-400 peer-checked:after:bg-[var(--cyber-cyan)] after:rounded-full after:h-3 after:w-[14px] after:transition-all peer-checked:bg-[rgba(0,242,254,0.2)] border border-[#1A2638]"></div>
                              </label>
                            </div>
                          </div>
                        </div>

                      </div>

                      {/* RIGHT COLUMN (40%) */}
                      <div className="flex flex-col gap-5">
                        
                        {/* System Connectivity Panel */}
                        <div className="settings-panel">
                          <div className="settings-panel-title">
                            <Wifi className="w-4 h-4 text-[var(--cyber-cyan)]" />
                            <span>System Connectivity</span>
                          </div>

                          <div className="flex flex-col gap-3">
                            <div className="settings-row">
                              <span className="text-xs text-slate-400 truncate">MQTT Broker:</span>
                              <div className="flex items-center">
                                <span className="settings-chip chip-success">CONNECTED</span>
                              </div>
                            </div>
                            <div className="settings-row">
                              <span className="text-xs text-slate-400 truncate">Database:</span>
                              <div className="flex items-center">
                                <span className="settings-chip chip-success">ONLINE</span>
                              </div>
                            </div>
                            <div className="settings-row">
                              <span className="text-xs text-slate-400 truncate">ROS Client:</span>
                              <div className="flex items-center">
                                <span className="settings-chip chip-success">ACTIVE</span>
                              </div>
                            </div>
                            <div className="settings-row">
                              <span className="text-xs text-slate-400 truncate">Simulation Engine:</span>
                              <div className="flex items-center">
                                <span className={`settings-chip ${state.auto_run ? 'chip-success' : 'chip-warning'}`}>
                                  {state.auto_run ? "RUNNING" : "PAUSED"}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* System Health Panel */}
                        <div className="settings-panel">
                          <div className="settings-panel-title">
                            <Shield className="w-4 h-4 text-[var(--cyber-cyan)]" />
                            <span>System Health</span>
                          </div>

                          <div className="flex flex-col">
                            <div className="settings-row settings-row-divided">
                              <span className="text-xs text-slate-400 truncate">Sync Health:</span>
                              <span className="text-xs font-mono font-bold text-[var(--cyber-emerald)]">Excellent</span>
                            </div>
                            <div className="settings-row settings-row-divided">
                              <span className="text-xs text-slate-400 truncate">Runtime Stability:</span>
                              <span className="text-xs font-mono font-bold text-[var(--cyber-emerald)]">Stable</span>
                            </div>
                            <div className="settings-row settings-row-divided">
                              <span className="text-xs text-slate-400 truncate">Connection Status:</span>
                              <span className="text-xs font-mono font-bold text-[var(--cyber-emerald)]">Healthy</span>
                            </div>
                          </div>
                        </div>

                      </div>

                    </div>

                  </div>
                )}
              </>
            )}

          </div>
        </div>

        {/* 4. RIGHT SIDEBAR DIAGNOSTICS & ALERTS FIXED PANEL (320px) */}
        <aside className={`right-panel p-4 flex flex-col justify-between flex-shrink-0 select-none ${(rightPanelOpen && currentPage !== 'gantt' && currentPage !== 'reports' && currentPage !== 'analytics') ? '' : 'collapsed'}`}>
          <div className="flex flex-col gap-5 text-left">
            
            {/* Header controls sidebar */}
            <div className="flex justify-between items-center border-b border-[rgba(255,255,255,0.04)] pb-3">
              <span className="text-[10px] text-slate-500 font-extrabold uppercase tracking-widest flex items-center gap-1.5 select-none">
                <Shield className="w-4 h-4 text-[var(--cyber-cyan)]" /> Control Diagnostics
              </span>
              
              <button 
                onClick={() => setRightPanelPinned(!rightPanelPinned)}
                className="text-slate-500 hover:text-white"
                title={rightPanelPinned ? 'Unpin Diagnostics' : 'Pin Diagnostics'}
              >
                <Pin className="w-3.5 h-3.5 rotate-45" />
              </button>
            </div>

            {/* AESTHETIC POLISH: Convert text blocks/lists into clean mini standalone cards with color chips */}
            <div className="flex flex-col gap-4 select-none">
              
              {/* Health Diagnostics status chip card */}
              <div className="glass-panel p-4 border border-[rgba(255,255,255,0.03)] flex flex-col gap-2 shadow-[0_4px_12px_rgba(0,0,0,0.4)]">
                <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Health Status</span>
                <div className="flex justify-between items-center mt-1">
                  <span className="text-[11px] font-mono text-slate-300 font-bold">System Status</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-950/20 border border-emerald-500/20 text-[#84CC16] font-bold font-mono text-[9px] flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#84CC16]" /> 🟢 Healthy
                  </span>
                </div>
              </div>

              {/* Deadlock checker status chip card */}
              <div className="glass-panel p-4 border border-[rgba(255,255,255,0.03)] flex flex-col gap-2 shadow-[0_4px_12px_rgba(0,0,0,0.4)]">
                <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Deadlock Checker</span>
                <div className="flex justify-between items-center mt-1">
                  <span className="text-[11px] font-mono text-slate-300 font-bold">Routing State</span>
                  {state?.is_deadlocked ? (
                    <span className="px-2 py-0.5 rounded bg-red-950/20 border border-red-500/20 text-[#EF4444] font-bold font-mono text-[9px] flex items-center gap-1">
                      🔴 Critical
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-emerald-950/20 border border-emerald-500/20 text-[#84CC16] font-bold font-mono text-[9px] flex items-center gap-1">
                      🟢 Safe
                    </span>
                  )}
                </div>
              </div>

              {currentPage !== 'analytics' && (
                <>
                  {/* Conveyor 2 priority gate chip card */}
                  <div className="glass-panel p-4 border border-[rgba(255,255,255,0.03)] flex flex-col gap-2 shadow-[0_4px_12px_rgba(0,0,0,0.4)]">
                    <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Conveyor 2 Gates</span>
                    <div className="flex justify-between items-center mt-1">
                      <span className="text-[11px] font-mono text-slate-300 font-bold">Clearance priority</span>
                      {state?.machines?.Conveyor2?.state === 'HOLDING_COMPLETED_PRODUCT' ? (
                        <span className="px-2 py-0.5 rounded bg-amber-950/20 border border-amber-500/20 text-amber-500 font-bold font-mono text-[9px] flex items-center gap-1 animate-pulse">
                          🟡 Warning
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-500 font-bold font-mono text-[9px] flex items-center gap-1">
                          🟢 Standby
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Active Pipeline Items list card */}
                  <div className="glass-panel p-4 border border-[rgba(255,255,255,0.03)] flex flex-col gap-3 shadow-[0_4px_12px_rgba(0,0,0,0.4)]">
                    <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider border-b border-[rgba(255,255,255,0.04)] pb-1">
                      Active Items Pipelines
                    </span>
                    
                    <div className="flex flex-col gap-2 max-h-[140px] overflow-y-auto pr-1 custom-scrollbar">
                      {state?.products && Object.values(state.products)
                        .filter(p => p.state !== 'FINISHED' && p.state !== 'WAITING')
                        .map(p => {
                          const progressRate = p.events.length > 0 ? Math.round((p.events.length / 10) * 100) : 10;
                          return (
                            <div key={p.id} className="flex flex-col gap-1.5 p-2 bg-[#05080E] rounded-lg border border-[rgba(255,255,255,0.015)] font-mono text-[9px]">
                              <div className="flex justify-between text-white font-bold uppercase select-none">
                                <span>Item {p.id}</span>
                                <span className="text-[var(--cyber-cyan)]">{progressRate}%</span>
                              </div>
                              <div className="w-full h-1 bg-slate-900 rounded-full overflow-hidden">
                                <div className="h-full bg-[var(--cyber-cyan)]" style={{ width: `${progressRate}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      {(!state?.products || Object.values(state.products).filter(p => p.state !== 'FINISHED' && p.state !== 'WAITING').length === 0) && (
                        <div className="text-slate-600 text-center py-2 font-mono text-[9px] uppercase select-none">
                          No active pipelines
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Warnings and anomalies log card */}
                  <div className="glass-panel p-4 border border-[rgba(255,255,255,0.03)] flex flex-col gap-3 shadow-[0_4px_12px_rgba(0,0,0,0.4)]">
                    <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider border-b border-[rgba(255,255,255,0.04)] pb-1">
                      Diagnostics warnings feed
                    </span>
                    
                    <div className="flex flex-col gap-2 max-h-[140px] overflow-y-auto pr-1 custom-scrollbar">
                      {state?.logs && filterAndFormatLogs(state.logs)
                        .filter(log => log.level === 'WARNING' || log.level === 'SUCCESS')
                        .slice(-3)
                        .reverse()
                        .map((log, idx) => (
                          <div 
                            key={idx} 
                            className={`p-2 rounded-lg border text-[8px] font-mono text-left leading-relaxed flex gap-2 ${
                              log.level === 'WARNING' 
                                ? 'bg-[#EF4444]10 border-[#EF4444]20 text-[#EF4444]' 
                                : 'bg-[#84CC16]10 border-[#84CC16]20 text-[#84CC16]'
                            }`}
                          >
                            <span className="font-extrabold select-none flex-shrink-0">T+{log.tick}</span>
                            <span>{log.message}</span>
                          </div>
                        ))}
                      {(!state?.logs || filterAndFormatLogs(state.logs).filter(log => log.level === 'WARNING' || log.level === 'SUCCESS').length === 0) && (
                        <div className="text-slate-600 text-center py-2 font-mono text-[9px] uppercase select-none">
                          No anomalies recorded
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}

            </div>

          </div>


        </aside>

        </div> {/* Closes workspace-body */}
      </div> {/* Closes main-workspace */}
    </div>
  );
}
