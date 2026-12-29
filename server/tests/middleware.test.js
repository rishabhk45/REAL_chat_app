import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import protect from '../middleware/authMiddleware.js';
import socketAuth from '../middleware/socketAuth.js';
import { errorHandler, notFound } from '../middleware/errorMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { createRoomSchema } from '../validators/schemas.js';
import AppError from '../utils/AppError.js';

const mockRes = () => {
  const res = { statusCode: 200, body: null };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (payload) => {
    res.body = payload;
    return res;
  };
  return res;
};

describe('Server middleware', () => {
  it('protect returns 401 when Authorization header is missing', async () => {
    const res = mockRes();
    let nextCalled = false;
    await protect({ headers: {} }, res, () => {
      nextCalled = true;
    });
    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
  });

  it('protect returns 401 for invalid Bearer token', async () => {
    process.env.JWT_SECRET = 'unit-test-secret';
    const res = mockRes();
    let nextCalled = false;
    await protect(
      { headers: { authorization: 'Bearer not-a-real-jwt' } },
      res,
      () => {
        nextCalled = true;
      }
    );
    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
  });

  it('socketAuth rejects missing and invalid handshake tokens', async () => {
    let err = null;
    await socketAuth({ handshake: { auth: {} }, data: {} }, (e) => {
      err = e;
    });
    assert.ok(err instanceof Error);

    process.env.JWT_SECRET = 'unit-test-secret';
    err = null;
    await socketAuth(
      { handshake: { auth: { token: 'invalid.token.value' } }, data: {} },
      (e) => {
        err = e;
      }
    );
    assert.ok(err instanceof Error);
  });

  it('validateBody returns 400 with field errors on invalid input', () => {
    const res = mockRes();
    let nextCalled = false;
    validateBody(createRoomSchema)({ body: { name: '   ' } }, res, () => {
      nextCalled = true;
    });
    assert.equal(res.statusCode, 400);
    assert.equal(nextCalled, false);
    assert.ok(Array.isArray(res.body.errors));
  });

  it('notFound passes 404 AppError to next', () => {
    let receivedError = null;
    notFound({ originalUrl: '/api/missing' }, mockRes(), (err) => {
      receivedError = err;
    });
    assert.ok(receivedError instanceof AppError);
    assert.equal(receivedError.statusCode, 404);
  });

  it('errorHandler formats AppError and hides unexpected error details in prod', () => {
    const res = mockRes();
    errorHandler(new AppError('Forbidden', 403), {}, res, () => {});
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.status, 'fail');
    assert.equal(res.body.message, 'Forbidden');

    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const res500 = mockRes();
    const originalError = console.error;
    console.error = () => {};
    errorHandler(new Error('sensitive internal crash'), {}, res500, () => {});
    console.error = originalError;
    process.env.NODE_ENV = prevEnv;
    assert.equal(res500.statusCode, 500);
    assert.equal(res500.body.message, 'Internal server error');
  });
});
