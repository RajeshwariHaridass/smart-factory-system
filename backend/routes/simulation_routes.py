import asyncio
from fastapi import APIRouter, BackgroundTasks, HTTPException
from models.schemas import FactoryStateResponse
from states.factory_state import factory_state
from simulation.engine import SimulationEngine

router = APIRouter(prefix="/api")

# Global background loop task reference
auto_run_task: asyncio.Task = None

async def simulation_auto_run_loop():
    """Background loop that ticks the simulation dynamically"""
    try:
        while factory_state.auto_run:
            SimulationEngine.tick()
            delay_seconds = factory_state.step_delay_ms / 1000.0
            await asyncio.sleep(delay_seconds)
    except asyncio.CancelledError:
        pass
    except Exception as e:
        factory_state.add_log(f"Auto-run engine encountered an error: {str(e)}", "WARNING")
        factory_state.auto_run = False

@router.get("/state", response_model=FactoryStateResponse)
def get_state():
    """Fetch current digital twin factory state"""
    return factory_state.to_response()

@router.post("/step", response_model=FactoryStateResponse)
def step_simulation():
    """Execute a single step (manual override)"""
    global auto_run_task
    # If running automatically, stop it to prevent overlapping state updates
    if factory_state.auto_run:
        factory_state.auto_run = False
        if auto_run_task:
            auto_run_task.cancel()
            auto_run_task = None
        factory_state.add_log("Manual step triggered. Pausing auto-run mode.", "INFO")
        
    SimulationEngine.tick()
    return factory_state.to_response()

@router.post("/reset", response_model=FactoryStateResponse)
def reset_simulation():
    """Reset the factory system to initial state"""
    global auto_run_task
    # Stop background tasks
    factory_state.auto_run = False
    if auto_run_task:
        auto_run_task.cancel()
        auto_run_task = None
        
    factory_state.reset()
    return factory_state.to_response()

@router.post("/auto/start", response_model=FactoryStateResponse)
def start_auto_run():
    """Start the auto-run simulation background loop"""
    global auto_run_task
    if factory_state.auto_run:
        return factory_state.to_response()
        
    factory_state.auto_run = True
    factory_state.add_log("Auto-run simulation enabled.", "SUCCESS")
    
    # Spawn background task in asyncio loop
    auto_run_task = asyncio.create_task(simulation_auto_run_loop())
    
    return factory_state.to_response()

@router.post("/auto/stop", response_model=FactoryStateResponse)
def stop_auto_run():
    """Pause the auto-run simulation"""
    global auto_run_task
    if not factory_state.auto_run:
        return factory_state.to_response()
        
    factory_state.auto_run = False
    factory_state.add_log("Auto-run simulation paused.", "INFO")
    
    if auto_run_task:
        auto_run_task.cancel()
        auto_run_task = None
        
    return factory_state.to_response()

@router.post("/auto/speed", response_model=FactoryStateResponse)
def set_speed(speed_ms: int):
    """Adjust simulation tick duration"""
    if speed_ms < 100 or speed_ms > 10000:
        raise HTTPException(status_code=400, detail="Speed must be between 100ms and 10000ms")
        
    factory_state.step_delay_ms = speed_ms
    factory_state.add_log(f"Simulation step delay adjusted to {speed_ms}ms.", "INFO")
    return factory_state.to_response()
