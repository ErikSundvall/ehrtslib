/**
 * RM Instance Generator
 *
 * Generates example RM instances from operational templates/archetypes.
 *
 * Mode semantics:
 * - minimal: mandatory RM attributes plus template nodes whose occurrence/cardinality lower bound is mandatory
 * - example: minimal plus every node mentioned in the operational template once
 * - maximal: every allowed template node, using a bounded sample for repeating nodes
 */

import * as openehr_am from "../am/openehr_am.ts";
import { resolveDvCodedTextValue } from "./coded_text_value.ts";
import { hasRmAttribute, isSubtypeOf } from "../meta/mod.ts";
import { resolveTemplateLanguage } from "./term_codes.ts";
import { parseTermBinding } from "./term_binding.ts";
import {
  openehrCodeMeaning,
  rmRequiredTerminology,
} from "../validation/rm_specification_validator.ts";
import {
  isPathArchetypeRef,
  lookupTermInBag,
  type OperationalTemplateWithTermScopes,
  resolveLocatableLabel,
  TERM_NAME_FALLBACK_NODE_ID_KEY,
  termScopeOf,
  type TermScopeMeta,
  termTablesByScope,
} from "./term_scope.ts";

type TermBindings = Record<string, Record<string, string>>;

type MultiplicityLike = {
  lower?: number;
  upper?: number;
  lower_unbounded?: boolean;
  upper_unbounded?: boolean;
  interval?: MultiplicityLike;
};

type TermBag = Record<string, { text?: unknown; description?: unknown }>;

type TermContext = {
  scope?: string;
  nameFallback?: string;
};

interface Bounds {
  min: number;
  max: number;
  unbounded: boolean;
}

/** Data value types whose mandatory attributes a template seldom constrains. */
const FILL_DEFAULTS_TYPES = new Set(["DV_MULTIMEDIA", "DV_PARSABLE", "DV_ORDINAL", "DV_SCALE"]);

/** Primitive RM types and an example value (ISO 8601 for dates and times). */
const PRIMITIVE_EXAMPLES: Record<string, unknown> = {
  STRING: undefined,
  INTEGER: 1,
  INTEGER64: 1,
  REAL: 1.0,
  DOUBLE: 1.0,
  BOOLEAN: true,
  DATE: "2026-01-01",
  TIME: "12:00:00",
  DATE_TIME: "2026-01-01T12:00:00",
  DURATION: "PT1H",
  ISO8601_DATE: "2026-01-01",
  ISO8601_TIME: "12:00:00",
  ISO8601_DATE_TIME: "2026-01-01T12:00:00",
  ISO8601_DURATION: "PT1H",
};

const MANDATORY_RM_ATTRIBUTES: Record<string, string[]> = {
  LOCATABLE: ["archetype_node_id", "name"],
  COMPOSITION: ["language", "territory", "category", "composer"],
  EVENT_CONTEXT: ["start_time", "setting"],
  ENTRY: ["language", "encoding", "subject"],
  OBSERVATION: ["data"],
  EVALUATION: ["data"],
  ADMIN_ENTRY: ["data"],
  INSTRUCTION: ["narrative"],
  ACTION: ["time", "ism_transition", "description"],
  ACTIVITY: ["description", "action_archetype_id"],
  HISTORY: ["origin", "events"],
  EVENT: ["time", "data"],
  POINT_EVENT: ["time", "data"],
  INTERVAL_EVENT: ["time", "data", "math_function"],
  CLUSTER: ["items"],
};

export type GenerationMode = "minimal" | "example" | "maximal";

export interface GeneratorConfig {
  mode?: GenerationMode;
  fillOptional?: boolean;
  maxDepth?: number;
  includeMandatoryRMAttributes?: boolean;
  /** Safety cap for unbounded or very high upper cardinalities in maximal mode. */
  maxGeneratedItems?: number;
  /** When set, overrides auto-detected template language for term lookups. */
  language?: string;
}

export class RMInstanceGenerator {
  private config: GeneratorConfig;
  private terms: TermBag = {};
  private archetypeTerms: Record<string, TermBag> = {};
  /** `term_bindings` (terminology → code → target) of the root archetype. */
  private rootBindings: TermBindings = {};
  /** `term_bindings` per inlined archetype scope (OPT `archetype_term_bindings`). */
  private scopedBindings: Record<string, TermBindings> = {};
  private language = "en";

