import { ArrowLeft, ArrowDown, Bell, Braces, ClipboardList, Compass, FileSearch, LayoutDashboard, ListChecks, ScatterChart, Smartphone } from 'lucide-react'
import { useEffect } from 'react'
import { useTheme } from './theme.js'
import './tutorial.css'

const images = import.meta.glob('./tutorial-images/*.png', { eager: true, query: '?url', import: 'default' })

const topics = [
  { id: 'fontes', title: 'Escolher fontes', icon: Compass },
  { id: 'busca', title: 'Buscar oportunidades', icon: FileSearch },
  { id: 'analises', title: 'Decisões', icon: ListChecks },
  { id: 'grafico', title: 'Gráfico', icon: ScatterChart },
  { id: 'alertas', title: 'Criar alertas', icon: Bell },
  { id: 'celular', title: 'Usar no celular', icon: Smartphone },
  { id: 'api', title: 'Consultar pela API', icon: Braces },
]

function Screenshot({ image, theme, alt, caption, eager = false }) {
  const src = images[`./tutorial-images/${image}-${theme}.png`]
  return <figure className="tutorial-image" data-screen={image}>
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
          <p>O Radar reúne oportunidades de pesquisa e inovação de vários portais. Você pode pesquisar pelas fontes que acompanha, organizar as oportunidades de interesse e salvar buscas para receber novidades por e-mail.</p>
          <a className="tutorial-primary" href="#tutorial/fontes">Começar pelas fontes <ArrowDown size={16} aria-hidden="true" /></a>
        </div>
        <Screenshot image="painel" theme={theme} eager alt="Painel com campo de busca, filtros e cartões de oportunidades" caption="Painel do Radar com dados de demonstração" />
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
            <li>Abra <strong>Preferências</strong> no menu do perfil. Em <strong>Minhas fontes</strong>, marque os portais que quer ver nas abas e no Painel. Selecione <strong>Salvar e abrir o Radar</strong>.</li>
            <li>No computador, as setas esquerda e direita alternam entre as fontes salvas. Passe o mouse por <strong>Fontes</strong> para abrir as abas e use o alfinete para mantê-las à vista. Para incluir portais, clique em <strong>+</strong>, marque as fontes e escolha <strong>Salvar fontes</strong>.</li>
            <li>Use o ícone de informação ao lado do título para ler sobre a fonte e acessar o <strong>Site oficial</strong>.</li>
            <li>O Radar mostra a cópia local ao trocar de aba. Para consultar o portal naquele momento, use o ícone de setas ao lado de <strong>Seguir</strong>. A data da última atualização aparece abaixo dos controles. A rotina noturna também atualiza o catálogo.</li>
          </ol>
        </div>
        <div className="tutorial-gallery">
          <Screenshot image="fontes" theme={theme} alt="Modal Minhas fontes, com caixas de seleção e o botão Salvar fontes" caption="Seleção de fontes aberta pelo botão +" />
          <Screenshot image="sobre-fonte" theme={theme} alt="Modal com logotipo, descrição da FAPESP e link para o site oficial" caption="Informações sobre uma fonte" />
        </div>
      </section>

      <section className="tutorial-step" aria-labelledby="tutorial/busca">
        <div>
          <h2 id="tutorial/busca" tabIndex={-1}>Busque oportunidades no Painel</h2>
          <ol>
            <li>Digite um assunto. Use aspas para buscar uma frase exata, <strong>OU</strong> para alternativas e <strong>-</strong> para excluir termos.</li>
            <li>Filtre por fonte e disponibilidade. Por padrão, o Painel mostra oportunidades que aceitam propostas ou inscrições. Para incluir as demais, mude o filtro de disponibilidade.</li>
            <li>Clique em <strong>Ver detalhes</strong> no cartão ou no título na tabela para conferir o prazo, as informações disponíveis e o link da publicação original.</li>
            <li>Acima dos resultados, escolha <strong>Cartões</strong> ou <strong>Tabela</strong> e defina quantos itens quer ver por página: 24, 48 ou 96. Use as setas da paginação no topo ou no fim da lista para avançar e voltar.</li>
          </ol>
          <p className="tutorial-query"><code>("energia solar" OU hidrogênio) -bolsa</code></p>
          <p>À esquerda do perfil, use o ícone de setas para <strong>Atualizar minhas fontes</strong> ou o de download para <strong>Exportar JSON</strong> com o catálogo das fontes do seu perfil.</p>
        </div>
        <Screenshot image="detalhes" theme={theme} alt="Detalhes de uma oportunidade com objetivo, prazo e link do portal" caption="Detalhes de uma oportunidade" />
      </section>

      <section className="tutorial-step" aria-labelledby="tutorial/analises">
        <div>
          <h2 id="tutorial/analises" tabIndex={-1}>Organize as oportunidades em Análises</h2>
          <ol>
            <li>Abra a seta de <strong>Ações</strong> no cartão ou no modal de detalhes. Na tabela, use os ícones da última coluna. A estrela prioriza, a fita acompanha e o X descarta.</li>
            <li>Cada oportunidade tem uma decisão por conta. Selecione a opção ativa novamente no menu ou na tabela para removê-la.</li>
            <li>As listagens exibem primeiro as priorizadas (verde escuro), depois as acompanhadas (verde claro), as sem decisão e, por último, as descartadas, que ficam esmaecidas.</li>
            <li>Em <strong>Análises</strong>, use as abas <strong>Priorizadas</strong>, <strong>Acompanhadas</strong> e <strong>Descartadas</strong> para consultar suas decisões. Em <strong>Buscar oportunidades</strong>, pesquise um tema e use <strong>Salvar como minha área</strong> para guardá-lo.</li>
          </ol>
        </div>
        <div className="tutorial-gallery">
          <Screenshot image="fonte" theme={theme} alt="Aba FAPESP com o menu Ações aberto em um cartão" caption="Ações no cartão de uma oportunidade" />
          <Screenshot image="analises" theme={theme} alt="Aba Priorizadas em Análises, com os campos Minha decisão e Esforço estimado" caption="Oportunidades priorizadas em Análises" />
        </div>
      </section>

      <section className="tutorial-step" aria-labelledby="tutorial/grafico">
        <div>
          <h2 id="tutorial/grafico" tabIndex={-1}>Compare prazos e esforço no gráfico</h2>
          <ol>
            <li>Em <strong>Análises</strong>, preencha <strong>Esforço estimado</strong> nas oportunidades priorizadas e acompanhadas. Clique em <strong>Gráfico</strong> ao lado do título.</li>
            <li>As priorizadas aparecem acima das acompanhadas. O esforço vai de <strong>Alto</strong> à esquerda a <strong>Baixo</strong> à direita. Em cada espaço, os prazos mais próximos aparecem acima.</li>
            <li>Clique num ponto para abrir a oportunidade. As oportunidades com decisão e sem esforço aparecem em <strong>Sem esforço estimado</strong>, abaixo do gráfico.</li>
          </ol>
        </div>
        <Screenshot image="grafico" theme={theme} alt="Gráfico com priorizadas na faixa superior, acompanhadas na inferior e esforço alto, médio e baixo" caption="Gráfico de decisão com oportunidades de demonstração" />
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

      <section className="tutorial-step" aria-labelledby="tutorial/celular">
        <div>
          <h2 id="tutorial/celular" tabIndex={-1}>Navegue no celular</h2>
          <ol>
            <li>Na barra inferior, abra <strong>Painel</strong>, <strong>Fontes</strong>, <strong>Análises</strong> ou <strong>Tutorial</strong>. Em <strong>Fontes</strong>, procure entre os portais salvos ou toque em <strong>+</strong> para selecionar mais fontes.</li>
            <li>Na aba de uma fonte, toque em <strong>Buscar e filtrar</strong> para expandir ou recolher os campos.</li>
            <li>Toque no ícone do perfil no cabeçalho para abrir <strong>Preferências</strong>. Em <strong>Aparência</strong>, escolha o tema. As imagens do tutorial acompanham o tema em uso.</li>
          </ol>
        </div>
        <div className="tutorial-mobile-shot">
          <Screenshot image="celular" theme={theme} alt="Aba FAPESP no celular com busca e filtros abertos e a navegação na barra inferior" caption="Busca e filtros no celular" />
        </div>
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
          <p>Em <code>q</code>, experimente a busca abaixo com <code>availability=open</code> para obter oportunidades que aceitam propostas das suas fontes.</p>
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
