/**
 * cADL (Constraint ADL) Parser
 *
 * Parses the definition section of ADL2 files.
 * Based on cadl.g4 grammar from openEHR/archie.
 */

import {
  isDurationConstraint,
  parseDurationConstraint,
  parseDurationPatternConstraint,
} from "./adl_primitive_literals.ts";
import { Token, TokenType } from "./adl2_tokenizer.ts";
import * as openehr_am from "../am/openehr_am.ts";
import * as openehr_base from "../base/openehr_base.ts";
import { attributesFor } from "../meta/mod.ts";
import type { QuantityItemInterval } from "./legacy/xml_aom_mapper.ts";
import {
  copyAttributeTuples,
  isQuantityTupleColumns,
  ordinalListFromTuple,
  quantityItemsFromTuple,
  scaleListFromTuple,
  syncDomainListsFromAttributeTuples,
  tupleColumnNames,
} from "./attribute_tuple_support.ts";

/**
 * ADL2 constraint strength keywords, indexed by their AOM2
 * CONSTRAINT_STATUS value (required = 0 … example = 3).
 */
export const CONSTRAINT_STATUS_NAMES = ["required", "extensible", "preferred", "example"];

/**
 * cADL Parser for definition section
 */
export class CadlParser {
  private tokens: Token[];
  private position: number = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  /**
   * Parse root c_object (complex, use archetype, allow archetype).
   */
  parseComplexObject(): openehr_am.C_COMPLEX_OBJECT {
    const obj = this.isUseArchetype()
      ? this.parseCArchetypeRoot()
      : this.parseComplexObjectBody(new openehr_am.C_COMPLEX_OBJECT());
    this.skipComments();
    if (!this.isAtEnd() && this.peek().type !== TokenType.EOF) {
      throw this.error(
        `Unexpected token after definition: ${this.peek().value}`,
      );
    }
    return obj;
  }

  private parseComplexObjectBody(
    cObject: openehr_am.C_COMPLEX_OBJECT,
  ): openehr_am.C_COMPLEX_OBJECT {
    const typeId = this.consume(TokenType.IDENTIFIER, "Expected type identifier");
    if (!/^[A-Z]/.test(typeId.value)) {
      throw this.error(`Unexpected token: ${typeId.value}`);
    }
    cObject.rm_type_name = typeId.value;

    if (this.check(TokenType.LBRACKET)) {
      this.advance();
      const nodeIdToken = this.peek();
      if (
        nodeIdToken.type === TokenType.ID_CODE ||
        nodeIdToken.type === TokenType.AT_CODE
      ) {
        cObject.node_id = this.advance().value;
      } else {
        throw this.error("Expected node id code (id1, at0000, etc.)");
      }
      this.consume(TokenType.RBRACKET, "Expected ']' after node id");
    }

    if (this.check(TokenType.OCCURRENCES)) {
      this.parseOccurrences(cObject);
    }

    if (this.check(TokenType.MATCHES)) {
      this.advance();
      this.consume(TokenType.LBRACE, "Expected '{' after matches");

      while (!this.check(TokenType.RBRACE) && !this.isAtEnd()) {
        this.skipComments();
        if (this.check(TokenType.LBRACKET)) {
          const tuple = this.tryParseAttributeTuple();
          if (tuple) {
            if (!cObject.attribute_tuples) cObject.attribute_tuples = [];
            cObject.attribute_tuples.push(tuple);
            continue;
          }
          this.skipTupleAttribute();
          continue;
        }
        const posBefore = this.position;
        const attribute = this.parseAttribute();
        if (attribute) {
          if (!cObject.attributes) cObject.attributes = [];
          cObject.attributes.push(
            asRmContainer(attribute, cObject.rm_type_name),
          );
        } else if (this.position === posBefore) {
          this.rejectUnexpectedInMatches();
        }
      }

      this.consume(TokenType.RBRACE, "Expected '}' to close matches block");
    }

    if (cObject.rm_type_name === "DV_QUANTITY") {
      return this.reifyQuantity(cObject);
    }
    if (cObject.rm_type_name === "DV_ORDINAL") {
      return this.reifyOrdinal(cObject);
    }
    if (cObject.rm_type_name === "DV_SCALE") {
      return this.reifyScale(cObject);
    }
    syncDomainListsFromAttributeTuples(cObject);
    return cObject;
  }

  private parseCArchetypeRoot(): openehr_am.C_ARCHETYPE_ROOT {
    if (this.checkIdentifier("use_archetype")) {
      this.advance();
    } else {
      this.consumeKeyword("use");
      this.consumeKeyword("archetype");
    }
    const root = new openehr_am.C_ARCHETYPE_ROOT();
    return this.parseArchetypeRootTail(root);
  }

  private parseArchetypeRootTail(
    root: openehr_am.C_ARCHETYPE_ROOT,
  ): openehr_am.C_ARCHETYPE_ROOT {
    const typeId = this.consume(TokenType.IDENTIFIER, "Expected type identifier");
    root.rm_type_name = typeId.value;

    this.consume(TokenType.LBRACKET, "Expected '['");
    const nodeIdToken = this.peek();
    if (
      nodeIdToken.type === TokenType.ID_CODE ||
      nodeIdToken.type === TokenType.AT_CODE
    ) {
      root.node_id = this.advance().value;
    } else if (!this.check(TokenType.COMMA) && !this.check(TokenType.RBRACKET)) {
      throw this.error("Expected node id code (id1, at0000, etc.)");
    }

    if (this.check(TokenType.COMMA)) {
      this.advance();
      root.archetype_ref = this.consumeArchetypeRef();
    }

    this.consume(TokenType.RBRACKET, "Expected ']'");

    if (this.check(TokenType.OCCURRENCES)) {
      this.parseOccurrences(root);
    }

    if (this.check(TokenType.MATCHES)) {
      this.advance();
      this.consume(TokenType.LBRACE, "Expected '{'");
      while (!this.check(TokenType.RBRACE) && !this.isAtEnd()) {
        this.skipComments();
        if (this.check(TokenType.LBRACKET)) {
          const tuple = this.tryParseAttributeTuple();
          if (tuple) {
            if (!root.attribute_tuples) root.attribute_tuples = [];
            root.attribute_tuples.push(tuple);
            continue;
          }
          this.skipTupleAttribute();
          continue;
        }
        const posBefore = this.position;
        const attribute = this.parseAttribute();
        if (attribute) {
          if (!root.attributes) root.attributes = [];
          root.attributes.push(asRmContainer(attribute, root.rm_type_name));
        } else if (this.position === posBefore) {
          this.rejectUnexpectedInMatches();
        }
      }
      this.consume(TokenType.RBRACE, "Expected '}'");
    }

    syncDomainListsFromAttributeTuples(root);
    return root;
  }

  private isKeywordAttributeName(): boolean {
    const v = this.peek()?.value ?? "";
    if (!/^[a-z_][a-z0-9_]*$/.test(v)) return false;
    const next = this.peekAhead(1)?.type;
    return next === TokenType.MATCHES || next === TokenType.EXISTENCE ||
      next === TokenType.CARDINALITY;
  }

  /** ADL2 `use_archetype` (single token) or legacy `use archetype`. */
  private isUseArchetype(): boolean {
    if (this.checkIdentifier("use_archetype")) return true;
    return this.checkKeyword("use") &&
      this.peekAhead(1)?.value.toLowerCase() === "archetype";
  }

  private isAllowArchetype(): boolean {
    if (this.checkIdentifier("allow_archetype")) return true;
    return this.checkKeyword("allow") &&
      this.peekAhead(1)?.value.toLowerCase() === "archetype";
  }

  private checkIdentifier(name: string): boolean {
    return this.check(TokenType.IDENTIFIER) &&
      this.peek().value.toLowerCase() === name.toLowerCase();
  }

  private parseArchetypeSlotAsComplex(): openehr_am.ARCHETYPE_SLOT {
    if (this.checkIdentifier("allow_archetype")) {
      this.advance();
    } else {
      this.consumeKeyword("allow");
      this.consumeKeyword("archetype");
    }
    const slot = new openehr_am.ARCHETYPE_SLOT();
    const typeId = this.consume(TokenType.IDENTIFIER, "Expected type identifier");
    slot.rm_type_name = typeId.value;
    if (this.check(TokenType.LBRACKET)) {
      this.advance();
      const nodeIdToken = this.peek();
      if (
        nodeIdToken.type === TokenType.ID_CODE ||
        nodeIdToken.type === TokenType.AT_CODE
      ) {
        slot.node_id = this.advance().value;
      } else if (!this.check(TokenType.RBRACKET)) {
        throw this.error("Expected node id code (id1, at0000, etc.)");
      }
      this.consume(TokenType.RBRACKET, "Expected ']'");
    }

    if (this.check(TokenType.OCCURRENCES)) {
      this.parseOccurrences(slot);
    }

    if (this.check(TokenType.MATCHES)) {
      this.advance();
      this.consume(TokenType.LBRACE, "Expected '{'");
      while (!this.check(TokenType.RBRACE) && !this.isAtEnd()) {
        if (this.checkKeyword("include")) {
          this.parseIncludeExclude(slot, "includes");
        } else if (this.checkKeyword("exclude")) {
          this.parseIncludeExclude(slot, "excludes");
        } else {
          throw this.error(`Unexpected token in archetype slot: ${this.peek().value}`);
        }
      }
      this.consume(TokenType.RBRACE, "Expected '}'");
    }

    return slot;
  }

