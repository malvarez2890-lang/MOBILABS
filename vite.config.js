import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

// Al terminar el build, el service worker recibe la lista de archivos de la app (para guardarlos y abrir sin internet)
// y una versión nueva en cada build (así el equipo se entera de que hay actualización).
function swStamp() {
  return {
    name: 'mobilabs-sw-stamp',
    apply: 'build',
    closeBundle() {
      const dist = join(process.cwd(), 'dist');
      const sw = join(dist, 'sw.js');
      if (!existsSync(sw)) return;
      const list = [];
      const walk = (dir, rel = '') => {
        for (const f of readdirSync(dir, { withFileTypes: true })) {
          const r = rel ? `${rel}/${f.name}` : f.name;
          if (f.isDirectory()) walk(join(dir, f.name), r);
          else if (!['sw.js', 'robots.txt', 'index.html'].includes(r)) list.push(`./${r}`);
        }
      };
      walk(dist);
      const hash = createHash('sha1').update(list.join('|')).update(readFileSync(join(dist, 'index.html'))).digest('hex').slice(0, 10);
      let txt = readFileSync(sw, 'utf8');
      txt = txt.replace('__BUILD__', hash).replace('/*__PRECACHE__*/[]', JSON.stringify(list));
      writeFileSync(sw, txt);
    },
  };
}

// base './': las rutas son relativas, así el mismo build funciona en la raíz de un dominio y en una subcarpeta (GitHub Pages).
export default defineConfig({ base: './', plugins: [react(), swStamp()] });
