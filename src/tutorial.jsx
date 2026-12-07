import { ArrowLeft, ArrowDown, Bell, Braces, ClipboardList, Compass, FileSearch, LayoutDashboard, ListChecks } from 'lucide-react'
import { useEffect } from 'react'
import { useTheme } from './theme.js'
import './tutorial.css'

const images = import.meta.glob('./tutorial-images/*.png', { eager: true, query: '?url', import: 'default' })

const topics = [
  { id: 'fontes', title: 'Escolher fontes', icon: Compass },
  { id: 'busca', title: 'Buscar editais', icon: FileSearch },
  { id: 'analises', title: 'Decisões e gráfico', icon: ListChecks },
  { id: 'alertas', title: 'Criar alertas', icon: Bell },
  { id: 'api', title: 'Consultar pela API', icon: Braces },
]

function Screenshot({ image, theme, alt, caption, eager = false }) {
  const src = images[`./tutorial-images/${image}-${theme}.png`]
  return <figure className="tutorial-image">
    <a href={src} target="_blank" rel="noreferrer" aria-label={caption + ' · abrir imagem em nova aba'}>
      <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} />
    </a>
    <figcaption>{caption}</figcaption>
  </figure>
}

export function Tutorial({ signedIn, hash, returnHash }) {
  const [theme] = useTheme()
  const topic = hash.split('/')[1]
  useEffect(() => {
    const heading = document.getElementById(topic ? 'tutorial/' + topic : 'tutorial-title')
    if (!heading) return
    heading.focus({ preventScroll: true })
    if (topic) heading.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [topic])

  return <>
    <header className="topbar">
      <nav className="tutorial-header-actions account-header-actions" aria-label="Navegação do Radar">
        <a className="panel-nav" href="#painel"><LayoutDashboard size={19} aria-hidden="true" /> Painel</a>
        <a className="panel-nav" href="#analises"><ClipboardList size={19} aria-hidden="true" /> Análises</a>
        {signedIn && <a className="panel-nav" href={'#' + returnHash}><ArrowLeft size={19} aria-hidden="true" /> Voltar ao Radar</a>}
      </nav>
    </header>
    <main className="shell tutorial">
      <section className="tutorial-hero" aria-labelledby="tutorial-title">
        <div>
          <h1 id="tutorial-title" tabIndex={-1}>Guia do Radar de Oportunidades</h1>
          <p>O Radar reúne editais, chamadas públicas e oportunidades de pesquisa e inovação de vários portais. Você pode pesquisar pelas fontes que acompanha, organizar os editais de interesse e salvar buscas para receber novidades por e-mail.</p>
          <a className="tutorial-primary" href="#tutorial/fontes">Começar pelas fontes <ArrowDown size={16} aria-hidden="true" /></a>
        </div>
        <Screenshot image="painel" theme={theme} eager alt="Painel com campo de busca, filtros e cartões de chamadas" caption="Painel do Radar com dados de demonstração" />
      </section>

      <nav className="tutorial-topics" aria-label="Tópicos do tutorial">
        {topics.map(({ id, title, icon: Icon }) => <a key={id} href={'#tutorial/' + id}
          aria-current={topic === id ? 'location' : undefined}><Icon size={18} aria-hidden="true" />{title}</a>)}
      </nav>

      <section className="tutorial-step" aria-labelledby="tutorial/fontes">
        <div>
          <h2 id="tutorial/fontes" tabIndex={-1}>Escolha as fontes que quer acompanhar</h2>
          <ol>
            <li>Na tela de entrada, use <strong>Criar conta</strong> e aguarde a aprovação de um administrador. Se você recebeu um convite, abra o link para definir sua senha.</li>
            <li>Abra <strong>Preferências</strong> no menu do perfil. Em <strong>Minhas fontes</strong>, marque os portais de interesse e selecione <strong>Salvar e abrir o Radar</strong>. No celular, use <strong>Fontes</strong> na barra inferior para abrir e buscar entre suas fontes.</li>
            <li>Na aba de uma fonte, use <strong>Buscar e filtrar</strong> para abrir a busca e os filtros no celular.</li>
            <li>Use as abas ou o botão <strong>Fontes</strong> no celular para consultar qualquer portal.</li>
            <li>Use o botão de informação ao lado do nome para conhecer a fonte e acessar seu site oficial. No computador, as setas esquerda e direita navegam entre fontes.</li>
          </ol>
        </div>
        <Screenshot image="fontes" theme={theme} alt="Lista de fontes em Preferências com FAPESP e CNPq selecionados" caption="Preferências · Minhas fontes" />
      </section>

      <section className="tutorial-step" aria-labelledby="tutorial/busca">
        <div>
          <h2 id="tutorial/busca" tabIndex={-1}>Busque editais no Painel</h2>
          <ol>
            <li>Digite um assunto. Use aspas para buscar uma frase exata, <strong>OU</strong> para alternativas e <strong>-</strong> para excluir termos.</li>
            <li>Filtre por fonte e disponibilidade. Por padrão, o Painel mostra oportunidades que aceitam propostas ou inscrições. Use <strong>Todas as situações</strong> para incluir as demais.</li>
            <li>Abra o cartão e confira os prazos, as condições e os documentos no link do portal oficial.</li>
            <li>Alterne entre cartões e tabela e escolha 24, 48 ou 96 resultados por página. No celular, abra <strong>Buscar e filtrar</strong> para usar a busca e os filtros.</li>
          </ol>
          <p className="tutorial-query"><code>("energia solar" OU hidrogênio) -bolsa</code></p>
          <p>Use <strong>Atualizar minhas fontes</strong> para consultar os portais novamente. <strong>Exportar JSON</strong> baixa o catálogo das fontes do seu perfil.</p>
        </div>
        <Screenshot image="detalhes" theme={theme} alt="Detalhes de uma oportunidade com objetivo, prazo e link do portal" caption="Detalhes de uma oportunidade" />
      </section>

      <section className="tutorial-step" aria-labelledby="tutorial/analises">
        <div>
          <h2 id="tutorial/analises" tabIndex={-1}>Organize as chamadas em Análises</h2>
          <ol>
            <li>Pesquise um tema e, se for recorrente, selecione <strong>Salvar como minha área</strong>.</li>
            <li>Encontre suas decisões nas abas <strong>Priorizadas</strong>, <strong>Acompanhadas</strong> e <strong>Descartadas</strong>.</li>
            <li>Abra a seta de <strong>Ações</strong> no cartão ou no modal de detalhes para escolher <strong>Priorizar</strong>, <strong>Acompanhar</strong> ou <strong>Descartar</strong>. Na tabela, use os três ícones da última coluna.</li>
            <li>Cada oportunidade tem uma decisão por conta. Clique novamente na decisão ativa para removê-la. As listagens exibem primeiro as priorizadas, depois as acompanhadas, as sem decisão e, por último, as descartadas.</li>
            <li>Defina o esforço estimado nas oportunidades e abra <strong>Gráfico</strong> ao lado de Análises. Os pontos mostram priorizadas e acompanhadas por esforço; prazos mais próximos aparecem mais acima em cada espaço. Clique em um ponto para abrir os detalhes. Oportunidades sem esforço aparecem abaixo do gráfico.</li>
          </ol>
        </div>
        <div className="tutorial-query">
          <h3>Da busca ao gráfico</h3>
          <p><strong>1. Escolha uma decisão:</strong> no cartão, abra Ações e selecione Priorizar, Acompanhar ou Descartar. Na tabela, use os ícones de ação.</p>
          <p><strong>2. Organize:</strong> em Análises, abra a aba correspondente à decisão e informe o esforço estimado.</p>
          <p><strong>3. Compare:</strong> clique em Gráfico. As priorizadas ficam acima das acompanhadas; o esforço vai de alto à esquerda a baixo à direita. Clique em um ponto para abrir a oportunidade.</p>
          <p><strong>Para remover uma decisão:</strong> selecione novamente a opção já escolhida.</p>
        </div>
      </section>

      <section className="tutorial-step" aria-labelledby="tutorial/alertas">
        <div>
          <h2 id="tutorial/alertas" tabIndex={-1}>Receba novidades por e-mail</h2>
          <ol>
            <li>Faça uma busca no Painel e selecione <strong>Salvar busca como alerta</strong>. Em <strong>Preferências → Alertas por e-mail</strong>, você também pode criar ou remover alertas.</li>
            <li>Escolha se quer pesquisar em todas as fontes do perfil ou em uma fonte específica. Cada conta pode cadastrar até dez alertas.</li>
            <li>Abra uma fonte e clique em <strong>Seguir</strong> para receber as novas oportunidades daquela fonte, em qualquer situação. Acompanhe ou remova suas fontes em <strong>Preferências → Fontes seguidas</strong>.</li>
            <li>O assunto do e-mail indica <strong>Alerta de busca</strong> ou <strong>Novidades de fonte seguida</strong>. Uma busca nova pode enviar resultados já disponíveis. Fontes seguidas avisam sobre novidades após o início do acompanhamento. Se uma oportunidade corresponder aos dois, ela é enviada uma vez, como novidade de fonte seguida.</li>
          </ol>
        </div>
        <Screenshot image="alertas" theme={theme} alt="Formulário de alertas por e-mail com busca, fonte e disponibilidade" caption="Preferências · Alertas por e-mail" />
      </section>

      <section className="tutorial-step" aria-labelledby="tutorial/api">
        <div>
          <h2 id="tutorial/api" tabIndex={-1}>Consulte oportunidades pela API</h2>
          <ol>
            <li>Entre no Radar e salve suas fontes em <strong>Preferências</strong>. Abra o Swagger no mesmo navegador para aproveitar a sessão.</li>
            <li>Em <strong>Conta e sessão</strong>, abra <code>PUT /api/profile/api-token</code>. Clique em <strong>Try it out</strong> e <strong>Execute</strong>. Copie o campo <code>token</code>. Ele vale 90 dias, aparece uma vez e substitui o token anterior.</li>
            <li>Clique em <strong>Authorize</strong> e cole o token no campo <strong>bearer</strong>, sem o prefixo <code>Bearer</code>. Em <strong>Integrações v1</strong>, abra <code>GET /api/v1/opportunities</code> e execute a busca.</li>
          </ol>
          <a className="tutorial-primary" href="/api/docs" target="_blank" rel="noreferrer">Abrir Swagger <Braces size={16} aria-hidden="true" /></a>
        </div>
        <div className="tutorial-query">
          <p>Em <code>q</code>, experimente a busca abaixo com <code>availability=open</code> para obter chamadas que aceitam propostas das suas fontes.</p>
          <p><code>("engenharia de dados" OU interoperabilidade) -bolsa</code></p>
          <p>Se <code>nextPage</code> trouxer um número, use-o em <code>page</code> para ver mais resultados. Confira o edital no link de cada oportunidade.</p>
          <a className="backup" href="/api/openapi.json">Ver especificação OpenAPI (JSON)</a>
        </div>
      </section>

      <div className="tutorial-footer">
        <a className="tutorial-primary" href={signedIn ? "#painel" : "#entrar"}><LayoutDashboard size={17} aria-hidden="true" />{signedIn ? 'Abrir o Painel' : 'Entrar no Radar'}</a>
      </div>
    </main>
  </>
}