  private skipIncludeExcludeBlock(): void {
    this.advance();
    while (!this.check(TokenType.RBRACE) && !this.isAtEnd()) {
      if (this.check(TokenType.IDENTIFIER) && this.checkAhead(TokenType.MATCHES, 1)) {
        this.advance();
        if (this.check(TokenType.MATCHES)) this.advance();
        if (this.check(TokenType.LBRACE)) {
          this.advance();
          while (!this.check(TokenType.RBRACE) && !this.isAtEnd()) {
            this.advance();
          }
          if (this.check(TokenType.RBRACE)) this.advance();
        }
      } else {
        this.advance();
      }
    }
  }

  /**
   * A differential-path segment. Section keywords (`description`, `language`)
   * are RM attribute names inside a path; `matches` / `existence` /
   * `cardinality` / `occurrences` end the path.
   */
  private isDifferentialPathToken(): boolean {
    if (
      this.check(TokenType.SLASH) ||
      this.check(TokenType.IDENTIFIER) ||
      this.check(TokenType.LBRACKET) ||
      this.check(TokenType.RBRACKET) ||
      this.check(TokenType.ID_CODE) ||
      this.check(TokenType.AT_CODE) ||
      this.check(TokenType.AC_CODE) ||
      this.check(TokenType.DOT) ||
      this.check(TokenType.INTEGER)
    ) {
      return true;
    }
    const t = this.peek();
    if (
      !t ||
      t.type === TokenType.MATCHES ||
      t.type === TokenType.EXISTENCE ||
      t.type === TokenType.CARDINALITY ||
      t.type === TokenType.OCCURRENCES ||
      t.type === TokenType.EOF
    ) {
      return false;
    }
    return /^[A-Za-z_][A-Za-z0-9_]*$/.test(t.value);
  }

  /**
   * Specialised differential path attribute:
   *   /items[id6]/value matches { … }
   *   /activities[id2]/description[id10]/items[id63]/value matches { … }
   * Stored with rm_attribute_name equal to the path string.
   */
  private parsePathAttribute(): openehr_am.C_ATTRIBUTE {
    let path = "";
    while (this.isDifferentialPathToken()) {
      path += this.advance().value;
    }
    let attribute: openehr_am.C_ATTRIBUTE = new openehr_am.C_SINGLE_ATTRIBUTE();
    attribute.rm_attribute_name = path;

    if (this.check(TokenType.EXISTENCE)) {
      const existence = this.parseExistence();
      (attribute as { existence: openehr_base.Multiplicity_interval }).existence =
        existence;
    }
    if (this.check(TokenType.CARDINALITY)) {
      const card = this.parseCardinality();
      if (!(attribute instanceof openehr_am.C_MULTIPLE_ATTRIBUTE)) {
        const multi = new openehr_am.C_MULTIPLE_ATTRIBUTE();
        multi.rm_attribute_name = attribute.rm_attribute_name;
        (multi as { existence?: openehr_base.Multiplicity_interval }).existence =
          (attribute as { existence?: openehr_base.Multiplicity_interval })
            .existence;
        attribute = multi;
      }
      (attribute as openehr_am.C_MULTIPLE_ATTRIBUTE).cardinality = card;
    }
    if (this.check(TokenType.MATCHES)) {
      this.advance();
      this.consume(TokenType.LBRACE, "Expected '{' after matches in path attribute");
      while (!this.check(TokenType.RBRACE) && !this.isAtEnd()) {
        this.skipComments();
        while (this.check(TokenType.COMMA)) this.advance();
        if (this.check(TokenType.RBRACE)) break;
        const posBefore = this.position;
        if (this.isSiblingOrder()) {
          this.pushAttributeChild(attribute, this.parseOrderedChildObject());
          continue;
        }
        const termChild = this.tryParseTerminologyConstraint();
        if (termChild) {
          this.pushAttributeChild(attribute, termChild);
          continue;
        }
        const intervalChild = this.tryParseIntervalConstraint();
        if (intervalChild) {
          this.pushAttributeChild(attribute, intervalChild);
          this.maybeApplyAssumedValueSuffix(intervalChild);
          continue;
        }
        const regexChild = this.tryParseRegexConstraint();
        if (regexChild) {
          this.pushAttributeChild(attribute, regexChild);
          this.maybeApplyAssumedValueSuffix(regexChild);
          continue;
        }
        const stringChild = this.tryParseStringConstraint();
        if (stringChild) {
          this.pushAttributeChild(attribute, stringChild);
          this.maybeApplyAssumedValueSuffix(stringChild);
          continue;
        }
        const numChild = this.tryParseNumericConstraint();
        if (numChild) {
          this.pushAttributeChild(attribute, numChild);
          this.maybeApplyAssumedValueSuffix(numChild);
          continue;
        }
        const literalChild = this.tryParseLiteralPrimitiveConstraint();
        if (literalChild) {
          this.pushAttributeChild(attribute, literalChild);
          this.maybeApplyAssumedValueSuffix(literalChild);
          continue;
        }
        const child = this.parseChildObject();
        if (child) {
          this.pushAttributeChild(attribute, child);
        } else if (this.position === posBefore) {
          this.rejectUnexpectedInMatches();
        }
      }
      this.consume(TokenType.RBRACE, "Expected '}' to close path attribute matches");
    }
    return attribute;
  }

  private parseIncludeExclude(
    slot: openehr_am.ARCHETYPE_SLOT,
    field: "includes" | "excludes",
  ): void {
    this.advance(); // include | exclude
    const list = (slot as Record<string, openehr_am.ARCHETYPE_ID_CONSTRAINT[]>)[
      field
    ] ?? [];
    while (
      !this.check(TokenType.RBRACE) &&
      !this.checkKeyword("include") &&
      !this.checkKeyword("exclude") &&
      !this.isAtEnd()
    ) {
      this.skipComments();
      const constraint = new openehr_am.ARCHETYPE_ID_CONSTRAINT();
      const str = new openehr_am.C_STRING();
      // Archie / CKM form:
      //   archetype_id/value matches {/openEHR-EHR-CLUSTER\..+\.v1/}
      if (
        this.check(TokenType.IDENTIFIER) &&
        this.peek().value.toLowerCase() === "archetype_id"
      ) {
        this.advance(); // archetype_id
        if (this.check(TokenType.SLASH)) {
          this.advance();
          if (
            this.check(TokenType.IDENTIFIER) &&
            this.peek().value.toLowerCase() === "value"
          ) {
            this.advance();
          }
        }
        this.consume(TokenType.MATCHES, "Expected 'matches' after archetype_id/value");
        this.consume(TokenType.LBRACE, "Expected '{' after matches");
        if (this.check(TokenType.REGEX)) {
          str.pattern = this.advance().value;
        } else if (this.check(TokenType.STRING)) {
          str.pattern = this.advance().value;
        } else {
          throw this.error(
            "Expected archetype id regex or string constraint",
          );
        }
        this.consume(TokenType.RBRACE, "Expected '}' to close archetype id constraint");
      } else if (this.check(TokenType.REGEX)) {
        str.pattern = this.advance().value;
      } else if (this.check(TokenType.STRING)) {
        str.pattern = this.advance().value;
      } else if (this.check(TokenType.IDENTIFIER)) {
        str.pattern = this.advance().value;
      } else {
        throw this.error("Expected archetype id constraint");
      }
      constraint.constraint = str;
      list.push(constraint);
    }
    (slot as Record<string, openehr_am.ARCHETYPE_ID_CONSTRAINT[]>)[field] =
      list;
  }

  private consumeArchetypeRef(): string {
    if (this.check(TokenType.STRING)) {
      return this.advance().value;
    }
    const parts: string[] = [];
    let prev: Token | undefined;
    while (!this.check(TokenType.RBRACKET) && !this.isAtEnd()) {
      const t = this.peek();
      if (
        t.type === TokenType.IDENTIFIER ||
        t.type === TokenType.DOT ||
        t.type === TokenType.INTEGER ||
        t.type === TokenType.REAL ||
        t.type === TokenType.DOUBLE_COLON ||
        t.type === TokenType.MINUS ||
        t.type === TokenType.AT_CODE ||
        t.type === TokenType.AC_CODE ||
        t.type === TokenType.ID_CODE
      ) {
        const tok = this.advance();
        if (
          prev &&
          tok.line === prev.line &&
          tok.column > prev.column + prev.value.length
        ) {
          parts.push(" ");
        }
        parts.push(tok.value);
        prev = tok;
      } else {
        break;
      }
    }
    return parts.join("");
  }

