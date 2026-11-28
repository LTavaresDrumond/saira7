import {
  AREIA, NOITE, PETROLEO, TURQUESA, GRADIENTE_RIO, FAIXA,
  W, H_FEED, H_STORY, FAIXA_ALTURA, FONTE_TITULO, FONTE_TEXTO, PASSAROS, ESTILOS,
} from './constants';

/**
 * Desenha o post no canvas e devolve o "mapa" da peça (caixas de cada camada), usado pela
 * prévia para arrastar com o dedo/mouse. Função pura: só lê `estado` e `recursos`.
 *
 * Espelha linha a linha a função desenhar() de docs/gerador-de-posts/REFERENCIA-gerador.html.
 * Acréscimos (não existem na referência):
 *  - fundos sem foto "escuro" (Noite) e "gradiente" (Rio: Noite → Petróleo), com texto Areia;
 *  - modelo com foto ainda sem foto: usa o fundo Noite (dá para exportar mesmo assim);
 *  - `estado.offsets`: deslocamento de cada camada em % da largura/altura da peça;
 *  - a faixa das 7 cores acompanha o texto em todos os templates (texto em cima → faixa no topo;
 *    texto embaixo → na base). Na referência, sem foto a faixa ficava sempre na base.
 * Com offsets vazios, a peça sai igual à da referência (exceto essa faixa nos templates sem foto
 * com texto em cima).
 *
 * recursos: { foto: imagem/canvas escolhido ou null, passaros: { tracoAreia, colorido, coloridoAreia } }
 * Retorna: { W, H, camadas: { logo, chapeu, titulo, sub, rodape } (caixas em px da peça),
 *            foto: { sobraX, sobraY } | null (quanto a foto passa da peça, para o arraste) }
 */
