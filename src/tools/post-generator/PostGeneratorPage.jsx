import React, { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Download, ImagePlus, LayoutTemplate, Moon, RotateCcw, SlidersHorizontal, Sun, Trash2, Type,
} from 'lucide-react';
import SevenStripe from '../../components/SevenStripe';
import { useTheme } from '../../components/ThemeContext';
import { ENQUADRAMENTO_PADRAO, ESTADO_INICIAL, H_FEED, H_STORY, TEMPLATES, W } from './constants';
import { drawPost } from './drawPost';
import useResources from './useResources';
import useImageFile from './useImageFile';
import useFitSize from './useFitSize';
import usePreviewGestures from './usePreviewGestures';
import { exportPng } from './exportPng';
// CSS das ferramentas embutido neste arquivo (a vitrine não leva código para carregá-lo)
import estilosFerramentas from '../ferramentas.css?inline';

const DESKTOP = '(min-width: 1024px)';

function useMedia(query) {
  const [ok, setOk] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const mudar = () => setOk(mq.matches);
    mq.addEventListener('change', mudar);
    return () => mq.removeEventListener('change', mudar);
  }, [query]);
  return ok;
}

/**
 * Gerador de posts (/gerador) — ferramenta da equipe, sem login por enquanto.
 * Tudo acontece no navegador: a foto nunca sai do aparelho.
 * A peça gerada não depende do tema do site (sempre as cores da identidade); só a interface segue o tema.
 *
 * Celular: prévia fixa em cima (altura da tela, 100dvh) e um cartão embaixo com 4 ícones
 * (Modelo, Foto, Texto, Estilo); cada ícone abre só o seu painel. Computador: prévia à esquerda
 * e todos os painéis à direita. Mesmo estado e mesmos painéis nos dois.
 * Na prévia dá para arrastar logo, textos e a foto (usePreviewGestures); contornos, dicas e o
 * "Redefinir" ficam fora do canvas, então nunca vão para o PNG.
 */
