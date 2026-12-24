// Forward async initialization failures to the app through Worker.onerror.
self.addEventListener("unhandledrejection", (event) => {
  event.preventDefault();
  setTimeout(() => { throw event.reason; });
});

importScripts("stockfish-19-lite-single.js");