  constructor(config?: GeneratorConfig) {
    this.config = {
      mode: "example",
      fillOptional: undefined,
      maxDepth: 50,
      includeMandatoryRMAttributes: true,
      maxGeneratedItems: 3,
      ...config,
    };
  }

  generate(
    template: openehr_am.OPERATIONAL_TEMPLATE | openehr_am.ARCHETYPE,
  ): any {
    if (!template.definition) {
      throw new Error("Template has no definition");
    }

    const override = this.config.language?.trim();
    this.language = override ? override : resolveTemplateLanguage(template);
    this.terms = this.collectTerms(template);
    this.archetypeTerms = this.collectArchetypeTerms(template);
    this.rootBindings = (template.ontology as { term_bindings?: TermBindings } | undefined)
      ?.term_bindings ?? {};
    this.scopedBindings = (template as { archetype_term_bindings?: Record<string, TermBindings> })
      .archetype_term_bindings ?? {};

    return this.generateFromCObject(template.definition, 0, "root", {});
  }

  private termContextFrom(
    cObject: openehr_am.C_OBJECT,
    parent?: TermContext,
  ): TermContext {
    const meta = cObject as TermScopeMeta;
    return {
      scope: termScopeOf(meta) ?? parent?.scope,
      // The fallback is only for the inlined archetype root whose template slot
      // node id (for example at0.2) has no local term. It must not leak to
      // descendants, otherwise every unresolved child inherits the parent name.
      nameFallback: meta[TERM_NAME_FALLBACK_NODE_ID_KEY],
    };
  }

  private generateFromCObject(
    cObject: openehr_am.C_OBJECT,
    depth: number,
    pathHint = "value",
    termContext: TermContext = {},
  ): any {
    if (depth > (this.config.maxDepth || 50)) return null;
    if (this.isObjectExcluded(cObject)) return null;

    const ctx = this.termContextFrom(cObject, termContext);

    if (cObject instanceof openehr_am.C_QUANTITY) {
      return this.generateQuantity(cObject);
    }
    if (cObject instanceof openehr_am.C_CODED_TEXT) {
      return this.generateCodedText(cObject);
    }
    if (cObject instanceof openehr_am.C_TERMINOLOGY_CODE) {
      return this.generateCodePhrase(cObject);
    }
    if (
      cObject instanceof openehr_am.C_PRIMITIVE_OBJECT ||
      cObject instanceof openehr_am.C_PRIMITIVE
    ) {
      return this.generatePrimitive(cObject, pathHint);
    }

    const rmType = cObject.rm_type_name ?? "ITEM_TREE";
    const isSlot = cObject instanceof openehr_am.ARCHETYPE_SLOT;
    const isComplex = cObject instanceof openehr_am.C_COMPLEX_OBJECT ||
      cObject instanceof openehr_am.C_ARCHETYPE_ROOT;
    const hasAttributes = isComplex &&
      ((cObject.attributes?.length ?? 0) > 0);

    if (!hasAttributes && rmType.startsWith("DV_")) {
      return this.generateDataValueByType(rmType, pathHint);
    }

    const instance: Record<string, unknown> = { _type: rmType };

    // Archetype roots carry the archetype id as their node id in RM instances
    // when they are OPT 1.4 roots; ADL2/Better slot-filled overlays and nested
    // templates keep their slot node id (#334).
    const archetypeRef =
      cObject instanceof openehr_am.C_ARCHETYPE_ROOT && isPathArchetypeRef(cObject)
        ? cObject.archetype_ref
        : undefined;
    // Only LOCATABLEs carry archetype_node_id (EVENT_CONTEXT, for example,
    // has a node id in the template but none in the RM).
    if (
      (archetypeRef || cObject.node_id) && !rmType.startsWith("DV_") &&
      isSubtypeOf(rmType, "LOCATABLE")
    ) {
      instance.archetype_node_id = archetypeRef ?? cObject.node_id;
      if (isSubtypeOf(rmType, "LOCATABLE")) {
        const label = this.locatableLabel(cObject, ctx);
        if (label) instance.name = this.dvText(label);
      }
    }

    if (isComplex) {
      this.generateAttributes(instance, cObject, depth, ctx);
      if (rmType === "DV_CODED_TEXT" && instance.value === undefined) {
        // DV_TEXT.value is mandatory; templates constrain only defining_code.
        instance.value = this.codedTextValue(instance.defining_code, ctx);
      }
      if (FILL_DEFAULTS_TYPES.has(rmType)) {
        const defaults = this.generateDataValueByType(rmType, pathHint);
        for (const [k, v] of Object.entries(defaults)) instance[k] ??= v;
      }
      if (rmType === "DV_TEXT" && instance.value === undefined) {
        const nodeId = cObject.node_id;
        instance.value = (nodeId
          ? this.termText(nodeId, ctx.scope)
          : undefined) ?? this.exampleText(pathHint);
      }
    } else if (!isSlot) {
      return this.generateDataValueByType(rmType, pathHint);
    }

    return instance;
  }

