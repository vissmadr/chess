import { chooseReply } from "./search";
import type { SearchRequest } from "./search";

self.onmessage = (event: MessageEvent<SearchRequest>) => {
  self.postMessage(chooseReply(event.data));
};
