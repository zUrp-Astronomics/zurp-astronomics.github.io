// The web bench in a page, for the browser: the dialog that shows it. The page places the bench's
// button, its dialog and the frame in it, with the attributes installPage gives them (install.mjs),
// then calls openBenchDialogs(document) from a script of its own.
//
// Nothing loads before the click: the frame has no `src` until the dialog opens (the bench's URL,
// the button's `data-bench`). Closed (its close button, a <form method="dialog">, or Escape, native to
// a modal <dialog>), the frame is emptied: the bench page unloads and gives the serial port back, so
// that the « new tab » link, or the next opening, can take it (a port is open in one page at a time).

/**
 * Wires each bench button of `root` (<button data-bench>) to its dialog (<dialog data-bench-dialog>,
 * the nearest one among the elements around the button) and the frame in it (<iframe
 * data-bench-frame>). A button without them is left alone. Returns the number of buttons wired.
 * @param {ParentNode} root the page's document, or a part of it
 */
export function openBenchDialogs(root) {
  let wired = 0;
  for (const open of root.querySelectorAll('button[data-bench]')) {
    let dialog = null;
    for (let around = open.parentElement; around && !dialog; around = around.parentElement) dialog = around.querySelector('dialog[data-bench-dialog]');
    const frame = dialog?.querySelector('iframe[data-bench-frame]');
    if (!dialog || !frame) continue;
    open.addEventListener('click', () => {
      frame.src = open.dataset.bench;
      dialog.showModal();
    });
    dialog.addEventListener('close', () => {
      frame.src = 'about:blank';
    });
    wired++;
  }
  return wired;
}