  private parseAttribute(): openehr_am.C_ATTRIBUTE | null {
    this.skipComments();
    if (this.check(TokenType.RBRACE)) return null;
    // Specialised overlay paths may start with '/', e.g. /items[id6]/value
    if (this.check(TokenType.SLASH)) {
      return this.parsePathAttribute();
    }
    // `TYPE[id]` child objects are not RM attributes (`data`, `items`, …).
    if (
      this.check(TokenType.IDENTIFIER) &&
      this.checkAhead(TokenType.LBRACKET, 1)
    ) {
      return null;
    }
    // OPT2 / ADL 1.4 down-convert: `DV_CODED_TEXT occurrences matches {…}` (no node id).
    if (
      this.check(TokenType.IDENTIFIER) &&
      /^[A-Z]/.test(this.peek().value) &&
      this.peekAhead(1)?.type === TokenType.OCCURRENCES
    ) {
      return null;
    }
    if (
      this.isUseNode() || this.isUseArchetype() || this.isAllowArchetype()
    ) {
      return null;
    }
    // RM attribute names can collide with ADL section keywords, e.g.
    // ACTIVITY.description or ENTRY.language; accept any word token that is
    // followed by an attribute continuation.
    if (!this.check(TokenType.IDENTIFIER) && !this.isKeywordAttributeName()) {
      return null;
    }

    let attributeName = this.advance().value;
    // ADL path segment, e.g. archetype_id/value
    if (this.check(TokenType.SLASH) && this.checkAhead(TokenType.IDENTIFIER, 1)) {
      this.advance(); // '/'
      attributeName += "/" + this.advance().value;
    }
    let attribute: openehr_am.C_ATTRIBUTE = new openehr_am.C_SINGLE_ATTRIBUTE();
    attribute.rm_attribute_name = attributeName;

    if (this.check(TokenType.EXISTENCE)) {
      const existence = this.parseExistence();
      (attribute as { existence: openehr_base.Multiplicity_interval }).existence =
        existence;
    }

    if (this.check(TokenType.CARDINALITY)) {
      const card = this.parseCardinality();
      if (!(attribute instanceof openehr_am.C_MULTIPLE_ATTRIBUTE)) {
        const multi = new openehr_am.C_MULTIPLE_ATTRIBUTE();
        multi.rm_attribute_name = attribute.rm_attribute_name;
        (multi as { existence?: openehr_base.Multiplicity_interval }).existence =
          (attribute as { existence?: openehr_base.Multiplicity_interval })
            .existence;
        attribute = multi;
      }
      (attribute as openehr_am.C_MULTIPLE_ATTRIBUTE).cardinality = card;
    }

    if (this.check(TokenType.MATCHES)) {
      this.advance();
      this.consume(TokenType.LBRACE, "Expected '{' after matches in attribute");

      while (!this.check(TokenType.RBRACE) && !this.isAtEnd()) {
        this.skipComments();
        while (this.check(TokenType.COMMA)) this.advance();
        if (this.check(TokenType.RBRACE)) break;
        const posBefore = this.position;
        if (this.isSiblingOrder()) {
          this.pushAttributeChild(attribute, this.parseOrderedChildObject());
          continue;
        }
        const termChild = this.tryParseTerminologyConstraint();
        if (termChild) {
          this.pushAttributeChild(attribute, termChild);
          continue;
        }
        const intervalChild = this.tryParseIntervalConstraint();
        if (intervalChild) {
          this.pushAttributeChild(attribute, intervalChild);
          this.maybeApplyAssumedValueSuffix(intervalChild);
          continue;
        }
        const boolChild = this.tryParseBooleanConstraint();
        if (boolChild) {
          this.pushAttributeChild(attribute, boolChild);
          this.maybeApplyAssumedValueSuffix(boolChild);
          continue;
        }
        const literalChild = this.tryParseLiteralPrimitiveConstraint();
        if (literalChild) {
          this.pushAttributeChild(attribute, literalChild);
          this.maybeApplyAssumedValueSuffix(literalChild);
          continue;
        }
        const unitListChild = attributeName === "units"
          ? this.tryParseUnitListConstraint()
          : null;
        if (unitListChild) {
          this.pushAttributeChild(attribute, unitListChild);
          this.maybeApplyAssumedValueSuffix(unitListChild);
          continue;
        }
        const regexChild = this.tryParseRegexConstraint();
        if (regexChild) {
          this.pushAttributeChild(attribute, regexChild);
          this.maybeApplyAssumedValueSuffix(regexChild);
          continue;
        }
        const stringChild = this.tryParseStringConstraint();
        if (stringChild) {
          this.pushAttributeChild(attribute, stringChild);
          this.maybeApplyAssumedValueSuffix(stringChild);
          continue;
        }
        const numChild = this.tryParseNumericConstraint();
        if (numChild) {
          this.pushAttributeChild(attribute, numChild);
          this.maybeApplyAssumedValueSuffix(numChild);
          continue;
        }
        const child = this.parseChildObject();
        if (child) {
          this.pushAttributeChild(attribute, child);
        } else if (this.position === posBefore) {
          this.rejectUnexpectedInMatches();
        }
      }

      this.consume(TokenType.RBRACE, "Expected '}' to close attribute matches");
      this.mergeDefiningCodeTerminologyChildren(attribute);
    }

    return attribute;
  }

  /** `matches { "literal" }` string constraint (BOOK archetype style). */
  /** Boolean primitive constraint: `True`, `False`, `True, False`. */
  private tryParseBooleanConstraint(): openehr_am.C_PRIMITIVE_OBJECT | null {
    const isBool = (v?: string) => /^(true|false)$/i.test(v ?? "");
    if (!this.check(TokenType.IDENTIFIER) || !isBool(this.peek().value)) {
      return null;
    }
    const next = this.peekAhead(1);
    if (
      next && next.type !== TokenType.COMMA && next.type !== TokenType.RBRACE &&
      next.type !== TokenType.SEMICOLON
    ) {
      return null;
    }
    const prim = new openehr_am.C_PRIMITIVE_OBJECT();
    prim.rm_type_name = "BOOLEAN";
    const b = new openehr_am.C_BOOLEAN();
    b.true_valid = false;
    b.false_valid = false;
    for (;;) {
      const v = this.advance().value.toLowerCase();
      if (v === "true") b.true_valid = true;
      else b.false_valid = true;
      if (
        this.check(TokenType.COMMA) && isBool(this.peekAhead(1)?.value)
      ) {
        this.advance();
        continue;
      }
      break;
    }
    prim.item = b;
    return prim;
  }

  /** `value matches {"a", "b"}`: a C_STRING value list (a `/regex/` is a pattern). */
  private tryParseStringConstraint(): openehr_am.C_PRIMITIVE_OBJECT | null {
    if (!this.check(TokenType.STRING)) return null;
    const prim = new openehr_am.C_PRIMITIVE_OBJECT();
    prim.rm_type_name = "STRING";
    const str = new openehr_am.C_STRING();
    const list = [this.advance().value];
    while (this.check(TokenType.COMMA) && this.checkAhead(TokenType.STRING, 1)) {
      this.advance();
      list.push(this.advance().value);
    }
    (str as unknown as { list: string[] }).list = list;
    prim.item = str;
    return prim;
  }

  /**
   * `units matches {"mg", "kg"}` — do not collapse to a pipe-separated
   * pattern. A single unit is left to the string constraint parser.
   */
  private tryParseUnitListConstraint(): openehr_am.C_PRIMITIVE_OBJECT | null {
    if (!this.check(TokenType.STRING)) return null;
    const start = this.position;
    const list = [this.advance().value];
    while (this.check(TokenType.COMMA) && this.checkAhead(TokenType.STRING, 1)) {
      this.advance();
      list.push(this.advance().value);
    }
    if (list.length < 2) {
      this.position = start;
      return null;
    }
    const prim = new openehr_am.C_PRIMITIVE_OBJECT();
    prim.rm_type_name = "STRING";
    const str = new openehr_am.C_STRING() as openehr_am.C_STRING & {
      list?: string[];
    };
    str.list = list;
    prim.item = str;
    return prim;
  }

  private parseChildObject(): openehr_am.C_OBJECT | null {
    if (this.check(TokenType.RBRACE)) return null;
    if (this.isUseNode()) {
      return this.parseUseNode();
    }
    const termChild = this.tryParseTerminologyConstraint();
    if (termChild) return termChild;
    const stringChild = this.tryParseStringConstraint();
    if (stringChild) return stringChild;
    const boolChild = this.tryParseBooleanConstraint();
    if (boolChild) {
      this.maybeApplyAssumedValueSuffix(boolChild);
      return boolChild;
    }
    const numChild = this.tryParseNumericConstraint();
    if (numChild) {
      this.maybeApplyAssumedValueSuffix(numChild);
      return numChild;
    }
    if (this.check(TokenType.REGEX)) {
      const prim = this.tryParseRegexConstraint();
      if (prim) {
        this.maybeApplyAssumedValueSuffix(prim);
        return prim;
      }
    }
    if (!this.check(TokenType.IDENTIFIER)) {
      throw this.error(`Unexpected token: ${this.peek().value}`);
    }
    if (this.isUseArchetype()) {
      return this.parseCArchetypeRoot();
    }
    if (this.isAllowArchetype()) {
      return this.parseArchetypeSlotAsComplex();
    }
    if (this.checkKeyword("include") || this.checkKeyword("exclude")) {
      this.skipIncludeExcludeBlock();
      return null;
    }
    // DV_* / CODE_PHRASE with optional matches { … } are C_COMPLEX_OBJECT in
    // Archie-serialised ADL2 (e.g. DV_CODED_TEXT[id] matches { defining_code … }).
    // Leaf RM types without a following matches block still parse as complex
    // objects with no attributes.
    return this.parseComplexObjectBody(new openehr_am.C_COMPLEX_OBJECT());
  }

