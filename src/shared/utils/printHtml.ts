/** Prints a whole HTML page from a hidden frame, so nothing of the app around it reaches the paper. */
export function printHtml(html: string): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);

  const win = frame.contentWindow;
  if (!win) {
    frame.remove();
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();

  let started = false;
  const print = () => {
    if (started) return;
    started = true;
    win.addEventListener('afterprint', () => window.setTimeout(() => frame.remove(), 500), { once: true });
    win.focus();
    win.print();
    // Some browsers never report the end of printing for a frame.
    window.setTimeout(() => frame.remove(), 60_000);
  };
  const whenReady = () => void win.document.fonts.ready.then(() => window.setTimeout(print, 60));
  if (win.document.readyState === 'complete') whenReady();
  else frame.addEventListener('load', whenReady, { once: true });
  // The font comes from the network; the page prints without it rather than not at all.
  window.setTimeout(print, 2500);
}
