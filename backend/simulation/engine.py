import copy
from typing import Dict, Any
from states.factory_state import factory_state, FactoryState
from scheduler.workflow_engine import WorkflowEngine
from models.schemas import ProductState, MachineState, MachineInfo, ProductInfo

class SimulationEngine:
    @staticmethod
    def tick():
        """
        Executes exactly one discrete simulation tick.
        To avoid race conditions and double-stepping, this reads from the current global state,
        calculates next states for all machines and products in parallel,
        and then commits the updates to the global state at the end of the tick.
        """
        state = factory_state
        state.increment_tick()
        
        # Capture current states for read-only checks during this tick
        curr_machines = copy.deepcopy(state.machines)
        curr_products = copy.deepcopy(state.products)
        
        # Diagnostics
        is_deadlocked = WorkflowEngine.check_deadlock(curr_products, curr_machines)

        # Placeholders for changes to commit
        next_machine_states = {m_id: m.state for m_id, m in curr_machines.items()}
        next_machine_products = {m_id: m.current_product_id for m_id, m in curr_machines.items()}
        next_product_states = {p_id: p.state for p_id, p in curr_products.items()}
        next_product_locations = {p_id: p.location for p_id, p in curr_products.items()}
        
        # Logs buffer list of tuples: (message, level)
        tick_logs = []
        def log(msg: str, lvl: str = "INFO"):
            tick_logs.append((msg, lvl))

        # We will process each subsystem in lockstep based on the current state.
        
        # =========================================================================
        # 1. COBOT & CONVEYOR 2
        # =========================================================================
        cobot = curr_machines["Cobot"]
        c2 = curr_machines["Conveyor2"]
        
        if cobot.state == "PROCESSING":
            p_id = state.cobot_processing_product_id
            state.cobot_ticks_remaining -= 1
            log(f"Cobot processing product {p_id}. Remaining: {state.cobot_ticks_remaining} ticks.", "INFO")
            
            if state.cobot_ticks_remaining == 0:
                # Processing complete. Try to push to Conveyor 2 (Rule 9: Capacity = 1)
                if curr_machines["Conveyor2"].state == "IDLE":
                    next_machine_states["Cobot"] = "SENDING_TO_CONVEYOR2"
                    next_machine_products["Cobot"] = None
                    
                    next_machine_states["Conveyor2"] = "RECEIVING_PRODUCT"
                    next_machine_products["Conveyor2"] = p_id
                    
                    next_product_states[p_id] = ProductState.READY_AT_C2
                    next_product_locations[p_id] = "Conveyor2"
                    
                    state.cobot_processing_product_id = None
                    log(f"Cobot finished processing {p_id}. Transferring to Conveyor2.", "SUCCESS")
                else:
                    # Stalled until Conveyor 2 is cleared
                    state.cobot_ticks_remaining = 0 # stays ready
                    log(f"Cobot finished processing {p_id} but Conveyor2 is occupied. Stalling...", "WARNING")
                    
        elif cobot.state == "SENDING_TO_CONVEYOR2":
            next_machine_states["Cobot"] = "IDLE"
            next_machine_products["Cobot"] = None
            
        # Conveyor 2 transitions
        if c2.state == "RECEIVING_PRODUCT":
            p_id = curr_machines["Conveyor2"].current_product_id
            next_machine_states["Conveyor2"] = "HOLDING_COMPLETED_PRODUCT"
            next_product_states[p_id] = ProductState.WAITING_AT_C2
            log(f"Conveyor2 now holding completed product {p_id}. Priority clearance active.", "INFO")
            
        # =========================================================================
        # 2. CONVEYOR 1 & COBOT HANDOVER
        # =========================================================================
        c1 = curr_machines["Conveyor1"]
        
        if c1.state == "RECEIVING_PRODUCT":
            p_id = curr_machines["Conveyor1"].current_product_id
            next_machine_states["Conveyor1"] = "HOLDING_PRODUCT"
            log(f"Conveyor1 now holding product {p_id}.", "INFO")
            
        elif c1.state == "HOLDING_PRODUCT":
            p_id = curr_machines["Conveyor1"].current_product_id
            # Try to hand over to Cobot
            if curr_machines["Cobot"].state == "IDLE":
                next_machine_states["Conveyor1"] = "TRANSFERRING_TO_COBOT"
                next_machine_products["Conveyor1"] = None
                
                next_machine_states["Cobot"] = "RECEIVING_PRODUCT"
                next_machine_products["Cobot"] = p_id
                
                next_product_states[p_id] = ProductState.PROCESSING
                next_product_locations[p_id] = "Cobot"
                log(f"Conveyor1 transferring product {p_id} to Cobot. Cobot receiving.", "INFO")
                
        elif c1.state == "TRANSFERRING_TO_COBOT":
            next_machine_states["Conveyor1"] = "IDLE"
            next_machine_products["Conveyor1"] = None
            # Cobot shifts from RECEIVING_PRODUCT to PROCESSING
            p_id = curr_machines["Cobot"].current_product_id
            next_machine_states["Cobot"] = "PROCESSING"
            state.cobot_ticks_remaining = 3
            state.cobot_processing_product_id = p_id
            log(f"Cobot starts processing {p_id} (Duration: 3 ticks).", "INFO")

        # =========================================================================
        # 3. ASRS PREPARATION, RECEIVING, AND STORAGE
        # =========================================================================
        asrs = curr_machines["ASRS"]
        
        if asrs.state == "IDLE":
            # Check if we can prepare the next waiting product
            if WorkflowEngine.can_asrs_prepare(curr_products, curr_machines):
                next_p = WorkflowEngine.get_next_waiting_product(curr_products)
                if next_p:
                    next_machine_states["ASRS"] = "PREPARING_PRODUCT"
                    next_machine_products["ASRS"] = next_p
                    state.asrs_ticks_remaining = 2
                    state.asrs_preparing_product_id = next_p
                    
                    next_product_states[next_p] = ProductState.PREPARING
                    curr_products[next_p].start_tick = state.tick_count
                    log(f"ASRS starts preparing product {next_p} (Duration: 2 ticks).", "INFO")
                    
        elif asrs.state == "PREPARING_PRODUCT":
            p_id = state.asrs_preparing_product_id
            state.asrs_ticks_remaining -= 1
            log(f"ASRS preparing product {p_id}. Remaining: {state.asrs_ticks_remaining} ticks.", "INFO")
            
            if state.asrs_ticks_remaining == 0:
                # Done preparing, waiting for AMR to arrive.
                amr = curr_machines["AMR"]
                if amr.state in ["MOVING_TO_ASRS", "WAITING"]:
                    # Handoff can occur immediately in this cycle
                    next_machine_states["ASRS"] = "HANDING_TO_AMR"
                    next_machine_products["ASRS"] = None
                    
                    next_machine_states["AMR"] = "PICKING_PRODUCT"
                    next_machine_products["AMR"] = p_id
                    
                    next_product_states[p_id] = ProductState.MOVING
                    next_product_locations[p_id] = "AMR"
                    state.asrs_preparing_product_id = None
                    log(f"ASRS handing over prepared product {p_id} to AMR. AMR starts picking.", "INFO")
                else:
                    # AMR is busy elsewhere (e.g. at Conveyor 2 priority clearance). 
                    # Transition ASRS to IDLE immediately, leaving the product ready at ASRS portal.
                    next_machine_states["ASRS"] = "IDLE"
                    next_machine_products["ASRS"] = None
                    next_product_states[p_id] = ProductState.READY_FOR_PICKUP
                    next_product_locations[p_id] = "ASRS"  # Stays at portal
                    state.asrs_ticks_remaining = 0
                    log(f"ASRS finished preparing product {p_id}. Product is ready at output portal. ASRS transitions to IDLE.", "INFO")
                    
        elif asrs.state == "HANDING_TO_AMR":
            next_machine_states["ASRS"] = "IDLE"
            next_machine_products["ASRS"] = None
            
        elif asrs.state == "RECEIVING_PRODUCT":
            p_id = state.asrs_receiving_product_id
            state.asrs_receiving_ticks_remaining -= 1
            if state.asrs_receiving_ticks_remaining == 0:
                next_machine_states["ASRS"] = "STORING_PRODUCT"
                state.asrs_storing_ticks_remaining = 1
                state.asrs_storing_product_id = p_id
                state.asrs_receiving_product_id = None
                log(f"ASRS received {p_id}. Beginning vertical retrieval storage.", "INFO")
                
        elif asrs.state == "STORING_PRODUCT":
            p_id = state.asrs_storing_product_id
            state.asrs_storing_ticks_remaining -= 1
            if state.asrs_storing_ticks_remaining == 0:
                next_machine_states["ASRS"] = "IDLE"
                next_machine_products["ASRS"] = None
                
                next_product_states[p_id] = ProductState.FINISHED
                next_product_locations[p_id] = "FINISHED"
                
                # Calculate cycle times
                start = state.products[p_id].start_tick or 0
                cycle_time = state.tick_count - start
                
                # Mutate active product info directly for historical tracking
                state.products[p_id].finish_tick = state.tick_count
                state.products[p_id].total_cycle_time = cycle_time
                
                state.asrs_storing_product_id = None
                log(f"Product {p_id} successfully stored in ASRS! Cycle complete. Total time: {cycle_time} ticks.", "SUCCESS")

        # =========================================================================
        # 4. AMR MOBILE ROBOT
        # =========================================================================
        amr = curr_machines["AMR"]
        
        if amr.state == "IDLE":
            # Priority 1: Clear Conveyor 2 (Rule 5)
            if curr_machines["Conveyor2"].state == "HOLDING_COMPLETED_PRODUCT":
                p_id = curr_machines["Conveyor2"].current_product_id
                next_machine_states["AMR"] = "MOVING_TO_CONVEYOR2"
                next_machine_products["AMR"] = p_id
                log(f"AMR prioritized clearing Conveyor2. Moving toward Conveyor2 to pick up {p_id}.", "INFO")
                
            # Priority 2: Fetch next prepared product from ASRS
            elif curr_machines["ASRS"].state == "PREPARING_PRODUCT" or (curr_machines["ASRS"].state == "IDLE" and WorkflowEngine.can_asrs_prepare(curr_products, curr_machines)):
                # If it's IDLE, ASRS is about to prepare it, or if it's already PREPARING_PRODUCT
                p_id = state.asrs_preparing_product_id or WorkflowEngine.get_next_waiting_product(curr_products)
                if p_id:
                    next_machine_states["AMR"] = "MOVING_TO_ASRS"
                    next_machine_products["AMR"] = p_id
                    log(f"AMR moving toward ASRS to collect product {p_id}.", "INFO")
                    
        elif amr.state == "MOVING_TO_ASRS":
            p_id = amr.current_product_id
            # AMR arrived at ASRS. Is product prepared and ASRS free to hand over?
            is_ready_at_portal = (curr_products[p_id].state == ProductState.READY_FOR_PICKUP and p_id == state.asrs_preparing_product_id)
            is_preparing_done = (curr_machines["ASRS"].state == "PREPARING_PRODUCT" and state.asrs_ticks_remaining == 0)
            
            if (is_ready_at_portal or is_preparing_done) and curr_machines["ASRS"].state in ["IDLE", "PREPARING_PRODUCT"]:
                next_machine_states["AMR"] = "PICKING_PRODUCT"
                next_machine_states["ASRS"] = "HANDING_TO_AMR"
                next_machine_products["ASRS"] = None
                next_product_states[p_id] = ProductState.MOVING
                next_product_locations[p_id] = "AMR"
                state.asrs_preparing_product_id = None
                log(f"AMR arrived at ASRS. ASRS hands over {p_id}. AMR starts picking.", "INFO")
            else:
                next_machine_states["AMR"] = "WAITING"
                log(f"AMR arrived at ASRS. Waiting for product {p_id} preparation.", "INFO")
                
        elif amr.state == "WAITING":
            p_id = amr.current_product_id
            is_ready_at_portal = (curr_products[p_id].state == ProductState.READY_FOR_PICKUP and p_id == state.asrs_preparing_product_id)
            is_preparing_done = (curr_machines["ASRS"].state == "PREPARING_PRODUCT" and state.asrs_ticks_remaining == 0)
            
            if (is_ready_at_portal or is_preparing_done) and curr_machines["ASRS"].state in ["IDLE", "PREPARING_PRODUCT"]:
                next_machine_states["AMR"] = "PICKING_PRODUCT"
                next_machine_states["ASRS"] = "HANDING_TO_AMR"
                next_machine_products["ASRS"] = None
                next_product_states[p_id] = ProductState.MOVING
                next_product_locations[p_id] = "AMR"
                state.asrs_preparing_product_id = None
                log(f"ASRS preparation complete. AMR starts picking product {p_id}.", "INFO")
                
        elif amr.state == "PICKING_PRODUCT":
            p_id = amr.current_product_id
            # Distinct AMR pickup types based on Product States
            # If the product was at Conveyor 2 (READY_AT_C2 or WAITING_AT_C2), AMR returns it.
            # Otherwise, AMR transports it to Conveyor 1.
            if curr_products[p_id].state in [ProductState.READY_AT_C2, ProductState.WAITING_AT_C2]:
                next_machine_states["AMR"] = "RETURNING_TO_ASRS"
                next_machine_states["Conveyor2"] = "IDLE"
                next_machine_products["Conveyor2"] = None
                next_product_states[p_id] = ProductState.RETURNING
                next_product_locations[p_id] = "AMR"
                log(f"AMR finished picking completed product {p_id} from Conveyor2. Returning to ASRS.", "INFO")
            else:
                next_machine_states["AMR"] = "MOVING_TO_CONVEYOR1"
                next_product_locations[p_id] = "AMR"
                log(f"AMR finished picking {p_id} from ASRS. Moving toward Conveyor1.", "INFO")
                
        elif amr.state == "MOVING_TO_CONVEYOR1":
            p_id = amr.current_product_id
            # AMR arrived at Conveyor1. Can unload?
            if curr_machines["Conveyor1"].state == "IDLE":
                next_machine_states["AMR"] = "IDLE"
                next_machine_products["AMR"] = None
                
                next_machine_states["Conveyor1"] = "RECEIVING_PRODUCT"
                next_machine_products["Conveyor1"] = p_id
                
                next_product_locations[p_id] = "Conveyor1"
                log(f"AMR arrived at Conveyor1. Transferred product {p_id} to Conveyor1. AMR now IDLE.", "INFO")
            else:
                # Wait near Conveyor1 (Rule 8)
                log(f"AMR waiting near Conveyor1. Conveyor1 currently occupied by {curr_machines['Conveyor1'].current_product_id}.", "WARNING")
                
        elif amr.state == "MOVING_TO_CONVEYOR2":
            p_id = amr.current_product_id
            next_machine_states["AMR"] = "PICKING_PRODUCT"
            log(f"AMR arrived at Conveyor2. Commencing pickup of product {p_id}.", "INFO")
            
        elif amr.state == "RETURNING_TO_ASRS":
            p_id = amr.current_product_id
            # AMR arrived at ASRS. Must handoff to ASRS.
            if curr_machines["ASRS"].state == "IDLE":
                next_machine_states["AMR"] = "IDLE"
                next_machine_products["AMR"] = None
                
                next_machine_states["ASRS"] = "RECEIVING_PRODUCT"
                next_machine_products["ASRS"] = p_id
                state.asrs_receiving_ticks_remaining = 1
                state.asrs_receiving_product_id = p_id
                
                next_product_locations[p_id] = "ASRS"
                log(f"AMR arrived at ASRS. Handoff initialized. ASRS receiving product {p_id}.", "INFO")
            else:
                log(f"AMR waiting at ASRS. ASRS is busy in state: {curr_machines['ASRS'].state}.", "WARNING")

        # =========================================================================
        # COMMIT NEW STATES
        # =========================================================================
        # Machine states commit
        for m_id, m_state in next_machine_states.items():
            machine = state.machines[m_id]
            prev_state = machine.state
            machine.state = m_state
            machine.current_product_id = next_machine_products[m_id]
            if prev_state != m_state:
                machine.history.append(f"Tick {state.tick_count}: State transitioned from {prev_state} to {m_state}")

        # Product states commit
        for p_id, p_state in next_product_states.items():
            product = state.products[p_id]
            prev_state = product.state
            prev_loc = product.location
            product.state = p_state
            product.location = next_product_locations[p_id]
            
            # Start tick record
            if prev_state == ProductState.WAITING and p_state == ProductState.PREPARING:
                product.start_tick = state.tick_count
                
            if prev_state != p_state or prev_loc != product.location:
                product.history.append(
                    f"Tick {state.tick_count}: State={p_state.value}, Location={product.location}"
                )

        # Log committing
        for log_msg, lvl in tick_logs:
            state.add_log(log_msg, lvl)
            
        if is_deadlocked:
            state.add_log("CRITICAL DIAGNOSTIC: Deadlock condition detected in factory routing!", "WARNING")

        # Run passive analytics observer
        from simulation.analytics_collector import AnalyticsCollector
        AnalyticsCollector.observe(state)

        # Store immutable factory snapshot at end of simulation tick
        state.capture_snapshot()

