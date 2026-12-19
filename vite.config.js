import { defineConfig } from 'vite';

export default defineConfig({
  // Relative Pfade, damit der Build auch in einem Unterordner läuft
  base: './',
  build: {
    // Phaser ist groß; die Warnung zur Paketgröße erst ab 2 MB zeigen
    chunkSizeWarningLimit: 2000,
    // Zwei Seiten: das Spiel und die Eltern-Seite für den Spaß-Test
    rollupOptions: {
      input: { spiel: 'index.html', eltern: 'eltern.html' },
    },
  },
});