  private generateAttributes(
    instance: Record<string, unknown>,
    cObject: openehr_am.C_COMPLEX_OBJECT,
    depth: number,
    termContext: TermContext,
  ): void {
    const generatedAttributes = new Set<string>();

    for (const cAttribute of cObject.attributes ?? []) {
      const attrName = cAttribute.rm_attribute_name;
      if (!attrName || this.isAttributeExcluded(cAttribute)) continue;
      // Templates sometimes constrain attributes the RM type does not have
      // (`ISM_TRANSITION.name`, `DV_PROPORTION.is_integral`); data cannot carry them.
      if (!hasRmAttribute(cObject.rm_type_name, attrName)) continue;

      const value = this.generateAttributeValue(cAttribute, depth, termContext);
      if (value === undefined) continue;

      const required = rmRequiredTerminology(cObject.rm_type_name, attrName);
      if (required) this.applyBoundCode(value, required, termContext.scope);
      instance[attrName] = value;
      generatedAttributes.add(attrName);
    }

    if (this.config.includeMandatoryRMAttributes) {
      this.addMandatoryRMAttributes(
        instance,
        cObject.rm_type_name || "",
        generatedAttributes,
        cObject.node_id,
        termContext,
      );
    }

    if (
      cObject.rm_type_name === "ACTION" && instance.ism_transition === undefined
    ) {
      const ismAttr = cObject.attributes?.find((a) =>
        a.rm_attribute_name === "ism_transition"
      );
      const ismChild = (ismAttr as { children?: openehr_am.C_OBJECT[] })
        ?.children?.[0];
      instance.ism_transition = ismChild
        ? this.generateFromCObject(ismChild, depth + 1, "ism_transition", termContext)
        : this.generateDefaultValue(
          "ACTION",
          "ism_transition",
          cObject.node_id,
          termContext,
        );
    }
  }

  private generateAttributeValue(
    cAttribute: openehr_am.C_ATTRIBUTE,
    depth: number,
    termContext: TermContext,
  ): any {
    const attrName = cAttribute.rm_attribute_name || "attribute";
    const children = (cAttribute as { children?: openehr_am.C_OBJECT[] })
      .children ?? [];
    const allowedChildren = children.filter((child) =>
      !this.isObjectExcluded(child)
    );
    const requiredChildren = allowedChildren.filter((child) =>
      this.isObjectRequired(child)
    );
    const attrBounds = this.attributeBounds(cAttribute);
    const hasMandatoryDescendant = allowedChildren.some((child) =>
      this.hasMandatoryDescendant(child)
    );
    const isRequired = attrBounds.min > 0 || requiredChildren.length > 0 ||
      hasMandatoryDescendant;
    const shouldFillOptional = this.shouldFillOptional(cAttribute);

    if (!isRequired && !shouldFillOptional) return undefined;
    if (!allowedChildren.length) {
      return this.generateDefaultValue("", attrName, undefined, termContext);
    }

    if (!(cAttribute instanceof openehr_am.C_MULTIPLE_ATTRIBUTE)) {
      const child = requiredChildren[0] ?? allowedChildren[0];
      return this.generateFromCObject(child, depth + 1, attrName, termContext);
    }

    const selected = this.selectChildrenForMultipleAttribute(
      allowedChildren,
      requiredChildren,
      attrBounds,
    );
    if (!selected.length && attrBounds.min === 0) return undefined;

    const values: any[] = [];
    for (const child of selected) {
      const count = this.objectItemCount(child);
      for (let i = 0; i < count; i++) {
        const childInstance = this.generateFromCObject(
          child,
          depth + 1,
          `${attrName}[${values.length}]`,
          termContext,
        );
        if (childInstance !== null && childInstance !== undefined) {
          values.push(childInstance);
        }
      }
    }

    if (this.config.mode === "maximal" && selected.length) {
      const targetCount = this.maxAllowedSample(attrBounds);
      let index = 0;
      while (values.length < targetCount) {
        const child = selected[index % selected.length];
        const childInstance = this.generateFromCObject(
          child,
          depth + 1,
          `${attrName}[${values.length}]`,
          termContext,
        );
        if (childInstance === null || childInstance === undefined) break;
        values.push(childInstance);
        index++;
      }
    }

    while (values.length < attrBounds.min && allowedChildren.length) {
      const child = allowedChildren[values.length % allowedChildren.length];
      const childInstance = this.generateFromCObject(
        child,
        depth + 1,
        `${attrName}[${values.length}]`,
        termContext,
      );
      if (childInstance === null || childInstance === undefined) break;
      values.push(childInstance);
    }

    return values;
  }

