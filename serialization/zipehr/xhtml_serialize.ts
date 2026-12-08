/**
 * Serialize letter-code ZipEHR trees and canonical JSON to FHIR-safe XHTML fragments.
 */

import { convertObjectDirect } from "./convert.ts";
import { toTerseCodePhrase, toTerseDvCodedText } from "./compact.ts";
import {
  defaultPropertyType,
  escapeXmlAttr,
  escapeXmlText,
  extractCompactArchetypeDetails,
  extractFirstScalar,
  extractLanguageCode,
  expandTerseString,
  extractTerminologyFieldCode,
  formatPropertyComment,
  inferrablePropertyType,
  isLocatableStructuredObject,
  isSymbolKey,
  isTerseDvCodedText,
  LANGUAGE_CARRIER_TYPES,
  propertyTypesFor,
  propertySlotAmbiguous,
  type RmPropertyEmitMode,
  shouldEmitPropertyAttribute,
  shouldEmitPropertyComment,
  shortenTerseString,
  TECHNICAL_ID_TYPES,
  TERMINOLOGY_FIELD_PROMOTIONS,
} from "./shared.ts";
import {
  classFromRmType,
  getLetterCodeReverseMap,
  loadLetterCodeMap,
  rmTypeFromClass,
} from "./letter_codes.ts";
import {
  formatLocatableTitle,
  formatTitleWithProperty,
  type LocatableTitleFields,
  type TitleSymbolVariant,
} from "./title_grammar.ts";

export const ZIPEHR_XHTML_VERSION_URI =
  "http://purl.org/ehrtslib/zipehr/xhtml/v1";

const FORBIDDEN_TAGS = new Set([
  "script",
  "link",
  "iframe",
  "object",
  "form",
  "head",
  "body",
]);

const HEADING_BY_TYPE: Record<string, string> = {
  COMPOSITION: "h2",
  SECTION: "h3",
  OBSERVATION: "h4",
  EVALUATION: "h4",
  INSTRUCTION: "h4",
  ACTION: "h4",
};

export type XhtmlSerializeOptions = {
  lang?: string;
  /**
   * Symbols inside `title` attribute values (`id`/`ar`/… vs `🆔`/`Ⓐ`/…).
   * `class` tokens always stay Ehrbase letter codes. Default: `lettercode`.
   */
  symbolVariant?: TitleSymbolVariant;
  /** Insert newlines and indentation (default: true). */
  prettyPrint?: boolean;
  /**
   * How to surface RM property names (`context`, `start_time`, …).
   * - `omit` (default) — only when the parent slot is ambiguous
   * - `attribute` — prefix of `title` as `prop — …` (not in `class`)
   * - `comment` — compact `<!--prop-->` before the element
   */
  propertyMode?: RmPropertyEmitMode;
};

export type { RmPropertyEmitMode };

type XhtmlRenderCtx = {
  letterMap: Record<string, string>;
  reverseMap: Map<string, string>;
  titleVariant: TitleSymbolVariant;
  propertyMode: RmPropertyEmitMode;
};

export class UnsupportedZipehrXhtmlTypeError extends Error {
  constructor(rmType: string) {
    super(`ZipEHR XHTML v1 does not support RM type: ${rmType}`);
    this.name = "UnsupportedZipehrXhtmlTypeError";
  }
}

function assertSafeTagName(tag: string): void {
  if (FORBIDDEN_TAGS.has(tag.toLowerCase())) {
    throw new Error(`Forbidden XHTML tag: ${tag}`);
  }
}

type XhtmlToken = {
  kind: "comment" | "close" | "self" | "open" | "text";
  raw: string;
};

