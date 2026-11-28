import { useLayoutEffect, useState } from 'react';

/**
 * Tamanho de exibição da prévia (proporção da peça), cabendo na caixa `ref`.
 * - Celular: cabe na largura E na altura disponíveis (a prévia fica sempre inteira na tela).
 * - Computador (`soLargura`): ocupa a largura da coluna; a altura acompanha.
 */
export default function useFitSize(ref, proporcao, soLargura) {
  const [tam, setTam] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const medir = () => {
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      let w = cw;
      if (!soLargura && ch > 0) w = Math.min(cw, ch / proporcao);
      w = Math.max(0, Math.floor(w));
      setTam((t) => (t.w === w ? t : { w, h: Math.round(w * proporcao) }));
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, proporcao, soLargura]);
  return tam;
}
