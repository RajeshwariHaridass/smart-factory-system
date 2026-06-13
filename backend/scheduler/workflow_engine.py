from typing import Dict, Optional, Tuple
from models.schemas import MachineInfo, ProductInfo, ProductState, MachineState

class WorkflowEngine:
    @staticmethod
    def get_next_waiting_product(products: Dict[str, ProductInfo]) -> Optional[str]:
        """Find the next WAITING product in order (P1 -> P2 -> P3 -> P4 -> P5)"""
        for p_id in ["P1", "P2", "P3", "P4", "P5"]:
            if products[p_id].state == ProductState.WAITING:
                return p_id
        return None

    @staticmethod
    def is_any_product_returning(products: Dict[str, ProductInfo], machines: Dict[str, MachineInfo]) -> bool:
        """Check if any product is actively returning to ASRS or being received/stored"""
        for p in products.values():
            if p.state == ProductState.RETURNING:
                return True
        
        # Or if AMR is returning it
        if machines["AMR"].state == "RETURNING_TO_ASRS":
            return True
            
        # Or if ASRS is currently busy receiving or storing
        if machines["ASRS"].state in ["RECEIVING_PRODUCT", "STORING_PRODUCT"]:
            return True

        return False

    @staticmethod
    def can_asrs_prepare(products: Dict[str, ProductInfo], machines: Dict[str, MachineInfo]) -> bool:
        """
        ASRS may prepare the next product ONLY IF:
        - ASRS state = IDLE
        - ASRS is not RECEIVING_PRODUCT or STORING_PRODUCT
        - ASRS has no current resource conflict (i.e. no prepared product already waiting at portal)
        - Conveyor1 is IDLE (prevents AMR bottlenecking)
        - Parallel execution rules are satisfied (ASRS not busy with returned product)
        """
        if machines["ASRS"].state != "IDLE":
            return False

        # If any product is actively returning, ASRS cannot prepare (capacity limit)
        if WorkflowEngine.is_any_product_returning(products, machines):
            return False

        # Rule 6 & 8: Conveyor1 capacity is 1. Do not prepare a new product if C1 is busy.
        if machines["Conveyor1"].state != "IDLE":
            return False

        # Do not prepare a new product if AMR is currently carrying a product toward Conveyor1.
        amr_state = machines["AMR"].state
        if amr_state in ["MOVING_TO_CONVEYOR1", "PICKING_PRODUCT"]:
            amr_p = machines["AMR"].current_product_id
            if amr_p and products[amr_p].state in [ProductState.PREPARING, ProductState.MOVING]:
                return False

        # Do not prepare if ASRS already has a prepared product waiting at the portal
        for p in products.values():
            if p.location == "ASRS" and p.state == ProductState.READY_FOR_PICKUP:
                return False

        return True

    @staticmethod
    def check_deadlock(products: Dict[str, ProductInfo], machines: Dict[str, MachineInfo]) -> bool:
        """
        Returns True if the system is in a deadlock state.
        A deadlock is defined as a state where no machine can transition and all active products are stuck.
        """
        # With our deterministic scheduler, deadlocks are designed to be impossible,
        # but this check acts as a safety diagnostic.
        # e.g., Conveyor1 holding a product while Cobot is processing is fine.
        # If Conveyor1 has a product, Cobot has a product, and Conveyor2 has a product,
        # but AMR is IDLE and Conveyor2 is not being cleared -> deadlock.
        if (machines["Conveyor2"].state == "HOLDING_COMPLETED_PRODUCT" and 
            machines["AMR"].state == "IDLE" and 
            machines["AMR"].current_product_id is not None):
            return True
        return False