function tokenizeXhtml(html: string): XhtmlToken[] {
  const tokens: XhtmlToken[] = [];
  let i = 0;
  while (i < html.length) {
    if (html[i] === "<") {
      if (html.startsWith("<!--", i)) {
        const end = html.indexOf("-->", i + 4);
        const stop = end >= 0 ? end + 3 : html.length;
        tokens.push({ kind: "comment", raw: html.slice(i, stop) });
        i = stop;
        continue;
      }
      let j = i + 1;
      let quote: string | null = null;
      while (j < html.length) {
        const ch = html[j];
        if (quote) {
          if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === ">") {
          j++;
          break;
        }
        j++;
      }
      const raw = html.slice(i, j);
      const kind = raw.startsWith("</")
        ? "close"
        : raw.endsWith("/>")
        ? "self"
        : "open";
      tokens.push({ kind, raw });
      i = j;
      continue;
    }
    const nextTag = html.indexOf("<", i);
    const stop = nextTag >= 0 ? nextTag : html.length;
    tokens.push({ kind: "text", raw: html.slice(i, stop) });
    i = stop;
  }
  return tokens;
}

function prettyPrintXhtml(html: string): string {
  const pad = "  ";
  let depth = 0;
  let out = "";
  let prevKind: XhtmlToken["kind"] | null = null;
  for (const t of tokenizeXhtml(html)) {
    if (t.kind === "close") depth = Math.max(0, depth - 1);
    if (
      prevKind !== null &&
      prevKind !== "text" &&
      t.kind !== "text" &&
      !(prevKind === "open" && t.kind === "close")
    ) {
      out += "\n" + pad.repeat(depth);
    }
    out += t.raw;
    if (t.kind === "open") depth++;
    prevKind = t.kind;
  }
  return out ? out + "\n" : "";
}

function buildLocatableTitleFields(
  structured: Record<string, unknown>,
  letterMap: Record<string, string>,
): LocatableTitleFields {
  const nameSym = letterMap["LOCATABLE.name"] ?? "na";
  const nodeSym = letterMap["LOCATABLE.archetype_node_id"] ?? "id";
  const templateSym = letterMap["ARCHETYPED.template_id"] ?? "te";
  const archetypeSym = letterMap["ARCHETYPED.archetype_id"] ?? "ar";
  const rmSym = letterMap["ARCHETYPED.rm_version"] ?? "rm";

  const name = String(structured[nameSym] ?? "");
  const fields: LocatableTitleFields = {};

  if (structured[templateSym] != null) {
    fields.te = String(structured[templateSym]);
  }
  if (structured[rmSym] != null && String(structured[rmSym]) !== "") {
    fields.rm = String(structured[rmSym]);
  }

  const nodeId = structured[nodeSym] != null
    ? String(structured[nodeSym])
    : undefined;

  const aRaw = structured[archetypeSym];
  let archetypeId: string | true | undefined;
  if (aRaw === true || aRaw === "true") {
    archetypeId = true;
  } else if (aRaw != null && aRaw !== false && aRaw !== "") {
    archetypeId = String(aRaw);
  }

  const effectiveId = nodeId ??
    (typeof archetypeId === "string" ? archetypeId : undefined);
  if (effectiveId != null) fields.id = effectiveId;

  if (archetypeId === true) {
    fields.ar = true;
  } else if (typeof archetypeId === "string" && archetypeId !== name) {
    if (effectiveId != null && archetypeId === effectiveId) {
      fields.ar = true;
    } else {
      fields.ar = archetypeId;
    }
  }

  return fields;
}

function locatableName(
  structured: Record<string, unknown>,
  letterMap: Record<string, string>,
): string {
  const nameSym = letterMap["LOCATABLE.name"] ?? "na";
  return String(structured[nameSym] ?? "");
}

function formatDvQuantityTitle(value: unknown): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return String(value ?? "");
  }
  const obj = value as Record<string, unknown>;
  if (typeof obj.magnitude === "number" || typeof obj.magnitude === "string") {
    return `${obj.magnitude}|${obj.units ?? ""}|`;
  }
  if (typeof obj === "string") return obj;
  return expandTerseString(String(obj));
}

function formatDvQuantityDisplay(value: unknown): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return String(value ?? "");
  }
  const obj = value as Record<string, unknown>;
  const magnitude = obj.magnitude;
  const units = obj.units ?? "";
  if (magnitude == null) return String(value);
  return units ? `${magnitude} ${units}` : String(magnitude);
}

