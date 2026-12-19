import { defineConfig } from 'vite';

export default defineConfig({
  // Relative Pfade, damit der Build auch in einem Unterordner läuft
  base: './',
  // npm run dev: Anfragen an /api gehen an den Server (npm run server, Port 3000)
  server: {
    proxy: { '/api': 'http://localhost:3000' },
  },
  build: {
    // Phaser ist groß; die Warnung zur Paketgröße erst ab 2 MB zeigen
    chunkSizeWarningLimit: 2000,
    // Zwei Seiten: das Spiel und die Eltern-Seite für den Spaß-Test
    rollupOptions: {
      input: { spiel: 'index.html', eltern: 'eltern.html' },
    },
  },
});