  /**
   * `[ac1]` / `[at0001]` / `[id1]` terminology constraints inside attribute
   * matches blocks (defining_code matches {[ac1]}).
   */
  /**
   * Primitive interval constraint: `{|>0|}`, `{|0..10|}`, `{|0..<100|}`.
   */
  /** Tuple cell: `{|0..10|}` or exact `{1}` / `{1.5}`. */
  private tryParseTupleNumericCell(): openehr_am.C_PRIMITIVE_OBJECT | null {
    const interval = this.tryParseIntervalConstraint();
    if (interval) return interval;
    if (
      !this.check(TokenType.INTEGER) && !this.check(TokenType.REAL) &&
      !this.check(TokenType.MINUS)
    ) {
      return null;
    }
    let expr = "";
    if (this.check(TokenType.MINUS)) expr += this.advance().value;
    if (this.check(TokenType.INTEGER) || this.check(TokenType.REAL)) {
      expr += this.advance().value;
    }
    if (!expr) return null;
    const prim = new openehr_am.C_PRIMITIVE_OBJECT();
    prim.rm_type_name = expr.includes(".") ? "Real" : "Integer";
    const str = new openehr_am.C_STRING();
    str.pattern = expr;
    prim.item = str;
    return prim;
  }

  private tryParseIntervalConstraint(): openehr_am.C_PRIMITIVE_OBJECT | null {
    if (!this.check(TokenType.PIPE)) return null;
    const prev = this.previous();
    if (prev?.type === TokenType.SLASH) return null;
    this.advance(); // opening |
    let expr = "";
    while (!this.check(TokenType.PIPE) && !this.check(TokenType.RBRACE) && !this.isAtEnd()) {
      expr += this.advance().value;
    }
    if (this.check(TokenType.PIPE)) this.advance(); // closing |
    const prim = new openehr_am.C_PRIMITIVE_OBJECT();
    // `|>=PT0S|` is a duration range, not an integer. A decimal point still
    // marks a real (`|0.0..1.5|`); `P1.5D` is a duration despite the point.
    prim.rm_type_name = isDurationConstraint(expr)
      ? "Duration"
      : /\./.test(expr) ? "Real" : "Integer";
    const str = new openehr_am.C_STRING();
    str.pattern = expr;
    prim.item = str;
    return prim;
  }

  private tryParseTerminologyConstraint(): openehr_am.C_TERMINOLOGY_CODE | null {
    // Optional constraint strength ahead of the code: `preferred [ac1]`
    // (AOM2 C_TERMINOLOGY_CODE.constraint_status).
    const start = this.position;
    let status: number | undefined;
    const statusIndex = this.check(TokenType.IDENTIFIER)
      ? CONSTRAINT_STATUS_NAMES.indexOf(this.peek().value)
      : -1;
    if (statusIndex >= 0 && this.peekAhead(1)?.type === TokenType.LBRACKET) {
      this.advance();
      status = statusIndex;
    }
    const first = this.parseOneTerminologyConstraint();
    if (!first) {
      this.position = start;
      return null;
    }
    if (status !== undefined) {
      first.constraint_status = new openehr_am.CONSTRAINT_STATUS(status);
    }
    const runtime = first as openehr_am.C_TERMINOLOGY_CODE & {
      code_list?: string[];
      terminology_id?: string;
    };
    const codes = runtime.code_list?.length
      ? [...runtime.code_list]
      : first.constraint
      ? [first.constraint]
      : [];
    while (this.check(TokenType.COMMA)) {
      this.advance();
      const next = this.parseOneTerminologyConstraint();
      if (!next) break;
      const nextRuntime = next as openehr_am.C_TERMINOLOGY_CODE & {
        code_list?: string[];
        terminology_id?: string;
      };
      const tid = runtime.terminology_id ?? nextRuntime.terminology_id;
      if (
        nextRuntime.terminology_id &&
        runtime.terminology_id &&
        nextRuntime.terminology_id !== runtime.terminology_id
      ) {
        break;
      }
      if (nextRuntime.terminology_id) runtime.terminology_id = nextRuntime.terminology_id;
      const add = nextRuntime.code_list?.length
        ? nextRuntime.code_list
        : next.constraint
        ? [next.constraint]
        : [];
      codes.push(...add);
    }
    if (codes.length > 1) {
      runtime.code_list = codes;
      runtime.constraint = undefined;
    } else if (codes.length === 1) {
      runtime.constraint = codes[0];
      runtime.code_list = undefined;
    }
    return first;
  }

  private parseOneTerminologyConstraint(): openehr_am.C_TERMINOLOGY_CODE | null {
    if (!this.check(TokenType.LBRACKET)) return null;
    const next = this.peekAhead(1);
    if (!next) return null;
    if (
      next.type === TokenType.AC_CODE ||
      next.type === TokenType.AT_CODE ||
      next.type === TokenType.ID_CODE
    ) {
      this.advance(); // '['
      const codes: string[] = [this.advance().value];
      while (this.check(TokenType.SEMICOLON)) {
        this.advance();
        const codeToken = this.peek();
        if (
          codeToken.type !== TokenType.AC_CODE &&
          codeToken.type !== TokenType.AT_CODE &&
          codeToken.type !== TokenType.ID_CODE
        ) {
          break;
        }
        codes.push(this.advance().value);
      }
      this.consume(TokenType.RBRACKET, "Expected ']' after terminology code");
      const term = new openehr_am.C_TERMINOLOGY_CODE();
      term.rm_type_name = "CODE_PHRASE";
      const runtime = term as openehr_am.C_TERMINOLOGY_CODE & {
        code_list?: string[];
        assumed_value?: string;
      };
      if (codes.length > 1) {
        runtime.constraint = codes[0];
        runtime.assumed_value = codes[codes.length - 1];
        runtime.code_list = codes;
      } else {
        term.constraint = codes[0];
      }
      return term;
    }
    if (next.type === TokenType.IDENTIFIER) {
      this.advance(); // '['
      let terminologyId = "";
      while (
        !this.check(TokenType.DOUBLE_COLON) &&
        !this.check(TokenType.RBRACKET) &&
        !this.isAtEnd()
      ) {
        const part = this.advance().value;
        terminologyId += (terminologyId ? " " : "") + part;
      }
      if (!this.check(TokenType.DOUBLE_COLON)) return null;
      this.advance(); // '::'
      const codes: string[] = [];
      let current = "";
      let assumedCode: string | undefined;
      let readingAssumed = false;
      while (
        !this.check(TokenType.RBRACKET) &&
        !this.check(TokenType.PIPE) &&
        !this.isAtEnd()
      ) {
        if (this.check(TokenType.COMMENT)) {
          this.advance();
          continue;
        }
        if (this.check(TokenType.COMMA)) {
          this.advance();
          if (current) {
            if (readingAssumed) assumedCode = current;
            else codes.push(current);
            current = "";
          }
          continue;
        }
        if (this.check(TokenType.SEMICOLON)) {
          this.advance();
          if (current) {
            codes.push(current);
            current = "";
          }
          readingAssumed = true;
          continue;
        }
        current += this.advance().value;
      }
      if (current) {
        if (readingAssumed) assumedCode = current;
        else codes.push(current);
      }
      if (this.check(TokenType.PIPE)) {
        this.advance();
        while (!this.check(TokenType.PIPE) && !this.isAtEnd()) this.advance();
        if (this.check(TokenType.PIPE)) this.advance();
      }
      this.consume(TokenType.RBRACKET, "Expected ']' after terminology code");
      const term = new openehr_am.C_TERMINOLOGY_CODE() as
        & openehr_am.C_TERMINOLOGY_CODE
        & {
          terminology_id?: string;
          code_list?: string[];
          assumed_value?: string;
        };
      term.rm_type_name = "CODE_PHRASE";
      term.terminology_id = terminologyId;
      if (codes.length > 1) {
        term.code_list = codes;
      } else if (codes.length === 1) {
        term.constraint = codes[0];
      }
      if (assumedCode) {
        term.assumed_value = assumedCode;
      }
      return term;
    }
    return null;
  }