function maybeShortenTitleValue(
  terse: string,
  variant: TitleSymbolVariant,
): string {
  // Emoji titles may use TERMINOLOGY_SHORTCUTS (allowed in attribute values).
  return variant === "emoji" ? shortenTerseString(terse) : terse;
}

function formatValueTitle(
  rmType: string,
  value: unknown,
  letterMap: Record<string, string>,
  variant: TitleSymbolVariant,
): string | undefined {
  if (value == null) return undefined;
  if (typeof value === "string") {
    const expanded = expandTerseString(value, letterMap);
    if (rmType === "DV_TEXT" && expanded === value) return undefined;
    return maybeShortenTitleValue(expanded, variant);
  }
  if (typeof value !== "object" || Array.isArray(value)) {
    return String(value);
  }
  const obj = value as Record<string, unknown>;
  switch (rmType) {
    case "DV_QUANTITY":
      return formatDvQuantityTitle(obj);
    case "DV_CODED_TEXT":
      return maybeShortenTitleValue(toTerseDvCodedText(obj), variant);
    case "CODE_PHRASE":
      return maybeShortenTitleValue(toTerseCodePhrase(obj), variant);
    case "DV_DATE_TIME":
    case "DV_DATE":
    case "DV_TIME":
    case "DV_TEXT":
    case "TERMINOLOGY_ID":
    case "OBJECT_VERSION_ID":
    case "ARCHETYPE_ID":
    case "TEMPLATE_ID":
    case "HIER_OBJECT_ID":
    case "INTERNET_ID":
    case "UUID":
    case "GENERIC_ID":
      return obj.value != null ? String(obj.value) : undefined;
    default:
      return undefined;
  }
}

function formatQuantityDisplayFromTerse(value: string): string | null {
  const match = value.match(/^([^|]+)\|([^|]*)\|?$/);
  if (!match) return null;
  const magnitude = match[1];
  const units = match[2];
  return units ? `${magnitude} ${units}` : magnitude;
}

function formatValueDisplay(
  rmType: string,
  value: unknown,
  letterMap: Record<string, string>,
): string {
  if (value == null) return "";
  // Technical IDs: title-only — never mirror into element text.
  if (TECHNICAL_ID_TYPES.has(rmType)) return "";
  if (typeof value === "string") {
    if (rmType === "DV_QUANTITY") {
      const fromTerse = formatQuantityDisplayFromTerse(value);
      if (fromTerse) return fromTerse;
    }
    const expanded = expandTerseString(value, letterMap);
    if (isTerseDvCodedText(expanded)) {
      const match = expanded.match(/^[^:]+::[^|]+\|([^|]*)\|$/);
      return match?.[1] ?? value;
    }
    return value;
  }
  if (typeof value !== "object" || Array.isArray(value)) {
    return String(value);
  }
  const obj = value as Record<string, unknown>;
  switch (rmType) {
    case "DV_QUANTITY":
      return formatDvQuantityDisplay(obj);
    case "DV_CODED_TEXT":
      return String(obj.value ?? "");
    case "DV_TEXT":
      return String(obj.value ?? "");
    case "CODE_PHRASE":
      return String(obj.code_string ?? obj.code ?? "");
    case "DV_DATE_TIME":
    case "DV_DATE":
    case "DV_TIME":
      return String(obj.value ?? "");
    case "DV_IDENTIFIER":
      return String(obj.id ?? obj.value ?? "");
    default:
      return extractFirstScalar(obj) ?? "";
  }
}

function formatClassAttr(typeToken: string): string {
  return `class="${escapeXmlAttr(typeToken)}"`;
}

function withPropertyComment(
  html: string,
  propertyName: string | undefined,
  propertyMode: RmPropertyEmitMode,
): string {
  if (!propertyName || !shouldEmitPropertyComment(propertyMode)) return html;
  return formatPropertyComment(propertyName) + html;
}

function shouldEmitPropertyInTitle(
  propertyName: string | undefined,
  parentType: string | undefined,
  childType: string,
  propertyMode: RmPropertyEmitMode,
): boolean {
  if (!propertyName) return false;
  return shouldEmitPropertyAttribute(
    propertyMode,
    propertySlotAmbiguous(parentType, childType, propertyName),
  );
}

