import hashlib
import os
import threading
from llama_cpp import Llama


class LLMAnalyzer:
    """
    Optimized GGUF analyzer (SYNC version)
    """

    def __init__(self, model_path="models/model.gguf"):
        self.model_path = model_path
        self.model = None

        self.n_threads = max(1, (os.cpu_count() or 4) - 1)

        self._load_lock = threading.Lock()
        self._infer_lock = threading.Lock()

        self.cache = {}

        if not os.path.exists(self.model_path):
            raise FileNotFoundError(
                f"Model file not found at {self.model_path}"
            )

    def _load_model(self):
        if self.model is None:
            with self._load_lock:
                if self.model is None:
                    print(f"Loading model from {self.model_path}")
                    print(f"Using {self.n_threads} threads")

                    self.model = Llama(
                        model_path=self.model_path,
                        n_ctx=4096,
                        n_threads=self.n_threads,
                        n_batch=1024,
                        verbose=False
                    )

                    print("Model loaded")

    def analyze_code(self, code_snippet, static_context=None):
        self._load_model()

        with self._infer_lock:
            content = code_snippet + (static_context or "")
            key = hashlib.md5(content.encode()).hexdigest()

            if key in self.cache:
                return self.cache[key]

            system_prompt = (
                "You are a Senior Software Architect.\n"
                "Focus on performance and clean code.\n"
                "No fluff."
            )

            user_prompt = f"Review this code:\n\n```python\n{code_snippet}\n```"

            if static_context:
                user_prompt += f"\n\nStatic analysis:\n{static_context}"

            messages = [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt}
            ]

            output = self.model.create_chat_completion(
                messages=messages,
                max_tokens=512,
                temperature=0.2,
                top_p=0.9
            )

            response = output["choices"][0]["message"]["content"]
            self.cache[key] = response
            return response
