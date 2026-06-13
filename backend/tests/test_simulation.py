import pytest
from states.factory_state import factory_state
from simulation.engine import SimulationEngine
from models.schemas import ProductState

def setup_function():
    """Reset factory state before each test case"""
    factory_state.reset()

def test_initial_state():
    """Verify factory is initialized correctly"""
    assert factory_state.tick_count == 0
    assert len(factory_state.products) == 5
    assert factory_state.machines["ASRS"].state == "IDLE"
    assert factory_state.machines["AMR"].state == "IDLE"
    for p_id in ["P1", "P2", "P3", "P4", "P5"]:
        assert factory_state.products[p_id].state == ProductState.WAITING
        assert factory_state.products[p_id].location == "ASRS"

def test_first_ticks_p1():
    """Verify first few ticks of P1 exactly match the rule-abiding workflow"""
    # Tick 1: ASRS starts preparing P1
    SimulationEngine.tick()
    assert factory_state.machines["ASRS"].state == "PREPARING_PRODUCT"
    assert factory_state.machines["ASRS"].current_product_id == "P1"
    assert factory_state.products["P1"].state == ProductState.PREPARING
    assert factory_state.asrs_ticks_remaining == 2  # Set to 2 initially
    
    # AMR is IDLE at Tick 1 but should detect ASRS is preparing and start moving
    assert factory_state.machines["AMR"].state == "MOVING_TO_ASRS"
    assert factory_state.machines["AMR"].current_product_id == "P1"

    # Tick 2: ASRS continues preparing, AMR reaches ASRS and waits
    SimulationEngine.tick()
    assert factory_state.machines["ASRS"].state == "PREPARING_PRODUCT"
    assert factory_state.asrs_ticks_remaining == 1
    assert factory_state.machines["AMR"].state == "WAITING"

    # Tick 3: ASRS finished preparing, handoff occurs!
    SimulationEngine.tick()
    assert factory_state.machines["ASRS"].state == "HANDING_TO_AMR"
    assert factory_state.machines["AMR"].state == "PICKING_PRODUCT"
    assert factory_state.products["P1"].state == ProductState.MOVING
    assert factory_state.products["P1"].location == "AMR"

    # Tick 4: AMR finishes picking, ASRS becomes IDLE, AMR moves to C1
    SimulationEngine.tick()
    assert factory_state.machines["ASRS"].state == "IDLE"
    assert factory_state.machines["AMR"].state == "MOVING_TO_CONVEYOR1"
    assert factory_state.machines["AMR"].current_product_id == "P1"

    # Tick 5: AMR reaches Conveyor1 and unloads
    SimulationEngine.tick()
    assert factory_state.machines["AMR"].state == "IDLE"
    assert factory_state.machines["Conveyor1"].state == "RECEIVING_PRODUCT"
    assert factory_state.machines["Conveyor1"].current_product_id == "P1"
    assert factory_state.products["P1"].location == "Conveyor1"

    # Tick 6: Conveyor 1 shifts to HOLDING_PRODUCT
    SimulationEngine.tick()
    assert factory_state.machines["Conveyor1"].state == "HOLDING_PRODUCT"
    assert factory_state.products["P1"].location == "Conveyor1"

    # Tick 7: Since Cobot is IDLE, Conveyor 1 starts transferring to Cobot!
    SimulationEngine.tick()
    assert factory_state.machines["Conveyor1"].state == "TRANSFERRING_TO_COBOT"
    assert factory_state.machines["Cobot"].state == "RECEIVING_PRODUCT"
    assert factory_state.products["P1"].location == "Cobot"

    # Tick 8: Transfer complete, Cobot starts processing (3 ticks)
    SimulationEngine.tick()
    assert factory_state.machines["Conveyor1"].state == "IDLE"
    assert factory_state.machines["Cobot"].state == "PROCESSING"
    assert factory_state.products["P1"].state == ProductState.PROCESSING
    assert factory_state.cobot_ticks_remaining == 3 # 3 ticks initially set at end of Tick 8
    
    # Since C1 was busy during Tick 8, ASRS remains IDLE on Tick 8.
    assert factory_state.machines["ASRS"].state == "IDLE"

    # Tick 9: Conveyor 1 is now IDLE, ASRS starts preparing P2!
    SimulationEngine.tick()
    assert factory_state.machines["ASRS"].state == "PREPARING_PRODUCT"
    assert factory_state.machines["ASRS"].current_product_id == "P2"
    assert factory_state.products["P2"].state == ProductState.PREPARING