function composeTitleAttr(
  titleBody: string,
  propertyName: string | undefined,
  parentType: string | undefined,
  childType: string,
  propertyMode: RmPropertyEmitMode,
): string {
  const title = formatTitleWithProperty(
    propertyName,
    titleBody,
    shouldEmitPropertyInTitle(propertyName, parentType, childType, propertyMode),
  );
  return title ? ` title="${escapeXmlAttr(title)}"` : "";
}

function extractCompositionTerritoryCode(value: unknown): string | undefined {
  const promo = TERMINOLOGY_FIELD_PROMOTIONS.find((p) => p.field === "territory");
  if (!promo) return undefined;
  // Force shortcut path so ISO_3166-1::SE / 🌐SE both strip to bare code.
  return extractTerminologyFieldCode(
    value,
    promo.prefix,
    promo.emoji,
  ) ?? undefined;
}

function renderValueSpan(
  rmType: string,
  classToken: string,
  value: unknown,
  ctx: XhtmlRenderCtx,
  parentType?: string,
  propertyName?: string,
): string {
  const display = escapeXmlText(
    formatValueDisplay(rmType, value, ctx.letterMap),
  );
  const titleBody = formatValueTitle(
    rmType,
    value,
    ctx.letterMap,
    ctx.titleVariant,
  ) ?? "";
  const emitProp = shouldEmitPropertyInTitle(
    propertyName,
    parentType,
    rmType,
    ctx.propertyMode,
  );
  // Skip machine title when it would only duplicate clinician-visible DV_TEXT.
  const keepMachineTitle = Boolean(titleBody) &&
    !(titleBody === display && rmType === "DV_TEXT");
  const titleAttr = (emitProp || keepMachineTitle)
    ? composeTitleAttr(
      keepMachineTitle ? titleBody : "",
      propertyName,
      parentType,
      rmType,
      ctx.propertyMode,
    )
    : "";
  const classAttr = formatClassAttr(classToken);
  return withPropertyComment(
    `<span ${classAttr}${titleAttr}>${display}</span>`,
    propertyName,
    ctx.propertyMode,
  );
}

function orderedChildKeys(
  rmType: string | undefined,
  keys: string[],
): string[] {
  if (!rmType) return keys;
  const preferred = propertyTypesFor(rmType);
  const order = Object.keys(preferred);
  if (order.length === 0) return keys;
  const inOrder = order.filter((k) => keys.includes(k));
  const rest = keys.filter((k) => !order.includes(k));
  return [...inOrder, ...rest];
}

function isClassTokenKey(
  key: string,
  reverseMap: Map<string, string>,
): boolean {
  return reverseMap.has(key) || isSymbolKey(key);
}

function renderChildren(
  obj: Record<string, unknown>,
  rmType: string | undefined,
  ctx: XhtmlRenderCtx,
): string {
  const keys = orderedChildKeys(
    rmType,
    Object.keys(obj).filter((k) => {
      if (
        k === "_" ||
        (isClassTokenKey(k, ctx.reverseMap) && !defaultPropertyType(rmType, k))
      ) {
        return false;
      }
      // Native HTML `lang` carries openEHR language — do not emit as a child.
      if (k === "language" && LANGUAGE_CARRIER_TYPES.has(rmType ?? "")) {
        return false;
      }
      // COMPOSITION territory is promoted into the root `title` attribute.
      if (
        rmType === "COMPOSITION" && k === "territory" &&
        extractCompositionTerritoryCode(obj[k])
      ) {
        return false;
      }
      return true;
    }),
  );
  return keys.map((key) =>
    renderZipehrNode(obj[key], rmType, key, ctx)
  ).join("");
}

function langAttrFromSiblings(
  rmType: string,
  siblings: Record<string, unknown>,
): string {
  if (!LANGUAGE_CARRIER_TYPES.has(rmType)) return "";
  const code = extractLanguageCode(siblings.language);
  return code ? ` lang="${escapeXmlAttr(code)}"` : "";
}

