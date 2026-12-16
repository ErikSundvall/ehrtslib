/**
 * Merge parent (flat) and child (differential) cADL definition trees.
 *
 * Follows the ADL2 specialisation rules (ADL2 spec, "Redefinition Concepts"
 * to "Exhaustive and Non-Exhaustive Redefinition"):
 *
 * - The root node takes the child's node id (`id1` → `id1.1`).
 * - Differential path attributes (`/data[id2]/items matches {…}`) are applied
 *   at the node the path reaches in the flat parent.
 * - A child node whose id specialises a parent node id (`id2` → `id2.1`)
 *   redefines that node. It overlays the parent node in place when no clone
 *   is needed: the parent node's maximum effective occurrences is 1, or the
 *   redefinition is the sole child in the differential attribute and has a
 *   maximum occurrences of 1. Otherwise the parent node is kept and each
 *   redefinition is a clone overlaid with the child's constraints, inserted
 *   after it. An exclusion (`occurrences matches {0}`) on the parent id
 *   removes the parent from the data, but the node stays in the flat form.
 * - A child object without a node id (a data value alternative such as
 *   `DV_CODED_TEXT` under `value`) redefines the parent alternative of the
 *   same RM type, or of an ancestor type (RM type refinement), in place.
 * - Redefined nodes take the position of the node they redefine; new nodes go
 *   at the end. (Sibling order markers are not applied yet.)
 */

import * as openehr_am from "../../openehr_am.ts";
import { attributesFor, isSubtypeOf } from "../../../meta/mod.ts";
import { cloneAttribute, cloneCObject, cloneComplexObject } from "../aom_clone.ts";

function attributeChildren(
  attr: openehr_am.C_ATTRIBUTE,
): openehr_am.C_OBJECT[] {
  return (attr as { children?: openehr_am.C_OBJECT[] }).children ?? [];
}

function setAttributeChildren(
  attr: openehr_am.C_ATTRIBUTE,
  children: openehr_am.C_OBJECT[],
): void {
  (attr as { children: openehr_am.C_OBJECT[] }).children = children;
}

function findAttribute(
  obj: openehr_am.C_COMPLEX_OBJECT,
  name: string,
): openehr_am.C_ATTRIBUTE | undefined {
  return obj.attributes?.find((a) => a.rm_attribute_name === name);
}

function mergeCObject(
  parent: openehr_am.C_OBJECT,
  child: openehr_am.C_OBJECT,
): openehr_am.C_OBJECT {
  if (
    child instanceof openehr_am.C_COMPLEX_OBJECT &&
    parent instanceof openehr_am.C_COMPLEX_OBJECT
  ) {
    return specializeComplexObject(parent, child);
  }
  return cloneCObject(child);
}

/**
 * Apply differential constraints onto a flat parent definition.
 */
export function specializeComplexObject(
  parentFlat: openehr_am.C_COMPLEX_OBJECT,
  differential: openehr_am.C_COMPLEX_OBJECT,
): openehr_am.C_COMPLEX_OBJECT {
  const result = cloneComplexObject(parentFlat);

  // The child's node id redefines the parent's (the root is always redefined),
  // and its RM type may narrow the parent's.
  if (differential.node_id) result.node_id = differential.node_id;
  if (differential.rm_type_name) result.rm_type_name = differential.rm_type_name;
  if (differential.occurrences) {
    result.occurrences = differential.occurrences;
  }

  for (const diffAttr of differential.attributes ?? []) {
    const name = diffAttr.rm_attribute_name;
    if (!name) continue;
    if (name.startsWith("/")) {
      applyPathAttribute(result, name, diffAttr);
    } else {
      applyAttribute(result, name, diffAttr);
    }
  }

  return result;
}

/** Path segment: attribute name plus optional node predicate. */
interface PathSegment {
  attribute: string;
  nodeId?: string;
}

function parsePath(path: string): PathSegment[] {
  return path.split("/").filter(Boolean).map((segment) => {
    const m = /^([^[\]]+)(?:\[([^\]]+)\])?$/.exec(segment);
    return m
      ? { attribute: m[1], nodeId: m[2]?.split(",")[0]?.trim() }
      : { attribute: segment };
  });
}

/**
 * Differential path attribute `/a[id2]/b[id3]/c`: walk the flat tree to the
 * object owning `c` and merge the attribute there. A predicate on the last
 * segment names no object of its own and is ignored.
 */
