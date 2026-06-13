import datetime
import time
from typing import Dict
from models.schemas import ProductState, ProductInfo

class AnalyticsCollector:
    @staticmethod
    def observe(state):
        """
        Passive observer called at the end of every simulation tick.
        Observes the committed factory state and updates analytics metadata for products.
        """
        current_tick = state.tick_count
        timestamp = datetime.datetime.now().strftime("%H:%M:%S")
        now_unix = time.time()

        for p_id, product in state.products.items():
            # If the product is WAITING, it hasn't started yet.
            if product.state == ProductState.WAITING:
                continue

            # Set start_time on the first activity step
            if not product.start_time:
                product.start_time = timestamp
                product.activity_start = current_tick

            # Set end_time if the product just finished
            if product.state == ProductState.FINISHED:
                if not product.end_time:
                    product.end_time = timestamp
                    product.activity_end = current_tick

            # Determine the machine, state, and activity names for the current tick
            machine_name = product.location
            activity_name = product.state.value

            # Refine machine and activity names for better Gantt and timeline visibility
            if product.location == "Conveyor1":
                machine_name = "Conveyor1"
                activity_name = state.machines["Conveyor1"].state
            elif product.state == ProductState.PREPARING:
                machine_name = "ASRS"
                activity_name = "PREPARING"
            elif product.state == ProductState.READY_FOR_PICKUP:
                machine_name = "ASRS"
                activity_name = "READY_FOR_PICKUP"
            elif product.state == ProductState.MOVING:
                machine_name = "AMR"
                amr_state = state.machines["AMR"].state
                # AMR might be WAITING or MOVING_TO_ASRS etc.
                activity_name = amr_state if amr_state != "IDLE" else "MOVING"
            elif product.state == ProductState.PROCESSING:
                machine_name = "Cobot"
                activity_name = state.machines["Cobot"].state
            elif product.state in [ProductState.READY_AT_C2, ProductState.WAITING_AT_C2]:
                machine_name = "Conveyor2"
                activity_name = "HOLDING_COMPLETED_PRODUCT"
            elif product.state == ProductState.RETURNING:
                machine_name = "AMR"
                activity_name = "RETURNING_TO_ASRS"
            elif product.state == ProductState.FINISHED:
                machine_name = "ASRS"
                activity_name = "STORING_PRODUCT"

            # Check if there is an active activity in history
            has_active = len(product.activity_history) > 0
            if has_active:
                last_act = product.activity_history[-1]
                # If the activity or machine or product state changed, we start a new one
                is_same = (last_act["machine"] == machine_name and 
                           last_act["state"] == product.state.value and 
                           last_act["activity"] == activity_name)
            else:
                last_act = None
                is_same = False

            if not is_same:
                # Close the last activity if it exists
                if last_act:
                    last_act["end_tick"] = current_tick
                    last_act["real_end_time"] = timestamp
                    dur_sec = max(0.1, now_unix - last_act["start_unix"])
                    last_act["duration_seconds"] = dur_sec
                    last_act["duration"] = f"{int(dur_sec)}s"
                    
                    # Update product's activity_end
                    product.activity_end = current_tick

                # Append a new transition event to events array
                event_entry = {
                    "tick": current_tick,
                    "timestamp": timestamp,
                    "product_id": p_id,
                    "machine": machine_name,
                    "activity": activity_name,
                    "state": product.state.value,
                    "duration": "1s"
                }
                product.events.append(event_entry)

                # Start a new activity history segment
                new_act = {
                    "start_tick": current_tick,
                    "end_tick": current_tick,
                    "machine": machine_name,
                    "activity": activity_name,
                    "state": product.state.value,
                    "real_start_time": timestamp,
                    "real_end_time": timestamp,
                    "start_unix": now_unix,
                    "duration_seconds": 1.0, # initial duration estimate for first tick
                    "duration": "1s"
                }
                product.activity_history.append(new_act)
            else:
                # Update the active segment's end tick and duration
                last_act["end_tick"] = current_tick
                last_act["real_end_time"] = timestamp
                dur_sec = max(1.0, now_unix - last_act["start_unix"])
                last_act["duration_seconds"] = dur_sec
                last_act["duration"] = f"{int(dur_sec)}s"
                
                # Update the last event's duration as well
                if product.events:
                    product.events[-1]["duration"] = last_act["duration"]

            # Recalculate duration aggregates (in seconds)
            movement_sec = 0.0
            waiting_sec = 0.0
            processing_sec = 0.0

            for act in product.activity_history:
                st = act["state"]
                dur = act["duration_seconds"]
                if st in [ProductState.MOVING.value, ProductState.RETURNING.value]:
                    movement_sec += dur
                elif st in [ProductState.PREPARING.value, ProductState.PROCESSING.value]:
                    processing_sec += dur
                else:
                    waiting_sec += dur

            # Keep decimals short
            product.movement_duration = round(movement_sec, 1)
            product.waiting_duration = round(waiting_sec, 1)
            product.processing_duration = round(processing_sec, 1)
            product.total_duration = round(movement_sec + waiting_sec + processing_sec, 1)