/**
 * Stored INTERVAL_EVENT attributes. `interval_start_time` is derived and is
 * not on the wire. HTML5 tags the concrete `_type` and does not sniff these;
 * abstract `EVENT` has no letter code, so XHTML uses them to choose `IE` vs `PE`.
 */
const INTERVAL_EVENT_FIELDS = ["width", "math_function", "sample_count"] as const;

function hasIntervalEventFields(obj: Record<string, unknown>): boolean {
  return INTERVAL_EVENT_FIELDS.some((name) =>
    Object.prototype.hasOwnProperty.call(obj, name) && obj[name] != null
  );
}

/**
 * Map a ZipEHR type marker to an XHTML `class` token.
 * Letter codes (`PE`, `HI`, …) pass through. A literal RM type name that is
 * not itself a class token (abstract `EVENT`) is mapped with `classFromRmType`.
 * Plain `EVENT` and `POINT_EVENT` use `PE`. `EVENT` uses `IE` when interval
 * fields are present; `INTERVAL_EVENT` always uses `IE`.
 */
function resolveXhtmlTypeToken(
  token: string,
  letterMap: Record<string, string>,
  reverseMap: Map<string, string>,
  fields?: Record<string, unknown>,
): { classToken: string; rmType: string } | undefined {
  const known = rmTypeFromClass(token, reverseMap);
  if (known) return { classToken: token, rmType: known };

  let rmType = token;
  if (rmType === "EVENT" && fields && hasIntervalEventFields(fields)) {
    rmType = "INTERVAL_EVENT";
  }
  const classToken = classFromRmType(rmType, letterMap);
  if (!classToken || classToken === token) return undefined;
  const concrete = rmTypeFromClass(classToken, reverseMap);
  if (!concrete) return undefined;
  return { classToken, rmType: concrete };
}

function renderLocatableDiv(
  classToken: string,
  rmType: string,
  structured: Record<string, unknown>,
  siblings: Record<string, unknown>,
  ctx: XhtmlRenderCtx,
  parentType?: string,
  propertyName?: string,
): string {
  const fields = buildLocatableTitleFields(structured, ctx.letterMap);
  if (rmType === "COMPOSITION") {
    const territoryCode = extractCompositionTerritoryCode(siblings.territory);
    if (territoryCode) fields.territory = territoryCode;
  }
  const titleBody = formatLocatableTitle(fields, ctx.titleVariant);
  const name = locatableName(structured, ctx.letterMap);
  const headingTag = HEADING_BY_TYPE[rmType];
  const heading = headingTag
    ? `<${headingTag}>${escapeXmlText(name)}</${headingTag}>`
    : "";
  const nameSpan = !headingTag && name
    ? `<span>${escapeXmlText(name)}</span>`
    : "";
  assertSafeTagName(headingTag || "div");
  const titleAttr = composeTitleAttr(
    titleBody,
    propertyName,
    parentType,
    rmType,
    ctx.propertyMode,
  );
  const langAttr = langAttrFromSiblings(rmType, siblings);
  const childHtml = renderChildren(siblings, rmType, ctx);
  const classAttr = formatClassAttr(classToken);
  return withPropertyComment(
    `<div ${classAttr}${titleAttr}${langAttr}>${heading}${nameSpan}${childHtml}</div>`,
    propertyName,
    ctx.propertyMode,
  );
}

