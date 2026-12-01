import { clean, link, page, result } from './shared.js'
const url = 'https://embrapii.coppe.ufrj.br/'
export default { id: 'coppe', name: 'EMBRAPII-COPPE', url, async collect({ fetch }) {
  const { $, url: base } = await page(fetch, new URL('submeter-projeto', url).href)
  const target = $('a.menu_level_1[href$="submeter-projeto"]').first()
  return result([{ title: clean(target.text()), url: link(target.attr('href'), base), statusLabel: 'Canal de submissão',
    details: { Modalidade: 'Proposta de projeto à unidade COPPE' },
  }])
} }