  private addMandatoryRMAttributes(
    instance: Record<string, unknown>,
    rmTypeName: string,
    generatedAttributes: Set<string>,
    nodeId: string | undefined,
    termContext: TermContext,
  ): void {
    for (const attrName of this.mandatoryAttributesFor(rmTypeName)) {
      if (
        generatedAttributes.has(attrName) || instance[attrName] !== undefined
      ) {
        continue;
      }
      instance[attrName] = this.generateDefaultValue(
        rmTypeName,
        attrName,
        nodeId,
        termContext,
      );
    }
  }

  private mandatoryAttributesFor(rmTypeName: string): string[] {
    const attrs = new Set<string>();
    if (isSubtypeOf(rmTypeName, "LOCATABLE")) {
      for (const attr of MANDATORY_RM_ATTRIBUTES.LOCATABLE) attrs.add(attr);
    }
    if (isSubtypeOf(rmTypeName, "ENTRY")) {
      for (const attr of MANDATORY_RM_ATTRIBUTES.ENTRY) attrs.add(attr);
    }
    for (const attr of MANDATORY_RM_ATTRIBUTES[rmTypeName] ?? []) {
      attrs.add(attr);
    }
    return [...attrs];
  }

  private generateDefaultValue(
    rmTypeName: string,
    attrName: string,
    nodeId?: string,
    termContext: TermContext = {},
  ): any {
    switch (attrName) {
      case "archetype_node_id":
        return nodeId ?? "at0000";
      case "name":
        return this.dvText(
          this.locatableLabelFromIds(
            nodeId,
            termContext.nameFallback,
            rmTypeName,
            termContext.scope,
          ),
        );
      case "language":
        return this.codePhrase("ISO_639-1", this.language);
      case "territory":
        return this.codePhrase("ISO_3166-1", "US");
      case "encoding":
        return this.codePhrase("IANA_character-sets", "UTF-8");
      case "category":
        return this.dvCodedText("event", "openehr", "433");
      case "composer":
        return { _type: "PARTY_IDENTIFIED", name: "Generated example" };
      case "subject":
        return { _type: "PARTY_SELF" };
      case "time":
      case "origin":
      case "start_time":
        return this.dvDateTime();
      case "setting":
        return this.dvCodedText("other care", "openehr", "238");
      case "math_function":
        return this.dvCodedText("actual", "openehr", "640");
      case "narrative":
        return this.dvText("Generated instruction narrative");
      case "action_archetype_id":
        return "openEHR-EHR-ACTION.generated.v1";
      case "ism_transition":
        return {
          _type: "ISM_TRANSITION",
          current_state: this.dvCodedText("active", "openehr", "245"),
          transition: this.dvCodedText("initiate", "openehr", "535"),
          careflow_step: this.dvCodedText("start", "openehr", "271"),
        };
      case "description":
      case "data":
        return {
          _type: "ITEM_TREE",
          archetype_node_id: "at0001",
          name: this.dvText(
            this.locatableLabelFromIds(
              "at0001",
              undefined,
              "ITEM_TREE",
              termContext.scope,
            ),
          ),
          items: [],
        };
      case "content":
      case "events":
      case "items":
        return [];
      case "value":
        return this.dvText("Example value");
      default:
        if (attrName.endsWith("time")) return this.dvDateTime();
        return null;
    }
  }