function renderZipehrNode(
  node: unknown,
  parentType: string | undefined,
  propertyName: string | undefined,
  ctx: XhtmlRenderCtx,
): string {
  if (node == null) return "";
  const { letterMap, reverseMap } = ctx;

  if (Array.isArray(node)) {
    return node.map((item) =>
      renderZipehrNode(item, parentType, propertyName, ctx)
    ).join("");
  }

  if (typeof node !== "object") {
    const expectedType = inferrablePropertyType(parentType, propertyName);
    if (expectedType) {
      const classToken = classFromRmType(expectedType, letterMap) ??
        expectedType;
      return renderValueSpan(
        expectedType,
        classToken,
        node,
        ctx,
        parentType,
        propertyName,
      );
    }
    if (parentType && propertyName) {
      const primType = defaultPropertyType(parentType, propertyName) ??
        (typeof node === "boolean"
          ? "Boolean"
          : typeof node === "number"
          ? (Number.isInteger(node) ? "Integer" : "Real")
          : "String");
      const classToken = classFromRmType(primType, letterMap);
      if (classToken) {
        const titleBody = formatTitleWithProperty(propertyName, "", true);
        const titleAttr = ` title="${escapeXmlAttr(titleBody)}"`;
        return withPropertyComment(
          `<span ${formatClassAttr(classToken)}${titleAttr}>${escapeXmlText(String(node))}</span>`,
          propertyName,
          ctx.propertyMode,
        );
      }
    }
    return escapeXmlText(String(node));
  }

  const obj = node as Record<string, unknown>;
  const symbolKeys = Object.keys(obj).filter((k) =>
    k !== "_" && isClassTokenKey(k, reverseMap)
  );
  // Literal RM type names (`EVENT`) have no letter-code key of their own.
  const literalRmTypeKeys = Object.keys(obj).filter((k) =>
    k !== "_" &&
    !isClassTokenKey(k, reverseMap) &&
    classFromRmType(k, letterMap) != null
  );

  // ELEMENT fold: { E: {na, id}, q: "85|kg|" }
  const locatableKeys = [...symbolKeys, ...literalRmTypeKeys].filter((k) =>
    isLocatableStructuredObject(obj[k], letterMap)
  );
  if (locatableKeys.length === 1) {
    const locKey = locatableKeys[0];
    const rmType = rmTypeFromClass(locKey, reverseMap) ?? locKey;
    if (rmType === "ELEMENT") {
      const structured = obj[locKey] as Record<string, unknown>;
      const title = formatLocatableTitle(
        buildLocatableTitleFields(structured, letterMap),
        ctx.titleVariant,
      );
      const label = locatableName(structured, letterMap);
      let valueHtml = "";
      const directValueKey = symbolKeys.find((k) => k !== locKey);
      if (directValueKey) {
        const valueRm = rmTypeFromClass(directValueKey, reverseMap) ??
          directValueKey;
        valueHtml = renderValueSpan(
          valueRm,
          directValueKey,
          obj[directValueKey],
          ctx,
          rmType,
          "value",
        );
      } else if (obj.value && typeof obj.value === "object") {
        const valueObj = obj.value as Record<string, unknown>;
        const innerKeys = Object.keys(valueObj).filter((k) =>
          isClassTokenKey(k, reverseMap)
        );
        if (innerKeys.length === 1) {
          const innerKey = innerKeys[0];
          const valueRm = rmTypeFromClass(innerKey, reverseMap) ?? innerKey;
          valueHtml = renderValueSpan(
            valueRm,
            innerKey,
            valueObj[innerKey],
            ctx,
            rmType,
            "value",
          );
        } else if (
          Object.keys(valueObj).length > 0 &&
          !Object.prototype.hasOwnProperty.call(valueObj, "_type")
        ) {
          const innerKey = innerKeys[0] ?? Object.keys(valueObj)[0];
          const valueRm = rmTypeFromClass(innerKey, reverseMap) ?? innerKey;
          valueHtml = renderValueSpan(
            valueRm,
            innerKey,
            valueObj[innerKey],
            ctx,
            rmType,
            "value",
          );
        }
      }
      const consumed = new Set(
        [locKey, "value", directValueKey].filter(Boolean),
      );
      const otherChildren = renderChildren(
        Object.fromEntries(
          Object.entries(obj).filter(([k]) => !consumed.has(k) && k !== "_"),
        ),
        rmType,
        ctx,
      );
      const titleAttr = composeTitleAttr(
        title,
        propertyName,
        parentType,
        rmType,
        ctx.propertyMode,
      );
      const classAttr = formatClassAttr("E");
      return withPropertyComment(
        `<div ${classAttr}${titleAttr}><span>${escapeXmlText(label)}</span>${valueHtml}${otherChildren}</div>`,
        propertyName,
        ctx.propertyMode,
      );
    }

    const siblings = Object.fromEntries(
      Object.entries(obj).filter(([k]) => k !== locKey && k !== "_"),
    );
    const resolved = resolveXhtmlTypeToken(
      locKey,
      letterMap,
      reverseMap,
      siblings,
    );
    if (!resolved) {
      throw new UnsupportedZipehrXhtmlTypeError(locKey);
    }
    return renderLocatableDiv(
      resolved.classToken,
      resolved.rmType,
      obj[locKey] as Record<string, unknown>,
      siblings,
      ctx,
      parentType,
      propertyName,
    );
  }

  // Type marker object: { _: "HI", events: [...] } — `_` is a class token or
  // a literal RM type name (`EVENT`) that still needs a letter code.
  if (typeof obj._ === "string") {
    const rawToken = obj._;
    const childKeys = Object.keys(obj).filter((k) =>
      k !== "_" && k !== "_type"
    );
    if (
      !rmTypeFromClass(rawToken, reverseMap) &&
      !reverseMap.has(rawToken) &&
      childKeys.length === 1 &&
      childKeys[0] === "value"
    ) {
      const resolvedValue = resolveXhtmlTypeToken(
        rawToken,
        letterMap,
        reverseMap,
        obj,
      );
      const valueRm = resolvedValue?.rmType ??
        inferrablePropertyType(parentType, propertyName) ??
        rawToken;
      const valueClass = resolvedValue?.classToken ??
        classFromRmType(valueRm, letterMap) ?? rawToken;
      return renderValueSpan(
        valueRm,
        valueClass,
        obj.value,
        ctx,
        parentType,
        propertyName,
      );
    }
    const resolved = resolveXhtmlTypeToken(
      rawToken,
      letterMap,
      reverseMap,
      obj,
    );
    if (!resolved) {
      throw new UnsupportedZipehrXhtmlTypeError(rawToken);
    }
    const { classToken, rmType } = resolved;
    if (
      TECHNICAL_ID_TYPES.has(rmType) &&
      childKeys.length === 1 &&
      childKeys[0] === "value"
    ) {
      return renderValueSpan(
        rmType,
        classToken,
        obj.value,
        ctx,
        parentType,
        propertyName,
      );
    }
    const langAttr = langAttrFromSiblings(rmType, obj);
    const childHtml = renderChildren(obj, rmType, ctx);
    const titleAttr = composeTitleAttr(
      "",
      propertyName,
      parentType,
      rmType,
      ctx.propertyMode,
    );
    const classAttr = formatClassAttr(classToken);
    return withPropertyComment(
      `<div ${classAttr}${titleAttr}${langAttr}>${childHtml}</div>`,
      propertyName,
      ctx.propertyMode,
    );
  }

  // Single symbol wrapper with inner object (non-locatable)
  if (symbolKeys.length === 1 && typeof obj[symbolKeys[0]] === "object") {
    const symKey = symbolKeys[0];
    const rmType = rmTypeFromClass(symKey, reverseMap) ?? symKey;
    const inner = obj[symKey];
    if (inner && typeof inner === "object" && !Array.isArray(inner)) {
      const merged = {
        ...inner as Record<string, unknown>,
        ...Object.fromEntries(
          Object.entries(obj).filter(([k]) => k !== symKey && k !== "_"),
        ),
      };
      const langAttr = langAttrFromSiblings(rmType, merged);
      const childHtml = renderChildren(merged, rmType, ctx);
      const titleAttr = composeTitleAttr(
        "",
        propertyName,
        parentType,
        rmType,
        ctx.propertyMode,
      );
      const classAttr = formatClassAttr(symKey);
      return withPropertyComment(
        `<div ${classAttr}${titleAttr}${langAttr}>${childHtml}</div>`,
        propertyName,
        ctx.propertyMode,
      );
    }
  }

  // Leaf terse value wrapper: { q: "85|kg|" }
  if (symbolKeys.length === 1 && typeof obj[symbolKeys[0]] === "string") {
    const symKey = symbolKeys[0];
    const rmType = rmTypeFromClass(symKey, reverseMap) ?? symKey;
    return renderValueSpan(
      rmType,
      symKey,
      obj[symKey],
      ctx,
      parentType,
      propertyName,
    );
  }

  return renderChildren(obj, parentType, ctx);
}

