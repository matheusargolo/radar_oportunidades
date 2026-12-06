const logos = import.meta.glob('./logos/*.png', { eager: true, query: '?url&inline', import: 'default' })

export function SourceLogo({ sourceId }) {
  const logo = logos[`./logos/${sourceId}.png`]
  const darkLogo = logos[`./logos/${sourceId}-dark.png`]
  return logo ? <img className={`source-logo source-logo-${sourceId}`} src={logo}
    style={darkLogo ? { '--source-logo-dark': `url("${darkLogo}")` } : undefined} height={32} alt="" /> : null
}
