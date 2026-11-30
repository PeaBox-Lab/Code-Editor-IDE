/* Runs inside the PeaBox Web Worker sandbox: no window, DOM or Node access. */
self.peabox.registerHandler('demo.hello.say', function () {
  self.peabox.showMessage('Hello from a sandboxed plugin');
  return {
    ok: true,
    message: 'sandboxed-ok',
    noNode: typeof require === 'undefined' && typeof process === 'undefined',
    noDom: typeof window === 'undefined' && typeof document === 'undefined'
  };
});
