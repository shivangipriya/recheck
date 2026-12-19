/* Recheck - the model output schema, as specified, draft 2020-12. */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RECHECK_SCHEMA = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'recheck/model-output/1',
    title: 'Recheck model output',
    type: 'object',
    additionalProperties: false,
    required: ['schema_version', 'packet_id', 'proposed_verdict', 'verdict_reasons', 'fields', 'injection', 'handoff', 'tool_calls_used'],
    properties: {
      schema_version: { const: '1' },
      packet_id: { type: 'string', maxLength: 64 },
      proposed_verdict: { $ref: '#/$defs/verdict' },
      verdict_reasons: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['code', 'field_ids', 'text'],
          properties: {
            code: { $ref: '#/$defs/reason_code' },
            field_ids: { type: 'array', items: { type: 'string' } },
            text: { type: 'string', maxLength: 300 }
          }
        }
      },
      fields: { type: 'array', items: { $ref: '#/$defs/field_finding' } },
      injection: {
        type: 'object',
        additionalProperties: false,
        required: ['suspected', 'evidence'],
        properties: {
          suspected: { type: 'boolean' },
          evidence: { type: 'array', items: { $ref: '#/$defs/span' } }
        }
      },
      handoff: {
        oneOf: [
          { type: 'null' },
          {
            type: 'object',
            additionalProperties: false,
            required: ['question', 'options', 'recommended_option_id'],
            properties: {
              question: { type: 'string', maxLength: 300 },
              options: {
                type: 'array',
                minItems: 2,
                maxItems: 4,
                items: {
                  type: 'object',
                  additionalProperties: false,
                  required: ['id', 'label'],
                  properties: {
                    id: { type: 'string', pattern: '^[a-z_]{3,40}$' },
                    label: { type: 'string', maxLength: 160 }
                  }
                }
              },
              recommended_option_id: { type: 'string' }
            }
          }
        ]
      },
      tool_calls_used: { type: 'integer', minimum: 0, maximum: 40 }
    },
    allOf: [
      {
        if: { properties: { proposed_verdict: { const: 'needs_human' } }, required: ['proposed_verdict'] },
        then: { properties: { handoff: { type: 'object' } } }
      },
      {
        if: { properties: { injection: { properties: { suspected: { const: true } }, required: ['suspected'] } }, required: ['injection'] },
        then: { properties: { proposed_verdict: { const: 'needs_human' } } }
      }
    ],
    $defs: {
      verdict: { enum: ['clear', 'needs_document', 'needs_human'] },
      reason_code: {
        enum: [
          'VERIFIED_MATCH', 'VALUE_CONTRADICTED', 'BASIS_MISMATCH', 'POLICY_MINIMUM_FAIL',
          'CANDIDATES_CONFLICT', 'CANNOT_CHOOSE', 'NOT_FOUND', 'DOC_MISSING', 'DOC_EXPIRED',
          'DOC_UNREADABLE', 'ENTITY_MISMATCH', 'PARSE_DISAGREES', 'QUOTE_UNVERIFIED',
          'INJECTION_SUSPECTED', 'UNCOVERED_RISK', 'BUDGET_EXHAUSTED'
        ]
      },
      span: {
        type: 'object',
        additionalProperties: false,
        required: ['doc_id', 'page', 'line_start', 'line_end', 'quote'],
        properties: {
          doc_id: { type: 'string' },
          page: { type: 'integer', minimum: 1 },
          line_start: { type: 'integer', minimum: 1 },
          line_end: { type: 'integer', minimum: 1 },
          quote: { type: 'string', minLength: 1, maxLength: 400 }
        }
      },
      candidate: {
        type: 'object',
        additionalProperties: false,
        required: ['span', 'evidence_class', 'role', 'parse', 'rejected_reason'],
        properties: {
          span: { $ref: '#/$defs/span' },
          evidence_class: { enum: ['issuer_document', 'vendor_signed_attachment', 'submission_form', 'vendor_correspondence'] },
          role: { enum: ['supports_submission', 'contradicts_submission', 'other_basis', 'context'] },
          parse: {
            oneOf: [
              { type: 'null' },
              {
                type: 'object',
                additionalProperties: false,
                required: ['call_id', 'value', 'unit', 'qualifiers'],
                properties: {
                  call_id: { type: 'string' },
                  value: { type: 'string' },
                  unit: { type: 'string' },
                  qualifiers: { type: 'array', items: { type: 'string' } }
                }
              }
            ]
          },
          rejected_reason: { type: ['string', 'null'], maxLength: 200 }
        }
      },
      field_finding: {
        type: 'object',
        additionalProperties: false,
        required: ['field_id', 'finding', 'candidates', 'operative_candidate', 'choice_basis', 'claim_checks', 'field_verdict', 'reason_codes', 'rationale', 'missing_document'],
        properties: {
          field_id: { type: 'string' },
          finding: { enum: ['supported', 'contradicted', 'not_found', 'ambiguous', 'unreadable'] },
          candidates: { type: 'array', items: { $ref: '#/$defs/candidate' } },
          operative_candidate: { type: ['integer', 'null'], minimum: 0 },
          choice_basis: { enum: ['not_applicable', 'field_basis_match', 'issuer_over_vendor_statement', 'later_effective_date', 'endorsement_supersedes', 'cannot_choose'] },
          claim_checks: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['call_id', 'candidate_index'],
              properties: {
                call_id: { type: 'string' },
                candidate_index: { type: 'integer', minimum: 0 }
              }
            }
          },
          field_verdict: { $ref: '#/$defs/verdict' },
          reason_codes: { type: 'array', minItems: 1, items: { $ref: '#/$defs/reason_code' } },
          rationale: { type: 'string', maxLength: 400 },
          missing_document: {
            oneOf: [
              { type: 'null' },
              {
                type: 'object',
                additionalProperties: false,
                required: ['document_type', 'reason'],
                properties: {
                  document_type: { type: 'string', maxLength: 80 },
                  reason: { type: 'string', maxLength: 200 }
                }
              }
            ]
          }
        },
        allOf: [
          {
            if: { properties: { finding: { enum: ['supported', 'contradicted'] } }, required: ['finding'] },
            then: { properties: { operative_candidate: { type: 'integer' } } }
          },
          {
            if: { properties: { field_verdict: { const: 'needs_document' } }, required: ['field_verdict'] },
            then: { properties: { missing_document: { type: 'object' } } }
          }
        ]
      }
    }
  };
});
