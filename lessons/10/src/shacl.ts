// SHACL による検証のうち、このサンプルが使う部分だけを実装したもの。
// 対応: sh:targetClass / sh:property / sh:path（URI のみ）/ sh:minCount / sh:maxCount /
//       sh:datatype / sh:class / sh:minInclusive / sh:message
// 結果は pyshacl（Python の SHACL 実装）と突き合わせて確かめている。

import { NS, RDF_TYPE, isLiteral, literalParts } from './engine.ts';
import type { Graph } from './engine.ts';

/** 合わなかったところ1件 */
type Result = { shape: string; path: string; message: string; focus: string; constraint: string; value?: string };

const SH = NS.sh;
const XSD = NS.xsd;

const INTEGER_PATTERN = /^[+-]?\d+$/;
const DATE_PATTERN = /^-?\d{4,}-\d{2}-\d{2}(Z|[+-]\d{2}:\d{2})?$/;

/** 値の文字が、その型として正しい形か。型が合っていても中身が壊れていれば不合格にする */
function wellFormed(value: string, datatype: string) {
  if (datatype === XSD + 'integer') return INTEGER_PATTERN.test(value);
  if (datatype === XSD + 'date') return DATE_PATTERN.test(value);
  return true;
}

const one = (graph: Graph, s: string, p: string): string | undefined => graph.objects(s, p)[0];

/**
 * data を shapes で検証する。合わなかったところを1件ずつ返す。
 * focus: 検証されたもの / path: 述語 / value: 合わなかった値（数の不足では無し）
 */
export function validate(data: Graph, shapes: Graph) {
  const results: Result[] = [];
  for (const shape of shapes.subjects(RDF_TYPE, SH + 'NodeShape')) {
    const focusNodes = new Set<string>();
    for (const target of shapes.objects(shape, SH + 'targetClass')) {
      for (const node of data.subjects(RDF_TYPE, target)) focusNodes.add(node);
    }
    for (const property of shapes.objects(shape, SH + 'property')) {
      const path = one(shapes, property, SH + 'path');
      if (!path) continue;
      const message = one(shapes, property, SH + 'message');
      const base = { shape, path, message: message ? literalParts(message).value : '' };
      for (const focus of focusNodes) {
        const values = data.objects(focus, path);
        checkProperty(data, shapes, property, values, (constraint, value) =>
          results.push({ ...base, focus, constraint, value }),
        );
      }
    }
  }
  return results;
}

function checkProperty(data: Graph, shapes: Graph, property: string, values: string[], report: (constraint: string, value?: string) => void) {
  const number = (p: string) => {
    const term = one(shapes, property, SH + p);
    return term === undefined ? undefined : Number(literalParts(term).value);
  };

  const minCount = number('minCount');
  if (minCount !== undefined && values.length < minCount) report('minCount');

  const maxCount = number('maxCount');
  if (maxCount !== undefined && values.length > maxCount) report('maxCount');

  const datatype = one(shapes, property, SH + 'datatype');
  if (datatype) {
    for (const value of values) {
      const ok = isLiteral(value) && literalParts(value).datatype === datatype && wellFormed(literalParts(value).value, datatype);
      if (!ok) report('datatype', value);
    }
  }

  const klass = one(shapes, property, SH + 'class');
  if (klass) {
    for (const value of values) {
      if (isLiteral(value) || !data.has(value, RDF_TYPE, klass)) report('class', value);
    }
  }

  const minInclusive = number('minInclusive');
  if (minInclusive !== undefined) {
    for (const value of values) {
      const parsed = isLiteral(value) ? Number(literalParts(value).value) : NaN;
      if (!(parsed >= minInclusive)) report('minInclusive', value);
    }
  }
}
