import { useCallback, useRef, useState } from 'react';
import { CAMADAS } from './constants';

const FOLGA = 28; // px da peça: área de toque maior que a caixa da camada (dedo)
const PASSO_TECLADO = 0.5; // % por toque de seta (Shift = 5×)

const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
const arred = (v) => Math.round(v * 100) / 100;

/**
 * Manipulação direta na prévia (mouse, dedo e caneta), com Pointer Events.
 *
 * - Arrastar uma camada (logo, chapéu, título, subtexto, rodapé) muda `estado.offsets[camada]`,
 *   em % da largura (x) e da altura (y) da peça.
 * - Arrastar fora das camadas, com foto, move a foto (posX/posY, os mesmos dos controles).
 * - Uma camada pega no início do arraste é a única que se move até soltar: nunca move a foto junto.
 * Tudo em % da peça: a mesma posição na prévia do celular, do computador e no PNG final.
 *
 * mapaRef: ref com o retorno de drawPost (caixas das camadas, em px da peça)
 * estadoRef: ref com o estado atual do gerador; setEstado: setState do gerador
 */
export default function usePreviewGestures({ mapaRef, estadoRef, setEstado }) {
  const [ativo, setAtivo] = useState(null); // camada selecionada ou 'foto'
  const [sobre, setSobre] = useState(null); // camada sob o mouse (só para o contorno)
  const arraste = useRef(null);

  // Ponto do evento em px da peça (1080 × 1350/1920), qualquer que seja o tamanho da prévia
  const paraPeca = (e, el) => {
    const r = el.getBoundingClientRect();
    const m = mapaRef.current;
    return { x: ((e.clientX - r.left) * m.W) / r.width, y: ((e.clientY - r.top) * m.H) / r.height };
  };

  const camadaEm = (p) => {
    const m = mapaRef.current;
    for (const c of CAMADAS) {
      const b = m?.camadas?.[c];
      if (b && p.x >= b.x - FOLGA && p.x <= b.x + b.w + FOLGA && p.y >= b.y - FOLGA && p.y <= b.y + b.h + FOLGA) return c;
    }
    return null;
  };

  const onPointerDown = useCallback((e) => {
    const m = mapaRef.current;
    if (!m || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget;
    el.focus({ preventScroll: true });
    const p = paraPeca(e, el);
    const camada = camadaEm(p);
    const alvo = camada || (m.foto ? 'foto' : null);
    setAtivo(alvo);
    if (!alvo) return;
    el.setPointerCapture(e.pointerId);
    const s = estadoRef.current;
    arraste.current = {
      id: e.pointerId,
      alvo,
      inicio: p,
      offset: s.offsets?.[alvo] || { x: 0, y: 0 },
      caixa: camada ? m.camadas[camada] : null,
      pos: { x: s.posX, y: s.posY },
      foto: m.foto,
      W: m.W,
      H: m.H,
    };
  }, [mapaRef, estadoRef]);

  const onPointerMove = useCallback((e) => {
    const a = arraste.current;
    if (!a) {
      if (e.pointerType === 'mouse' && mapaRef.current) setSobre(camadaEm(paraPeca(e, e.currentTarget)));
      return;
    }
    if (a.id !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const p = paraPeca(e, e.currentTarget);
    const dx = p.x - a.inicio.x;
    const dy = p.y - a.inicio.y;
    if (a.alvo === 'foto') {
      setEstado((s) => ({
        ...s,
        posX: a.foto.sobraX > 0.5 ? Math.round(limitar(a.pos.x - (dx / a.foto.sobraX) * 100, 0, 100)) : s.posX,
        posY: a.foto.sobraY > 0.5 ? Math.round(limitar(a.pos.y - (dy / a.foto.sobraY) * 100, 0, 100)) : s.posY,
      }));
      return;
    }
    // O centro da camada não sai da peça
    const cx = a.caixa.x + a.caixa.w / 2;
    const cy = a.caixa.y + a.caixa.h / 2;
    const ddx = limitar(dx, -cx, a.W - cx);
    const ddy = limitar(dy, -cy, a.H - cy);
    setEstado((s) => ({
      ...s,
      offsets: {
        ...s.offsets,
        [a.alvo]: { x: arred(a.offset.x + (ddx / a.W) * 100), y: arred(a.offset.y + (ddy / a.H) * 100) },
      },
    }));
  }, [mapaRef, setEstado]);

  const fim = useCallback((e) => {
    const a = arraste.current;
    if (!a || a.id !== e.pointerId) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    arraste.current = null;
  }, []);

  // Setas do teclado movem a camada selecionada (ou a foto)
  const onKeyDown = useCallback((e) => {
    const setas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (e.key === 'Escape') return setAtivo(null);
    if (!setas[e.key] || !ativo) return;
    e.preventDefault();
    const [sx, sy] = setas[e.key];
    const passo = PASSO_TECLADO * (e.shiftKey ? 5 : 1);
    if (ativo === 'foto') {
      setEstado((s) => ({ ...s, posX: limitar(s.posX - sx * passo * 2, 0, 100), posY: limitar(s.posY - sy * passo * 2, 0, 100) }));
    } else {
      setEstado((s) => {
        const o = s.offsets?.[ativo] || { x: 0, y: 0 };
        return { ...s, offsets: { ...s.offsets, [ativo]: { x: arred(o.x + sx * passo), y: arred(o.y + sy * passo) } } };
      });
    }
  }, [ativo, setEstado]);

  const onPointerLeave = useCallback(() => setSobre(null), []);

  return {
    ativo,
    sobre,
    selecionar: setAtivo,
    handlers: { onPointerDown, onPointerMove, onPointerUp: fim, onPointerCancel: fim, onPointerLeave, onKeyDown },
  };
}
