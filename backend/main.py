import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routes import simulation_routes

app = FastAPI(
    title="Smart Factory Digital Twin API",
    description="Deterministic workflow simulation and scheduler server",
    version="1.0.0"
)

# Enable CORS for frontend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Permits all origins for testing/development
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount simulation routes
app.include_router(simulation_routes.router)

@app.get("/")
def read_root():
    return {
        "status": "online",
        "service": "Smart Factory Digital Twin Simulation Server",
        "docs_url": "/docs"
    }

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