export function drawPost(canvas, estado, recursos) {
  const ctx = canvas.getContext('2d');
  const H = estado.story ? H_STORY : H_FEED;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;

  const escala = estado.escala / 100;
  const base = ESTILOS[estado.estilo] || ESTILOS.so;
  const tam = Math.round(base.titulo * escala);
  const tamS = Math.round(base.sub * escala);

  const comFoto = estado.fundo === 'foto' && !!recursos.foto;
  // Sem foto: Areia (claro), Noite (escuro, e também "com foto" enquanto não há foto) ou Rio (degradê)
  const fundo = comFoto ? 'foto' : estado.fundo === 'foto' ? 'escuro' : estado.fundo;
  const escuro = fundo === 'escuro' || fundo === 'gradiente';
  const cor = comFoto || escuro ? AREIA : NOITE;
  const topo = estado.topo;

  const off = (camada) => {
    const o = estado.offsets?.[camada];
    return o ? { dx: (o.x / 100) * W, dy: (o.y / 100) * H } : { dx: 0, dy: 0 };
  };
  const camadas = {};
  let infoFoto = null;

  // fundo
  ctx.fillStyle = fundo === 'escuro' ? NOITE : AREIA;
  ctx.fillRect(0, 0, W, H);
  if (fundo === 'gradiente') {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, GRADIENTE_RIO[0]);
    g.addColorStop(0.55, GRADIENTE_RIO[1]);
    g.addColorStop(1, GRADIENTE_RIO[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  if (comFoto) {
    const img = recursos.foto;
    const z = estado.zoom / 100;
    const iw = img.width;
    const ih = img.height;
    const s = Math.max(W / iw, H / ih) * z;
    const dw = iw * s;
    const dh = ih * s;
    const dx = -(dw - W) * (estado.posX / 100);
    const dy = -(dh - H) * (estado.posY / 100);
    ctx.drawImage(img, dx, dy, dw, dh);
    infoFoto = { sobraX: dw - W, sobraY: dh - H };
    const v = estado.escurecer / 100;
    if (v > 0) {
      ctx.fillStyle = `rgba(2,32,44,${v})`;
      ctx.fillRect(0, 0, W, H);
    }
    const g = topo ? ctx.createLinearGradient(0, 0, 0, H) : ctx.createLinearGradient(0, H, 0, 0);
    g.addColorStop(0, 'rgba(2,32,44,.9)');
    g.addColorStop(0.28, 'rgba(2,32,44,.6)');
    g.addColorStop(0.58, 'rgba(2,32,44,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // faixa das 7 cores: acompanha o texto (em cima → topo; embaixo → base), com ou sem foto
  const faixaNoTopo = topo;
  const fy = faixaNoTopo ? 0 : H - FAIXA_ALTURA;
  FAIXA.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect((i * W) / 7, fy, W / 7 + 1, FAIXA_ALTURA);
  });

  // margens (stories com área segura)
  const mTop = estado.story ? 230 : 110;
  const mBot = estado.story ? 300 : 110;

  // texto
  const ML = comFoto ? 80 : 88;
  const larg = W - ML * 2;
  const chapeu = estado.chapeu.trim().toUpperCase();
  const titulo = estado.titulo;
  const sub = estado.estilo === 'so' ? '' : estado.sub;
  const fTit = `400 ${tam}px '${FONTE_TITULO}', serif`;
  const fSub = `400 ${tamS}px '${FONTE_TEXTO}', sans-serif`;
  const lt = quebra(ctx, titulo, fTit, larg);
  const ls = sub.trim() ? quebra(ctx, sub, fSub, larg) : [];
  const hCh = chapeu ? 30 + 36 : 0;
  const hTi = lt.length * tam * 1.05;
  const hSu = ls.length ? 44 + ls.length * tamS * 1.4 : 0;
  const bloco = hCh + hTi + hSu;
  const nTopo = comFoto ? topo : true;
  let y = nTopo ? mTop : H - mBot - bloco;
  // Como na referência: sem foto e "texto embaixo", o bloco desce (acima do rodapé no feed)
  if (!comFoto && topo === false) y = H - mBot - bloco - (estado.story ? 0 : 60);

  ctx.textBaseline = 'alphabetic';
  if (chapeu) {
    const { dx, dy } = off('chapeu');
    ctx.font = `500 30px '${FONTE_TEXTO}', sans-serif`;
    ctx.fillStyle = comFoto || fundo === 'gradiente' ? AREIA : fundo === 'escuro' ? TURQUESA : PETROLEO;
    const largura = espacado(ctx, chapeu, ML + dx, y + 26 + dy, 6);
    camadas.chapeu = { x: ML + dx, y: y + dy, w: largura, h: 36 };
    y += 66;
  }
  {
    const { dx, dy } = off('titulo');
    const topoTitulo = y;
    ctx.fillStyle = cor;
    ctx.font = fTit;
    let largura = 0;
    for (const l of lt) {
      y += tam * 0.86;
      ctx.fillText(l, ML + dx, y + dy);
      largura = Math.max(largura, ctx.measureText(l).width);
      y += tam * 0.19;
    }
    if (lt.some((l) => l.trim())) camadas.titulo = { x: ML + dx, y: topoTitulo + dy, w: largura, h: y - topoTitulo };
  }
  if (ls.length) {
    const { dx, dy } = off('sub');
    y += 44;
    const topoSub = y;
    ctx.font = fSub;
    ctx.fillStyle = cor;
    let largura = 0;
    for (const l of ls) {
      y += tamS * 1.05;
      ctx.fillText(l, ML + dx, y + dy);
      largura = Math.max(largura, ctx.measureText(l).width);
      y += tamS * 0.35;
    }
    camadas.sub = { x: ML + dx, y: topoSub + dy, w: largura, h: y - topoSub };
  }

  // rodapé (sem foto)
  if (!comFoto) {
    const r = estado.rodape.trim().toUpperCase();
    if (r) {
      const { dx, dy } = off('rodape');
      ctx.fillStyle = escuro ? AREIA : NOITE;
      ctx.font = `500 28px '${FONTE_TEXTO}', sans-serif`;
      const largura = espacado(ctx, r, 88 + dx, H - 78 + dy, 5);
      camadas.rodape = { x: 88 + dx, y: H - 78 - 24 + dy, w: largura, h: 32 };
    }
  }

  // pássaro
  const qual = comFoto ? 'tracoAreia' : escuro ? 'coloridoAreia' : 'colorido';
  const passaro = recursos.passaros?.[qual];
  if (passaro) {
    const { dx, dy } = off('logo');
    const bw = comFoto ? (topo ? 140 : 150) : 150;
    const bh = bw * PASSAROS[qual].ratio;
    const bx = W - (comFoto ? (topo ? 72 : 64) : 80) - bw + dx;
    const by = (comFoto ? (topo ? 84 : 64) : 80) + (estado.story ? 160 : 0) + dy;
    ctx.drawImage(passaro, bx, by, bw, bh);
    camadas.logo = { x: bx, y: by, w: bw, h: bh };
  }

  return { W, H, camadas, foto: infoFoto };
}

// Quebra de linha: Enter quebra manualmente; palavras quebram na largura útil
export function quebra(ctx, texto, fonte, larg) {
  ctx.font = fonte;
  const out = [];
  for (const par of texto.split('\n')) {
    const pal = par.split(/\s+/).filter(Boolean);
    if (!pal.length) {
      out.push('');
      continue;
    }
    let l = pal[0];
    for (let i = 1; i < pal.length; i++) {
      const t = `${l} ${pal[i]}`;
      if (ctx.measureText(t).width > larg) {
        out.push(l);
        l = pal[i];
      } else l = t;
    }
    out.push(l);
  }
  return out;
}

// Texto com espaçamento entre letras (letra a letra, como na referência); devolve a largura
function espacado(ctx, txt, x, y, sp) {
  let cx = x;
  for (const ch of txt) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + sp;
  }
  return cx - x - sp;
}