function extractDocumentLang(
  canonical: Record<string, unknown>,
): string | undefined {
  return extractLanguageCode(canonical.language);
}

/** Serialize a letter-code ZipEHR object tree to an XHTML fragment. */
export function serializeZipehrPlainToXhtml(
  zipehrObj: unknown,
  options: XhtmlSerializeOptions = {},
): string {
  const letterMap = cachedSyncLetterMap();
  const reverseMap = getLetterCodeReverseMap(letterMap);
  const ctx: XhtmlRenderCtx = {
    letterMap,
    reverseMap,
    titleVariant: options.symbolVariant ?? "lettercode",
    propertyMode: options.propertyMode ?? "omit",
  };
  const lang = options.lang ??
    (zipehrObj && typeof zipehrObj === "object" && !Array.isArray(zipehrObj)
      ? extractLanguageCode((zipehrObj as Record<string, unknown>).language)
      : undefined) ??
    "en";
  const body = renderZipehrNode(zipehrObj, undefined, undefined, ctx);
  if (!body.replace(/\s/g, "")) {
    throw new Error("ZipEHR XHTML fragment has no non-whitespace content");
  }
  const root = `<div xmlns="http://www.w3.org/1999/xhtml" lang="${escapeXmlAttr(lang)}">${body}</div>`;
  const prettyPrint = options.prettyPrint !== false;
  return prettyPrint ? prettyPrintXhtml(root) : root;
}

