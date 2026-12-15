const { test } = require('node:test');
const assert = require('node:assert/strict');
const { NodeApiError } = require('n8n-workflow');
const { leadMagicErrorBody, request } = require('../dist/nodes/LeadMagic/request.js');

test('leadMagicErrorBody parses legacy errors[] envelope with meta.request_id', () => {
  const error = {
    response: {
      body: {
        errors: [
          {
            code: 'insufficient_credits',
            title: 'Insufficient credits',
            detail: 'Not enough credits.',
            action: 'Add credits in the LeadMagic dashboard.',
          },
        ],
        meta: { request_id: 'req_legacy_1' },
      },
    },
  };
  assert.deepEqual(leadMagicErrorBody(error), {
    code: 'insufficient_credits',
    detail: 'Not enough credits.',
    action: 'Add credits in the LeadMagic dashboard.',
    requestId: 'req_legacy_1',
  });
});

test('leadMagicErrorBody falls back to title in legacy errors[] when detail is absent', () => {
  const error = {
    response: {
      data: JSON.stringify({
        errors: [{ code: 'rate_limited', title: 'Too Many Requests' }],
        meta: { request_id: 'req_legacy_2' },
      }),
    },
  };
  assert.deepEqual(leadMagicErrorBody(error), {
    code: 'rate_limited',
    detail: 'Too Many Requests',
    action: undefined,
    requestId: 'req_legacy_2',
  });
});

test('leadMagicErrorBody parses pure RFC 9457 top-level Problem Details', () => {
  const error = {
    response: {
      body: {
        type: 'https://leadmagic.io/errors/insufficient-credits',
        title: 'Insufficient credits',
        status: 402,
        detail: 'Your workspace is out of credits.',
        code: 'insufficient_credits',
        action: 'Top up credits before retrying.',
        instance: '/v1/people/email-finder#req_rfc_1',
      },
    },
  };
  assert.deepEqual(leadMagicErrorBody(error), {
    code: 'insufficient_credits',
    detail: 'Your workspace is out of credits.',
    action: 'Top up credits before retrying.',
    requestId: '/v1/people/email-finder#req_rfc_1',
  });
});

test('leadMagicErrorBody falls back to top-level title when RFC 9457 detail is absent', () => {
  const error = {
    cause: {
      response: {
        body: {
          type: 'https://leadmagic.io/errors/rate-limited',
          title: 'Rate limit exceeded',
          status: 429,
          code: 'rate_limit_exceeded',
          trace: { request_id: 'req_trace_99' },
        },
      },
    },
  };
  assert.deepEqual(leadMagicErrorBody(error), {
    code: 'rate_limit_exceeded',
    detail: 'Rate limit exceeded',
    action: undefined,
    requestId: 'req_trace_99',
  });
});

test('leadMagicErrorBody resolves requestId precedence meta.request_id > trace.request_id > instance', () => {
  const withMeta = {
    response: {
      body: {
        type: 'https://leadmagic.io/errors/bad-request',
        title: 'Bad Request',
        status: 400,
        meta: { request_id: 'req_from_meta' },
        trace: { request_id: 'req_from_trace' },
        instance: 'req_from_instance',
      },
    },
  };
  assert.equal(leadMagicErrorBody(withMeta).requestId, 'req_from_meta');

  const withTrace = {
    response: {
      body: {
        type: 'https://leadmagic.io/errors/bad-request',
        title: 'Bad Request',
        status: 400,
        trace: { request_id: 'req_from_trace' },
        instance: 'req_from_instance',
      },
    },
  };
  assert.equal(leadMagicErrorBody(withTrace).requestId, 'req_from_trace');

  const withInstance = {
    response: {
      body: {
        type: 'https://leadmagic.io/errors/bad-request',
        title: 'Bad Request',
        status: 400,
        instance: 'req_from_instance',
      },
    },
  };
  assert.equal(leadMagicErrorBody(withInstance).requestId, 'req_from_instance');
});

test('leadMagicErrorBody prefers errors[0] over top-level RFC 9457 fields when both exist', () => {
  const error = {
    response: {
      body: {
        type: 'https://leadmagic.io/errors/validation',
        title: 'Top-level title',
        status: 400,
        detail: 'Top-level detail',
        code: 'top_level_code',
        action: 'Top-level action',
        errors: [
          {
            code: 'legacy_code',
            detail: 'Legacy detail',
            action: 'Legacy action',
          },
        ],
        meta: { request_id: 'req_both_1' },
      },
    },
  };
  assert.deepEqual(leadMagicErrorBody(error), {
    code: 'legacy_code',
    detail: 'Legacy detail',
    action: 'Legacy action',
    requestId: 'req_both_1',
  });
});

test('leadMagicErrorBody falls back to top-level RFC 9457 fields when errors array is empty', () => {
  const error = {
    response: {
      body: {
        type: 'https://leadmagic.io/errors/not-found',
        title: 'Not Found',
        status: 404,
        detail: 'No matching record found.',
        code: 'not_found',
        errors: [],
        instance: 'req_empty_errors',
      },
    },
  };
  assert.deepEqual(leadMagicErrorBody(error), {
    code: 'not_found',
    detail: 'No matching record found.',
    action: undefined,
    requestId: 'req_empty_errors',
  });
});

test('leadMagicErrorBody skips non-error candidate bodies and rejects unsafe text', () => {
  const error = {
    response: { body: { unrelated: true } },
    cause: {
      response: {
        body: {
          type: 'https://leadmagic.io/errors/unauthorized',
          title: 'Invalid API key',
          status: 401,
          detail: 'unsafe <script>alert(1)</script>',
          code: 'invalid_api_key',
          action: 'Check your credential.',
          trace: { request_id: 'req_safe_1' },
        },
      },
    },
  };
  assert.deepEqual(leadMagicErrorBody(error), {
    code: 'invalid_api_key',
    detail: 'Invalid API key',
    action: 'Check your credential.',
    requestId: 'req_safe_1',
  });
});

test('request surfaces pure RFC 9457 Problem Details in NodeApiError without leaking secrets', async () => {
  const upstreamError = Object.assign(new Error('x-api-key: lm_top_secret'), {
    statusCode: 402,
    response: {
      body: {
        type: 'https://leadmagic.io/errors/insufficient-credits',
        title: 'Insufficient credits',
        status: 402,
        detail: 'Workspace credit balance is zero.',
        code: 'insufficient_credits',
        action: 'Add credits in the LeadMagic dashboard.',
        trace: { request_id: 'req_rfc_e2e' },
      },
    },
  });
  const context = {
    getNode: () => ({ name: 'LeadMagic', type: 'leadMagic', typeVersion: 1, position: [0, 0], parameters: {} }),
    helpers: {
      httpRequestWithAuthentication: async () => {
        throw upstreamError;
      },
    },
  };

  await assert.rejects(
    request.call(context, { method: 'POST', url: 'https://api.leadmagic.io/v1/people/email-finder' }, 2),
    (err) => {
      assert(err instanceof NodeApiError);
      assert.equal(err.httpCode, '402');
      assert.equal(err.context.itemIndex, 2);
      assert.equal(err.message, 'LeadMagic request failed (HTTP 402, insufficient_credits)');
      assert.equal(
        err.description,
        'Workspace credit balance is zero. Add credits in the LeadMagic dashboard. Request ID: req_rfc_e2e',
      );
      assert.doesNotMatch(JSON.stringify(err), /lm_top_secret/);
      return true;
    },
  );
});
