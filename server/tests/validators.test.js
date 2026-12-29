import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  registerSchema,
  loginSchema,
  createRoomSchema,
  updateProfileSchema,
  editMessageSchema,
} from '../validators/schemas.js';

describe('Zod request schemas', () => {
  it('accepts valid registration data and normalizes email', () => {
    const result = registerSchema.safeParse({
      username: '  alice  ',
      email: '  Alice@Example.COM ',
      password: 'password123',
    });
    assert.equal(result.success, true);
    assert.equal(result.data.username, 'alice');
    assert.equal(result.data.email, 'alice@example.com');
  });

  it('rejects short username, bad email, and short password', () => {
    const result = registerSchema.safeParse({
      username: 'ab',
      email: 'not-an-email',
      password: '123',
    });
    assert.equal(result.success, false);
    assert.ok(result.error.issues.length >= 3);
  });

  it('validates login credentials', () => {
    assert.equal(
      loginSchema.safeParse({ email: 'user@test.com', password: 'secret' }).success,
      true
    );
    assert.equal(
      loginSchema.safeParse({ email: 'user@test.com', password: '' }).success,
      false
    );
  });

  it('validates room creation and defaults description to empty string', () => {
    const valid = createRoomSchema.safeParse({ name: '  general  ' });
    assert.equal(valid.success, true);
    assert.equal(valid.data.name, 'general');
    assert.equal(valid.data.description, '');

    const invalid = createRoomSchema.safeParse({ name: '   ' });
    assert.equal(invalid.success, false);
  });

  it('validates profile bio length', () => {
    assert.equal(
      updateProfileSchema.safeParse({ displayName: 'Alice', bio: 'Hello!' }).success,
      true
    );
    assert.equal(
      updateProfileSchema.safeParse({ bio: 'x'.repeat(161) }).success,
      false
    );
  });

  it('validates edit message content', () => {
    assert.equal(
      editMessageSchema.safeParse({ content: '  updated text  ' }).data.content,
      'updated text'
    );
    assert.equal(editMessageSchema.safeParse({ content: '   ' }).success, false);
    assert.equal(
      editMessageSchema.safeParse({ content: 'x'.repeat(1001) }).success,
      false
    );
  });
});