  private shouldFillOptional(_cAttribute: openehr_am.C_ATTRIBUTE): boolean {
    if (typeof this.config.fillOptional === "boolean") {
      return this.config.fillOptional;
    }
    return this.config.mode !== "minimal";
  }

  private selectChildrenForMultipleAttribute(
    allowedChildren: openehr_am.C_OBJECT[],
    requiredChildren: openehr_am.C_OBJECT[],
    attrBounds: Bounds,
  ): openehr_am.C_OBJECT[] {
    if (this.config.mode === "minimal" && this.config.fillOptional !== true) {
      if (requiredChildren.length) return requiredChildren;
      if (attrBounds.min > 0) return allowedChildren.slice(0, attrBounds.min);
      return [];
    }
    return allowedChildren;
  }

  private objectItemCount(child: openehr_am.C_OBJECT): number {
    const bounds = this.objectBounds(child);
    if (this.config.mode === "maximal") return this.maxAllowedSample(bounds);
    return Math.max(bounds.min, 1);
  }

  private attributeBounds(cAttribute: openehr_am.C_ATTRIBUTE): Bounds {
    const existence =
      (cAttribute as { existence?: MultiplicityLike }).existence;
    const existenceBounds = this.boundsFromMultiplicity(existence, 0, 1);

    if (cAttribute instanceof openehr_am.C_MULTIPLE_ATTRIBUTE) {
      const cardinality =
        (cAttribute as { cardinality?: { interval?: MultiplicityLike } })
          .cardinality;
      const cardBounds = this.boundsFromMultiplicity(
        cardinality?.interval,
        0,
        1,
      );
      return {
        min: Math.max(existenceBounds.min, cardBounds.min),
        max: cardBounds.max,
        unbounded: cardBounds.unbounded,
      };
    }

    return existenceBounds;
  }

  private objectBounds(cObject: openehr_am.C_OBJECT): Bounds {
    return this.boundsFromMultiplicity(
      cObject.occurrences as MultiplicityLike | undefined,
      1,
      1,
    );
  }

  private boundsFromMultiplicity(
    multiplicity: MultiplicityLike | undefined,
    defaultMin: number,
    defaultMax: number,
  ): Bounds {
    const interval = multiplicity?.interval ?? multiplicity;
    if (!interval) {
      return { min: defaultMin, max: defaultMax, unbounded: false };
    }
    const lower = interval.lower_unbounded ? 0 : (interval.lower ?? defaultMin);
    const unbounded = interval.upper_unbounded === true;
    const upper = unbounded ? -1 : (interval.upper ?? defaultMax);
    return {
      min: Math.max(0, Number(lower)),
      max: upper < 0 ? -1 : Math.max(0, Number(upper)),
      unbounded,
    };
  }

  private isObjectRequired(cObject: openehr_am.C_OBJECT): boolean {
    return this.objectBounds(cObject).min > 0;
  }

  private hasMandatoryDescendant(cObject: openehr_am.C_OBJECT): boolean {
    if (this.isObjectRequired(cObject)) return true;
    if (
      !(cObject instanceof openehr_am.C_COMPLEX_OBJECT) &&
      !(cObject instanceof openehr_am.C_ARCHETYPE_ROOT)
    ) {
      return false;
    }
    for (const cAttribute of cObject.attributes ?? []) {
      if (this.isAttributeExcluded(cAttribute)) continue;
      const children = (cAttribute as { children?: openehr_am.C_OBJECT[] })
        .children ?? [];
      for (const child of children) {
        if (this.isObjectExcluded(child)) continue;
        if (
          this.isObjectRequired(child) || this.hasMandatoryDescendant(child)
        ) {
          return true;
        }
      }
    }
    return false;
  }

