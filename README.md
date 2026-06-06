# 🌌 Nexus-AI Comparison Platform

A high-performance, real-time benchmarking dashboard designed to compare Large Language Model (LLM) providers. Built with a **FastAPI backend (orchestrated via LiteLLM)** and a **React frontend (Vite + Tailwind v4)**, this platform allows developers to stream responses from multiple models in parallel and compare latency and throughput metrics under identical parameters.

---

## 🚀 Key Features

* **Parallel Streaming Pipelines**: Submit a single prompt and watch the responses stream side-by-side in real-time from different providers (e.g., Google Gemini and OpenAI).
* **Live Performance Diagnostics**:
  * ⚡ **Time to First Token (TTFT)**: Tracks the time elapsed (in milliseconds) from request start to the arrival of the very first token.
  * 📊 **Generation Speed (TPS)**: Computes active token generation speed in real-time, measured in **tokens per second (tok/s)**.
* **Granular Model Settings**: Overrides system instructions (System Prompt) and adjusts Temperature configuration on the fly.
* **Friendly Diagnostic Error Handling**: Custom middleware translates standard API errors (like quota limitations, billing expiration, or incorrect project key setup) into human-readable suggestions.
* **Premium Glassmorphic UI**: High-fidelity dark mode dashboard with physical (skeuomorphic) inputs, indicator pulses, and responsive panels.

---

## 🛠️ Tech Stack

### Backend
* **FastAPI**: Asynchronous web framework for high-throughput stream generation.
* **LiteLLM**: Unified translator library mapping standard completions to OpenAI and Google Gemini APIs.
* **Uvicorn**: Lightning-fast ASGI web server implementation.
* **Pydantic**: Robust data validation and settings management.

### Frontend
* **React**: For modular view rendering and state coordination.
* **Vite**: Ultra-fast next-generation frontend tooling.
* **Tailwind CSS v4**: Utility-first styling engine custom-themed for dark glassmorphism.
* **Server-Sent Events (SSE)**: Streams text tokens directly to the client without the overhead of WebSockets.

---

## 📐 Architecture & Data Flow

```mermaid
graph TD
    %% Frontend Components
    subgraph Frontend
        UI[App Dashboard UI]
        State[State Management]
        StreamHandler[SSE Stream Reader]
    end

    %% Backend Services
    subgraph Backend
        API[FastAPI Endpoint /api/stream]
        Generator[Async Event Generator]
        LiteLLM[LiteLLM Integration]
    end

    %% LLM Providers
    subgraph Providers
        Gemini[Google Gemini API]
        OpenAI[OpenAI API]
    end

    %% User Interactions and Data Flow
    UI --> State
    State --> StreamHandler
    StreamHandler --> API
    API --> Generator
    Generator --> LiteLLM
    
    LiteLLM --> Gemini
    LiteLLM --> OpenAI
    
    Gemini -.-> LiteLLM
    OpenAI -.-> LiteLLM
    
    LiteLLM -.-> Generator
    Generator -.-> API
    API -.-> StreamHandler
    StreamHandler -.-> State
    State -.-> UI
```

### Flow Breakdown
1. **Request Broadcast**: The user inputs a prompt and submits. The React frontend initiates concurrent POST requests to the FastAPI backend.
2. **Streaming Execution**: The backend invokes `litellm.acompletion()` with streaming enabled, measuring performance metrics (such as `TTFT` and `TPS`) programmatically.
3. **SSE Transmission**: The server streams custom JSON payloads formatted as Server-Sent Events (`text/event-stream`).
4. **State Accumulation**: The client parses incoming chunks using `TextDecoder` and splits on lines, accumulating token content and telemetry values into React state variables for display.

---

## ⚙️ Configuration

Create a `.env` file inside the `backend/` directory with your API keys:

```env
GEMINI_API_KEY=your_gemini_api_key_here
OPENAI_API_KEY=your_openai_api_key_here
```

> [!TIP]
> Ensure your `GEMINI_API_KEY` starts with `AIzaSy...`. Using a Google AI Studio Project ID (typically starts with `gen-lang-client-...`) will cause authorization errors.

---

## 📦 Installation & Setup

### Prerequisites
* Python 3.10+
* Node.js 18+ & npm

### 1. Backend Setup
Navigate to the `backend/` folder, create a virtual environment, and install dependencies:

```bash
cd backend
python -m venv venv

# On Windows (PowerShell)
.\venv\Scripts\Activate.ps1

# On macOS/Linux
source venv/bin/activate

# Install requirements
pip install -r requirements.txt

# Run the FastAPI server
python app.py
```
The backend will boot up at `http://localhost:8000`.

### 2. Frontend Setup
Navigate to the `frontend/` folder, install npm dependencies, and start the development server:

```bash
cd ../frontend
npm install
npm run dev
```
The frontend application will start running (usually at `http://localhost:5173`).

---

## 📡 API Schemas

### Stream Endpoint (`POST /api/stream`)

**Request Payload:**
```json
{
  "prompt": "Explain Quantum Computing in one sentence.",
  "models": ["gemini/gemini-2.5-flash"],
  "temperature": 0.7,
  "system_prompt": "You are a helpful AI assistant."
}
```

**SSE Event Chunk:**
```json
data: {
  "model": "gemini/gemini-2.5-flash",
  "token": "Quantum",
  "metrics": {
    "ttft_ms": 284,
    "tokens_per_sec": 45.8
  }
}
```
*(Terminates with a standard `data: [DONE]` payload)*
