# Code Optimizer (Python & React Analysis Studio)

An advanced code analysis tool featuring a **FastAPI backend** (with local LLM integration) and a Modern **React/Vite frontend**.

## Features
- **Static Analysis**: AST-based analysis for complexity, nesting, and best practices.
- **AI Review**: Integrated Local LLM (via GGUF) for deep code insights.
- **Responsive UI**: Dark/Light mode, resizable panels, and real-time feedback.

## Project Structure
- `backend/`: FastAPI application (Python)
- `frontend/`: React application (Vite)

## Getting Started

### Prerequisites
- Python 3.8+
- Node.js 16+
- A GGUF model placed in `backend/models/model.gguf`.
  > **Recommended Model**: [Qwen2.5-Coder-7B-Instruct-GGUF](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF). 
  > Download a `.gguf` file (e.g., `qwen2.5-coder-7b-instruct-q4_k_m.gguf`) and rename it to `model.gguf`.

### 1. Setup Backend
```bash
cd backend
# Create virtual env if needed
python -m venv venv
.\venv\Scripts\activate  # Windows
# source venv/bin/activate # Mac/Linux

pip install -r requirements.txt

# Run Server
python main.py
```
*Server runs on http://localhost:8000*

### 2. Setup Frontend
```bash
cd frontend
npm install
npm run dev
```
*Frontend runs on http://localhost:5173*

## Usage
Open the frontend URL. Paste your Python code into the editor and click **Analyze Code**.
