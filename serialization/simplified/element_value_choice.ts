/**
 * ELEMENT nodes without a value constraint ("any" ELEMENTs).
 *
 * The template allows any DATA_VALUE in `ELEMENT.value`, so the value's RM
 * type has to be in the FLAT path. Simplified Formats writes a choice of
 * value types as a `<type>_value` segment below the ELEMENT (spec §5.8:
 * `…/labresult/text_value`), the id being the type without `DV_`, in lower
 * case. Writer, reader and validator use the virtual leaf nodes below.
 * @see openehr://guides/specs/its-rest-simplified_formats
 */

import type { FlatDialect, WebTemplateNode } from "./types.ts";
import { hasRmType, isAbstractType, isSubtypeOf } from "../../meta/mod.ts";

/**
 * Data-value types an ELEMENT with no value constraint lists as
 * `<type>_value` children. The 16 types EHRbase 2.36 and FerroEHR 5.4.1/5.5
 * both list: no DV_STATE (EHRbase advertises it and its reader rejects it)
 * and no DV_SCALE (FerroEHR reads it; the spec has no FLAT form for either).
 * DV_INTERVAL is not listed; the reader still accepts `interval_of_<t>_value`.
 */
export const UNCONSTRAINED_ELEMENT_VALUE_TYPES = [
  "DV_TEXT",
  "DV_CODED_TEXT",
  "DV_MULTIMEDIA",
  "DV_PARSABLE",
  "DV_BOOLEAN",
  "DV_IDENTIFIER",
  "DV_URI",
  "DV_EHR_URI",
  "DV_DURATION",
  "DV_QUANTITY",
  "DV_COUNT",
  "DV_PROPORTION",
  "DV_DATE_TIME",
  "DV_TIME",
  "DV_ORDINAL",
  "DV_DATE",
] as const;

/** The `<type>_value` ids of {@link UNCONSTRAINED_ELEMENT_VALUE_TYPES}, in that order. */
export function unconstrainedElementValueIds(): string[] {
  return UNCONSTRAINED_ELEMENT_VALUE_TYPES.map((t) => valueChoiceId(t));
}

/**
 * Children are exactly the shared expansion, each at `<element>/value`.
 * A real choice is a different set, so it is not this.
 */
export function isUnconstrainedValueExpansion(node: WebTemplateNode): boolean {
  const children = node.children ?? [];
  const expected = unconstrainedElementValueIds();
  if (children.length !== expected.length) return false;
  if (!children.every((c) => c.aqlPath === `${node.aqlPath}/value`)) {
    return false;
  }
  const ids = children.map((c) => c.id);
  return expected.every((id) => ids.includes(id));
}

/**
 * An ELEMENT with no value constraint. Older Web Templates have no children.
 * One built here lists the shared `<type>_value` expansion.
 */
export function isUnconstrainedElement(node: WebTemplateNode): boolean {
  if (node.rmType !== "ELEMENT" || node.inputs?.length) return false;
  if (!node.children?.length) return true;
  return isUnconstrainedValueExpansion(node);
}

/**
 * `DV_CODED_TEXT` → `coded_text_value`, `DV_INTERVAL<DV_QUANTITY>` →
 * `interval_of_quantity_value` (as Better and FerroEHR name it; a plain
 * `interval_value` would lose the interval's type).
 */
export function valueChoiceId(rmType: string, dialect: FlatDialect = "ehrtslib"): string {
  const interval = /^DV_INTERVAL<(.+)>$/.exec(rmType);
  // EHRbase SDK (`OPTParser.updateChoiceId`): `interval<dv_quantity>_value`.
  if (interval && dialect === "ehrbase") return `${rmType.slice(3).toLowerCase()}_value`;
  if (interval) return `interval_of_${valueChoiceId(interval[1])}`;
  return `${rmType.replace(/^DV_/, "").toLowerCase()}_value`;
}

/**
 * `coded_text_value` → `DV_CODED_TEXT`, `interval_of_quantity_value` →
 * `DV_INTERVAL<DV_QUANTITY>`, when that is a concrete data value type.
 */
