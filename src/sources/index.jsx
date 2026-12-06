import { Listing } from './listing.jsx'

function FaperjView(props) {
  return <Listing {...props} title="Editais FAPERJ" description="Editais por número e ano, com o cronograma publicado pela Fundação." fields={["Cronograma"]} variant="calendar" track={true} label="Editais" />
}

function CnpqView(props) {
  return <Listing {...props} title="Chamadas CNPq" description="Chamadas de pesquisa e bolsas do índice de submissão do CNPq." fields={["Submissão","Anexos"]} variant="research" track={true} label="Chamadas" />
}

function CapesView(props) {
  return <Listing {...props} title="Editais e programas CAPES" description="Programas, editais abertos e resultados publicados pela CAPES." fields={["Seção"]} variant="calls" track={true} label="Publicações" />
}

function EnapView(props) {
  return <Listing {...props} title="Desafios ENAP" description="Desafios de inovação pública com organização responsável e período de inscrição." fields={["Organização","Inscrição"]} variant="challenge" track={true} label="Desafios" />
}

function FapespView(props) {
  return <Listing {...props} title="Chamadas FAPESP" description="Chamadas de propostas por modalidade, com data-limite ou fluxo contínuo." fields={["Modalidade","Prazo"]} variant="research" track={true} label="Chamadas" />
}

function ConfapView(props) {
  return <Listing {...props} title="Cooperação CONFAP" description="Chamadas nacionais e transnacionais, com a etapa divulgada pelo CONFAP." fields={["Etapa","Submissão"]} variant="research" track={true} label="Chamadas" />
}

function FundepView(props) {
  return <Listing {...props} title="Chamadas do programa MOVER" description="Projetos automotivos por linha, ano e situação da Fundep." fields={["Linha","Tipo","Ano"]} variant="challenge" track={true} label="Chamadas" />
}

function RnpView(props) {
  return <Listing {...props} title="Chamadas RNP" description="Chamadas em destaque e histórico da Rede Nacional de Ensino e Pesquisa." fields={["Seção"]} variant="research" track={false} label="Chamadas" />
}

function FinepView(props) {
  return <Listing {...props} title="Financiamento Finep" description="Oportunidades de financiamento, inovação e apoio institucional publicadas pela Finep." fields={["Tipo","Público","Inscrição","Condição"]} variant="research" track={true} label="Oportunidades" />
}

function EmbrapiiView(props) {
  return <Listing {...props} title="Chamadas e documentos EMBRAPII" description="Chamadas internas, credenciamentos e resultados do portal de transparência." fields={["Tipo"]} variant="calls" track={false} label="Publicações" />
}

function CoppeView(props) {
  return <Listing {...props} title="EMBRAPII-COPPE" description="Canais da unidade COPPE para apresentar projetos de pesquisa aplicada." fields={["Modalidade"]} variant="resources" track={false} label="Canais" />
}

function SoftexView(props) {
  return <Listing {...props} title="Editais e retificações Softex" description="Documentos de chamadas, retificações e resultados organizados pela Softex." fields={["Tipo","Publicação"]} variant="calls" track={false} label="Documentos" />
}

function PpiView(props) {
  return <Listing {...props} title="Aportes e projetos PPI Softex" description="Canal para empresas e portfólio do Programa Prioritário de Informática." fields={["Programa"]} variant="resources" track={false} label="Canais" />
}

function SenaiView(props) {
  return <Listing {...props} title="Inovação para a Indústria" description="Chamadas, categorias e resultados publicados pela plataforma SENAI/SESI." fields={["Área"]} variant="challenge" track={false} label="Publicações" />
}

function AneelView(props) {
  return <Listing {...props} title="PD&I estratégico ANEEL" description="Chamadas estratégicas do setor elétrico e seus números de processo." fields={["Processo"]} variant="calls" track={false} label="Chamadas" />
}

