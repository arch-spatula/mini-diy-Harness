import { withBookstore } from "./bookstore.ts";

await withBookstore(async (store) => {
  await store.open(process.argv[2]);
  console.log(await store.readText());
});
