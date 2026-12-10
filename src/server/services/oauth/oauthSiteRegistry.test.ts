import { migrateTestDb } from '../../test-fixtures/tempDb.js';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

type DbModule = typeof import('../../db/index.js');

describe('oauth site registry', () => {
  let db: DbModule['db'];
  let schema: DbModule['schema'];

  beforeAll(async () => {
    ({ db, schema } = await migrateTestDb());
  });

  beforeEach(async () => {
    await db.delete(schema.sites).run();
  });

  it('creates a missing oauth provider site on demand', async () => {
    const { ensureOauthProviderSite } = await import('./oauthSiteRegistry.js');
    const { getOAuthProviderDefinition } = await import('./providers.js');
    const definition = getOAuthProviderDefinition('codex');
    if (!definition) throw new Error('codex provider definition missing');

    await ensureOauthProviderSite(definition);

    const rows = await db.select().from(schema.sites).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.platform).toBe('codex');
  });

  it('keeps an existing oauth provider site without duplicating it', async () => {
    await db.insert(schema.sites).values({
      name: 'ChatGPT Codex OAuth',
      url: 'https://chatgpt.com/backend-api/codex',
      platform: 'codex',
      status: 'active',
      useSystemProxy: true,
    }).run();

    const { ensureOauthProviderSite } = await import('./oauthSiteRegistry.js');
    const { getOAuthProviderDefinition } = await import('./providers.js');
    const definition = getOAuthProviderDefinition('codex');
    if (!definition) throw new Error('codex provider definition missing');

    await ensureOauthProviderSite(definition);

    const rows = await db.select().from(schema.sites).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.useSystemProxy).toBe(true);
  });
});
