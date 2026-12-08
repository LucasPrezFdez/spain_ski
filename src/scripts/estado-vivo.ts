// Recalcula las insignias de estado con la fecha de quien visita la página:
// la web es estática y «Abierta hoy» no puede quedarse con la fecha en que se compiló.
import { estadoDe, type DatosEstado } from '../lib/estado.ts';

function actualizar(): void {
  const json = document.getElementById('datos-estado')?.textContent;
  if (!json) return;
  const datos = JSON.parse(json) as Record<string, DatosEstado>;
  const hoy = new Date();
  for (const el of document.querySelectorAll<HTMLElement>('[data-estado-de]')) {
    const d = datos[el.dataset.estadoDe!];
    if (!d) continue;
    const estado = estadoDe(d, hoy);
    if (el.dataset.clave !== estado.clave) el.dataset.clave = estado.clave;
    if (el.textContent?.trim() !== estado.texto) el.textContent = estado.texto;
  }
}

actualizar();
