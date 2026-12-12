(function () {
  if (window.showOpenFilePicker) return; // real browsers keep native behavior

  const FS = () => window.Capacitor?.Plugins?.Filesystem;
  const DIR = 'DATA'; // app-private, needs no permission

  function makeHandle(file) {
    const name = file.name;
    return {
      kind: 'file',
      name,
      async getFile() {
        // sync.js calls this, so return the latest saved version, not the originally picked one
        try {
          const r = await FS().readFile({ path: name, directory: DIR, encoding: 'utf8' });
          return new File([r.data], name, { type: 'text/plain' });
        } catch { return file; }
      },
      async createWritable() {
        let chunks = [];
        return {
          async write(d) { chunks.push(typeof d === 'string' ? d : await new Blob([d]).text()); },
          async abort() { chunks = []; },   // kernel.js calls this on failure
          async close() {
            await FS().writeFile({ path: name, directory: DIR, encoding: 'utf8', data: chunks.join('') });
          }
        };
      }
    };
  }

  window.showOpenFilePicker = () => new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.style.display = 'none'; // no accept filter: Android often greys out .fs1/.fs2
    document.body.appendChild(input);
    input.addEventListener('change', () => {
      const f = input.files[0];
      input.remove();
      f ? resolve([makeHandle(f)]) : reject(new DOMException('No file chosen', 'AbortError'));
    });
    input.addEventListener('cancel', () => {
      input.remove();
      reject(new DOMException('Cancelled', 'AbortError'));
    });
    input.click();
  });
})();