// JSON strict et canonique pour toutes les écritures multijoueur.
// Aucun undefined, nombre non fini, cycle ou objet à comportement personnalisé
// ne doit être silencieusement transformé par JSON.stringify avant un réseau.

export class ErreurJsonStrict extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ErreurJsonStrict'
  }
}

function estObjetSimple(valeur: unknown): valeur is Record<string, unknown> {
  if (valeur === null || typeof valeur !== 'object' || Array.isArray(valeur)) return false
  const proto = Object.getPrototypeOf(valeur) as unknown
  return proto === Object.prototype || proto === null
}

/** Copie une valeur JSON en triant les clés, ou lève ErreurJsonStrict.
 *  Les objets sont reconstruits sans invoquer toJSON ni les setters. */
export function canonicaliserJson<T>(valeur: T, chemin = '$'): T {
  const actifs = new WeakSet<object>()
  const copier = (v: unknown, p: string): unknown => {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) throw new ErreurJsonStrict(`${p} : nombre non fini`)
      return v
    }
    if (v === undefined) throw new ErreurJsonStrict(`${p} : undefined n'est pas du JSON`)
    if (typeof v !== 'object') throw new ErreurJsonStrict(`${p} : type ${typeof v} interdit`)
    if (actifs.has(v)) throw new ErreurJsonStrict(`${p} : référence circulaire`)
    actifs.add(v)
    try {
      if (Array.isArray(v)) {
        const sortie: unknown[] = []
        for (let i = 0; i < v.length; i++) {
          if (!(i in v)) throw new ErreurJsonStrict(`${p}[${i}] : case de tableau absente`)
          sortie.push(copier(v[i], `${p}[${i}]`))
        }
        return sortie
      }
      if (!estObjetSimple(v)) throw new ErreurJsonStrict(`${p} : objet non simple interdit`)
      if (Object.getOwnPropertySymbols(v).some((s) => Object.prototype.propertyIsEnumerable.call(v, s))) {
        throw new ErreurJsonStrict(`${p} : clé symbolique interdite`)
      }
      const sortie: Record<string, unknown> = {}
      for (const cle of Object.keys(v).sort()) {
        Object.defineProperty(sortie, cle, {
          value: copier((v as Record<string, unknown>)[cle], `${p}.${cle}`),
          enumerable: true,
          configurable: true,
          writable: true,
        })
      }
      return sortie
    } finally {
      actifs.delete(v)
    }
  }
  return copier(valeur, chemin) as T
}

export function jsonCanonique(valeur: unknown, chemin = '$'): string {
  return JSON.stringify(canonicaliserJson(valeur, chemin))
}

export function memeJsonCanonique(a: unknown, b: unknown): boolean {
  try {
    return jsonCanonique(a) === jsonCanonique(b)
  } catch {
    return false
  }
}

export function estObjetJson(valeur: unknown): valeur is Record<string, unknown> {
  if (!estObjetSimple(valeur)) return false
  try {
    canonicaliserJson(valeur)
    return true
  } catch {
    return false
  }
}
