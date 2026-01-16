from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
from typing import Optional, Dict
from contextlib import asynccontextmanager
import code_analyzer
from constants import USER_FACING_LABELS
from llm import LLMAnalyzer
import os

ml_models = {}

DEFAULT_THRESHOLDS = {
    'max_complexity': 5,
    'max_methods': 7,
    'max_dots': 2,
    'max_args': 4,
    'max_nested_depth': 2
}

@asynccontextmanager
async def lifespan(app: FastAPI):
    print("Initializing GGUF Model...")
    
    # Define where your .gguf file is located
    # Assumes you put it in backend/models/model.gguf
    model_path = os.path.join("models", "model.gguf")
    
    try:
        ml_models["llm"] = LLMAnalyzer(model_path=model_path)
    except Exception as e:
        print(f"Warning: Failed to load LLM. {e}")
        print(f"Make sure you downloaded the model to: {os.path.abspath(model_path)}")
        
    yield
    ml_models.clear()

app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class AnalyzeRequest(BaseModel):
    code: str
    thresholds: Optional[Dict[str, int]] = None 

def get_safe_thresholds(user_thresholds: Optional[Dict[str, int]]) -> Dict[str, int]:
    final = DEFAULT_THRESHOLDS.copy()
    if user_thresholds:
        final.update(user_thresholds)
    return final

def transform_results(results):
    """Map internal principles to user-facing labels."""
    if not results:
        return []
    
    transformed = []
    for item in results:
        new_item = item.copy()
        internal_principle = item.get("principle")
        
        # Handle composite keys like "KISS / Maintainability"
        # We will split by " / " and map the first part if it matches
        parts = internal_principle.split(" / ")
        mapped_parts = []
        for p in parts:
            mapped_parts.append(USER_FACING_LABELS.get(p, p))
            
        new_item["principle"] = " / ".join(mapped_parts)
        transformed.append(new_item)
    return transformed

# --- ENDPOINT 1: FAST STATIC ANALYSIS ---
@app.post("/analyze/static")
async def analyze_static_endpoint(request: AnalyzeRequest):
    try:
        thresholds = get_safe_thresholds(request.thresholds)
        ast_results = code_analyzer.analyze_code(request.code, thresholds)
        
        # Transform results to use professional labels
        final_results = transform_results(ast_results)
        
        return {"results": final_results}
    except Exception as e:
        print(f"!!! STATIC ERROR: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

# --- ENDPOINT 2: SLOW AI ANALYSIS ---
@app.post("/analyze/llm")
async def analyze_llm_endpoint(request: AnalyzeRequest):
    try:
        llm_instance = ml_models.get("llm")
        if not llm_instance:
            return {"llm_feedback": "LLM model is not active. Check server console for errors."}

        # 1. Re-run static analysis to get context
        thresholds = get_safe_thresholds(request.thresholds)
        ast_results = code_analyzer.analyze_code(request.code, thresholds)
        
        # 2. Format context for the AI
        ast_context_str = ""
        if ast_results:
            ast_context_str = "Static Analysis Findings:\n"
            for item in ast_results:
                line_info = f"Line {item.get('lineno')}" if item.get('lineno') != 'N/A' else "General"
                # Note: We send INTERNAL principles to the LLM so it knows the technical context, 
                # or we could send mapped ones. Sending internal is probably safer for the prompt context 
                # unless we want the LLM to learn the new terms.
                # Let's keep sending internal terms to LLM as the instructions say "keep them in the code for better implementation"
                ast_context_str += f"- [{item.get('principle')}] {item.get('pattern')} at {line_info}: {item.get('message')}\n"

        # 3. Generate AI response
        print("Generating AI feedback (GGUF)...")
        llm_feedback = llm_instance.analyze_code(request.code, static_context=ast_context_str)
        print("AI Feedback generated.")
        
        return {"llm_feedback": llm_feedback}

    except Exception as e:
        print(f"!!! LLM ERROR: {e}") 
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)