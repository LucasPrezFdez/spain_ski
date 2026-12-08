// Ejecuta una función la primera vez que el elemento se acerca a la pantalla (para cargar mapas y visores
// solo cuando hacen falta). client:visible de Astro solo sirve para componentes de framework.
export function cuandoVisible(el: Element, fn: () => void, margen = '200px'): void {
  if (!('IntersectionObserver' in window)) {
    fn();
    return;
  }
  const io = new IntersectionObserver(
    (entradas) => {
      if (entradas.some((e) => e.isIntersecting)) {
        io.disconnect();
        fn();
      }
    },
    { rootMargin: margen },
  );
  io.observe(el);
}