  private mergeDefiningCodeTerminologyChildren(
    attribute: openehr_am.C_ATTRIBUTE,
  ): void {
    if (attribute.rm_attribute_name !== "defining_code") return;
    const children = (attribute as { children?: openehr_am.C_OBJECT[] }).children;
    if (!children || children.length < 2) return;
    if (!children.every((c) => c instanceof openehr_am.C_TERMINOLOGY_CODE)) {
      return;
    }
    const terms = children as Array<
      openehr_am.C_TERMINOLOGY_CODE & { terminology_id?: string; code_list?: string[] }
    >;
    const tid = terms.find((t) => t.terminology_id)?.terminology_id;
    const codes: string[] = [];
    for (const t of terms) {
      if (t.code_list?.length) codes.push(...t.code_list);
      else if (t.constraint) codes.push(t.constraint);
    }
    const merged = new openehr_am.C_TERMINOLOGY_CODE() as
      & openehr_am.C_TERMINOLOGY_CODE
      & { terminology_id?: string; code_list?: string[] };
    merged.rm_type_name = "CODE_PHRASE";
    if (tid) merged.terminology_id = tid;
    if (codes.length > 1) merged.code_list = codes;
    else if (codes.length === 1) merged.constraint = codes[0];
    (attribute as { children: openehr_am.C_OBJECT[] }).children = [merged];
  }

  private reifyQuantity(
    obj: openehr_am.C_COMPLEX_OBJECT,
  ): openehr_am.C_QUANTITY {
    const q = new openehr_am.C_QUANTITY();
    q.rm_type_name = obj.rm_type_name ?? "DV_QUANTITY";
    q.node_id = obj.node_id;
    q.occurrences = obj.occurrences;
    const items: openehr_am.C_QUANTITY_ITEM[] = [];
    const qtyTuple = obj.attribute_tuples?.find((t) =>
      isQuantityTupleColumns(tupleColumnNames(t))
    );
    if (qtyTuple) {
      items.push(...quantityItemsFromTuple(qtyTuple));
    } else {
      const unitsAttr = obj.attributes?.find((a) =>
        a.rm_attribute_name === "units"
      );
      const magnitudeAttr = obj.attributes?.find((a) =>
        a.rm_attribute_name === "magnitude"
      );
      const precisionAttr = obj.attributes?.find((a) =>
        a.rm_attribute_name === "precision"
      );
      const units = this.readUnitsConstraint(unitsAttr);
      const magnitude = this.readIntervalConstraint(magnitudeAttr);
      const precision = this.readIntervalConstraint(precisionAttr);
      if (units.length) {
        for (const unit of units) {
          const item = new openehr_am.C_QUANTITY_ITEM();
          item.units = unit;
          if (magnitude) item.magnitude = magnitude;
          if (precision) item.precision = precision;
          items.push(item);
        }
      } else if (magnitude || precision) {
        const item = new openehr_am.C_QUANTITY_ITEM();
        if (magnitude) item.magnitude = magnitude;
        if (precision) item.precision = precision;
        items.push(item);
      }
    }
    const propertyAttr = obj.attributes?.find((a) =>
      a.rm_attribute_name === "property"
    );
    const propertyChild = (propertyAttr as { children?: openehr_am.C_OBJECT[] })
      ?.children?.[0];
    if (propertyChild instanceof openehr_am.C_TERMINOLOGY_CODE) {
      const runtime = propertyChild as openehr_am.C_TERMINOLOGY_CODE & {
        terminology_id?: string;
      };
      q.property = runtime.constraint ?? runtime.code_list?.[0];
      if (runtime.terminology_id) {
        (q as { property_terminology_id?: string }).property_terminology_id =
          runtime.terminology_id;
      }
    }
    if (items.length) (q as { list?: openehr_am.C_QUANTITY_ITEM[] }).list = items;
    const assumed = this.readQuantityAssumedValue(obj, qtyTuple);
    if (assumed) {
      q.assumed_value = assumed as unknown as openehr_base.Any;
    }
    copyAttributeTuples(obj, q);
    return q;
  }

  private readQuantityAssumedValue(
    obj: openehr_am.C_COMPLEX_OBJECT,
    qtyTuple?: openehr_am.C_ATTRIBUTE_TUPLE,
  ): { units?: string; magnitude?: number; precision?: number } | undefined {
    const out: { units?: string; magnitude?: number; precision?: number } = {};
    const applyAssumed = (col: string, cell: openehr_am.C_OBJECT | undefined) => {
      if (!(cell instanceof openehr_am.C_PRIMITIVE_OBJECT) || !cell.item) return;
      const val = (cell.item as { assumed_value?: unknown }).assumed_value;
      if (val === undefined) return;
      if (col === "units" && typeof val === "string" && out.units === undefined) {
        out.units = val;
      } else if (col === "magnitude" && out.magnitude === undefined) {
        const n = typeof val === "number" ? val : Number(val);
        if (Number.isFinite(n)) out.magnitude = n;
      } else if (col === "precision" && out.precision === undefined) {
        const n = typeof val === "number" ? val : Number(val);
        if (Number.isFinite(n)) out.precision = n;
      }
    };
    if (qtyTuple) {
      const cols = tupleColumnNames(qtyTuple);
      for (const row of qtyTuple.tuples ?? []) {
        const members = row.members ?? [];
        for (let i = 0; i < cols.length; i++) {
          applyAssumed(cols[i], members[i]);
        }
      }
    }
    for (const attr of obj.attributes ?? []) {
      const name = attr.rm_attribute_name;
      if (name !== "units" && name !== "magnitude" && name !== "precision") {
        continue;
      }
      const child = (attr as { children?: openehr_am.C_OBJECT[] }).children?.[0];
      applyAssumed(name, child);
    }
    return out.units !== undefined ||
        out.magnitude !== undefined ||
        out.precision !== undefined
      ? out
      : undefined;
  }

  private reifyOrdinal(
    obj: openehr_am.C_COMPLEX_OBJECT,
  ): openehr_am.C_ORDINAL {
    const o = new openehr_am.C_ORDINAL();
    o.rm_type_name = obj.rm_type_name ?? "DV_ORDINAL";
    o.node_id = obj.node_id;
    o.occurrences = obj.occurrences;
    const ordTuple = obj.attribute_tuples?.find((t) => {
      const cols = tupleColumnNames(t);
      return cols.includes("value") || cols.includes("symbol");
    });
    if (ordTuple) {
      const list = ordinalListFromTuple(ordTuple);
      if (list.length) (o as { list?: openehr_am.ORDINAL[] }).list = list;
      const cols = tupleColumnNames(ordTuple);
      const valIdx = cols.indexOf("value");
      if (valIdx >= 0) {
        for (const row of ordTuple.tuples ?? []) {
          const cell = row.members?.[valIdx];
          const assumed = cell instanceof openehr_am.C_PRIMITIVE_OBJECT
            ? (cell.item as { assumed_value?: unknown } | undefined)?.assumed_value
            : undefined;
          if (assumed !== undefined) {
            const n = typeof assumed === "number" ? assumed : Number(assumed);
            const match = list.find((item) => item.value === n);
            if (match) {
              o.assumed_value = match as unknown as openehr_base.Any;
              break;
            }
          }
        }
      }
    }
    copyAttributeTuples(obj, o);
    return o;
  }

  private reifyScale(
    obj: openehr_am.C_COMPLEX_OBJECT,
  ): openehr_am.C_SCALE {
    const s = new openehr_am.C_SCALE();
    s.rm_type_name = obj.rm_type_name ?? "DV_SCALE";
    s.node_id = obj.node_id;
    s.occurrences = obj.occurrences;
    const scaleTuple = obj.attribute_tuples?.find((t) => {
      const cols = tupleColumnNames(t);
      return cols.includes("value") || cols.includes("symbol");
    });
    if (scaleTuple) {
      const list = scaleListFromTuple(scaleTuple);
      if (list.length) (s as { list?: openehr_am.ORDINAL[] }).list = list;
    }
    if (!(s as { list?: openehr_am.ORDINAL[] }).list?.length) {
      const legacy = this.legacyOrdinalListFromAttributes(obj);
      if (legacy.length) (s as { list?: openehr_am.ORDINAL[] }).list = legacy;
    }
    copyAttributeTuples(obj, s);
    return s;
  }

  private legacyOrdinalListFromAttributes(
    obj: openehr_am.C_COMPLEX_OBJECT,
  ): openehr_am.ORDINAL[] {
    const valueAttr = obj.attributes?.find((a) =>
      a.rm_attribute_name === "value"
    );
    const symbolAttr = obj.attributes?.find((a) =>
      a.rm_attribute_name === "symbol"
    );
    const value = this.readIntervalConstraint(valueAttr);
    const symbolChild = (symbolAttr as { children?: openehr_am.C_OBJECT[] })
      ?.children?.[0];
    let code: string | undefined;
    let terminology = "local";
    if (symbolChild instanceof openehr_am.C_CODED_TEXT) {
      code = symbolChild.defining_code?.code_string;
      terminology = symbolChild.defining_code?.terminology_id?.value ?? "local";
    } else if (symbolChild instanceof openehr_am.C_TERMINOLOGY_CODE) {
      code = symbolChild.constraint ?? symbolChild.code_list?.[0];
      terminology = (symbolChild as { terminology_id?: string }).terminology_id ??
        "local";
    }
    if (value === undefined && !code) return [];
    const ord = new openehr_am.ORDINAL();
    if (value !== undefined) {
      const n = typeof value.lower === "number" && value.lower === value.upper
        ? value.lower
        : value.lower;
      if (typeof n === "number") ord.value = n;
    }
    if (code) {
      ord.symbol = openehr_base.CODE_PHRASE.from(terminology, code);
    }
    return [ord];
  }

