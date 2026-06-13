import React from 'react';

const STEPS = [
  { name: 'ASRS Shelf', state: 'WAITING' },
  { name: 'ASRS Prep', state: 'PREPARING' },
  { name: 'AMR Pick', state: 'MOVING' },
  { name: 'C1 Belt', state: 'MOVING' },
  { name: 'Cobot Work', state: 'PROCESSING' },
  { name: 'C2 Completed', state: 'WAITING_AT_C2' },
  { name: 'AMR Return', state: 'RETURNING' },
  { name: 'ASRS Storage', state: 'FINISHED' }
];

const getStepIndex = (product) => {
  if (!product) return 0;
  
  const state = product.state;
  const loc = product.location;
  
  if (state === 'FINISHED') return 7;
  if (state === 'RETURNING') return 6;
  if (state === 'WAITING_AT_C2' || state === 'READY_AT_C2') return 5;
  if (state === 'PROCESSING') return 4;
  if (state === 'MOVING' && loc === 'Conveyor1') return 3;
  if (state === 'MOVING' && loc === 'AMR') return 2;
  if (state === 'PREPARING' || state === 'READY_FOR_PICKUP') return 1;
  return 0; // WAITING
};

export default function ProductPanel({ products }) {
  if (!products) return null;

  return (
    <div className="glass-panel p-6 w-full relative">
      <h3 className="title-tech text-base uppercase tracking-wider mb-6">Product Lifecycles & Workflow Tracking</h3>
      
      <div className="flex flex-col gap-6">
        {Object.values(products).map((p) => {
          const currentStep = getStepIndex(p);
          const isFinished = p.state === 'FINISHED';
          const isProcessing = p.state !== 'WAITING' && !isFinished;
          
          return (
            <div key={p.id} className="flex flex-col xl:flex-row justify-between xl:items-center gap-4 pb-6 border-b border-[rgba(255,255,255,0.03)] last:border-b-0 last:pb-0">
              {/* Product Basic Info */}
              <div className="flex items-center gap-4 min-w-[200px]">
                <div 
                  className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold text-sm`}
                  style={{
                    background: isFinished 
                      ? 'rgba(5, 255, 196, 0.1)' 
                      : isProcessing 
                        ? 'rgba(0, 242, 254, 0.1)' 
                        : 'rgba(255, 255, 255, 0.02)',
                    border: `1px solid ${
                      isFinished 
                        ? 'var(--cyber-emerald)' 
                        : isProcessing 
                          ? 'var(--cyber-cyan)' 
                          : 'rgba(255, 255, 255, 0.08)'
                    }`,
                    color: isFinished 
                      ? 'var(--cyber-emerald)' 
                      : isProcessing 
                        ? 'var(--cyber-cyan)' 
                        : 'var(--cyber-slate)',
                    boxShadow: isProcessing ? '0 0 10px rgba(0, 242, 254, 0.15)' : 'none'
                  }}
                >
                  {p.id}
                </div>
                
                <div>
                  <div className="font-semibold text-sm">{p.id}</div>
                  <div className="flex gap-2 items-center mt-1">
                    <span 
                      className="text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider"
                      style={{
                        background: isFinished 
                          ? 'rgba(5,255,196,0.08)' 
                          : isProcessing 
                            ? 'rgba(0,242,254,0.08)' 
                            : 'rgba(255,255,255,0.02)',
                        color: isFinished 
                          ? 'var(--cyber-emerald)' 
                          : isProcessing 
                            ? 'var(--cyber-cyan)' 
                            : 'var(--cyber-slate)',
                      }}
                    >
                      {p.state}
                    </span>
                    <span className="text-[10px] text-slate-500 font-medium">@{p.location}</span>
                  </div>
                </div>
              </div>

              {/* Step Flow Tracker */}
              <div className="flex-grow flex items-center justify-between relative py-2 overflow-x-auto custom-scrollbar">
                {/* Connector line behind */}
                <div className="absolute left-[3%] right-[3%] top-1/2 h-0.5 bg-[rgba(255,255,255,0.05)] -translate-y-1/2 z-0" />
                <div 
                  className="absolute left-[3%] top-1/2 h-0.5 bg-[var(--cyber-cyan)] -translate-y-1/2 z-0 transition-all duration-500" 
                  style={{ width: `${(currentStep / 7) * 94}%`, boxShadow: '0 0 8px var(--cyber-cyan)' }}
                />
                
                {STEPS.map((step, idx) => {
                  const isActive = idx === currentStep;
                  const isCompleted = idx < currentStep;
                  const isLast = idx === STEPS.length - 1;
                  
                  return (
                    <div key={idx} className="flex flex-col items-center z-10 min-w-[70px] relative">
                      {/* Step Circle Node */}
                      <div 
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold transition-all duration-300`}
                        style={{
                          background: isActive 
                            ? 'var(--cyber-cyan)' 
                            : isCompleted 
                              ? 'rgba(0, 242, 254, 0.15)' 
                              : '#0A0E17',
                          border: `2px solid ${
                            isActive 
                              ? 'var(--cyber-cyan)' 
                              : isCompleted 
                                ? 'var(--cyber-cyan)' 
                                : 'rgba(255,255,255,0.08)'
                          }`,
                          color: isActive ? '#000' : isCompleted ? 'var(--cyber-cyan)' : 'var(--cyber-slate)',
                          boxShadow: isActive ? '0 0 10px var(--cyber-cyan)' : 'none'
                        }}
                      >
                        {isCompleted ? '✓' : idx + 1}
                      </div>
                      {/* Step Text Label */}
                      <span 
                        className={`text-[9px] font-semibold mt-2 text-center truncate max-w-[72px] transition-colors`}
                        style={{ color: isActive ? 'var(--cyber-cyan)' : isCompleted ? '#FFF' : 'var(--cyber-slate)' }}
                      >
                        {step.name}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Cycle Time / finished details */}
              <div className="flex xl:flex-col justify-between items-end min-w-[120px] text-right gap-2">
                {p.total_cycle_time !== null ? (
                  <>
                    <div className="text-xs text-slate-400 font-medium">Cycle Time</div>
                    <div className="text-sm font-bold text-[var(--cyber-emerald)]">
                      ⏱️ {p.total_cycle_time} Ticks
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-xs text-slate-500 font-medium">Duration</div>
                    <div className="text-xs font-semibold text-slate-600">In Progress</div>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