  private isObjectExcluded(cObject: openehr_am.C_OBJECT): boolean {
    const bounds = this.objectBounds(cObject);
    return !bounds.unbounded && bounds.max === 0;
  }

  private isAttributeExcluded(cAttribute: openehr_am.C_ATTRIBUTE): boolean {
    const bounds = this.attributeBounds(cAttribute);
    return !bounds.unbounded && bounds.max === 0;
  }

  private maxAllowedSample(bounds: Bounds): number {
    const configured = this.config.maxGeneratedItems ?? 3;
    if (bounds.unbounded || bounds.max < 0) {
      return Math.max(bounds.min, Math.min(2, configured));
    }
    return Math.max(bounds.min, Math.min(bounds.max, configured));
  }

  private generateQuantity(cObject: openehr_am.C_QUANTITY): any {
    const assumed = cObject.assumed_value as
      | { magnitude?: number; units?: string }
      | undefined;
    const item =
      ((cObject as { list?: Array<{ units?: string }> }).list ?? [])[0];
    return {
      _type: "DV_QUANTITY",
      magnitude: assumed?.magnitude ?? 1,
      units: assumed?.units ?? item?.units ?? "1",
    };
  }

  private generateCodedText(cObject: openehr_am.C_CODED_TEXT): any {
    const code = ((cObject as { code_list?: string[] }).code_list ?? [])[0] ??
      (cObject as { constraint?: string }).constraint ??
      cObject.node_id;
    const scope = termScopeOf(cObject);
    return this.dvCodedText(
      this.termText(code, scope) ?? "Generated coded value",
      (cObject as { terminology?: string }).terminology ?? "local",
      code && !code.startsWith("id") ? code : "at0000",
    );
  }

  private generateCodePhrase(cObject: openehr_am.C_TERMINOLOGY_CODE): any {
    const codes = (cObject as { code_list?: string[] }).code_list;
    const code = cObject.default_value?.code_string ??
      cObject.assumed_value?.code_string ??
      // An ac-code names a value set; the instance holds one of its members.
      (cObject.constraint && !(/^ac\d/.test(cObject.constraint) && codes?.length)
        ? cObject.constraint
        : undefined) ??
      codes?.[0] ??
      ((cObject as { terminology_id?: string }).terminology_id === "IANA_media-types"
        ? "text/plain"
        : "at0000");
    const terminology =
      (cObject as { terminology_id?: string }).terminology_id ??
        (typeof cObject.default_value?.terminology_id === "string"
          ? cObject.default_value.terminology_id
          : undefined) ??
        (typeof cObject.assumed_value?.terminology_id === "string"
          ? cObject.assumed_value.terminology_id
          : undefined) ??
        (code.startsWith("at") || code.startsWith("id") ? "local" : "openehr");
    return this.codePhrase(terminology, code);
  }

  private generatePrimitive(
    cObject: openehr_am.C_PRIMITIVE_OBJECT | openehr_am.C_PRIMITIVE,
    pathHint: string,
  ): any {
    // OPT XML wraps C_STRING / C_INTEGER / … in C_PRIMITIVE_OBJECT.item.
    const item = (cObject as { item?: unknown }).item;
    if (
      item instanceof openehr_am.C_STRING || item instanceof openehr_am.C_BOOLEAN ||
      item instanceof openehr_am.C_INTEGER || item instanceof openehr_am.C_REAL
    ) {
      return this.generatePrimitive(item, pathHint);
    }
    if (cObject instanceof openehr_am.C_STRING) {
      const values = (cObject as { list?: string[] }).list;
      return cObject.assumed_value?.value ?? values?.[0] ??
        this.exampleText(pathHint);
    }
    if (cObject instanceof openehr_am.C_BOOLEAN) {
      if (cObject.true_valid === false && cObject.false_valid !== false) {
        return false;
      }
      return true;
    }
    if (cObject instanceof openehr_am.C_INTEGER) return 1;
    if (cObject instanceof openehr_am.C_REAL) return 1.0;
    const rmType = "rm_type_name" in cObject
      ? (cObject.rm_type_name ?? "")
      : "";
    if (rmType === "DURATION") return durationWithinRange(cObject) ?? "PT1H";
    return this.generateDataValueByType(rmType, pathHint);
  }