  private readUnitsConstraint(
    attr?: openehr_am.C_ATTRIBUTE,
  ): string[] {
    const child = (attr as { children?: openehr_am.C_OBJECT[] })?.children?.[0];
    if (!(child instanceof openehr_am.C_PRIMITIVE_OBJECT)) return [];
    const str = child.item;
    if (!(str instanceof openehr_am.C_STRING)) return [];
    const list = (str as { list?: string[] }).list;
    if (list?.length) return list;
    if (!str.pattern) return [];
    if (str.pattern.includes("|")) {
      return str.pattern.split("|").filter(Boolean);
    }
    return [str.pattern];
  }

  private readIntervalConstraint(
    attr?: openehr_am.C_ATTRIBUTE,
  ): QuantityItemInterval | undefined {
    const child = (attr as { children?: openehr_am.C_OBJECT[] })?.children?.[0];
    if (!(child instanceof openehr_am.C_PRIMITIVE_OBJECT)) return undefined;
    const item = child.item;
    // `precision matches {2}`: a single value is a point interval.
    const values = (item as { list?: unknown[] } | undefined)?.list;
    if (
      !(item instanceof openehr_am.C_STRING) && values?.length === 1 &&
      typeof values[0] === "number"
    ) {
      const v = values[0];
      return { lower: v, upper: v, lower_included: true, upper_included: true };
    }
    if (!(item instanceof openehr_am.C_STRING) || !item.pattern) return undefined;
    return parseCadlIntervalPattern(item.pattern);
  }

  private tryParseAttributeTuple(): openehr_am.C_ATTRIBUTE_TUPLE | null {
    if (!this.check(TokenType.LBRACKET)) return null;
    const start = this.position;
    this.advance();
    const columns: string[] = [];
    while (
      this.check(TokenType.IDENTIFIER) &&
      !this.check(TokenType.RBRACKET)
    ) {
      columns.push(this.advance().value);
      if (this.check(TokenType.COMMA)) this.advance();
    }
    if (!columns.length || !this.check(TokenType.RBRACKET)) {
      this.position = start;
      return null;
    }
    this.advance();
    if (!this.check(TokenType.MATCHES)) {
      this.position = start;
      return null;
    }
    this.advance();
    if (!this.check(TokenType.LBRACE)) {
      this.position = start;
      return null;
    }
    this.advance();
    const tuple = new openehr_am.C_ATTRIBUTE_TUPLE();
    tuple.members = columns.map((name) => {
      const member = new openehr_am.C_SINGLE_ATTRIBUTE();
      member.rm_attribute_name = name;
      return member;
    });
    const rows: openehr_am.C_PRIMITIVE_TUPLE[] = [];
    while (!this.check(TokenType.RBRACE) && !this.isAtEnd()) {
      this.skipComments();
      while (this.check(TokenType.COMMA)) this.advance();
      if (this.check(TokenType.LBRACKET)) {
        const row = this.parseAttributeTupleRow(columns.length);
        if (row) rows.push(row);
        continue;
      }
      if (this.check(TokenType.RBRACE)) break;
      this.advance();
    }
    this.consume(TokenType.RBRACE, "Expected '}' to close attribute tuple");
    if (!rows.length) {
      this.position = start;
      return null;
    }
    tuple.tuples = rows;
    return tuple;
  }

  private parseAttributeTupleRow(
    columnCount: number,
  ): openehr_am.C_PRIMITIVE_TUPLE | null {
    if (!this.check(TokenType.LBRACKET)) return null;
    this.advance();
    const members: openehr_am.C_OBJECT[] = [];
    for (let i = 0; i < columnCount; i++) {
      const cell = this.parseTupleCell();
      if (!cell) return null;
      members.push(cell);
      if (this.check(TokenType.COMMA)) this.advance();
    }
    this.consume(TokenType.RBRACKET, "Expected ']' to close attribute tuple row");
    const row = new openehr_am.C_PRIMITIVE_TUPLE();
    row.members = members;
    return row;
  }

  private parseTupleCell(): openehr_am.C_OBJECT | null {
    if (!this.check(TokenType.LBRACE)) return null;
    this.advance();
    let obj: openehr_am.C_OBJECT | null = null;
    if (this.check(TokenType.STAR)) {
      this.advance();
      const prim = new openehr_am.C_PRIMITIVE_OBJECT();
      prim.rm_type_name = "STRING";
      const str = new openehr_am.C_STRING();
      str.pattern = "*";
      prim.item = str;
      obj = prim;
    } else {
      obj = this.tryParseTerminologyConstraint() ??
        this.tryParseTupleNumericCell() ??
        this.tryParseIntervalConstraint() ??
        this.tryParseNumericConstraint();
      if (!obj && this.check(TokenType.STRING)) {
        const prim = new openehr_am.C_PRIMITIVE_OBJECT();
        prim.rm_type_name = "STRING";
        const str = new openehr_am.C_STRING();
        const values: string[] = [this.advance().value];
        while (
          this.check(TokenType.COMMA) && this.checkAhead(TokenType.STRING, 1)
        ) {
          this.advance();
          values.push(this.advance().value);
        }
        (str as { list?: string[] }).list = values;
        prim.item = str;
        obj = prim;
      }
      if (!obj && this.check(TokenType.REGEX)) {
        obj = this.tryParseRegexConstraint();
      }
      if (!obj && this.check(TokenType.IDENTIFIER)) {
        const checkpoint = this.position;
        const nested = this.parseChildObject();
        if (nested) obj = nested;
        else this.position = checkpoint;
      }
    }
    if (obj instanceof openehr_am.C_PRIMITIVE_OBJECT) {
      this.maybeApplyAssumedValueSuffix(obj);
    }
    this.consume(TokenType.RBRACE, "Expected '}' in tuple cell");
    return obj;
  }

  /** `[units, magnitude] matches { … }` — kept in the text, not reified. */
  private skipTupleAttribute(): void {
    this.skipDelimited(TokenType.LBRACKET, TokenType.RBRACKET);
    if (this.check(TokenType.MATCHES)) {
      this.advance();
      if (this.check(TokenType.LBRACE)) {
        this.skipDelimited(TokenType.LBRACE, TokenType.RBRACE);
      }
    }
  }

  private skipDelimited(open: TokenType, close: TokenType): void {
    if (!this.check(open)) return;
    this.advance();
    let depth = 1;
    while (!this.isAtEnd() && depth > 0) {
      if (this.check(TokenType.STRING) || this.check(TokenType.REGEX)) {
        this.advance();
        continue;
      }
      if (this.check(open)) depth++;
      else if (this.check(close)) depth--;
      this.advance();
    }
  }

  private pushAttributeChild(
    attribute: openehr_am.C_ATTRIBUTE,
    child: openehr_am.C_OBJECT,
  ): void {
    if (!(attribute as { children?: openehr_am.C_OBJECT[] }).children) {
      (attribute as { children: openehr_am.C_OBJECT[] }).children = [];
    }
    (attribute as { children: openehr_am.C_OBJECT[] }).children!.push(child);
  }

  private parseExistence(): openehr_base.Multiplicity_interval {
    this.consume(TokenType.EXISTENCE, "Expected 'existence'");
    this.consume(TokenType.MATCHES, "Expected 'matches'");
    this.consume(TokenType.LBRACE, "Expected '{'");
    const interval = this.parseMultiplicity();
    this.consume(TokenType.RBRACE, "Expected '}'");
    return interval;
  }

  private parseCardinality(): openehr_am.CARDINALITY {
    this.consume(TokenType.CARDINALITY, "Expected 'cardinality'");
    this.consume(TokenType.MATCHES, "Expected 'matches'");
    this.consume(TokenType.LBRACE, "Expected '{'");

    const card = new openehr_am.CARDINALITY();
    const interval = this.parseMultiplicity();
    (card as { interval: openehr_base.Multiplicity_interval }).interval =
      interval;

    while (this.check(TokenType.SEMICOLON)) {
      this.advance();
      if (this.checkKeyword("ordered")) {
        this.advance();
        card.is_ordered = true;
      } else if (this.checkKeyword("unordered")) {
        this.advance();
        card.is_ordered = false;
      } else if (this.checkKeyword("unique")) {
        this.advance();
        (card as { is_unique: boolean }).is_unique = true;
      } else {
        throw this.error(`Unknown cardinality modifier: ${this.peek().value}`);
      }
    }

    this.consume(TokenType.RBRACE, "Expected '}'");
    return card;
  }

  private parseOccurrences(cObject: openehr_am.C_OBJECT): void {
    this.consume(TokenType.OCCURRENCES, "Expected 'occurrences'");
    this.consume(TokenType.MATCHES, "Expected 'matches'");
    this.consume(TokenType.LBRACE, "Expected '{'");
    cObject.occurrences = this.parseMultiplicity();
    this.consume(TokenType.RBRACE, "Expected '}'");
  }

