shell:
    nix develop path:.

setup:
    pnpm install --frozen-lockfile
    if [ -z "${PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH:-}" ]; then pnpm exec playwright install chromium; fi

check:
    pnpm run check

model:
    OLLAMA_HOST=127.0.0.1:11434 OLLAMA_NO_CLOUD=1 ollama serve

model-pull name="qwen3:0.6b":
    OLLAMA_HOST=127.0.0.1:11434 ollama pull {{quote(name)}}

bookstore-serve:
    node src/bookstore-serve.ts

book-demo:
    node src/book-demo.ts
