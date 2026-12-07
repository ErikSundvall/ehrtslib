/**
 * Canonical JSON Deserializer for openEHR RM Objects
 * 
 * Simplified, non-configurable deserializer for canonical openEHR JSON.
 * This class is optimized for performance and minimal code size - it always:
 * - Infers an omitted `_type` only from the RM attribute's declared type, and
 *   only when that type is concrete (see below)
 * - Uses strict mode (fails on unknown types)
 * - Follows openEHR ITS-JSON specification strictly
 * - Does not support terse format parsing
 * 
 * **Omitted `_type`**: the openEHR JSON schemas (ITS-JSON) require `_type` only
 * where the RM attribute's declared type is abstract (`ITEM_STRUCTURE`,
 * `PARTY_PROXY`, `DATA_VALUE`, `UID_BASED_ID`, ...). Where the declared type is
 * concrete, an object without `_type` is an instance of exactly that type, even
 * when the type has subtypes (an `ELEMENT.name` without `_type` is a `DV_TEXT`,
 * never guessed to be a `DV_CODED_TEXT` from its shape). This deserializer
 * applies that rule and nothing else: no inference from the object's shape. An
 * object that has no `_type` and whose declared type is abstract (or unknown)
 * is an error. For shape-based inference and other options, use
 * JsonConfigurableDeserializer.
 * 
 * For configurable deserialization, use JsonConfigurableDeserializer instead.
 * 
 * @example
 * ```typescript
 * import { JsonCanonicalDeserializer } from './serialization/json/mod.ts';
 * 
 * const deserializer = new JsonCanonicalDeserializer();
 * const obj = deserializer.deserialize(jsonString);
 * ```
 */

import { TypeRegistry } from '../common/type_registry.ts';
import { registerOpenEhrModelTypes } from '../common/openehr_model_registry.ts';
import {
  DeserializationError,
  TypeNotFoundError,
} from '../common/errors.ts';
import { isAbstractType } from '../../meta/mod.ts';
import { declaredAttributeSlot } from './canonical_rm_values.ts';

/**
 * Canonical JSON Deserializer - Canonical openEHR JSON only
 */
export class JsonCanonicalDeserializer {
  private readonly TYPE_PROPERTY = '_type';
  
  /**
   * Deserialize a canonical JSON string to an RM object
   * 
   * @param json - JSON string to deserialize
   * @returns Deserialized object
   * @throws DeserializationError if deserialization fails
   * @throws TypeNotFoundError if type is not registered
   */
  deserialize<T = any>(json: string): T {
    registerOpenEhrModelTypes();
    try {
      const parsed = JSON.parse(json);
      return this.fromJsonObject(parsed);
    } catch (error) {
      if (error instanceof DeserializationError || error instanceof TypeNotFoundError) {
        throw error;
      }
      throw new DeserializationError(
        `Failed to parse JSON: ${error instanceof Error ? error.message : String(error)}`,
        json,
        error instanceof Error ? error : undefined
      );
    }
  }
  
  /**
   * Convert a plain JSON object to an RM object
   * 
   * @param obj - Plain JSON object
   * @param parentType - RM type of the object holding this value (if any)
   * @param propertyName - Attribute of `parentType` holding this value (if any)
   * @returns Deserialized RM object
   * @throws DeserializationError if type cannot be determined
   * @throws TypeNotFoundError if type is not registered
   */
  private fromJsonObject<T = any>(
    obj: any,
    parentType?: string,
    propertyName?: string,
  ): T {
    // Handle primitives
    if (obj === null || obj === undefined) {
      return obj;
    }
    
    if (typeof obj !== 'object') {
      return obj;
    }
    
    // Handle arrays
    if (Array.isArray(obj)) {
      return obj.map(item => this.fromJsonObject(item, parentType, propertyName)) as T;
    }
    
    // `_type` if present; otherwise the attribute's declared type when concrete
    const typeName = obj[this.TYPE_PROPERTY] ??
      this.declaredConcreteType(parentType, propertyName);
    
    if (!typeName) {
      const slot = declaredAttributeSlot(parentType, propertyName);
      throw new DeserializationError(
        slot?.isRmObject
          ? `Missing _type for attribute '${propertyName}' of ${parentType}: its declared type ${slot.typeName} is abstract, so _type is required`
          : `Cannot determine type for object: _type is missing and no RM attribute type is known for ${
            parentType ? `'${propertyName}' of ${parentType}` : 'the root object'
          }`,
        JSON.stringify(obj)
      );
    }
    
    // Get constructor - must be registered
    const constructor = TypeRegistry.getConstructor(typeName);
    
    if (!constructor) {
      throw new TypeNotFoundError(
        typeName,
        JSON.stringify(obj) + ' (canonical deserializer, strict mode)'
      );
    }
    
    // Create instance
    const instance = new constructor();
    
    // Populate properties
    for (const [key, value] of Object.entries(obj)) {
      // Skip type property
      if (key === this.TYPE_PROPERTY) {
        continue;
      }
      
      // Recursively deserialize property
      try {
        instance[key] = this.fromJsonObject(value, typeName, key);
      } catch (error) {
        throw new DeserializationError(
          `Failed to deserialize property '${key}' of ${typeName}: ${
            error instanceof Error ? error.message : String(error)
          } (canonical deserializer, strict mode)`,
          JSON.stringify(obj),
          error instanceof Error ? error : undefined
        );
      }
    }
    
    return instance as T;
  }

  /**
   * Declared RM type of `parentType.propertyName` when it is a concrete RM
   * class (an omitted `_type` then means exactly that class).
   */
  private declaredConcreteType(
    parentType: string | undefined,
    propertyName: string | undefined,
  ): string | undefined {
    const slot = declaredAttributeSlot(parentType, propertyName);
    return slot?.isRmObject && !isAbstractType(slot.typeName)
      ? slot.typeName
      : undefined;
  }
}