def test_conveyor2_priority_clearance():
    """Verify AMR prioritizes clearing Conveyor2 over starting a new fetch from ASRS"""
    # Let's run ticks until P1 completes processing and reaches Conveyor2, and AMR is free.
    # In our deterministic sequence:
    # Tick 12: Conveyor2 = HOLDING_COMPLETED_PRODUCT (P1), AMR finished unloading P2 (so AMR becomes IDLE).
    # Tick 13: Conveyor1 becomes HOLDING_PRODUCT (P2)
    # Tick 14: AMR detects Conveyor 2 completed product priority and starts moving to C2.
    for _ in range(14):
        SimulationEngine.tick()
        
    # Verify Conveyor 2 holds completed product
    assert factory_state.machines["Conveyor2"].state == "HOLDING_COMPLETED_PRODUCT"
    
    # Verify AMR prioritized clearing Conveyor2 and is moving to pick up P1
    assert factory_state.machines["AMR"].state == "MOVING_TO_CONVEYOR2"
    assert factory_state.machines["AMR"].current_product_id == "P1"  # AMR is clearing P1!

def test_parallel_execution_during_c2_priority():
    """
    Verify Correct Example 1:
    When Conveyor2 holds completed P1, Cobot is processing P2, Conveyor1 is IDLE, and AMR is IDLE.
    AMR should move to Conveyor2 to clear P1, and ASRS should start preparing P3 in parallel!
    """
    # Set up the exact states
    factory_state.reset()
    
    # P1 is completed at Conveyor 2
    factory_state.products["P1"].state = ProductState.WAITING_AT_C2
    factory_state.products["P1"].location = "Conveyor2"
    factory_state.machines["Conveyor2"].state = "HOLDING_COMPLETED_PRODUCT"
    factory_state.machines["Conveyor2"].current_product_id = "P1"
    
    # P2 is being processed by Cobot
    factory_state.products["P2"].state = ProductState.PROCESSING
    factory_state.products["P2"].location = "Cobot"
    factory_state.machines["Cobot"].state = "PROCESSING"
    factory_state.machines["Cobot"].current_product_id = "P2"
    factory_state.cobot_ticks_remaining = 2
    factory_state.cobot_processing_product_id = "P2"
    
    # P3 is waiting in ASRS
    factory_state.products["P3"].state = ProductState.WAITING
    factory_state.products["P3"].location = "ASRS"
    
    # AMR is IDLE
    factory_state.machines["AMR"].state = "IDLE"
    factory_state.machines["AMR"].current_product_id = None
    
    # ASRS is IDLE
    factory_state.machines["ASRS"].state = "IDLE"
    factory_state.machines["ASRS"].current_product_id = None
    
    # Execute a tick
    SimulationEngine.tick()
    
    # Verify AMR prioritized clearing Conveyor2 and is moving to Conveyor2
    assert factory_state.machines["AMR"].state == "MOVING_TO_CONVEYOR2"
    assert factory_state.machines["AMR"].current_product_id == "P1"
    
    # Verify ASRS prepares P3 in parallel! (Correct Example 1)
    assert factory_state.machines["ASRS"].state == "PREPARING_PRODUCT"
    assert factory_state.machines["ASRS"].current_product_id == "P3"
    assert factory_state.products["P3"].state == ProductState.PREPARING

    # Tick 2: ASRS is still preparing (rem = 1). AMR is PICKING P1 from Conveyor 2.
    SimulationEngine.tick()
    assert factory_state.machines["ASRS"].state == "PREPARING_PRODUCT"
    assert factory_state.asrs_ticks_remaining == 1
    assert factory_state.machines["AMR"].state == "PICKING_PRODUCT"
    
    # Tick 3: ASRS completes preparation of P3.
    # Since AMR is busy returning P1, ASRS transitions to IDLE and leaves P3 ready at the portal!
    SimulationEngine.tick()
    
    # 1. ASRS must be truly IDLE and ASRS.current_product must be empty (None)!
    assert factory_state.machines["ASRS"].state == "IDLE"
    assert factory_state.machines["ASRS"].current_product_id is None
    
    # 2. Product state must be READY_FOR_PICKUP!
    assert factory_state.products["P3"].state == ProductState.READY_FOR_PICKUP
    assert factory_state.products["P3"].location == "ASRS"
    
    # AMR is returning P1
    assert factory_state.machines["AMR"].state == "RETURNING_TO_ASRS"
    assert factory_state.machines["AMR"].current_product_id == "P1"


