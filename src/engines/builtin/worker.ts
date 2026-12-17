import { chooseReply } from "./search.ts";
import type { SearchRequest } from "./search.ts";

self.onmessage = (event: MessageEvent<SearchRequest>) => {
  self.postMessage(chooseReply(event.data));
};