  private generateDataValueByType(rmType: string, pathHint: string): any {
    switch (rmType) {
      case "DV_TEXT":
        return this.dvText(this.exampleText(pathHint));
      case "DV_CODED_TEXT":
        return this.dvCodedText("Generated coded value", "local", "at0000");
      case "DV_QUANTITY":
        return { _type: "DV_QUANTITY", magnitude: 1, units: "1" };
      case "DV_COUNT":
        return { _type: "DV_COUNT", magnitude: 1 };
      case "DV_PROPORTION":
        return {
          _type: "DV_PROPORTION",
          numerator: 1,
          denominator: 1,
          type: 1,
        };
      case "DV_DATE":
        return { _type: "DV_DATE", value: "2026-01-01" };
      case "DV_TIME":
        return { _type: "DV_TIME", value: "12:00:00" };
      case "DV_DATE_TIME":
        return this.dvDateTime();
      case "DV_DURATION":
        return { _type: "DV_DURATION", value: "PT1H" };
      case "DV_BOOLEAN":
        return { _type: "DV_BOOLEAN", value: true };
      case "DV_URI":
        return { _type: "DV_URI", value: "https://example.org" };
      case "DV_EHR_URI":
        return { _type: "DV_EHR_URI", value: "ehr://example" };
      case "DV_IDENTIFIER":
        return {
          _type: "DV_IDENTIFIER",
          issuer: "example",
          assigner: "example",
          id: "example-id",
          type: "example",
        };
      case "DV_MULTIMEDIA":
        return {
          _type: "DV_MULTIMEDIA",
          media_type: this.codePhrase("IANA_media-types", "text/plain"),
          size: 0,
          uri: { _type: "DV_URI", value: "https://example.org/media" },
        };
      case "DV_PARSABLE":
        return { _type: "DV_PARSABLE", value: this.exampleText(pathHint), formalism: "text/plain" };
      case "DV_ORDINAL":
      case "DV_SCALE":
        return {
          _type: rmType,
          value: 1,
          symbol: this.dvCodedText("Example", "local", "at0000"),
        };
      case "CODE_PHRASE":
        return this.codePhrase("local", "at0000");
      default: {
        const key = rmType.toUpperCase();
        if (key in PRIMITIVE_EXAMPLES) {
          return PRIMITIVE_EXAMPLES[key] ?? this.exampleText(pathHint);
        }
        if (rmType.startsWith("DV_") || !rmType) {
          return { _type: rmType || "DV_TEXT", value: this.exampleText(pathHint) };
        }
        return { _type: rmType };
      }
    }
  }

  private collectTerms(
    template: openehr_am.OPERATIONAL_TEMPLATE | openehr_am.ARCHETYPE,
  ): TermBag {
    const ontology = template.ontology as
      | { term_definitions?: Record<string, TermBag> }
      | undefined;
    const defs = ontology?.term_definitions ?? {};
    return defs[this.language] ?? defs.en ?? Object.values(defs)[0] ?? {};
  }

  private collectArchetypeTerms(
    template: openehr_am.OPERATIONAL_TEMPLATE | openehr_am.ARCHETYPE,
  ): Record<string, TermBag> {
    const index = termTablesByScope(
      template as OperationalTemplateWithTermScopes,
    );
    const out: Record<string, TermBag> = {};
    for (const [archId, table] of Object.entries(index)) {
      out[archId] = table[this.language] ?? table.en ??
        Object.values(table)[0] ?? {};
    }
    return out;
  }

  private locatableLabel(
    cObject: openehr_am.C_OBJECT,
    termContext: TermContext = {},
  ): string {
    const meta = cObject as TermScopeMeta;
    return this.locatableLabelFromIds(
      cObject.node_id,
      meta[TERM_NAME_FALLBACK_NODE_ID_KEY] ?? termContext.nameFallback,
      cObject.rm_type_name ?? "",
      termScopeOf(meta) ?? termContext.scope,
    );
  }

  private locatableLabelFromIds(
    nodeId: string | undefined,
    nameFallbackNodeId: string | undefined,
    rmTypeName: string,
    archetypeScope?: string,
  ): string {
    return resolveLocatableLabel(
      nodeId,
      nameFallbackNodeId,
      this.terms,
      this.archetypeTerms,
      archetypeScope,
    ) ?? this.readableRmType(rmTypeName);
  }