  private parseMultiplicity(): openehr_base.Multiplicity_interval {
    const interval = new openehr_base.Multiplicity_interval();

    if (this.check(TokenType.INTEGER)) {
      const lower = parseInt(this.advance().value, 10);
      if (this.check(TokenType.ELLIPSIS)) {
        this.advance();
        if (this.check(TokenType.STAR)) {
          this.advance();
          interval.lower = lower;
          interval.upper = undefined;
          interval.upper_unbounded = true;
        } else if (this.check(TokenType.INTEGER)) {
          interval.lower = lower;
          interval.upper = parseInt(this.advance().value, 10);
        } else {
          interval.lower = lower;
          interval.upper = undefined;
        }
      } else {
        interval.lower = lower;
        interval.upper = lower;
      }
    } else if (this.check(TokenType.STAR)) {
      this.advance();
      interval.lower = 0;
      interval.upper = undefined;
      interval.upper_unbounded = true;
    } else {
      throw this.error("Expected multiplicity");
    }

    return interval;
  }

  private isRmTypeIdentifier(value: string): boolean {
    if (!/^[A-Z]/.test(value)) return false;
    if (value.includes("_")) return true;
    return /^(HISTORY|COMPOSITION|OBSERVATION|EVALUATION|INSTRUCTION|ACTION|CLUSTER|EVENT|ELEMENT|ITEM|ACTIVITY|SECTION|ENTRY|ADMIN|DV|CODE|ISM|PARTY|LOCATABLE|ARCHETYPE|SLOT)/i
      .test(value);
  }

  private rejectUnexpectedInMatches(): void {
    if (this.check(TokenType.RBRACE)) return;
    throw this.error(`Unexpected token: ${this.peek().value}`);
  }

  /** ADL2 `before [code]` / `after [code]` ahead of a child object. */
  private isSiblingOrder(): boolean {
    const word = this.peek();
    if (word.type !== TokenType.IDENTIFIER) return false;
    if (word.value !== "before" && word.value !== "after") return false;
    const code = this.peekAhead(2)?.type;
    return this.checkAhead(TokenType.LBRACKET, 1) &&
      (code === TokenType.ID_CODE || code === TokenType.AT_CODE) &&
      this.checkAhead(TokenType.RBRACKET, 3);
  }

  private parseOrderedChildObject(): openehr_am.C_OBJECT {
    const order = new openehr_am.SIBLING_ORDER();
    order.is_before = this.advance().value === "before";
    this.advance(); // '['
    order.sibling_node_id = this.advance().value;
    this.advance(); // ']'
    const child = this.parseChildObject();
    if (!child) throw this.error("Expected an object constraint after sibling order");
    child.sibling_order = order;
    return child;
  }

  private isUseNode(): boolean {
    return this.checkIdentifier("use_node");
  }

  private parseUseNode(): openehr_am.C_COMPLEX_OBJECT_PROXY {
    this.advance(); // use_node
    const proxy = new openehr_am.C_COMPLEX_OBJECT_PROXY();
    if (this.check(TokenType.IDENTIFIER)) {
      proxy.rm_type_name = this.advance().value;
      if (this.check(TokenType.LBRACKET)) {
        this.advance();
        const nodeIdToken = this.peek();
        if (
          nodeIdToken.type === TokenType.ID_CODE ||
          nodeIdToken.type === TokenType.AT_CODE
        ) {
          proxy.node_id = this.advance().value;
        }
        this.consume(TokenType.RBRACKET, "Expected ']' after use_node id");
      }
      // ADL2: `use_node TYPE[id] occurrences matches {..} /path`.
      if (this.check(TokenType.OCCURRENCES)) this.parseOccurrences(proxy);
    }
    proxy.target_path = this.consumeArchetypePath();
    return proxy;
  }

  private consumeArchetypePath(): string {
    let path = "";
    // A path is `/attr[id]/attr…`: an attribute name only follows a slash,
    // so the next sibling (`use_node X[..]`, `ELEMENT[..]`) is not swallowed.
    let afterSlash = false;
    while (!this.isAtEnd()) {
      const t = this.peek();
      if (t.type === TokenType.SLASH) {
        path += this.advance().value;
        afterSlash = true;
      } else if (t.type === TokenType.IDENTIFIER && afterSlash) {
        path += this.advance().value;
        afterSlash = false;
      } else if (t.type === TokenType.LBRACKET && path && !afterSlash) {
        afterSlash = false;
        path += this.advance().value;
        while (!this.check(TokenType.RBRACKET) && !this.isAtEnd()) {
          path += this.advance().value;
        }
        if (this.check(TokenType.RBRACKET)) path += this.advance().value;
      } else {
        break;
      }
    }
    if (!path) throw this.error("Expected archetype path after use_node");
    return path;
  }

  private tryParseRegexConstraint(): openehr_am.C_PRIMITIVE_OBJECT | null {
    if (!this.check(TokenType.REGEX)) return null;
    const prim = new openehr_am.C_PRIMITIVE_OBJECT();
    prim.rm_type_name = "STRING";
    const str = new openehr_am.C_STRING();
    str.pattern = this.advance().value;
    prim.item = str;
    while (this.check(TokenType.COMMA) && this.checkAhead(TokenType.REGEX, 1)) {
      this.advance();
      str.pattern += "|" + this.advance().value;
    }
    return prim;
  }

  private tryParseLiteralPrimitiveConstraint():
    openehr_am.C_PRIMITIVE_OBJECT | null {
    const start = this.position;
    const next = this.peekAhead(1);
    if (
      this.check(TokenType.IDENTIFIER) &&
      (next?.type === TokenType.LBRACKET ||
        this.isUseNode() ||
        this.isUseArchetype() ||
        this.isAllowArchetype())
    ) {
      return null;
    }
    const isoDateTail = next?.type === TokenType.INTEGER &&
      String(next.value).startsWith("-");
    if (this.check(TokenType.IDENTIFIER)) {
      const v = this.peek().value;
      // RM type names and bare lowercase words are not pattern literals.
      if (this.isRmTypeIdentifier(v)) return null;
      const isPattern =
        /^pt/i.test(v) ||
        v.includes("-") ||
        v.includes("?") ||
        this.checkAhead(TokenType.COLON, 1);
      if (/^[a-z][a-z0-9_]*$/.test(v) && !isPattern) {
        return null;
      }
    }
    const canStart =
      this.check(TokenType.IDENTIFIER) ||
      (this.check(TokenType.INTEGER) &&
        (this.checkAhead(TokenType.COLON, 1) || isoDateTail));
    if (!canStart) return null;
    const parts: string[] = [];
    while (!this.isAtEnd()) {
      const t = this.peek();
      if (t.type === TokenType.RBRACE || t.type === TokenType.SEMICOLON) break;
      if (t.type === TokenType.COMMA) {
        const n = this.peekAhead(1);
        if (
          n?.type === TokenType.INTEGER || n?.type === TokenType.REAL ||
          n?.type === TokenType.STRING || n?.type === TokenType.REGEX ||
          n?.type === TokenType.IDENTIFIER
        ) {
          break;
        }
      }
      if (t.type === TokenType.PIPE) {
        if (parts[parts.length - 1] !== "/") break;
        parts.push(this.advance().value);
        while (!this.check(TokenType.PIPE) && !this.isAtEnd()) {
          parts.push(this.advance().value);
        }
        if (this.check(TokenType.PIPE)) parts.push(this.advance().value);
        break;
      }
      if (
        t.type === TokenType.IDENTIFIER ||
        t.type === TokenType.INTEGER ||
        t.type === TokenType.REAL ||
        t.type === TokenType.COLON ||
        t.type === TokenType.COMMA ||
        t.type === TokenType.DOT ||
        t.type === TokenType.SLASH
      ) {
        const v = this.advance().value;
        if (
          t.type === TokenType.INTEGER && String(v).startsWith("-") &&
          parts.length > 0
        ) {
          parts[parts.length - 1] += v;
        } else {
          parts.push(v);
        }
        continue;
      }
      break;
    }
    if (!parts.length) {
      this.position = start;
      return null;
    }
    const joined = parts.join("");
    const dur = parseDurationPatternConstraint(joined);
    if (dur) {
      const prim = new openehr_am.C_PRIMITIVE_OBJECT();
      prim.rm_type_name = "DURATION";
      const cDur = new openehr_am.C_DURATION();
      if (dur.pattern) {
        (cDur as { pattern?: string }).pattern = dur.pattern;
      }
      if (dur.rangeExpr) {
        const parsedRange = parseDurationConstraint(dur.rangeExpr);
        if (parsedRange) {
          const iv = new openehr_base.Multiplicity_interval();
          const ivRec = iv as unknown as Record<string, unknown>;
          if (parsedRange.lower !== undefined) ivRec.lower = parsedRange.lower;
          if (parsedRange.upper !== undefined) ivRec.upper = parsedRange.upper;
          iv.lower_included = parsedRange.lowerIncl;
          iv.upper_included = parsedRange.upperIncl;
          iv.lower_unbounded = parsedRange.lower === undefined;
          iv.upper_unbounded = parsedRange.upper === undefined;
          (cDur as { range?: openehr_base.Multiplicity_interval }).range = iv;
        }
      }
      prim.item = cDur;
      return prim;
    }
    const prim = new openehr_am.C_PRIMITIVE_OBJECT();
    prim.rm_type_name = "STRING";
    const str = new openehr_am.C_STRING();
    str.pattern = joined;
    prim.item = str;
    return prim;
  }