let syncLetterMap: Record<string, string> | undefined;

function cachedSyncLetterMap(): Record<string, string> {
  if (!syncLetterMap) {
    throw new Error(
      "Letter code map not initialized; call serializeToXZipehr first or loadLetterCodeMap()",
    );
  }
  return syncLetterMap;
}

/** Initialize sync letter map cache (called by async entry points). */
export async function ensureLetterCodeMapLoaded(): Promise<
  Record<string, string>
> {
  syncLetterMap = await loadLetterCodeMap();
  return syncLetterMap;
}

/** Serialize canonical JSON to a ZipEHR XHTML fragment. */
export async function serializeCanonicalToXhtml(
  canonical: unknown,
  options: XhtmlSerializeOptions = {},
): Promise<string> {
  const letterMap = await ensureLetterCodeMapLoaded();
  const zipehrObj = convertObjectDirect(canonical, letterMap);
  const lang = options.lang ??
    (canonical && typeof canonical === "object" && !Array.isArray(canonical)
      ? extractDocumentLang(canonical as Record<string, unknown>)
      : undefined) ??
    "en";
  return serializeZipehrPlainToXhtml(zipehrObj, {
    ...options,
    lang,
  });
}

/** Wrap an XHTML fragment as a FHIR R4 `Narrative` object. */
export function wrapFhirNarrative(
  xhtmlFragment: string,
  status: "generated" | "extensions" | "additional" | "empty" = "generated",
): { status: string; div: string } {
  return { status, div: xhtmlFragment };
}

/** Build title fields from canonical LOCATABLE fields (for tests). */
export function buildLocatableTitleFromCanonical(
  nameStr: string,
  archetypeNodeId: string | null | undefined,
  archetypeDetails: unknown,
): LocatableTitleFields {
  const structured: Record<string, unknown> = {
    na: nameStr,
  };
  if (archetypeNodeId != null) structured.id = String(archetypeNodeId);
  const details = extractCompactArchetypeDetails(archetypeDetails);
  Object.assign(structured, details);
  const letterMap = syncLetterMap ?? {
    "LOCATABLE.name": "na",
    "LOCATABLE.archetype_node_id": "id",
    "ARCHETYPED.template_id": "te",
    "ARCHETYPED.archetype_id": "ar",
    "ARCHETYPED.rm_version": "rm",
  };
  return buildLocatableTitleFields(structured, letterMap);
}
