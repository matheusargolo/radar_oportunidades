import { petrobras } from './petrobras.js'
import erasmus from './erasmus.js'

import faperj from './faperj.js'
import fapesp from './fapesp.js'
import cnpq from './cnpq.js'
import capes from './capes.js'
import finep from './finep.js'
import embrapii from './embrapii.js'
import coppe from './coppe.js'
import rnp from './rnp.js'
import softex from './softex.js'
import ppi from './ppi.js'
import senai from './senai.js'
import fundep from './fundep.js'
import aneel from './aneel.js'
import anp from './anp.js'
import enap from './enap.js'
import ufrj from './ufrj.js'
import conexoes from './conexoes.js'
import bndes from './bndes.js'
import cpfl from './cpfl.js'
import cgi from './cgi.js'
import ipea from './ipea.js'
import pncp from './pncp.js'
import transferegov from './transferegov.js'
import confap from './confap.js'
import horizon from './horizon.js'
import euraxess from './euraxess.js'
import cyted from './cyted.js'
import bid from './bid.js'
import fomenta from './fomenta.js'
import capitaai from './capitaai.js'
import firjan from './firjan.js'
import atlas from './atlas.js'
import cemig from './cemig.js'
import fapemig from './fapemig.js'
import idrc from './idrc.js'
import isoc from './isoc.js'
import lacuna from './lacuna.js'
import serrapilheira from './serrapilheira.js'
import { ministries } from './ministerios.js'

export const sources = [
  petrobras,
  faperj,
  fapesp,
  cnpq,
  capes,
  finep,
  embrapii,
  coppe,
  rnp,
  softex,
  ppi,
  senai,
  fundep,
  aneel,
  anp,
  enap,
  ufrj,
  conexoes,
  bndes,
  cpfl,
  cgi,
  ipea,
  pncp,
  transferegov,
  confap,
  erasmus,
  horizon,
  euraxess,
  cyted,
  bid,
  fomenta,
  capitaai,
  firjan,
  atlas,
  cemig,
  fapemig,
  idrc,
  isoc,
  lacuna,
  serrapilheira,
  ...ministries,
]

export function sourceInfo({ id, name, url }) {
  return { id, name, url }
}

export function restoreLegacySnapshot(data) {
  const collector = sources.find(source => source.url === data.source && source.restoreLegacy)
  if (!collector) throw new Error('Fonte do backup anterior desconhecida.')
  const source = { ...sourceInfo(collector), ...collector.restoreLegacy(data) }
  return { version: 2, sources: { [source.id]: source } }
}
