/* A small JSON Schema validator for the subset Recheck's model-output schema
   uses: draft 2020-12 keywords type, enum, const, required, properties,
   additionalProperties, items, minItems, maxItems, minLength, maxLength,
   minimum, maximum, pattern, oneOf, allOf, if/then, and local $ref.

   It returns a list of errors with a JSON pointer, in plain words. It is not a
   general validator: unknown keywords are ignored, which is the safe failure
   here because the schema is ours and fixed. */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RecheckValidate = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  function typeOf(v) {
    if (v === null) return 'null';
    if (Array.isArray(v)) return 'array';
    if (Number.isInteger(v)) return 'integer';
    if (typeof v === 'number') return 'number';
    return typeof v;
  }

  function matchesType(v, t) {
    var actual = typeOf(v);
    if (t === 'number') return actual === 'number' || actual === 'integer';
    if (t === 'integer') return actual === 'integer';
    return actual === t;
  }

  function deepEqual(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  function resolve(ref, rootSchema) {
    if (ref.indexOf('#/') !== 0) return null;
    var parts = ref.slice(2).split('/');
    var node = rootSchema;
    for (var i = 0; i < parts.length; i++) {
      var k = parts[i].replace(/~1/g, '/').replace(/~0/g, '~');
      if (node == null) return null;
      node = node[k];
    }
    return node || null;
  }

  function validate(instance, schema, rootSchema) {
    rootSchema = rootSchema || schema;
    var errors = [];
    walk(instance, schema, '', rootSchema, errors);
    return errors;
  }

  function walk(v, s, path, root, errors) {
    if (!s || typeof s !== 'object') return;

    if (s.$ref) {
      var target = resolve(s.$ref, root);
      if (!target) { errors.push({ path: path || '/', message: 'unknown $ref ' + s.$ref }); return; }
      walk(v, target, path, root, errors);
      return;
    }

    if (s.type) {
      var types = Array.isArray(s.type) ? s.type : [s.type];
      var ok = types.some(function (t) { return matchesType(v, t); });
      if (!ok) {
        errors.push({ path: path || '/', message: 'expected ' + types.join(' or ') + ', got ' + typeOf(v) });
        return;
      }
    }

    if (Object.prototype.hasOwnProperty.call(s, 'const') && !deepEqual(v, s.const)) {
      errors.push({ path: path || '/', message: 'must equal ' + JSON.stringify(s.const) });
    }

    if (s.enum && !s.enum.some(function (e) { return deepEqual(v, e); })) {
      errors.push({ path: path || '/', message: 'must be one of: ' + s.enum.join(', ') });
    }

    if (typeof v === 'string') {
      if (typeof s.minLength === 'number' && v.length < s.minLength) errors.push({ path: path || '/', message: 'shorter than ' + s.minLength + ' characters' });
      if (typeof s.maxLength === 'number' && v.length > s.maxLength) errors.push({ path: path || '/', message: 'longer than ' + s.maxLength + ' characters' });
      if (s.pattern && !new RegExp(s.pattern).test(v)) errors.push({ path: path || '/', message: 'does not match ' + s.pattern });
    }

    if (typeof v === 'number') {
      if (typeof s.minimum === 'number' && v < s.minimum) errors.push({ path: path || '/', message: 'below ' + s.minimum });
      if (typeof s.maximum === 'number' && v > s.maximum) errors.push({ path: path || '/', message: 'above ' + s.maximum });
    }

    if (Array.isArray(v)) {
      if (typeof s.minItems === 'number' && v.length < s.minItems) errors.push({ path: path || '/', message: 'needs at least ' + s.minItems + ' items' });
      if (typeof s.maxItems === 'number' && v.length > s.maxItems) errors.push({ path: path || '/', message: 'allows at most ' + s.maxItems + ' items' });
      if (s.items) v.forEach(function (item, i) { walk(item, s.items, path + '/' + i, root, errors); });
    }

    if (typeOf(v) === 'object') {
      if (s.required) {
        s.required.forEach(function (k) {
          if (!Object.prototype.hasOwnProperty.call(v, k)) errors.push({ path: path || '/', message: 'missing required property "' + k + '"' });
        });
      }
      if (s.properties) {
        Object.keys(s.properties).forEach(function (k) {
          if (Object.prototype.hasOwnProperty.call(v, k)) walk(v[k], s.properties[k], path + '/' + k, root, errors);
        });
      }
      if (s.additionalProperties === false && s.properties) {
        Object.keys(v).forEach(function (k) {
          if (!Object.prototype.hasOwnProperty.call(s.properties, k)) errors.push({ path: path + '/' + k, message: 'property "' + k + '" is not allowed' });
        });
      }
    }

    if (s.allOf) s.allOf.forEach(function (sub) { walk(v, sub, path, root, errors); });

    if (s.if) {
      var condErrors = [];
      walk(v, s.if, path, root, condErrors);
      if (condErrors.length === 0 && s.then) walk(v, s.then, path, root, errors);
      else if (condErrors.length > 0 && s.else) walk(v, s.else, path, root, errors);
    }

    if (s.oneOf) {
      var passing = 0, collected = [];
      s.oneOf.forEach(function (sub, i) {
        var errs = [];
        walk(v, sub, path, root, errs);
        if (errs.length === 0) passing++;
        else collected.push({ i: i, errs: errs });
      });
      if (passing !== 1) {
        if (passing === 0) {
          var best = collected.slice().sort(function (a, b) { return a.errs.length - b.errs.length; })[0];
          errors.push({ path: path || '/', message: 'matches none of the allowed shapes' + (best ? '; closest: ' + best.errs[0].message : '') });
        } else {
          errors.push({ path: path || '/', message: 'matches more than one allowed shape' });
        }
      }
    }
  }

  function summarise(errors, limit) {
    var n = limit || 3;
    return errors.slice(0, n).map(function (e) { return e.path + ': ' + e.message; }).join('; ');
  }

  return { validate: validate, summarise: summarise, typeOf: typeOf };
});