function applyPathAttribute(
  root: openehr_am.C_COMPLEX_OBJECT,
  path: string,
  diffAttr: openehr_am.C_ATTRIBUTE,
): void {
  const segments = parsePath(path);
  const last = segments.pop();
  if (!last) return;
  let target: openehr_am.C_COMPLEX_OBJECT = root;
  for (const segment of segments) {
    const attr = findAttribute(target, segment.attribute);
    const next = attr ? findPathChild(attr, segment.nodeId) : undefined;
    if (!(next instanceof openehr_am.C_COMPLEX_OBJECT)) {
      // The path leaves the flat parent: keep the constraint where it was
      // written rather than dropping it.
      const kept = cloneAttribute(diffAttr);
      root.attributes = [...(root.attributes ?? []), kept];
      return;
    }
    target = next;
  }
  applyAttribute(target, last.attribute, diffAttr);
}

/**
 * Child object a path predicate selects. A predicate carrying a specialised
 * code (`items[id3.1]`) redefines the parent node `id3` in place.
 */
function findPathChild(
  attr: openehr_am.C_ATTRIBUTE,
  nodeId: string | undefined,
): openehr_am.C_OBJECT | undefined {
  const children = attributeChildren(attr);
  if (!nodeId) return children.length === 1 ? children[0] : undefined;
  const exact = children.find((c) => c.node_id === nodeId);
  if (exact) return exact;
  const redefined = closestRedefinedNode(children, nodeId);
  if (redefined) redefined.node_id = nodeId;
  return redefined;
}

/** Parent node with the longest id that `code` specialises, if any. */
function closestRedefinedNode(
  children: openehr_am.C_OBJECT[],
  code: string,
): openehr_am.C_OBJECT | undefined {
  let best: openehr_am.C_OBJECT | undefined;
  for (const c of children) {
    const id = c.node_id;
    if (!id || id === code || !code.startsWith(`${id}.`)) continue;
    if (!best || id.length > (best.node_id?.length ?? 0)) best = c;
  }
  return best;
}

function applyAttribute(
  target: openehr_am.C_COMPLEX_OBJECT,
  name: string,
  diffAttr: openehr_am.C_ATTRIBUTE,
): void {
  target.attributes ??= [];
  const existing = findAttribute(target, name);
  if (!existing) {
    const added = cloneAttribute(diffAttr);
    added.rm_attribute_name = name;
    target.attributes.push(added);
    return;
  }

  const existence = (diffAttr as { existence?: unknown }).existence;
  if (existence !== undefined) {
    (existing as { existence: unknown }).existence = existence;
  }
  let merged = existing;
  if (
    diffAttr instanceof openehr_am.C_MULTIPLE_ATTRIBUTE && diffAttr.cardinality
  ) {
    if (!(existing instanceof openehr_am.C_MULTIPLE_ATTRIBUTE)) {
      merged = promoteToMultiple(existing);
      target.attributes[target.attributes.indexOf(existing)] = merged;
    }
    (merged as openehr_am.C_MULTIPLE_ATTRIBUTE).cardinality = diffAttr.cardinality;
  }

  const diffChildren = attributeChildren(diffAttr);
  if (!diffChildren.length) return;
  setAttributeChildren(
    merged,
    mergeChildren(target, merged, diffChildren),
  );
}

function promoteToMultiple(
  attr: openehr_am.C_ATTRIBUTE,
): openehr_am.C_MULTIPLE_ATTRIBUTE {
  const multi = new openehr_am.C_MULTIPLE_ATTRIBUTE();
  multi.rm_attribute_name = attr.rm_attribute_name;
  (multi as { existence?: unknown }).existence =
    (attr as { existence?: unknown }).existence;
  setAttributeChildren(multi, attributeChildren(attr));
  return multi;
}

