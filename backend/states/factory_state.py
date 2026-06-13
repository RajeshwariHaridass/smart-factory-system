import datetime
from typing import List, Dict, Optional
from models.schemas import MachineInfo, ProductInfo, LogEntry, FactoryStateResponse, ProductState, MachineState

class FactoryState:
    def __init__(self):
        self.reset()

    def reset(self):
        self.tick_count = 0
        self.auto_run = False
        self.step_delay_ms = 1000
        
        # Internal processing counters
        self.asrs_ticks_remaining = 0
        self.asrs_preparing_product_id: Optional[str] = None
        self.asrs_storing_ticks_remaining = 0
        self.asrs_storing_product_id: Optional[str] = None
        self.asrs_receiving_ticks_remaining = 0
        self.asrs_receiving_product_id: Optional[str] = None
        
        self.cobot_ticks_remaining = 0
        self.cobot_processing_product_id: Optional[str] = None

        # Machine structures
        self.machines: Dict[str, MachineInfo] = {
            "ASRS": MachineInfo(id="ASRS", state="IDLE", current_product_id=None, utilization_ticks=0, history=["ASRS initialized in IDLE state"]),
            "AMR": MachineInfo(id="AMR", state="IDLE", current_product_id=None, utilization_ticks=0, history=["AMR initialized in IDLE state"]),
            "Conveyor1": MachineInfo(id="Conveyor1", state="IDLE", current_product_id=None, utilization_ticks=0, history=["Conveyor1 initialized in IDLE state"]),
            "Cobot": MachineInfo(id="Cobot", state="IDLE", current_product_id=None, utilization_ticks=0, history=["Cobot initialized in IDLE state"]),
            "Conveyor2": MachineInfo(id="Conveyor2", state="IDLE", current_product_id=None, utilization_ticks=0, history=["Conveyor2 initialized in IDLE state"]),
        }

        # Product structures
        self.products: Dict[str, ProductInfo] = {
            "P1": ProductInfo(id="P1", state=ProductState.WAITING, location="ASRS", history=["Initialized inside ASRS"]),
            "P2": ProductInfo(id="P2", state=ProductState.WAITING, location="ASRS", history=["Initialized inside ASRS"]),
            "P3": ProductInfo(id="P3", state=ProductState.WAITING, location="ASRS", history=["Initialized inside ASRS"]),
            "P4": ProductInfo(id="P4", state=ProductState.WAITING, location="ASRS", history=["Initialized inside ASRS"]),
            "P5": ProductInfo(id="P5", state=ProductState.WAITING, location="ASRS", history=["Initialized inside ASRS"]),
        }

        # Circular logs buffer
        self.logs: List[LogEntry] = []
        self.add_log("Factory system initialized. All 5 products are WAITING inside the ASRS.", "SUCCESS")

        # Initialize and record snapshots
        self.snapshots: Dict[int, Dict] = {}
        self.capture_snapshot()

    def add_log(self, message: str, level: str = "INFO"):
        timestamp = datetime.datetime.now().strftime("%H:%M:%S.%f")[:-3]
        entry = LogEntry(
            tick=self.tick_count,
            timestamp=timestamp,
            message=message,
            level=level
        )
        self.logs.append(entry)
        if len(self.logs) > 200:
            self.logs.pop(0)

    def increment_tick(self):
        self.tick_count += 1
        # Track machine utilization for any machine not in IDLE or WAITING
        for m_id, machine in self.machines.items():
            if machine.state != "IDLE" and machine.state != "WAITING":
                machine.utilization_ticks += 1

    def capture_snapshot(self):
        active_machines = [
            m_id for m_id, m in self.machines.items()
            if m.state != "IDLE" and m.state != "STANDBY" and m.state != "EMPTY"
        ]
        parallel_ops = [
            f"{m_id} is {m.state.lower().replace('_', ' ')}"
            for m_id, m in self.machines.items()
            if m.state != "IDLE" and m.state != "STANDBY" and m.state != "EMPTY"
        ]
        
        # Serialize current machines and products
        machines_snapshot = {}
        for m_id, m in self.machines.items():
            machines_snapshot[m_id] = m.dict() if hasattr(m, "dict") else m.model_dump()
            
        products_snapshot = {}
        for p_id, p in self.products.items():
            products_snapshot[p_id] = p.dict() if hasattr(p, "dict") else p.model_dump()
            
        # Store immutable snapshot
        self.snapshots[self.tick_count] = {
            "machines": machines_snapshot,
            "products": products_snapshot,
            "occupied": active_machines,
            "parallel": parallel_ops
        }
        
        # Rolling buffer memory protection (maxSnapshots = 1000)
        max_snapshots = 1000
        if len(self.snapshots) > max_snapshots:
            # Remove the oldest snapshot (the one with the lowest tick)
            oldest_tick = min(self.snapshots.keys())
            self.snapshots.pop(oldest_tick, None)

    def to_response(self) -> FactoryStateResponse:
        return FactoryStateResponse(
            tick=self.tick_count,
            machines=self.machines,
            products=self.products,
            logs=self.logs,
            auto_run=self.auto_run,
            step_delay_ms=self.step_delay_ms,
            is_deadlocked=False,  # Handled by scheduler
            snapshots=self.snapshots
        )

# Global shared instance
factory_state = FactoryState()
