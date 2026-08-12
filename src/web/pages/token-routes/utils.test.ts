import { describe, expect, it, vi } from 'vitest';

vi.mock('../../components/BrandIcon.js', () => ({
  getBrand: () => null,
  normalizeBrandIconKey: (icon: string) => icon.trim().toLowerCase(),
}));

import {
  ROUTE_ICON_NONE_VALUE,
  normalizeChannels,
  normalizeRouteDisplayIconValue,
  resolveRouteIcon,
} from './utils.js';
import type { RouteChannel } from './types.js';

describe('token route icon helpers', () => {
  it('preserves the explicit no-icon sentinel during normalization', () => {
    expect(normalizeRouteDisplayIconValue(ROUTE_ICON_NONE_VALUE)).toBe(ROUTE_ICON_NONE_VALUE);
  });

  it('treats the explicit no-icon sentinel as no icon', () => {
    expect(resolveRouteIcon({ displayIcon: ROUTE_ICON_NONE_VALUE })).toEqual({ kind: 'none' });
  });
});

describe('normalizeChannels', () => {
  function buildChannel(id: number, priority: number, enabled: boolean): RouteChannel {
    return {
      id,
      accountId: id,
      tokenId: id,
      sourceModel: `model-${id}`,
      priority,
      weight: 1,
      enabled,
      manualOverride: false,
      successCount: 0,
      failCount: 0,
    };
  }

  it('keeps priority first, then prefers enabled channels within the same priority', () => {
    const sorted = normalizeChannels([
      buildChannel(1, 0, false),
      buildChannel(2, 1, true),
      buildChannel(3, 0, true),
      buildChannel(4, 0, false),
    ]);

    expect(sorted.map((channel) => channel.id)).toEqual([3, 1, 4, 2]);
  });
});