  private tryParseNumericConstraint(): openehr_am.C_PRIMITIVE_OBJECT | null {
    if (!this.check(TokenType.INTEGER) && !this.check(TokenType.REAL)) {
      return null;
    }
    const next = this.peekAhead(1);
    if (
      next &&
      next.type !== TokenType.COMMA &&
      next.type !== TokenType.RBRACE &&
      next.type !== TokenType.SEMICOLON
    ) {
      return null;
    }
    const prim = new openehr_am.C_PRIMITIVE_OBJECT();
    const isReal = this.check(TokenType.REAL);
    prim.rm_type_name = isReal ? "Real" : "Integer";
    const item = isReal ? new openehr_am.C_REAL() : new openehr_am.C_INTEGER();
    const values: number[] = [];
    for (;;) {
      const raw = this.advance().value;
      values.push(Number(raw));
      if (
        this.check(TokenType.COMMA) &&
        (this.checkAhead(TokenType.INTEGER, 1) ||
          this.checkAhead(TokenType.REAL, 1))
      ) {
        this.advance();
        continue;
      }
      break;
    }
    (item as { list?: number[] }).list = values;
    prim.item = item;
    return prim;
  }

  private maybeApplyAssumedValueSuffix(
    prim: openehr_am.C_PRIMITIVE_OBJECT,
  ): void {
    if (!this.check(TokenType.SEMICOLON)) return;
    this.advance();
    const item = prim.item;
    if (!item) return;
    const assumed = this.parseAssumedValueLiteral();
    if (assumed !== undefined) {
      (item as { assumed_value?: unknown }).assumed_value = assumed;
    }
  }

  private parseAssumedValueLiteral(): unknown {
    if (this.check(TokenType.STRING)) {
      return this.advance().value;
    }
    if (this.check(TokenType.REGEX)) {
      return this.advance().value;
    }
    if (
      this.check(TokenType.IDENTIFIER) &&
      /^(true|false)$/i.test(this.peek().value)
    ) {
      return this.advance().value.toLowerCase() === "true";
    }
    if (this.check(TokenType.PIPE)) {
      const intervalChild = this.tryParseIntervalConstraint();
      if (intervalChild?.item) {
        return (intervalChild.item as openehr_am.C_STRING).pattern;
      }
      return undefined;
    }
    if (
      this.check(TokenType.MINUS) ||
      this.check(TokenType.INTEGER) || this.check(TokenType.REAL) ||
      this.check(TokenType.IDENTIFIER)
    ) {
      const parts: string[] = [];
      while (!this.isAtEnd()) {
        const t = this.peek();
        if (t.type === TokenType.RBRACE || t.type === TokenType.COMMA) break;
        if (
          t.type === TokenType.MINUS ||
          t.type === TokenType.IDENTIFIER ||
          t.type === TokenType.INTEGER ||
          t.type === TokenType.REAL ||
          t.type === TokenType.COLON ||
          t.type === TokenType.COMMA ||
          t.type === TokenType.DOT ||
          t.type === TokenType.SLASH
        ) {
          const v = this.advance().value;
          if (
            t.type === TokenType.INTEGER && String(v).startsWith("-") &&
            parts.length > 0
          ) {
            parts[parts.length - 1] += v;
          } else {
            parts.push(v);
          }
          continue;
        }
        break;
      }
      if (!parts.length) return undefined;
      const joined = parts.join("");
      if (/^-?\d+(\.\d+)?$/.test(joined)) return Number(joined);
      return joined;
    }
    return undefined;
  }

  private skipComments(): void {
    while (this.check(TokenType.COMMENT)) this.advance();
  }

  private checkKeyword(word: string): boolean {
    if (!this.check(TokenType.IDENTIFIER)) return false;
    return this.peek().value.toLowerCase() === word.toLowerCase();
  }

  private consumeKeyword(word: string): void {
    if (!this.checkKeyword(word)) {
      throw this.error(`Expected keyword '${word}'`);
    }
    this.advance();
  }

  private check(type: TokenType): boolean {
    if (this.isAtEnd()) return false;
    return this.peek().type === type;
  }

  private advance(): Token {
    if (!this.isAtEnd()) this.position++;
    return this.previous();
  }

  private consume(type: TokenType, message: string): Token {
    if (this.check(type)) return this.advance();
    throw this.error(message);
  }

  private peek(): Token {
    return this.tokens[this.position];
  }

  private peekAhead(offset: number): Token | undefined {
    const idx = this.position + offset;
    if (idx >= this.tokens.length) return undefined;
    return this.tokens[idx];
  }

  private checkAhead(type: TokenType, offset: number = 1): boolean {
    const pos = this.position + offset;
    if (pos >= this.tokens.length) return false;
    return this.tokens[pos].type === type;
  }

  private previous(): Token {
    return this.tokens[this.position - 1];
  }

  private isAtEnd(): boolean {
    return (
      this.position >= this.tokens.length ||
      this.peek().type === TokenType.EOF
    );
  }

  private error(message: string): Error {
    const token = this.peek();
    return new Error(
      `cADL parse error at line ${token.line}, column ${token.column}: ${message}`,
    );
  }
}

/** Inverse of `formatInterval` in `generation/adl2_serializer.ts`. */
function parseCadlIntervalPattern(expr: string): QuantityItemInterval | undefined {
  const t = expr.trim();
  if (!t) return undefined;
  const interval: QuantityItemInterval = {};
  const range = /^(.+)\.\.(<)?(.+)$/.exec(t);
  if (range) {
    const lowerPart = range[1];
    const exclusiveUpper = range[2] === "<";
    const upperPart = range[3];
    if (lowerPart.startsWith(">")) {
      interval.lower_included = false;
      interval.lower = parseFloat(lowerPart.slice(1));
    } else {
      interval.lower_included = true;
      interval.lower = parseFloat(lowerPart);
    }
    if (exclusiveUpper || upperPart.startsWith("<")) {
      interval.upper_included = false;
      interval.upper = parseFloat(
        exclusiveUpper ? upperPart : upperPart.slice(1),
      );
    } else {
      interval.upper_included = true;
      interval.upper = parseFloat(upperPart);
    }
    return interval;
  }
  const ge = /^>=(.+)$/.exec(t);
  if (ge) {
    interval.lower = parseFloat(ge[1]);
    interval.lower_included = true;
    interval.upper_unbounded = true;
    return interval;
  }
  const gt = /^>(.+)$/.exec(t);
  if (gt) {
    interval.lower = parseFloat(gt[1]);
    interval.lower_included = false;
    interval.upper_unbounded = true;
    return interval;
  }
  const le = /^<=(.+)$/.exec(t);
  if (le) {
    interval.upper = parseFloat(le[1]);
    interval.upper_included = true;
    interval.lower_unbounded = true;
    return interval;
  }
  const lt = /^<(.+)$/.exec(t);
  if (lt) {
    interval.upper = parseFloat(lt[1]);
    interval.upper_included = false;
    interval.lower_unbounded = true;
    return interval;
  }
  const exact = /^-?\d+(?:\.\d+)?$/.exec(t);
  if (exact) {
    const n = parseFloat(exact[0]);
    interval.lower = n;
    interval.upper = n;
    interval.lower_included = true;
    interval.upper_included = true;
    return interval;
  }
  return undefined;
}

/**
 * ADL2 leaves `cardinality` optional on a container attribute; whether an
 * attribute is multiple comes from the reference model. Promote an attribute
 * parsed without `cardinality` to C_MULTIPLE_ATTRIBUTE when the owning RM
 * type declares it as a container (`ITEM_TREE.items`, `COMPOSITION.content`).
 */
function asRmContainer(
  attribute: openehr_am.C_ATTRIBUTE,
  ownerRmType: string | undefined,
): openehr_am.C_ATTRIBUTE {
  const name = attribute.rm_attribute_name;
  if (
    attribute instanceof openehr_am.C_MULTIPLE_ATTRIBUTE || !ownerRmType ||
    !name || name.includes("/")
  ) {
    return attribute;
  }
  const rm = attributesFor(ownerRmType).find((a) => a.name === name);
  const max = rm?.multiplicity.max;
  if (!rm || (max !== null && max <= 1)) return attribute;
  const multi = new openehr_am.C_MULTIPLE_ATTRIBUTE();
  multi.rm_attribute_name = name;
  const existence = (attribute as { existence?: openehr_base.Multiplicity_interval })
    .existence;
  if (existence) {
    (multi as { existence?: openehr_base.Multiplicity_interval }).existence =
      existence;
  }
  (multi as { children?: openehr_am.C_OBJECT[] }).children =
    (attribute as { children?: openehr_am.C_OBJECT[] }).children;
  return multi;
}
