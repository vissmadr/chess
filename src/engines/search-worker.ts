export function searchWorker<T>(
  createWorker: () => Worker,
  signal: AbortSignal,
  start: (send: (data: unknown) => void) => (data: unknown) => T | undefined,
): Promise<T> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = createWorker();
    const timeout = setTimeout(() => fail(new Error("Engine timed out.")), 30_000);

    function close() {
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
      worker.terminate();
    }

    function fail(error: unknown) {
      close();
      reject(error);
    }

    function abort() {
      fail(signal.reason);
    }

    signal.addEventListener("abort", abort, { once: true });
    worker.onerror = (event) => {
      event.preventDefault();
      fail(event.error ?? new Error(event.message));
    };
    worker.onmessageerror = () => fail(new Error("Could not read the computer's reply."));
    try {
      const read = start(data => worker.postMessage(data));
      worker.onmessage = ({ data }: MessageEvent<unknown>) => {
        try {
          const reply = read(data);
          if (reply === undefined) return;
          close();
          resolve(reply);
        } catch (error) {
          fail(error);
        }
      };
    } catch (error) {
      fail(error);
    }
  });
}