function AnpView(props) {
  return <Listing {...props} title="Dados abertos de PD&I da ANP" description="Bases, metadados e documentos da cláusula de pesquisa, desenvolvimento e inovação." fields={["Formato"]} variant="resources" track={false} label="Recursos" />
}

function UfrjView(props) {
  return <Listing {...props} title="Editais da UFRJ – PR2" description="Chamadas institucionais e documentos da Pró-Reitoria de Pós-Graduação e Pesquisa." fields={["Documentos"]} variant="research" track={false} label="Editais" />
}

function BndesView(props) {
  return <Listing {...props} title="Contratação de inovação BNDES" description="Desafios publicados para contratação de soluções inovadoras." fields={["Instrumento"]} variant="procurement" track={false} label="Desafios" />
}

function CpflView(props) {
  return <Listing {...props} title="Chamadas de inovação CPFL" description="Chamadas de PD&I com código, tema e documentação oficial." fields={["Tema"]} variant="challenge" track={false} label="Chamadas" />
}

function CgiView(props) {
  return <Listing {...props} title="Editais CGI.br" description="Seleções e chamadas de pesquisa do arquivo público do CGI.br." fields={["Ano","Área"]} variant="calls" track={false} label="Editais" />
}

function IpeaView(props) {
  return <Listing {...props} title="Bolsas de pesquisa do Ipea" description="Seleções de pesquisa aplicada por programa e período de inscrição." fields={["Programa","Ano"]} variant="research" track={true} label="Seleções" />
}

function PncpView(props) {
  return <Listing {...props} title="Compras públicas no PNCP" description="Até 75 avisos de credenciamento com recebimento de propostas nos próximos 45 dias." fields={["Órgão","Município","Modalidade","Valor"]} variant="procurement" track={true} label="Avisos" />
}

function TransferegovView(props) {
  return <Listing {...props} title="Programas Transferegov" description="Programas de transferência de recursos e janelas para recebimento de propostas." fields={["Órgão","Modalidade","Situação"]} variant="procurement" track={true} label="Programas" />
}

function HorizonView(props) {
  return <Listing {...props} title="Horizon Europe" description="Chamadas de pesquisa e inovação do Funding & Tenders Portal." fields={["Programa","Abertura","Situação"]} variant="research" track={true} label="Tópicos" />
}

function EuraxessView(props) {
  return <Listing {...props} title="Colaboração EURAXESS" description="Oportunidades e comunicados para pesquisadores no Brasil e na América Latina." fields={["Região","Origem"]} variant="resources" track={false} label="Divulgações" />
}

function CytedView(props) {
  return <Listing {...props} title="Convocatórias CYTED" description="Convocatórias de redes de pesquisa e cooperação ibero-americana." fields={["Edição","Programa"]} variant="calls" track={false} label="Convocatórias" />
}

function BidView(props) {
  return <Listing {...props} title="Aquisições do BID" description="Seleções de consultoria em operações executadas pelo Banco Interamericano de Desenvolvimento." fields={["País","Subsetor","Fuso do prazo"]} variant="procurement" track={true} label="Seleções" />
}

function FomentaView(props) {
  return <Listing {...props} title="Editais no FomentaBR" description="Editais de pesquisa localizados no agregador. Consulte o órgão publicador para confirmar a submissão." fields={["Agência","Financiamento","Público"]} variant="research" track={true} label="Editais" />
}

function CapitaaiView(props) {
  return <Listing {...props} title="Tecnologia e inovação no Capitaai" description="Chamadas para ICTs indexadas pelo agregador. Confira os dados no edital original." fields={["Agência","Valor","Origem"]} variant="research" track={true} label="Editais" />
}

function FirjanView(props) {
  return <Listing {...props} title="Radar de Recursos Firjan" description="Chamadas indicadas pela Firjan e edições de seu boletim de recursos." fields={["Indicação","Origem"]} variant="resources" track={false} label="Referências" />
}

