import asyncio
import json
import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import List, Optional
import litellm
from dotenv import load_dotenv

load_dotenv(override=True)

app = FastAPI(title="Nexus-AI Core Engine")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class StreamRequest(BaseModel):
    prompt: str
    models: List[str]
    temperature: Optional[float] = 0.7
    system_prompt: Optional[str] = "You are a helpful AI assistant."

async def event_generator(prompt: str, model: str, temperature: float, system_prompt: str):
    start_time = asyncio.get_event_loop().time()
    ttft_recorded = False
    ttft_ms = 0
    token_count = 0

    try:
        response = await litellm.acompletion(
            model=model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prompt}
            ],
            temperature=temperature,
            stream=True
        )

        async for chunk in response:
            if chunk.choices and len(chunk.choices) > 0:
                content = chunk.choices[0].delta.content
                if content:
                    current_time = asyncio.get_event_loop().time()
                    if not ttft_recorded:
                        ttft_ms = int((current_time - start_time) * 1000)
                        ttft_recorded = True
                    
                    token_count += 1
                    elapsed_time = current_time - start_time
                    tokens_per_sec = round(token_count / elapsed_time, 2) if elapsed_time > 0 else 0

                    payload = {
                        "model": model,
                        "token": content,
                        "metrics": {
                            "ttft_ms": ttft_ms,
                            "tokens_per_sec": tokens_per_sec
                        }
                    }
                    yield f"data: {json.dumps(payload)}\n\n"
                
    except Exception as e:
        error_msg = str(e)
        if "API_KEY_INVALID" in error_msg or "API key not valid" in error_msg or "AuthenticationError" in error_msg:
            if "gemini" in model.lower():
                friendly_error = "Invalid Gemini API Key. Please ensure your GEMINI_API_KEY (in backend/.env) is a valid key starting with 'AIzaSy...'. Make sure you did not mistakenly use your Google AI Studio Project ID ('gen-lang-client-...') instead of the actual API Key."
            else:
                friendly_error = "Invalid OpenAI API Key. Please check the OPENAI_API_KEY in backend/.env."
        elif "quota" in error_msg.lower() or "billing" in error_msg.lower() or "insufficient_quota" in error_msg or "rate limit" in error_msg.lower() or "RateLimitError" in error_msg:
            if "openai" in model.lower():
                friendly_error = "OpenAI API Quota Exceeded. The API key in backend/.env is valid, but the associated account has run out of credits or has expired. Please check your billing dashboard at https://platform.openai.com/settings/organization/billing"
            else:
                friendly_error = f"Rate Limit/Quota Exceeded for {model}. Please check your API quota or billing settings."
        else:
            friendly_error = error_msg
        error_payload = {"model": model, "error": friendly_error}
        yield f"data: {json.dumps(error_payload)}\n\n"
    
    yield "data: [DONE]\n\n"

@app.post("/api/stream")
async def stream_models(request: StreamRequest):
    if not request.models:
        raise HTTPException(status_code=400, detail="At least one model must be specified.")
    
    model_to_stream = request.models[0] 
    
    return StreamingResponse(
        event_generator(
            prompt=request.prompt,
            model=model_to_stream,
            temperature=request.temperature,
            system_prompt=request.system_prompt
        ),
        media_type="text/event-stream"
    )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app:app", host="0.0.0.0", port=8000, reload=True)