export function valueChoiceType(segmentId: string): string | undefined {
  const sdkInterval = /^interval<(dv_[a-z_]+)>_value$/.exec(segmentId);
  if (sdkInterval) {
    const inner = sdkInterval[1].toUpperCase();
    return hasRmType(inner) && isSubtypeOf(inner, "DV_ORDERED")
      ? `DV_INTERVAL<${inner}>`
      : undefined;
  }
  const interval = /^interval_of_(.+)$/.exec(segmentId);
  if (interval) {
    const inner = valueChoiceType(interval[1]);
    return inner && isSubtypeOf(inner, "DV_ORDERED")
      ? `DV_INTERVAL<${inner}>`
      : undefined;
  }
  const m = /^([a-z0-9_]+)_value$/.exec(segmentId);
  if (!m) return undefined;
  const rmType = `DV_${m[1].toUpperCase()}`;
  // A generic type needs its parameter: `interval_of_<t>_value`.
  if (rmType === "DV_INTERVAL") return undefined;
  if (!hasRmType(rmType) || isAbstractType(rmType)) return undefined;
  return isSubtypeOf(rmType, "DATA_VALUE") ? rmType : undefined;
}

/**
 * ELEMENT node whose value may have one of several types: its children are
 * the `<type>_value` leaves at `<element>/value`.
 */
export function isValueChoiceElement(node: WebTemplateNode): boolean {
  if (isUnconstrainedElement(node)) return false;
  return node.rmType === "ELEMENT" && !!node.children?.length &&
    node.children.every((c) =>
      c.aqlPath === `${node.aqlPath}/value` &&
      valueChoiceType(c.id) !== undefined
    );
}

/** The choice child for a value of `rmType`: same type, else a supertype. */
export function valueChoiceFor(
  element: WebTemplateNode,
  rmType: string,
): WebTemplateNode | undefined {
  const children = element.children ?? [];
  return children.find((c) => c.rmType === rmType) ??
    children.find((c) =>
      !c.rmType.includes("<") && !rmType.includes("<") &&
      isSubtypeOf(rmType, c.rmType)
    );
}

/**
 * Leaf node for the value of an unconstrained ELEMENT as `rmType`: it
 * addresses `ELEMENT.value` and keeps the ELEMENT's node id and names.
 */
export function elementValueChoiceNode(
  element: WebTemplateNode,
  rmType: string,
): WebTemplateNode {
  const {
    children: _children,
    inputs: _inputs,
    annotations: _annotations,
    ...rest
  } = element;
  return {
    ...rest,
    id: valueChoiceId(rmType),
    rmType,
    min: 0,
    max: 1,
    aqlPath: `${element.aqlPath}/value`,
  };
}

/**
 * Node for an id chain (`a/b/c`, indices stripped), including the
 * `<type>_value` leaf below an unconstrained ELEMENT.
 */
export function nodeForChain(
  nodeByChain: ReadonlyMap<string, WebTemplateNode>,
  chain: string,
): WebTemplateNode | undefined {
  const node = nodeByChain.get(chain);
  if (node) return node;
  const cut = chain.lastIndexOf("/");
  if (cut === -1) return undefined;
  const element = nodeByChain.get(chain.slice(0, cut));
  const rmType = valueChoiceType(chain.slice(cut + 1));
  if (!element || !rmType || !isUnconstrainedElement(element)) return undefined;
  return elementValueChoiceNode(element, rmType);
}

const ARCHETYPE_ID_IN_PATH =
  /openEHR-[A-Z]+-[A-Za-z0-9_]+\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.v\d+(?:\.\d+)*/g;

/** Archetype a Web Template node belongs to: the last archetype id in its path. */
export function archetypeOfNode(
  node: WebTemplateNode,
  rootArchetype?: string,
): string | undefined {
  const ids = node.aqlPath.match(ARCHETYPE_ID_IN_PATH);
  return ids?.[ids.length - 1] ?? rootArchetype;
}

/**
 * Local codes per archetype, as far as the Web Template shows them: node ids
 * and `local` value-list codes. A Web Template does not carry the full
 * archetype terminology, so codes the template does not use are missing.
 */
export function localCodesByArchetype(
  tree: WebTemplateNode,
): Map<string, Set<string>> {
  const root = tree.nodeId;
  const out = new Map<string, Set<string>>();
  const add = (scope: string | undefined, code: string | undefined) => {
    if (!scope || !code || !/^(?:at|ac)\d/.test(code)) return;
    let codes = out.get(scope);
    if (!codes) out.set(scope, codes = new Set());
    codes.add(code);
  };
  const walk = (node: WebTemplateNode) => {
    const scope = archetypeOfNode(node, root);
    add(scope, node.nodeId);
    for (const input of node.inputs ?? []) {
      if (input.terminology && input.terminology !== "local") continue;
      for (const item of input.list ?? []) add(scope, item.value);
    }
    node.children?.forEach(walk);
  };
  walk(tree);
  return out;
}