function AtlasView(props) {
  return <Listing {...props} title="Atlas da Inovação" description="Chamadas de inovação por agência, abrangência, região e público-alvo." fields={["Agência","Região","Valor","Público"]} variant="research" track={true} label="Chamadas" />
}

function ErasmusView(props) {
  return <Listing {...props} title="Erasmus+" description="Oportunidades de mobilidade, educação, formação e cooperação internacional." fields={["Programa","Abertura","Horário oficial"]} variant="calendar" track={true} label="Chamadas" />
}

function FundingView(props) {
  const [title, description] = fundingSources[props.source.id]
  return <Listing {...props} title={title} description={description} variant="research" label="Chamadas" />
}

const fundingSources = {
  cemig: ['Inova Cemig Tec', 'Chamadas de pesquisa, desenvolvimento e inovação para os desafios do setor elétrico.'],
  fapemig: ['Fomento da FAPEMIG', 'Chamadas de pesquisa e inovação com financiamento, público e cronograma publicados pela Fundação.'],
  idrc: ['Financiamento do IDRC', 'Chamadas de pesquisa e inovação para o desenvolvimento, com elegibilidade por edital.'],
  isoc: ['Research Grant Program', 'Financiamento de pesquisa aplicada sobre acesso, infraestrutura e confiança na internet.'],
  lacuna: ['Chamadas do Lacuna Fund', 'Financiamento para desenvolver ou aplicar bases abertas de dados em projetos de aprendizado de máquina.'],
  serrapilheira: ['Chamadas do Serrapilheira', 'Financiamento para projetos de ciência e colaborações apoiadas pelo instituto.'],
  minc: ['Projetos culturais', 'Editais de apoio financeiro e seleção de projetos culturais publicados pelo Ministério da Cultura.'],
  mma: ['Fomento ambiental', 'Chamamentos para projetos de meio ambiente, conservação e adaptação climática.'],
  mtur: ['Estudos e projetos de turismo', 'Contratações para estudos, diagnósticos e outras entregas técnicas em projetos do Ministério do Turismo.'],
  mdhc: ['Editais CONANDA', 'Chamamentos de fomento a projetos de proteção dos direitos da criança e do adolescente.'],
  mte: ['Editais de economia solidária', 'Chamamentos de apoio a projetos da Secretaria Nacional de Economia Popular e Solidária.'],
  ms: ['Projetos em saúde', 'Chamamentos ministeriais que financiam projetos, incluindo as seleções dos programas PRONON e PRONAS/PCD.'],
  mjsp: ['Editais da SENAD', 'Seleções para estudos, levantamentos e consultoria por produto em políticas sobre drogas.'],
}

export const sourceViews = {
  petrobras: props => <Listing {...props} title="Oportunidades Petrobras" description="Chamadas de pesquisa, desenvolvimento e inovação do SIGITEC e do Conexões para Inovação." fields={["Publicação", "Trilha", "Idioma"]} label="Oportunidades" />,
  faperj: FaperjView,
  cnpq: CnpqView,
  capes: CapesView,
  enap: EnapView,
  fapesp: FapespView,
  confap: ConfapView,
  fundep: FundepView,
  rnp: RnpView,
  finep: FinepView,
  embrapii: EmbrapiiView,
  coppe: CoppeView,
  softex: SoftexView,
  ppi: PpiView,
  senai: SenaiView,
  aneel: AneelView,
  anp: AnpView,
  ufrj: UfrjView,
  bndes: BndesView,
  cpfl: CpflView,
  cgi: CgiView,
  ipea: IpeaView,
  pncp: PncpView,
  transferegov: TransferegovView,
  horizon: HorizonView,
  euraxess: EuraxessView,
  cyted: CytedView,
  bid: BidView,
  fomenta: FomentaView,
  capitaai: CapitaaiView,
  firjan: FirjanView,
  atlas: AtlasView,
  erasmus: ErasmusView,
  ...Object.fromEntries(Object.keys(fundingSources).map(id => [id, FundingView])),
}
