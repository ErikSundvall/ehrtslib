/**
 * Minification-safe openEHR model class name lookup.
 *
 * Model classes in `base/`, `rm/`, and `am/` declare `static readonly _typeName`
 * with their unmangled openEHR class name, so type dispatch does not break when
 * bundlers (`esbuild`, `deno bundle --minify`, etc.) mangle `Function.name`.
 *
 * This module has zero imports so any model or tooling file can import it
 * without introducing module cycles.
 */

/**
 * Return the unmangled openEHR class name declared directly on `ctor` via
 * `static readonly _typeName` (without walking prototypes or reading
 * `ctor.name`). Returns `undefined` for untagged classes (including user
 * subclasses of tagged model classes).
 */
export function ownOpenEhrTypeName(ctor: unknown): string | undefined {
  if (typeof ctor !== "function") return undefined;
  if (!Object.hasOwn(ctor, "_typeName")) return undefined;
  const tag = (ctor as { _typeName?: unknown })._typeName;
  return typeof tag === "string" && tag.length > 0 ? tag : undefined;
}

/**
 * Return the unmangled openEHR class name for a constructor `ctor`, preferring
 * its own `_typeName` tag and falling back to `ctor.name`.
 */
export function openEhrTypeNameOfCtor(ctor: unknown): string | undefined {
  const own = ownOpenEhrTypeName(ctor);
  if (own) return own;
  if (typeof ctor !== "function") return undefined;
  const name = ctor.name;
  return typeof name === "string" && name.length > 0 ? name : undefined;
}

/**
 * Return the unmangled openEHR class name for an object instance via its
 * constructor's `_typeName` tag, falling back to `constructor.name`.
 * Returns `undefined` for primitives, `null`, plain `{}` objects, and arrays.
 */
export function openEhrTypeName(obj: unknown): string | undefined {
  if (obj === null || typeof obj !== "object") return undefined;
  const ctor = (obj as { constructor?: unknown }).constructor;
  if (typeof ctor !== "function" || ctor === Object || ctor === Array) {
    return undefined;
  }
  return openEhrTypeNameOfCtor(ctor);
}