function mergeChildren(
  owner: openehr_am.C_COMPLEX_OBJECT,
  attr: openehr_am.C_ATTRIBUTE,
  diffChildren: openehr_am.C_OBJECT[],
): openehr_am.C_OBJECT[] {
  const original = attributeChildren(attr);
  const flat: openehr_am.C_OBJECT[] = original.map(cloneCObject);
  const soleChild = diffChildren.length === 1;
  // Redefinitions per parent node id, in differential order. Clones are made
  // from the parent node as inherited, before any exclusion of it below.
  const redefinitions = new Map<string, openehr_am.C_OBJECT[]>();
  const extensions: openehr_am.C_OBJECT[] = [];
  const typeMatched = new Set<openehr_am.C_OBJECT>();

  for (const diffChild of diffChildren) {
    const nodeId = diffChild.node_id;
    const exactIdx = nodeId ? flat.findIndex((c) => c.node_id === nodeId) : -1;
    if (exactIdx >= 0) {
      // Same code: constrain the inherited node in place (including exclusion).
      flat[exactIdx] = mergeCObject(flat[exactIdx], diffChild);
      continue;
    }
    if (!nodeId) {
      const typeIdx = typeRefinedIndex(flat, diffChild, typeMatched);
      if (typeIdx >= 0) {
        flat[typeIdx] = mergeCObject(flat[typeIdx], diffChild);
        typeMatched.add(flat[typeIdx]);
        continue;
      }
    }
    const redefined = nodeId ? closestRedefinedNode(flat, nodeId) : undefined;
    if (redefined?.node_id) {
      const list = redefinitions.get(redefined.node_id) ?? [];
      list.push(diffChild);
      redefinitions.set(redefined.node_id, list);
      continue;
    }
    extensions.push(cloneCObject(diffChild));
  }

  const out: openehr_am.C_OBJECT[] = [];
  flat.forEach((node, i) => {
    const redefs = node.node_id ? redefinitions.get(node.node_id) : undefined;
    if (!redefs) {
      out.push(node);
      return;
    }
    const inherited = original[i];
    const inPlace = maxEffectiveOccurrences(inherited, owner, attr) === 1 ||
      (soleChild && redefs.length === 1 && maxOccurrences(redefs[0]) === 1);
    if (!inPlace) out.push(node); // the parent node survives the cloning
    for (const redef of redefs) out.push(mergeCObject(inherited, redef));
  });
  out.push(...extensions);
  return out;
}

/**
 * Index of the parent alternative without a node id that an id-less child
 * redefines: same RM type first, else the nearest ancestor type.
 */
function typeRefinedIndex(
  flat: openehr_am.C_OBJECT[],
  child: openehr_am.C_OBJECT,
  taken: Set<openehr_am.C_OBJECT>,
): number {
  const type = child.rm_type_name;
  if (!type) return -1;
  const free = flat
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => !c.node_id && !taken.has(c) && c.rm_type_name);
  const same = free.find(({ c }) => c.rm_type_name === type);
  if (same) return same.i;
  const sameCi = free.find(({ c }) =>
    c.rm_type_name!.toUpperCase() === type.toUpperCase()
  );
  if (sameCi) return sameCi.i;
  const ancestors = free.filter(({ c }) => isSubtypeOf(type, c.rm_type_name!));
  return ancestors.length === 1 ? ancestors[0].i : -1;
}

/** Upper occurrences of a node, `Infinity` when unbounded, undefined when unset. */
function maxOccurrences(node: openehr_am.C_OBJECT): number | undefined {
  const occ = node.occurrences as
    | { upper?: number; upper_unbounded?: boolean }
    | undefined;
  if (!occ) return undefined;
  if (occ.upper_unbounded || occ.upper === undefined) return Infinity;
  return occ.upper;
}

/**
 * AOM2 `C_OBJECT.effective_occurrences` upper bound: the node's own
 * occurrences, else the owning attribute's cardinality, else the RM
 * multiplicity of the attribute (1 for a single-valued attribute).
 */
function maxEffectiveOccurrences(
  node: openehr_am.C_OBJECT,
  owner: openehr_am.C_COMPLEX_OBJECT,
  attr: openehr_am.C_ATTRIBUTE,
): number {
  const own = maxOccurrences(node);
  if (own !== undefined) return own;
  const card = attr instanceof openehr_am.C_MULTIPLE_ATTRIBUTE
    ? (attr.cardinality as {
      interval?: { upper?: number; upper_unbounded?: boolean };
    } | undefined)?.interval
    : undefined;
  if (card) {
    return card.upper_unbounded || card.upper === undefined ? Infinity : card.upper;
  }
  const rm = owner.rm_type_name
    ? attributesFor(owner.rm_type_name).find((a) =>
      a.name === attr.rm_attribute_name
    )
    : undefined;
  if (rm) return rm.multiplicity.max === null ? Infinity : rm.multiplicity.max;
  return attr instanceof openehr_am.C_MULTIPLE_ATTRIBUTE ? Infinity : 1;
}
