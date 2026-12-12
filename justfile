shell:
    nix develop path:.

setup:
    pnpm install --frozen-lockfile
    if [ -z "${PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH:-}" ]; then pnpm exec playwright install chromium; fi

demo scenario="products":
    pnpm run demo {{quote(scenario)}}

check:
    pnpm run check

model:
    OLLAMA_HOST=127.0.0.1:11434 OLLAMA_NO_CLOUD=1 ollama serve

model-pull name="qwen3:0.6b":
    OLLAMA_HOST=127.0.0.1:11434 ollama pull {{quote(name)}}

model-test name="qwen3:0.6b" trials="5":
    node src/model-probe.ts {{quote(name)}} {{quote(trials)}}

agent scenario="products" name="qwen3:0.6b" context="compact":
    node src/agent-cli.ts {{quote(scenario)}} {{quote(name)}} {{quote(context)}}

live-check:
    node src/live-check.ts

evaluate:
    node src/evaluate.ts

bookstore path="/books":
    node src/bookstore-cli.ts {{quote(path)}}

book-agent name="qwen3:0.6b" scenario="price" target="managed":
    node src/book-agent-cli.ts {{quote(name)}} {{quote(scenario)}} {{quote(target)}}

book-evaluate trials="5":
    node src/book-evaluate.ts {{quote(trials)}}

bookstore-serve scenario="price":
    node src/bookstore-serve.ts {{quote(scenario)}}

book-demo:
    node src/book-demo.ts
