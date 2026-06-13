from enum import Enum
from typing import List, Dict, Optional
from pydantic import BaseModel, Field

class MachineState(str, Enum):
    # ASRS States
    ASRS_IDLE = "IDLE"
    ASRS_PREPARING_PRODUCT = "PREPARING_PRODUCT"
    ASRS_HANDING_TO_AMR = "HANDING_TO_AMR"
    ASRS_RECEIVING_PRODUCT = "RECEIVING_PRODUCT"
    ASRS_STORING_PRODUCT = "STORING_PRODUCT"

    # AMR States
    AMR_IDLE = "IDLE"
    AMR_MOVING_TO_ASRS = "MOVING_TO_ASRS"
    AMR_PICKING_PRODUCT = "PICKING_PRODUCT"
    AMR_MOVING_TO_CONVEYOR1 = "MOVING_TO_CONVEYOR1"
    AMR_MOVING_TO_CONVEYOR2 = "MOVING_TO_CONVEYOR2"
    AMR_RETURNING_TO_ASRS = "RETURNING_TO_ASRS"
    AMR_WAITING = "WAITING"

    # Conveyor1 States
    C1_IDLE = "IDLE"
    C1_RECEIVING_PRODUCT = "RECEIVING_PRODUCT"
    C1_HOLDING_PRODUCT = "HOLDING_PRODUCT"
    C1_TRANSFERRING_TO_COBOT = "TRANSFERRING_TO_COBOT"

    # Cobot States
    COBOT_IDLE = "IDLE"
    COBOT_RECEIVING_PRODUCT = "RECEIVING_PRODUCT"
    COBOT_PROCESSING = "PROCESSING"
    COBOT_SENDING_TO_CONVEYOR2 = "SENDING_TO_CONVEYOR2"

    # Conveyor2 States
    C2_IDLE = "IDLE"
    C2_RECEIVING_PRODUCT = "RECEIVING_PRODUCT"
    C2_HOLDING_COMPLETED_PRODUCT = "HOLDING_COMPLETED_PRODUCT"

class ProductState(str, Enum):
    WAITING = "WAITING"
    PREPARING = "PREPARING"
    READY_FOR_PICKUP = "READY_FOR_PICKUP"
    MOVING = "MOVING"
    PROCESSING = "PROCESSING"
    READY_AT_C2 = "READY_AT_C2"
    WAITING_AT_C2 = "WAITING_AT_C2"
    RETURNING = "RETURNING"
    FINISHED = "FINISHED"

class ProductInfo(BaseModel):
    id: str
    state: ProductState
    location: str  # "ASRS", "AMR", "Conveyor1", "Cobot", "Conveyor2", "FINISHED"
    history: List[str] = Field(default_factory=list)
    start_tick: Optional[int] = None
    finish_tick: Optional[int] = None
    total_cycle_time: Optional[int] = None
    
    # Extended tracking metadata
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    total_duration: float = 0.0
    movement_duration: float = 0.0
    waiting_duration: float = 0.0
    processing_duration: float = 0.0
    activity_start: Optional[int] = None
    activity_end: Optional[int] = None
    events: List[Dict] = Field(default_factory=list)
    activity_history: List[Dict] = Field(default_factory=list)

class MachineInfo(BaseModel):
    id: str  # "ASRS", "AMR", "Conveyor1", "Cobot", "Conveyor2"
    state: str  # MachineState string values (e.g. IDLE, PROCESSING, etc.)
    current_product_id: Optional[str] = None
    utilization_ticks: int = 0
    history: List[str] = Field(default_factory=list)

class LogEntry(BaseModel):
    tick: int
    timestamp: str
    message: str
    level: str = "INFO"  # "INFO", "WARNING", "SUCCESS"

class FactoryStateResponse(BaseModel):
    tick: int
    machines: Dict[str, MachineInfo]
    products: Dict[str, ProductInfo]
    logs: List[LogEntry]
    auto_run: bool
    step_delay_ms: int
    is_deadlocked: bool = False
    snapshots: Dict[int, Dict] = Field(default_factory=dict)

