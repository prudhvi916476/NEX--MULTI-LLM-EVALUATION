# Project Architecture Flow

This document details the high-level and detailed architecture flow of the **Nexus-AI Comparison Platform**, mapping out the communication between the React frontend, the FastAPI backend, and the LLM providers via LiteLLM.

---

## System Overview Diagram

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

---

## Detailed Component Flow

### 1. Client-Side Orchestration ([App.jsx](file:///d:/AI%20SALES%20PREDICTOR/frontend/src/App.jsx))

*   **State Settings**:
    *   `prompt`: Stores the user's prompt string.
    *   `systemPrompt`: Stores the system instruction override.
    *   `temperature`: Stores the model temperature parameter (0.0 to 2.0).
    *   `arenaData`: Keyed by model identifier (e.g., `gemini/gemini-2.5-flash`, `openai/gpt-4o-mini`), storing:
        *   `text`: Accumulator for the generated text.
        *   `ttft`: Time to First Token in milliseconds.
        *   `tps`: Average generation speed in tokens per second.
        *   `error`: Stores diagnostic logs or error payloads if the request fails.
*   **Parallel Broadcasting**:
    *   When the user submits, `handleStreamSubmit` resets all metrics/states.
    *   It triggers concurrent streams using `Promise.all` across the target models:
        ```javascript
        await Promise.all(activeModels.map(model => streamFromModel(model)));
        ```
*   **SSE Stream Parsing**:
    *   Establishes a POST connection to the backend.
    *   Reads the stream body chunk-by-chunk using `response.body.getReader()`.
    *   Decodes buffer content with `TextDecoder` and splits by `\n` to process each `data: {...}` package.
    *   Accumulates tokens in React state, triggering real-time UI updates, and stops parsing upon receiving the `[DONE]` sentinel string.

### 2. FastAPI Core Engine ([app.py](file:///d:/AI%20SALES%20PREDICTOR/backend/app.py))

*   **Server Setup & CORS**:
    *   Runs on FastAPI with permissive CORS settings allowing local frontend requests from the Vite environment.
*   **Endpoints**:
    *   **`POST /api/stream`**:
        *   Accepts a Pydantic `StreamRequest` body structure.
        *   Extracts the requested model and forwards the parameters to `event_generator()`.
        *   Returns a FastAPI `StreamingResponse` set with the `text/event-stream` media type.
*   **Metrics Computation & SSE Generator**:
    *   `event_generator()` initializes a high-precision timer `start_time`.
    *   Retrieves the stream from `litellm.acompletion()` in an async context.
    *   On the very first token chunk received:
        *   Calculates **Time to First Token (TTFT)**: $\text{TTFT} = (T_{\text{current}} - T_{\text{start}}) \times 1000$ (in ms).
    *   On subsequent chunks:
        *   Increments the token count and updates **Generation Speed**: $\text{TPS} = \frac{\text{Token Count}}{T_{\text{current}} - T_{\text{start}}}$ (in tokens/sec).
    *   Yields chunks formatted as SSE: `data: {"model": model, "token": chunk, "metrics": {"ttft_ms": ttft, "tokens_per_sec": tps}}\n\n`.
    *   Handles errors gracefully (e.g. invalid API Keys) by sending a friendly diagnostic message over the stream.
    *   Yields final `data: [DONE]\n\n` separator to indicate stream completion.

### 3. Translation Layer (LiteLLM)

*   Acts as a proxy library matching standardized schema shapes to the official REST APIs of OpenAI and Google Gemini.
*   Consumes environment variables directly (configured in [backend/.env](file:///d:/AI%20SALES%20PREDICTOR/backend/.env)) to execute secure API requests.

---

## Data Packet Schemas

### Request Schema (`POST /api/stream`)
```json
{
  "prompt": "Explain Quantum Computing in one sentence.",
  "models": ["gemini/gemini-2.5-flash"],
  "temperature": 0.7,
  "system_prompt": "You are a helpful AI assistant."
}
```

### Response Stream Event (`data: ...`)
```json
{
  "model": "gemini/gemini-2.5-flash",
  "token": "Quantum",
  "metrics": {
    "ttft_ms": 284,
    "tokens_per_sec": 45.8
  }
}
```
*(Sent as multiple SSE chunks followed by the final `data: [DONE]` payload)*
