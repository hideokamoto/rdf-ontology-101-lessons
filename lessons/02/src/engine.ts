// トリプルの入れ物。
// 項（主語・述語・目的語）は文字列で持つ。URI はそのまま、値は '"…"' で始まる。

export const NS = {
  rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
  rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
  owl: 'http://www.w3.org/2002/07/owl#',
  xsd: 'http://www.w3.org/2001/XMLSchema#',
  sh: 'http://www.w3.org/ns/shacl#',
  schema: 'https://schema.org/',
  org: 'http://www.w3.org/ns/org#',
  v: 'https://example.com/gyomu/vocab#',
  d: 'https://example.com/gyomu/',
  s: 'https://example.com/gyomu/shapes#',
};

export const RDF_TYPE = NS.rdf + 'type';
export const SAME_AS = NS.owl + 'sameAs';

export const isLiteral = (term: string) => term.startsWith('"');

/** 値の項を、文字・型・言語に分ける */
export function literalParts(term: string) {
  const end = term.lastIndexOf('"');
  const value = term.slice(1, end);
  const rest = term.slice(end + 1);
  if (rest.startsWith('^^')) return { value, datatype: rest.slice(2), lang: '' };
  if (rest.startsWith('@')) return { value, datatype: NS.rdf + 'langString', lang: rest.slice(1) };
  return { value, datatype: NS.xsd + 'string', lang: '' };
}

/** トリプル1本。s は主語、p は述語、o は目的語、source は出どころ */
export type Triple = { s: string; p: string; o: string; source?: string };

const keyOf = (s: string, p: string, o: string) => `${s}\u0001${p}\u0001${o}`;

export class Graph {
  byKey = new Map<string, Triple>();
  bySubject = new Map<string, Triple[]>();
  byPredicate = new Map<string, Triple[]>();
  byObject = new Map<string, Triple[]>();

  get size() {
    return this.byKey.size;
  }

  has(s: string, p: string, o: string) {
    return this.byKey.has(keyOf(s, p, o));
  }

  get(s: string, p: string, o: string) {
    return this.byKey.get(keyOf(s, p, o));
  }

  /** 新しく入ったら true。すでにあれば何もしない */
  add(s: string, p: string, o: string, meta?: { source?: string }) {
    const key = keyOf(s, p, o);
    if (this.byKey.has(key)) return false;
    const triple = { s, p, o, ...meta };
    this.byKey.set(key, triple);
    index(this.bySubject, s, triple);
    index(this.byPredicate, p, triple);
    index(this.byObject, o, triple);
    return true;
  }

  /** null は「何でもよい」 */
  match(s: string | null, p: string | null, o: string | null): Triple[] {
    if (s !== null && p !== null && o !== null) {
      const hit = this.get(s, p, o);
      return hit ? [hit] : [];
    }
    const pool =
      s !== null ? this.bySubject.get(s) : o !== null ? this.byObject.get(o) : p !== null ? this.byPredicate.get(p) : null;
    const source = pool ?? (s === null && p === null && o === null ? [...this.byKey.values()] : []);
    return source.filter((t) => (s === null || t.s === s) && (p === null || t.p === p) && (o === null || t.o === o));
  }

  objects(s: string, p: string) {
    return this.match(s, p, null).map((t) => t.o);
  }

  subjects(p: string, o: string) {
    return this.match(null, p, o).map((t) => t.s);
  }

  all() {
    return [...this.byKey.values()];
  }
}

function index(map: Map<string, Triple[]>, key: string, triple: Triple) {
  const list = map.get(key);
  if (list) list.push(triple);
  else map.set(key, [triple]);
}