export default function PostGeneratorPage() {
  const [st, setSt] = useState(ESTADO_INICIAL);
  const estadoRef = useRef(st);
  estadoRef.current = st;
  const set = (campo) => (valor) => setSt((s) => ({ ...s, [campo]: valor }));

  const canvasRef = useRef(null);
  const caixaRef = useRef(null);
  const mapaRef = useRef(null);
  const [mapa, setMapa] = useState(null);
  const recursos = useResources();
  const { foto, lendo, erro: erroFoto, escolher, limpar } = useImageFile();
  const [msg, setMsg] = useState('');
  const [baixando, setBaixando] = useState(false);
  const [painel, setPainel] = useState(null); // celular: painel aberto
  const desktop = useMedia(DESKTOP);
  const tam = useFitSize(caixaRef, (st.story ? H_STORY : H_FEED) / W, desktop);
  const gestos = usePreviewGestures({ mapaRef, estadoRef, setEstado: setSt });
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

  // Página da equipe: começa no topo, não aparece no Google e tem título próprio
  useEffect(() => {
    const estilo = document.createElement('style');
    estilo.textContent = estilosFerramentas;
    document.head.appendChild(estilo);
    window.scrollTo(0, 0);
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    const tituloAnterior = document.title;
    document.title = 'Gerador de posts · Sítio Saíra Sete Cores';
    return () => {
      estilo.remove();
      meta.remove();
      document.title = tituloAnterior;
    };
  }, []);

  // Redesenha a cada mudança (sem botão "gerar") e guarda o mapa das camadas para o arraste
  useEffect(() => {
    if (!recursos.pronto || !canvasRef.current) return;
    const m = drawPost(canvasRef.current, st, { foto, passaros: recursos.passaros });
    mapaRef.current = m;
    setMapa(m);
  }, [st, foto, recursos]);

  // Mensagem do download some sozinha
  useEffect(() => {
    if (!msg) return undefined;
    const t = setTimeout(() => setMsg(''), 6000);
    return () => clearTimeout(t);
  }, [msg]);

  const voltar = () => {
    // veio do site? volta no histórico; abriu o link direto? vai para a vitrine
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else navigate('/');
  };

  const baixar = async () => {
    setBaixando(true);
    setMsg('');
    try {
      const r = await exportPng(canvasRef.current);
      setMsg(r.mensagem);
    } catch {
      setMsg('Não foi possível salvar a imagem. Tente de novo.');
    } finally {
      setBaixando(false);
    }
  };

  const escolherFoto = (file) => {
    if (!file) return;
    escolher(file);
    setSt((s) => (s.fundo === 'foto' ? s : { ...s, fundo: 'foto' }));
  };

  // Template: troca o fundo (e a posição do texto, nos com foto) e volta as camadas para o lugar padrão
  const aplicarTemplate = (t) => {
    setSt((s) => ({ ...s, fundo: t.fundo, topo: t.topo ?? s.topo, offsets: {} }));
    gestos.selecionar(null);
  };

  // Redefinir: posições e enquadramento padrão do template, sem apagar os textos
  const redefinir = () => {
    setSt((s) => ({ ...s, ...ENQUADRAMENTO_PADRAO, offsets: {} }));
    gestos.selecionar(null);
  };
  const alterado = Object.keys(st.offsets).length > 0
    || (foto && (st.posX !== ENQUADRAMENTO_PADRAO.posX || st.posY !== ENQUADRAMENTO_PADRAO.posY || st.zoom !== ENQUADRAMENTO_PADRAO.zoom));

  const fotoNoModelo = st.fundo === 'foto';
  const comFoto = fotoNoModelo && !!foto;
  const templateAtivo = TEMPLATES.find((t) => t.fundo === st.fundo && (t.topo === undefined || t.topo === st.topo));
  const descricao = `Prévia do post ${st.story ? 'para stories (9:16)' : 'para o feed (4:5)'}, ${
    templateAtivo?.rotulo || ''
  }: ${st.titulo.replace(/\n/g, ' ')}`;

  // Contorno da camada selecionada ou sob o mouse (só na tela, fora do canvas)
  const realce = [gestos.ativo, gestos.sobre].find((c) => c && c !== 'foto' && mapa?.camadas?.[c]);
  const caixa = realce && mapa.camadas[realce];
  const cursor = gestos.sobre ? 'move' : mapa?.foto ? 'grab' : 'default';

  const paineis = [
    {
      id: 'modelo',
      icone: LayoutTemplate,
      titulo: 'Modelo',
      conteudo: (
        <>
          <Rotulo>Template</Rotulo>
          <div role="group" aria-label="Template" className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-1">
            {TEMPLATES.map((t) => (
              <BotaoTemplate key={t.id} template={t} ativo={templateAtivo?.id === t.id} onClick={() => aplicarTemplate(t)} />
            ))}
          </div>
          <Rotulo className="mt-3">Posição do texto</Rotulo>
          <Opcoes rotulo="Posição do texto" valor={st.topo} onChange={set('topo')} opcoes={[[true, 'Texto em cima'], [false, 'Texto embaixo']]} />
          <Rotulo className="mt-3">Formato</Rotulo>
          <Opcoes rotulo="Formato" valor={st.story} onChange={set('story')} opcoes={[[false, 'Feed 4:5'], [true, 'Stories 9:16']]} />
        </>
      ),
    },
    {
      id: 'foto',
      icone: ImagePlus,
      titulo: 'Foto',
      conteudo: (
        <>
          <div className="flex gap-2">
            <label className="flex-1 flex items-center justify-center gap-2 min-h-[48px] rounded-xl border border-dashed border-white/25 hover:border-white/50 text-white text-base cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-white/60">
              <ImagePlus className="w-5 h-5" />
              {lendo ? 'Abrindo a foto…' : foto ? 'Trocar foto' : 'Escolher foto'}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => { escolherFoto(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            {foto && (
              <button
                type="button"
                onClick={() => { limpar(); gestos.selecionar(null); }}
                className="min-h-[48px] px-3 rounded-xl border border-white/25 hover:border-white/50 text-white text-sm inline-flex items-center gap-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60"
              >
                <Trash2 className="w-4 h-4" /> Remover
              </button>
            )}
          </div>
          {erroFoto && <p className="text-sm mt-2 text-white">{erroFoto}</p>}
          {!fotoNoModelo && <p className="text-stone-400 text-[13px] mt-2">O template atual é sem foto; ao escolher uma foto ele muda para "Foto".</p>}
          {comFoto && (
            <>
              <Faixa rotulo="Posição vertical da foto" valor={st.posY} min={0} max={100} onChange={set('posY')} />
              <Faixa rotulo="Posição horizontal" valor={st.posX} min={0} max={100} onChange={set('posX')} />
              <Faixa rotulo="Zoom" valor={st.zoom} min={100} max={200} sufixo="%" onChange={set('zoom')} />
              <Faixa rotulo="Escurecer a foto toda (para céu claro)" valor={st.escurecer} min={0} max={30} sufixo="%" onChange={set('escurecer')} />
              <p className="text-stone-400 text-[13px] mt-3 leading-snug">
                Dica: arraste a foto na prévia para enquadrar. O texto vai onde a foto tem menos valor: destaque
                embaixo (lago, vegetação) → texto em cima; destaque em cima (céu, serra) → texto embaixo.
              </p>
            </>
          )}
        </>
      ),
    },
    {
      id: 'texto',
      icone: Type,
      titulo: 'Texto',
      conteudo: (
        <>
          <Campo rotulo="Chapéu (linha pequena em cima; deixe vazio para tirar)" valor={st.chapeu} onChange={set('chapeu')} />
          <Campo rotulo="Título (Enter quebra a linha)" valor={st.titulo} onChange={set('titulo')} multilinha />
          {st.estilo !== 'so' && <Campo rotulo="Subtexto (Enter quebra a linha)" valor={st.sub} onChange={set('sub')} multilinha />}
          {!comFoto && <Campo rotulo="Rodapé (só nos templates sem foto; vazio para tirar)" valor={st.rodape} onChange={set('rodape')} />}
        </>
      ),
    },
    {
      id: 'estilo',
      icone: SlidersHorizontal,
      titulo: 'Estilo',
      conteudo: (
        <>
          <Opcoes
            rotulo="Estilo do texto"
            valor={st.estilo}
            onChange={set('estilo')}
            opcoes={[['so', 'Só título'], ['sub', 'Título + subtexto'], ['grande', 'Título grande + subtexto']]}
          />
          <Faixa rotulo="Tamanho do texto" valor={st.escala} min={40} max={140} sufixo="%" onChange={set('escala')} />
        </>
      ),
    },
  ];

  const botaoBaixar = (classe, texto) => (
    <button
      onClick={baixar}
      disabled={!recursos.pronto || baixando}
      className={`rounded-xl bg-saira-azul hover:brightness-110 disabled:opacity-60 text-saira-areia font-semibold inline-flex items-center justify-center gap-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 ${classe}`}
    >
      <Download className="w-5 h-5" />
      {baixando ? 'Gerando…' : texto}
    </button>
  );

  return (
    <div className="h-[100dvh] overflow-hidden flex flex-col lg:h-auto lg:min-h-screen lg:overflow-visible lg:block bg-stone-950 text-white font-sans">
      <SevenStripe className="h-1 shrink-0" />
      <header className="shrink-0 w-full max-w-6xl mx-auto px-3 sm:px-6 pt-1.5 pb-1 lg:pt-4 lg:pb-3 flex items-center justify-between gap-2">
        <button
          onClick={voltar}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-2 -ml-2 rounded-lg text-stone-300 hover:text-white text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60"
        >
          <ArrowLeft className="w-4 h-4" /> Voltar ao site
        </button>
        <h1 className="font-serif text-lg font-bold text-white lg:hidden">Gerador de posts</h1>
        <button
          onClick={toggleTheme}
          aria-label={theme === 'light' ? 'Mudar para o tema escuro' : 'Mudar para o tema claro'}
          className="w-11 h-11 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60"
        >
          {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>
      </header>

      <main className="flex-1 min-h-0 flex flex-col lg:block lg:max-w-6xl lg:mx-auto lg:px-6 lg:pb-10">
        <div className="hidden lg:block mb-5">
          <h1 className="font-serif text-3xl font-bold text-white">Gerador de posts</h1>
          <p className="text-stone-400 text-sm mt-1">
            Para o Instagram do sítio. A foto fica só no seu aparelho; nada é enviado. Arraste textos, logo e foto na prévia.
          </p>
        </div>

        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start">
          {/* Prévia */}
          <section aria-label="Prévia" className="flex-1 min-h-0 flex flex-col px-3 pb-2 lg:p-0 lg:sticky lg:top-4">
            <div className="flex-1 min-h-0 flex flex-col lg:block lg:rounded-2xl lg:bg-white/5 lg:border lg:border-white/10 lg:p-2.5">
              <div ref={caixaRef} className="flex-1 min-h-0 flex items-center justify-center lg:block">
                <div className="relative mx-auto" style={{ width: tam.w || undefined, height: tam.h || undefined }}>
                  <canvas
                    ref={canvasRef}
                    width={W}
                    height={st.story ? H_STORY : H_FEED}
                    role="img"
                    aria-label={descricao}
                    className="block w-full h-full rounded-lg bg-stone-800"
                  />
                  {/* Camada de edição: só existe na tela (não entra no PNG) */}
                  <div
                    tabIndex={0}
                    aria-label="Prévia editável: arraste os textos, a logo ou a foto. Com um item selecionado, as setas do teclado também movem."
                    className="absolute inset-0 rounded-lg touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                    style={{ cursor }}
                    {...gestos.handlers}
                  >
                    {caixa && (
                      <div
                        aria-hidden="true"
                        className="absolute pointer-events-none rounded border-2 border-dashed border-saira-areia ring-1 ring-saira-noite/50"
                        style={{
                          left: `${((caixa.x - 10) / mapa.W) * 100}%`,
                          top: `${((caixa.y - 10) / mapa.H) * 100}%`,
                          width: `${((caixa.w + 20) / mapa.W) * 100}%`,
                          height: `${((caixa.h + 20) / mapa.H) * 100}%`,
                        }}
                      />
                    )}
                    {fotoNoModelo && !foto && recursos.pronto && (
                      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none px-3 py-1.5 rounded-full bg-saira-noite/80 text-saira-areia text-xs whitespace-nowrap">
                        Escolha uma foto em “Foto”
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {/* Barra da prévia: dica/mensagem e Redefinir (fora do canvas) */}
              <div className="shrink-0 mt-1.5 flex items-center justify-between gap-2 min-h-[36px] lg:mt-2" style={{ width: tam.w || undefined, marginInline: 'auto' }}>
                <p className="text-stone-400 text-xs leading-tight" role="status" aria-live="polite">
                  {!recursos.pronto && !recursos.erro && 'Carregando fontes…'}
                  {recursos.erro && 'Não foi possível carregar as fontes. Recarregue a página.'}
                  {recursos.pronto && (msg || 'Arraste textos, logo ou foto.')}
                </p>
                <button
                  type="button"
                  onClick={redefinir}
                  disabled={!alterado}
                  className="shrink-0 inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full border border-white/20 text-white text-xs hover:border-white/50 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Redefinir
                </button>
              </div>
            </div>
          </section>

          {/* Controles: no celular, cartão único com 4 ícones; no computador, todos os painéis */}
          <section aria-label="Ajustes do post" className="shrink-0 bg-stone-900 border-t border-white/10 rounded-t-2xl lg:bg-transparent lg:border-0 lg:rounded-none">
            {(desktop || painel) && (
              <div
                id="painel-gerador"
                className="max-h-[min(36dvh,340px)] overflow-y-auto overscroll-contain px-4 pt-3 pb-3 lg:max-h-none lg:overflow-visible lg:p-0 lg:flex lg:flex-col lg:gap-4"
              >
                {paineis.map((p, i) => (desktop || painel === p.id) && (
                  <Grupo key={p.id} titulo={desktop ? `${i + 1} · ${p.titulo}` : p.titulo}>{p.conteudo}</Grupo>
                ))}
                {desktop && botaoBaixar('w-full min-h-[52px] text-[17px]', 'Baixar imagem (PNG)')}
              </div>
            )}
            {!desktop && (
              <nav aria-label="Categorias de edição" className="flex items-center gap-1 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
                {paineis.map((p) => {
                  const Icone = p.icone;
                  const aberto = painel === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-expanded={aberto}
                      aria-controls="painel-gerador"
                      onClick={() => setPainel(aberto ? null : p.id)}
                      className={`flex-1 min-w-0 min-h-[52px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60 ${
                        aberto ? 'bg-white text-stone-950' : 'text-stone-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <Icone className="w-5 h-5" />
                      {p.titulo}
                    </button>
                  );
                })}
                {botaoBaixar('shrink-0 min-h-[52px] px-4 text-sm', 'Baixar')}
              </nav>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

function Grupo({ titulo, children }) {
  return (
    <fieldset className="lg:rounded-2xl lg:bg-white/5 lg:border lg:border-white/10 lg:px-4 lg:pb-4 lg:pt-2">
      <legend className="lg:px-1.5 text-xs uppercase tracking-[0.12em] font-semibold text-stone-300 mb-1">{titulo}</legend>
      {children}
    </fieldset>
  );
}

function Rotulo({ children, className = '' }) {
  return <p className={`text-sm text-stone-300 ${className}`}>{children}</p>;
}

// Botão de template com amostra do fundo (cores da identidade)
function BotaoTemplate({ template, ativo, onClick }) {
  const amostra = {
    foto: 'bg-gradient-to-b from-saira-noite to-saira-verde',
    claro: 'bg-saira-areia',
    escuro: 'bg-saira-noite',
    gradiente: 'bg-gradient-to-br from-saira-noite to-saira-petroleo',
  }[template.fundo];
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      className={`min-h-[44px] px-2.5 rounded-xl border text-sm leading-tight flex items-center gap-2 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60 ${
        ativo ? 'bg-white text-stone-950 border-white font-semibold' : 'border-white/25 text-white hover:border-white/50'
      }`}
    >
      <span aria-hidden="true" className={`w-5 h-6 shrink-0 rounded border border-white/30 ${amostra}`} />
      {template.rotulo}
    </button>
  );
}

// Botões de escolha (um só ativo), com alvo de toque ≥ 44 px
function Opcoes({ rotulo, valor, opcoes, onChange }) {
  return (
    <div role="group" aria-label={rotulo} className="flex flex-wrap gap-2 mt-1">
      {opcoes.map(([v, texto]) => {
        const ativo = v === valor;
        return (
          <button
            key={String(v)}
            type="button"
            aria-pressed={ativo}
            onClick={() => onChange(v)}
            className={`flex-1 basis-[30%] min-w-[96px] min-h-[44px] px-3 rounded-xl border text-sm leading-tight transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60 ${
              ativo ? 'bg-white text-stone-950 border-white font-semibold' : 'border-white/25 text-white hover:border-white/50'
            }`}
          >
            {texto}
          </button>
        );
      })}
    </div>
  );
}

function Faixa({ rotulo, valor, min, max, sufixo = '', onChange }) {
  const id = useId();
  return (
    <div className="mt-3">
      <label htmlFor={id} className="flex justify-between text-sm text-stone-300">
        <span>{rotulo}</span>
        <span className="text-white tabular-nums">{valor}{sufixo}</span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={valor}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-11 accent-saira-azul cursor-pointer"
      />
    </div>
  );
}

function Campo({ rotulo, valor, onChange, multilinha = false }) {
  const id = useId();
  const classe = 'w-full mt-1 rounded-xl bg-stone-950 border border-white/20 focus:border-white/60 focus:outline-none px-3 py-2.5 text-base text-white placeholder-stone-500';
  return (
    <div className="mt-3 first:mt-1">
      <label htmlFor={id} className="block text-sm text-stone-300">{rotulo}</label>
      {multilinha ? (
        <textarea id={id} rows={3} value={valor} onChange={(e) => onChange(e.target.value)} className={`${classe} resize-y`} />
      ) : (
        <input id={id} type="text" value={valor} onChange={(e) => onChange(e.target.value)} className={classe} />
      )}
    </div>
  );
}