  private termText(code?: string, archetypeScope?: string): string | undefined {
    if (!code) return undefined;
    const bags: TermBag[] = [];
    if (archetypeScope && this.archetypeTerms[archetypeScope]) {
      bags.push(this.archetypeTerms[archetypeScope]);
    }
    bags.push(this.terms);
    for (const bag of bags) {
      const text = lookupTermInBag(bag, code);
      if (text) return text;
    }
    return undefined;
  }

  private codedTextValue(definingCode: unknown, ctx: TermContext): string {
    const code = (definingCode as { code_string?: string } | undefined)
      ?.code_string;
    return resolveDvCodedTextValue(
      definingCode as Record<string, unknown>,
      { archetypeTerm: this.termText(code, ctx.scope) },
    );
  }

  private readableRmType(rmType: string): string {
    return rmType
      .toLowerCase()
      .split("_")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  }

  private exampleText(pathHint: string): string {
    const leaf = pathHint.split(/[.[\]]/).filter(Boolean).pop() ?? "value";
    return `Example ${leaf.replace(/_/g, " ")}`;
  }

  private dvText(value: string): any {
    return { _type: "DV_TEXT", value };
  }

  private dvCodedText(value: string, terminology: string, code: string): any {
    return {
      _type: "DV_CODED_TEXT",
      value,
      defining_code: this.codePhrase(terminology, code),
    };
  }

  /**
   * The RM requires `terminology` here (`COMPOSITION.category` is openEHR), but
   * the archetype may constrain the attribute to a local value code bound to
   * that terminology (`[at9000]` with at9000 → openehr::433). Write the bound
   * code, which is what valid data carries.
   */
  private applyBoundCode(
    value: unknown,
    terminology: string,
    scope: string | undefined,
  ): void {
    const coded = value as {
      _type?: string;
      value?: string;
      defining_code?: { terminology_id?: { value?: string }; code_string?: string };
    } | null;
    const phrase = coded?.defining_code;
    if (!coded || coded._type !== "DV_CODED_TEXT" || !phrase?.code_string) return;
    if (phrase.terminology_id?.value === terminology) return;
    const local = phrase.code_string;
    const target = (scope ? this.scopedBindings[scope]?.[terminology]?.[local] : undefined) ??
      this.rootBindings[terminology]?.[local];
    if (typeof target !== "string") return;
    const bound = parseTermBinding(terminology, target).binding;
    if (!bound || bound.terminology !== terminology) return;
    coded.defining_code = this.codePhrase(terminology, bound.code);
    if (terminology === "openehr") {
      coded.value = openehrCodeMeaning(bound.code) ?? coded.value;
    }
  }

  private codePhrase(terminology: string, code: string): any {
    return {
      _type: "CODE_PHRASE",
      terminology_id: { value: terminology },
      code_string: code,
    };
  }

  private dvDateTime(): any {
    return { _type: "DV_DATE_TIME", value: "2026-01-01T12:00:00Z" };
  }
}

function termLabel(val: unknown): string | undefined {
  if (typeof val === "string" && val && val !== "[object Object]") return val;
  if (val && typeof val === "object") {
    const o = val as Record<string, unknown>;
    return termLabel(o.value) ?? termLabel(o.text) ?? termLabel(o["#text"]);
  }
  return undefined;
}

/**
 * A duration that satisfies the constraint's range (legacy OPT wraps C_DURATION
 * in `C_PRIMITIVE_OBJECT.item`): the lower bound when included, else the upper.
 */
function durationWithinRange(cObject: unknown): string | undefined {
  const c = cObject as {
    range?: unknown;
    constraint?: unknown;
    item?: { range?: unknown };
  };
  const raw = c.item?.range ?? c.range ??
    (Array.isArray(c.constraint) ? c.constraint[0] : c.constraint);
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as {
    lower?: unknown;
    upper?: unknown;
    lower_included?: boolean;
    upper_included?: boolean;
  };
  if (typeof r.lower === "string" && r.lower_included !== false) return r.lower;
  if (typeof r.upper === "string" && r.upper_included !== false) return r.upper;
  return undefined;
}
