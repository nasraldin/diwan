/** Polls sequentially and returns the first accepted value or the last observation. */
export function poll(
  read,
  { accept = Boolean, intervalMs, deadline = Infinity, attempts = Infinity, signal },
) {
  return new Promise((resolve, reject) => {
    let last;
    let remaining = attempts;
    let timer;
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    function finish(complete, value) {
      signal?.removeEventListener("abort", stop);
      complete(value);
    }
    async function next() {
      if (remaining <= 0 || Date.now() >= deadline) {
        finish(resolve, last);
        return;
      }
      remaining -= 1;
      try {
        last = await read();
        if (accept(last)) finish(resolve, last);
        else if (!signal?.aborted) timer = setTimeout(next, intervalMs);
      } catch (error) {
        finish(reject, error);
      }
    }
    signal?.throwIfAborted();
    signal?.addEventListener("abort", stop, { once: true });
    void next();
  });
}
