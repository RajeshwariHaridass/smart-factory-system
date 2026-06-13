import os
import sys

# Ensure backend folder is in PYTHONPATH
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from states.factory_state import factory_state
from simulation.engine import SimulationEngine

def run_trace():
    print("--- STARTING FACTORY TRACE ---")
    for tick in range(1, 20):
        SimulationEngine.tick()
        print(f"\n[Tick {tick}]")
        print(f"  ASRS      : state={factory_state.machines['ASRS'].state}, prod={factory_state.machines['ASRS'].current_product_id}, ticks_rem={factory_state.asrs_ticks_remaining}")
        print(f"  AMR       : state={factory_state.machines['AMR'].state}, prod={factory_state.machines['AMR'].current_product_id}")
        print(f"  Conveyor1 : state={factory_state.machines['Conveyor1'].state}, prod={factory_state.machines['Conveyor1'].current_product_id}")
        print(f"  Cobot     : state={factory_state.machines['Cobot'].state}, prod={factory_state.machines['Cobot'].current_product_id}, ticks_rem={factory_state.cobot_ticks_remaining}")
        print(f"  Conveyor2 : state={factory_state.machines['Conveyor2'].state}, prod={factory_state.machines['Conveyor2'].current_product_id}")
        
        products_info = []
        for p_id in ["P1", "P2", "P3"]:
            p = factory_state.products[p_id]
            products_info.append(f"{p_id}: state={p.state.value}, loc={p.location}")
        print("  Products  : " + " | ".join(products_info))
        
        # Print logs added in this tick
        tick_logs = [log for log in factory_state.logs if log.tick == tick]
        if tick_logs:
            print("  Logs      :")
            for log in tick_logs:
                print(f"    - {log.message}")

if __name__ == "__main__":
    run_trace()
