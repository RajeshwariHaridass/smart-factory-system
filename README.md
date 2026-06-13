# Smart Factory Digital Twin System

A full-stack Smart Factory Digital Twin platform designed to simulate, visualize, and monitor real-time industrial production workflows through an interactive, premium web-based dashboard.

---

## Project Overview

The **Smart Factory Digital Twin System** is a real-time simulation and monitoring platform. It bridges the gap between hardware process simulation and digital visualizations. Using a FastAPI backend simulation engine, it models deterministic shopfloor logistics and scheduling, conveying real-time state telemetry to a high-fidelity React.js frontend dashboard. Users can inspect machine states, monitor product flow, analyze historical performance, visualize Gantt timelines, and control simulation ticks dynamically.

---

## Key Features

- **Real-time Machine & Product State Tracking**: Monitor states for key factory machinery—including the Automated Storage and Retrieval System (ASRS), Autonomous Mobile Robot (AMR), Conveyors, and Cobot—alongside individual product states.
- **Interactive Factory Digital Twin Visualization**: High-fidelity visual replication of the physical floor, showcasing AMR positioning, machine operations, and active component pathways.
- **Production Workflow Simulation**: Step-by-step tick simulation allowing manual stepping, dynamic auto-run controls, and speed adjustments.
- **Gantt-based Production Scheduling**: Real-time Gantt timeline rendering that dynamically updates to illustrate product processing durations and bottlenecks.
- **Factory Analytics & Performance Monitoring**: Visual indicators for factory health, average cycle times, machine utilization rates, and detailed deadlock alerts.
- **Runtime Simulation Controls**: Modify system speeds and reset shopfloor states to test alternative scheduling constraints.
- **Responsive React.js Frontend**: Elegant, dark-themed industrial SCADA layout built with modern React.js components and Recharts.
- **FastAPI Backend Simulation Engine**: Performant Python FastAPI backend managing the deterministic factory scheduling, logic checks, and API services.

---

## System Architecture

The digital twin uses a unidirectional event/telemetry poll architecture:

```text
       ┌────────────────────────┐
       │   React.js Dashboard   │ (Frontend SCADA Monitor)
       └───────────┬────────────┘
                   │
               REST APIs  (HTTP telemetry updates & commands)
                   │
                   ▼
       ┌────────────────────────┐
       │    FastAPI Backend     │ (Python Web Server Gateway)
       └───────────┬────────────┘
                   │
                   ▼
       ┌────────────────────────┐
       │   Simulation Engine    │ (Deterministic tick state machine)
       └───────────┬────────────┘
                   │
                   ▼
       ┌────────────────────────┐
       │ Scheduler & Machine  │ (ASRS, AMR, Conveyors, Cobot logic)
       └────────────────────────┘
```

---

## Technology Stack

- **Frontend**: React.js, JavaScript (ES6+), Recharts, Tailwind CSS (Vanilla CSS & utility components)
- **Backend**: Python 3.10+, FastAPI, Uvicorn, Pydantic v2
- **Tools**: Git, GitHub

---

## Project Structure

```text
smart-factory-digital-twin/
│
├── frontend/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/      # Reusable sub-components
│   │   ├── dashboard/       # Specialized SCADA parts
│   │   ├── services/        # API integration layer
│   │   ├── App.jsx          # Main client interface
│   │   └── main.jsx
│   ├── public/
│   ├── package.json
│   └── package-lock.json
│
├── backend/
│   ├── models/              # Pydantic schemas & state models
│   ├── routes/              # FastAPI router mappings
│   ├── scheduler/           # Process dispatch algorithms
│   ├── simulation/          # Tick execution & analytics engine
│   ├── states/              # Thread-safe global floor state
│   ├── tests/               # Python unit tests
│   ├── main.py              # Application entrypoint
│   └── requirements.txt     # Python environment requirements
│
├── docs/                    # Architectural & telemetry screenshots
│   ├── dashboard.png
│   ├── live-factory.png
│   ├── gantt-chart.png
│   ├── analytics.png
│   └── settings.png
│
├── .gitignore               # Multi-environment commit filters
├── LICENSE                  # MIT License
└── README.md                # Project documentation
```

---

## Installation & Setup

### 1. Backend Setup (FastAPI)

Prerequisites: Python 3.10+ installed on your system.

```bash
# Navigate to backend directory
cd backend

# Create virtual environment
python -m venv venv

# Activate virtual environment
# On Windows:
venv\Scripts\activate
# On macOS/Linux:
# source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Start the backend server
uvicorn main:app --reload
```
The backend server will run on [http://localhost:8000](http://localhost:8000). You can access the API docs at [http://localhost:8000/docs](http://localhost:8000/docs).

### 2. Frontend Setup (React.js)

Prerequisites: Node.js (v18+) and npm installed.

```bash
# Navigate to frontend directory
cd frontend

# Install package dependencies
npm install

# Start Vite dev server
npm run dev
```
The React dashboard will be running at [http://localhost:5173](http://localhost:5173).

---

## Application Screenshots

#### 1. Operations Dashboard
Telemetry control room with core SCADA state monitors.
![Operations Dashboard](docs/dashboard.png)

#### 2. Live Factory Digital Twin
High-fidelity visual replica of active machines and product locations.
![Live Factory](docs/live-factory.png)

#### 3. Gantt Scheduling Timeline
Dynamic scheduling charts mapping production durations.
![Gantt Timeline](docs/gantt-chart.png)

#### 4. System Analytics
Deep-dive performance charts mapping machine utilization and process times.
![System Analytics](docs/analytics.png)

#### 5. Runtime Settings Console
Configuration tools for adjusting auto-run frequency and resetting global states.
![Settings Console](docs/settings.png)

---

## Future Enhancements

1. **Database Integration**: Persist analytics history, session logs, and run telemetry using SQLite or PostgreSQL.
2. **MQTT & IoT Connectivity**: Connect to active IoT edge controllers or MQTT brokers (e.g. HiveMQ, Mosquitto) for real-time physical telemetry.
3. **Live Sensor Streaming**: Render streaming timeseries data with WebSockets for physical equipment diagnostic graphs.
4. **AI-Based Production Optimization**: Introduce heuristic algorithms or reinforcement learning models for automated deadlock resolution.
5. **Containerization**: Deploy the full system via Docker and Docker Compose for seamless cloud-native scaling.

---

## Author

**Rajivarthini**  
GitHub: [@RajeshwariHaridass](https://github.com/RajeshwariHaridass)

---

## GitHub Repository Standards

- **Suggested Repository Name**: `smart-factory-digital-twin`
- **Repository Description**: `A full-stack Smart Factory Digital Twin platform for real-time production workflow simulation, monitoring, scheduling, and analytics using React.js and FastAPI.`
- **Recommended Topics**: `react`, `fastapi`, `digital-twin`, `smart-manufacturing`, `simulation`, `dashboard`, `industrial-iot`
- **License**: MIT
