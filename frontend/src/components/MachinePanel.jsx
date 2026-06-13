import React from 'react';

const MACHINE_ICONS = {
  ASRS: '🏭',
  AMR: '🤖',
  Conveyor1: '⚙️',
  Cobot: '🦾',
  Conveyor2: '📦',
};

const STATE_COLORS = {
  // ASRS
  IDLE: 'border-slate-500 text-slate-400',
  PREPARING_PRODUCT: 'border-[var(--cyber-yellow)] text-[var(--cyber-yellow)]',
  HANDING_TO_AMR: 'border-[var(--cyber-cyan)] text-[var(--cyber-cyan)]',
  RECEIVING_PRODUCT: 'border-[var(--cyber-purple)] text-[var(--cyber-purple)]',
  STORING_PRODUCT: 'border-[var(--cyber-purple)] text-[var(--cyber-purple)]',
  // AMR
  MOVING_TO_ASRS: 'border-[var(--cyber-cyan)] text-[var(--cyber-cyan)]',
  WAITING: 'border-[var(--cyber-yellow)] text-[var(--cyber-yellow)]',
  PICKING_PRODUCT: 'border-[var(--cyber-cyan)] text-[var(--cyber-cyan)]',
  MOVING_TO_CONVEYOR1: 'border-[var(--cyber-cyan)] text-[var(--cyber-cyan)]',
  MOVING_TO_CONVEYOR2: 'border-[var(--cyber-emerald)] text-[var(--cyber-emerald)]',
  RETURNING_TO_ASRS: 'border-[var(--cyber-purple)] text-[var(--cyber-purple)]',
  // Conveyors & Cobot
  RECEIVING_PRODUCT: 'border-[var(--cyber-cyan)] text-[var(--cyber-cyan)]',
  HOLDING_PRODUCT: 'border-[var(--cyber-yellow)] text-[var(--cyber-yellow)]',
  TRANSFERRING_TO_COBOT: 'border-[var(--cyber-cyan)] text-[var(--cyber-cyan)]',
  PROCESSING: 'border-[var(--cyber-purple)] text-[var(--cyber-purple)] animate-pulse',
  SENDING_TO_CONVEYOR2: 'border-[var(--cyber-emerald)] text-[var(--cyber-emerald)]',
  HOLDING_COMPLETED_PRODUCT: 'border-[var(--cyber-emerald)] text-[var(--cyber-emerald)]',
};

export default function MachinePanel({ machines, tickCount }) {
  if (!machines) return null;

  return (
    <div className="w-full">
      <h3 className="title-tech text-base uppercase tracking-wider mb-4">Machine Resource States</h3>
      
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        {Object.values(machines).map((m) => {
          const isBusy = m.state !== 'IDLE' && m.state !== 'WAITING';
          const utilizationRate = tickCount > 0 ? Math.round((m.utilization_ticks / tickCount) * 100) : 0;
          
          return (
            <div 
              key={m.id} 
              className={`glass-panel p-4 flex flex-col justify-between relative overflow-hidden`}
              style={{
                borderLeft: isBusy ? `3px solid ${isBusy ? 'var(--cyber-cyan)' : 'transparent'}` : '1px solid var(--border-glass)',
              }}
            >
              {/* Card Header */}
              <div className="flex justify-between items-start mb-3">
                <span className="text-2xl">{MACHINE_ICONS[m.id]}</span>
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{m.id}</span>
              </div>

              {/* Machine State Display */}
              <div className="mb-4">
                <div className="text-[10px] uppercase font-semibold text-slate-500 tracking-wider mb-1">State</div>
                <div className="font-semibold text-sm truncate max-w-full" style={{ color: isBusy ? 'var(--cyber-cyan)' : 'var(--cyber-slate)' }}>
                  {m.state}
                </div>
              </div>

              {/* Occupied product */}
              <div className="mb-4">
                <div className="text-[10px] uppercase font-semibold text-slate-500 tracking-wider mb-1">Carried Item</div>
                {m.current_product_id ? (
                  <span className="inline-block bg-[rgba(0,242,254,0.1)] border border-[rgba(0,242,254,0.3)] text-[var(--cyber-cyan)] text-xs font-bold px-2 py-0.5 rounded">
                    {m.current_product_id}
                  </span>
                ) : (
                  <span className="text-xs text-slate-600 font-semibold">—</span>
                )}
              </div>

              {/* Utilization metrics */}
              <div className="mt-2 pt-3 border-t border-[rgba(255,255,255,0.04)]">
                <div className="flex justify-between text-[10px] text-slate-400 font-medium mb-1">
                  <span>Utilization</span>
                  <span>{utilizationRate}%</span>
                </div>
                {/* Progress bar */}
                <div className="w-full h-1 bg-[rgba(255,255,255,0.05)] rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-[var(--cyber-cyan)]" 
                    style={{ 
                      width: `${utilizationRate}%`, 
                      boxShadow: '0 0 8px var(--cyber-cyan)',
                      transition: 'width 0.5s ease-in-out'
                    }}
                  />
                </div>
                <div className="text-[9px] text-slate-500 mt-1">
                  {m.utilization_ticks} / {tickCount} Ticks Active
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
