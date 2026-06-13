import React, { useMemo } from 'react';

/**
 * Returns coordinate coordinates for AMR based on its active state
 */
const getAMRCoordinates = (state, currentProductId, products) => {
  // AMR Node coordinates
  const ASRS_NODE = { x: 230, y: 320 };
  const C1_NODE = { x: 380, y: 220 };
  const C2_NODE = { x: 550, y: 320 };

  if (!state) return ASRS_NODE;

  switch (state) {
    case 'MOVING_TO_ASRS':
    case 'WAITING':
    case 'PICKING_PRODUCT':
      // If picking completed product from C2, it might still be at C2 node,
      // but otherwise it's at ASRS.
      if (currentProductId) {
        const prod = products[currentProductId];
        if (prod && (prod.state === 'READY_AT_C2' || prod.state === 'WAITING_AT_C2')) {
          return C2_NODE;
        }
      }
      return ASRS_NODE;

    case 'MOVING_TO_CONVEYOR1':
      return C1_NODE;

    case 'MOVING_TO_CONVEYOR2':
      return C2_NODE;

    case 'RETURNING_TO_ASRS':
      return ASRS_NODE;

    case 'IDLE':
    default:
      return ASRS_NODE;
  }
};

export default function FactoryFloor({ machines, products, compact = false }) {
  // Extract state safety values
  const asrsState = machines?.ASRS?.state || 'IDLE';
  const amrState = machines?.AMR?.state || 'IDLE';
  const c1State = machines?.Conveyor1?.state || 'IDLE';
  const cobotState = machines?.Cobot?.state || 'IDLE';
  const c2State = machines?.Conveyor2?.state || 'IDLE';

  const amrProdId = machines?.AMR?.current_product_id;
  const c1ProdId = machines?.Conveyor1?.current_product_id;
  const cobotProdId = machines?.Cobot?.current_product_id;
  const c2ProdId = machines?.Conveyor2?.current_product_id;

  // Compute AMR Position with smooth CSS transition
  const amrPos = useMemo(() => {
    return getAMRCoordinates(amrState, amrProdId, products || {});
  }, [amrState, amrProdId, products]);

  // Determine what products are stored statically in ASRS slots
  const asrsProducts = useMemo(() => {
    if (!products) return [];
    return Object.values(products).filter(
      (p) => p.location === 'ASRS' && p.state !== 'PREPARING' && p.state !== 'RETURNING'
    );
  }, [products]);

  // Get current active vertical lifter slot height based on state
  const lifterY = useMemo(() => {
    if (asrsState === 'PREPARING_PRODUCT') return 160;
    if (asrsState === 'RECEIVING_PRODUCT' || asrsState === 'STORING_PRODUCT') return 240;
    return 320; // Default idle bottom position
  }, [asrsState]);

  const svgCanvas = (
    <svg
      viewBox="0 0 800 480"
      className={compact ? "w-full h-full select-none" : "w-full h-auto max-h-[440px] select-none"}
      style={{ background: '#090D16', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.03)', height: compact ? '100%' : 'auto' }}
    >

        {/* Grid Background Overlay */}
        <defs>
          <pattern id="factory-grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1" fill="rgba(255, 255, 255, 0.04)" />
          </pattern>
          <linearGradient id="cyber-glow-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#00F2FE" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#B5179E" stopOpacity="0.05" />
          </linearGradient>
        </defs>
        <rect width="100%" height="100%" fill="url(#factory-grid)" />

        {/* ========================================================================= */}
        {/* NETWORK PATHS (DASHED TRACKS FOR AMR) */}
        {/* ========================================================================= */}
        {/* Main AMR loops */}
        <path
          d="M 230 320 L 380 220 M 380 220 L 550 320 M 550 320 Z"
          fill="none"
          stroke="rgba(255, 255, 255, 0.05)"
          strokeWidth="6"
          strokeLinecap="round"
        />
        {/* Active flowing track glowing path */}
        <path
          d="M 230 320 L 380 220 M 380 220 L 550 320 M 550 320 Z"
          fill="none"
          stroke="rgba(0, 242, 254, 0.15)"
          strokeWidth="3"
          strokeLinecap="round"
          className="animate-belt"
          style={{ strokeDasharray: '8, 6' }}
        />

        {/* ========================================================================= */}
        {/* ASRS ASSEMBLY (LEFT ZONE) */}
        {/* ========================================================================= */}
        <g transform="translate(40, 100)">
          {/* Main frame enclosure */}
          <rect width="140" height="260" fill="rgba(15, 20, 32, 0.8)" stroke="rgba(255,255,255,0.06)" strokeWidth="2" rx="4" />
          
          {/* ASRS Shelf Slots Grid */}
          <g transform="translate(15, 20)">
            {/* 3x2 Grid Slots */}
            {[0, 1, 2].map((row) =>
              [0, 1].map((col) => {
                const index = row * 2 + col;
                const slotX = col * 60;
                const slotY = row * 70;
                const hasProduct = asrsProducts[index];
                
                return (
                  <g key={`${row}-${col}`} transform={`translate(${slotX}, ${slotY})`}>
                    <rect width="50" height="50" fill="#0C101A" stroke="rgba(255, 255, 255, 0.03)" rx="2" />
                    {/* Drawer slot lines */}
                    <line x1="5" y1="45" x2="45" y2="45" stroke="rgba(255,255,255,0.1)" strokeWidth="2" />
                    
                    {/* Render Product Box inside shelf */}
                    {hasProduct && (
                      <g transform="translate(10, 10)">
                        <rect width="30" height="25" fill="#1B243B" stroke="var(--cyber-slate)" strokeWidth="1" rx="2" />
                        <text x="15" y="17" fill="#E2E8F0" fontSize="9" fontWeight="700" textAnchor="middle">
                          {hasProduct.id}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })
            )}
          </g>

          {/* Crane vertical guide rail */}
          <line x1="125" y1="10" x2="125" y2="250" stroke="rgba(255,255,255,0.15)" strokeWidth="4" strokeLinecap="round" />
          
          {/* Vertical Lifter platform (glowing yellow elevator) */}
          <g transform={`translate(105, ${lifterY - 100})`} style={{ transition: 'transform 0.8s ease-in-out' }}>
            <rect width="30" height="8" fill="var(--cyber-yellow)" rx="2" className={asrsState !== 'IDLE' ? 'active-pulse' : ''} />
            <line x1="5" y1="4" x2="25" y2="4" stroke="#000" strokeWidth="2" />
            
            {/* If ASRS is preparing, show product box on lift */}
            {(asrsState === 'PREPARING_PRODUCT' || asrsState === 'RECEIVING_PRODUCT' || asrsState === 'STORING_PRODUCT') && (
              <g transform="translate(5, -20)">
                <rect width="20" height="18" fill="var(--cyber-purple)" stroke="var(--cyber-purple)" rx="2" />
                <text x="10" y="12" fill="#FFF" fontSize="8" fontWeight="700" textAnchor="middle">
                  {machines?.ASRS?.current_product_id || 'P'}
                </text>
              </g>
            )}
          </g>

          {/* ASRS Header Badge */}
          <rect x="25" y="-12" width="90" height="24" fill="#0C101A" stroke="rgba(255,255,255,0.08)" rx="4" />
          <text x="70" y="4" fill="var(--cyber-slate)" fontSize="9" fontWeight="700" textAnchor="middle" letterSpacing="0.05em">
            ASRS SYSTEM
          </text>
          
          {/* ASRS State Badge hovering */}
          <text x="70" y="245" fill={asrsState === 'IDLE' ? 'var(--cyber-slate)' : 'var(--cyber-cyan)'} fontSize="8" fontWeight="800" textAnchor="middle">
            {asrsState}
          </text>
        </g>

        {/* ========================================================================= */}
        {/* CONVEYOR 1 (TOP AREA) */}
        {/* ========================================================================= */}
        <g transform="translate(260, 100)">
          {/* Conveyor Belt Structural track */}
          <rect width="180" height="14" fill="#0E121E" stroke="rgba(255,255,255,0.05)" rx="4" />
          
          {/* Rotating roller gears */}
          {[15, 50, 90, 130, 165].map((xOffset) => (
            <g key={xOffset} transform={`translate(${xOffset}, 7)`}>
              <circle r="4" fill="#1C2333" stroke="rgba(255,255,255,0.2)" strokeWidth="1" className={c1State !== 'IDLE' ? 'animate-rotate' : ''} />
              <line x1="-3" y1="0" x2="3" y2="0" stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
            </g>
          ))}

          {/* Glowing belt indicator */}
          <line
            x1="10"
            y1="2"
            x2="170"
            y2="2"
            stroke={c1State !== 'IDLE' ? 'var(--cyber-cyan)' : 'rgba(255,255,255,0.05)'}
            strokeWidth="1.5"
            className={c1State !== 'IDLE' ? 'animate-belt' : ''}
            style={{ strokeDasharray: '4, 4' }}
          />

          {/* Product Box on Conveyor 1 */}
          {(c1State === 'HOLDING_PRODUCT' || c1State === 'RECEIVING_PRODUCT' || c1State === 'TRANSFERRING_TO_COBOT') && c1ProdId && (
            <g transform="translate(75, -25)" style={{ transition: 'transform 0.5s ease-in-out' }}>
              <rect width="30" height="24" fill="#1A2235" stroke="var(--cyber-cyan)" strokeWidth="1.5" rx="3" className="active-pulse" />
              <text x="15" y="15" fill="#E2E8F0" fontSize="10" fontWeight="700" textAnchor="middle">
                {c1ProdId}
              </text>
            </g>
          )}

          {/* Conveyor Label */}
          <text x="90" y="32" fill="var(--cyber-slate)" fontSize="9" fontWeight="700" textAnchor="middle">
            CONVEYOR 1 ({c1State})
          </text>
        </g>

        {/* ========================================================================= */}
        {/* COBOT MECHANICAL ARM (MIDDLE TOP) */}
        {/* ========================================================================= */}
        <g transform="translate(480, 80)">
          {/* Base plate */}
          <rect x="-15" y="30" width="30" height="12" fill="#0C101A" stroke="rgba(255,255,255,0.1)" rx="2" />
          
          {/* Robotic vertical pivot */}
          <circle cx="0" cy="30" r="10" fill="#1F293D" stroke="rgba(255,255,255,0.15)" />
          
          {/* Rotating joint arm assembly */}
          <g className={cobotState === 'PROCESSING' ? 'cobot-active' : ''} style={{ transformOrigin: '0px 30px', transition: 'all 0.5s' }}>
            {/* Lower arm link */}
            <line x1="0" y1="30" x2="-10" y2="-5" stroke="#1F293D" strokeWidth="6" strokeLinecap="round" />
            <line x1="0" y1="30" x2="-10" y2="-5" stroke="var(--cyber-cyan)" strokeWidth="2" strokeLinecap="round" />
            
            {/* Middle Joint */}
            <circle cx="-10" cy="-5" r="5" fill="#B5179E" />
            
            {/* Upper arm link */}
            <line x1="-10" y1="-5" x2="15" y2="-20" stroke="#1F293D" strokeWidth="4" strokeLinecap="round" />
            
            {/* Gripper Tool center */}
            <rect x="11" y="-24" width="8" height="8" fill="var(--cyber-yellow)" rx="1" />
            
            {/* Carried Product box on gripper tool when processing/receiving */}
            {(cobotState === 'PROCESSING' || cobotState === 'RECEIVING_PRODUCT' || cobotState === 'SENDING_TO_CONVEYOR2') && cobotProdId && (
              <g transform="translate(2, -44)">
                <rect width="26" height="20" fill="var(--cyber-purple)" stroke="var(--cyber-purple)" rx="2" />
                <text x="13" y="13" fill="#FFF" fontSize="9" fontWeight="800" textAnchor="middle">
                  {cobotProdId}
                </text>
              </g>
            )}
          </g>

          {/* Labels */}
          <text x="0" y="58" fill="var(--cyber-slate)" fontSize="9" fontWeight="700" textAnchor="middle">
            COBOT SYSTEM
          </text>
          <text x="0" y="70" fill={cobotState === 'PROCESSING' ? 'var(--cyber-purple)' : 'var(--cyber-slate)'} fontSize="8" fontWeight="800" textAnchor="middle">
            {cobotState}
          </text>
        </g>

        {/* ========================================================================= */}
        {/* CONVEYOR 2 (RIGHT BOTTOM ZONE) */}
        {/* ========================================================================= */}
        <g transform="translate(600, 160)">
          {/* Vertical/slanted conveyor track structure */}
          <rect width="16" height="150" fill="#0E121E" stroke="rgba(255,255,255,0.05)" rx="4" />
          
          {/* Roller wheels */}
          {[15, 50, 85, 120, 135].map((yOffset) => (
            <circle key={yOffset} cx="8" cy={yOffset} r="3" fill="#1C2333" stroke="rgba(255,255,255,0.1)" strokeWidth="1" className={c2State !== 'IDLE' ? 'animate-rotate' : ''} />
          ))}

          {/* Dotted belt flow indicators */}
          <line
            x1="8"
            y1="5"
            x2="8"
            y2="145"
            stroke={c2State !== 'IDLE' ? 'var(--cyber-emerald)' : 'rgba(255,255,255,0.04)'}
            strokeWidth="2"
            strokeDasharray="4, 4"
            className={c2State !== 'IDLE' ? 'animate-belt' : ''}
          />

          {/* Completed Product Box sitting at the conveyor dropoff */}
          {(c2State === 'HOLDING_COMPLETED_PRODUCT' || c2State === 'RECEIVING_PRODUCT') && c2ProdId && (
            <g transform="translate(-7, 115)">
              <rect width="30" height="24" fill="#0C101A" stroke="var(--cyber-emerald)" strokeWidth="2" rx="3" className="active-pulse" />
              <text x="15" y="15" fill="var(--cyber-emerald)" fontSize="10" fontWeight="800" textAnchor="middle">
                {c2ProdId}
              </text>
            </g>
          )}

          {/* Conveyor 2 Details Labels */}
          <g transform="translate(26, 75)">
            <text x="0" y="0" fill="var(--cyber-slate)" fontSize="9" fontWeight="700" textAnchor="start">
              CONVEYOR 2
            </text>
            <text x="0" y="12" fill={c2State === 'IDLE' ? 'var(--cyber-slate)' : 'var(--cyber-emerald)'} fontSize="8" fontWeight="800" textAnchor="start">
              {c2State}
            </text>
          </g>
        </g>

        {/* ========================================================================= */}
        {/* AMR VEHICLE (GLIDING ROBOT GROUP) */}
        {/* ========================================================================= */}
        {/* Smooth coordinates transition via CSS transform translate */}
        <g
          transform={`translate(${amrPos.x}, ${amrPos.y})`}
          style={{ transition: 'transform 0.8s cubic-bezier(0.4, 0, 0.2, 1)' }}
        >
          {/* Main robot circular vehicle chassis */}
          <circle r="22" fill="#0D111A" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5" />
          
          {/* Glowing cyber cyan frame */}
          <circle r="18" fill="rgba(0, 242, 254, 0.05)" stroke="var(--cyber-cyan)" strokeWidth="1.5" className={amrState !== 'IDLE' ? 'active-pulse' : ''} />
          
          {/* Directional LED nodes */}
          <circle cx="-12" cy="0" r="2" fill="#FFF" />
          <circle cx="12" cy="0" r="2" fill="#FFF" />
          <line x1="-12" y1="0" x2="12" y2="0" stroke="rgba(255,255,255,0.15)" strokeWidth="1" />

          {/* Carried Product Box inside AMR slots */}
          {amrProdId ? (
            <g transform="translate(-11, -10)">
              {/* If returning, box is purple. If picking, box is blue */}
              <rect
                width="22"
                height="20"
                fill={amrState === 'RETURNING_TO_ASRS' ? 'var(--cyber-purple)' : '#1B243B'}
                stroke="var(--cyber-cyan)"
                strokeWidth="1.5"
                rx="2"
              />
              <text x="11" y="13" fill="#FFF" fontSize="9" fontWeight="800" textAnchor="middle">
                {amrProdId}
              </text>
            </g>
          ) : (
            // Scanning laser light overlay
            <path d="M-8,-4 L8,-4 L0,8 Z" fill="rgba(0, 242, 254, 0.1)" />
          )}

          {/* AMR Label Overlay Badge */}
          <g transform="translate(0, -30)">
            <rect x="-24" y="-7" width="48" height="14" fill="#060910" stroke="rgba(255,255,255,0.1)" rx="3" />
            <text x="0" y="3" fill="var(--cyber-cyan)" fontSize="8" fontWeight="800" textAnchor="middle" letterSpacing="0.05em">
              AMR-01
            </text>
          </g>
          
          {/* AMR Hover State */}
          <g transform="translate(0, 32)">
            <text x="0" y="0" fill={amrState === 'IDLE' ? 'var(--cyber-slate)' : 'var(--cyber-cyan)'} fontSize="8" fontWeight="800" textAnchor="middle">
              {amrState}
            </text>
          </g>
        </g>
      </svg>
  );

  if (compact) {
    return svgCanvas;
  }

  return (
    <div className="glass-panel p-6 flex flex-col items-center justify-center w-full relative overflow-hidden" style={{ minHeight: '520px' }}>
      {/* Title */}
      <div className="w-full flex justify-between items-center mb-6">
        <h3 className="title-tech text-lg uppercase tracking-wider">Live Factory Digital Twin</h3>
        <div className="flex gap-4">
          <span className="flex items-center gap-2 text-xs">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--cyber-cyan)] active-pulse"></span>
            ACTIVE PATH
          </span>
          <span className="flex items-center gap-2 text-xs">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--cyber-emerald)]"></span>
            COMPLETED
          </span>
        </div>
      </div>

      {svgCanvas}
    </div>
  );
}
