import { verifyBooks } from "./book-agent.ts";
import { withBookstore, type ObservedBook } from "./bookstore.ts";
import { limits } from "./limits.ts";
import { chat } from "./model.ts";
import { writeResult } from "./save.ts";

type Store = { open(): Promise<void>; readBooks(): Promise<ObservedBook[]> };

export async function runDemo(store: Store, signal: AbortSignal, ask = chat) {
  let books: ObservedBook[] = [];
  let feedback = "";
  let tool: "open_page" | "read_page" | "submit_books" = "open_page";

  for (let step = 1; step <= limits.modelSteps; step++) {
    const submitting = tool === "submit_books";
    const ids = books.map(book => book.id);
    const format = {
      type: "object",
      properties: {
        name: { const: tool },
        arguments: {
          type: "object",
          properties: submitting ? {
            ids: { type: "array", maxItems: 2, items: { type: "string", enum: ids } },
          } : {},
          required: submitting ? ["ids"] : [],
          additionalProperties: false,
        },
      },
      required: ["name", "arguments"],
      additionalProperties: false,
    };
    const prompt = submitting
      ? "ID | List price (thousand KRW)\n" +
        books.map(book => `${book.id} | ${book.listPrice / 1000}`).join("\n") +
        "\nPick the first two IDs priced 30 or less. Include prices equal to 30."
      : "Open the local bookstore and read the list.";
    const { message } = await ask("qwen3:0.6b", [{
      role: "user", content: `${prompt} Call ${tool} now. ${feedback} Return one JSON object with "name" and "arguments".`,
    }], undefined, { format, signal, think: submitting, maxOutputTokens: submitting ? 768 : 128 });

    signal.throwIfAborted();
    const call = JSON.parse(message.content);
    const args = call?.arguments;
    const keys = submitting ? ["ids"] : [];
    if (message.tool_calls?.length || call?.name !== tool || Object.keys(call).length !== 2 ||
        !args || typeof args !== "object" || Array.isArray(args) ||
        Object.keys(args).length !== keys.length || keys.some(key => !Object.hasOwn(args, key))) {
      throw new Error("허용되지 않은 도구 호출 또는 인자입니다.");
    }

    console.log(step, tool);
    switch (tool) {
      case "open_page":
        await store.open();
        tool = "read_page";
        break;
      case "read_page":
        books = await store.readBooks();
        if (!books.length) throw new Error("데모용 도서 목록이 비어 있습니다.");
        tool = "submit_books";
        break;
      case "submit_books": {
        const result = verifyBooks(books, args.ids);
        if (result.books) return result.books;
        feedback = result.error;
        console.log("검증 거부", feedback);
        break;
      }
    }
  }
  throw new Error("모델 호출 횟수 초과");
}

if (import.meta.main) {
  const signal = AbortSignal.timeout(limits.runMs);
  const books = await withBookstore(store => runDemo(store, signal), signal, "catalog", true);
  console.table(books);
  console.log(await writeResult(books, "out", "books.json"));
}
