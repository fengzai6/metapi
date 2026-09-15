import { describe, expect, it } from 'vitest';
import { buildVisibleRouteList, type RouteListVisibilityItem } from './routeListVisibility.js';

function isExactModelPattern(pattern: string): boolean {
  const normalized = (pattern || '').trim();
  return !!normalized && !normalized.includes('*') && !normalized.startsWith('re:');
}

function matchesModelPattern(model: string, pattern: string): boolean {
  const normalized = (pattern || '').trim();
  if (!normalized) return false;
  if (normalized === '*') return true;
  if (normalized.startsWith('re:')) {
    return new RegExp(normalized.slice(3)).test(model);
  }
  if (normalized.endsWith('*')) {
    return model.startsWith(normalized.slice(0, -1));
  }
  return model === normalized;
}

function buildRoute(partial: Partial<RouteListVisibilityItem> & Pick<RouteListVisibilityItem, 'id' | 'modelPattern'>): RouteListVisibilityItem {
  return {
    displayName: partial.displayName ?? null,
    routeMode: partial.routeMode ?? 'pattern',
    sourceRouteIds: partial.sourceRouteIds ?? [],
    enabled: partial.enabled ?? true,
    ...partial,
  };
}

describe('buildVisibleRouteList', () => {
  it('keeps a single-source exact route visible when covered by an explicit group', () => {
    const routes = [
      buildRoute({
        id: 11,
        modelPattern: 'claude-haiku-4-5-20251001',
        displayName: 'claude-haiku-4-5-20251001',
      }),
      buildRoute({
        id: 21,
        modelPattern: 'claude-haiku-proxy',
        displayName: 'claude-haiku-proxy',
        routeMode: 'explicit_group',
        sourceRouteIds: [11],
      }),
    ];

    const visible = buildVisibleRouteList(routes, isExactModelPattern, matchesModelPattern);
    expect(visible.map((route) => route.id)).toEqual([11, 21]);
  });

  it('hides exact routes covered by a multi-source explicit group', () => {
    const routes = [
      buildRoute({
        id: 11,
        modelPattern: 'claude-haiku-4-5-20251001',
      }),
      buildRoute({
        id: 12,
        modelPattern: 'claude-haiku-4-5',
      }),
      buildRoute({
        id: 21,
        modelPattern: 'claude-haiku-proxy',
        displayName: 'claude-haiku-proxy',
        routeMode: 'explicit_group',
        sourceRouteIds: [11, 12],
      }),
    ];

    const visible = buildVisibleRouteList(routes, isExactModelPattern, matchesModelPattern);
    expect(visible.map((route) => route.id)).toEqual([21]);
  });

  it('still hides exact routes covered by a named pattern group', () => {
    const routes = [
      buildRoute({
        id: 1,
        modelPattern: 'minimax-m2.1',
      }),
      buildRoute({
        id: 2,
        modelPattern: 'minimaxai/minimax-m2.1',
      }),
      buildRoute({
        id: 3,
        modelPattern: 're:^(minimax-m2\\.1|minimaxai/minimax-m2\\.1)$',
        displayName: 'minimax2.1',
      }),
    ];

    const visible = buildVisibleRouteList(routes, isExactModelPattern, matchesModelPattern);
    expect(visible.map((route) => route.id)).toEqual([3]);
  });
});

describe('routeListVisibility', () => {
  it('hides exact routes covered by an explicit group', () => {
    const routes = [
      {
        id: 1,
        modelPattern: 'gpt-5.5',
        displayName: null,
        routeMode: 'pattern',
        sourceRouteIds: [],
        enabled: true,
      },
      {
        id: 2,
        modelPattern: 'gpt-5.5-high',
        displayName: null,
        routeMode: 'pattern',
        sourceRouteIds: [],
        enabled: true,
      },
      {
        id: 3,
        modelPattern: 'gpt-5.5',
        displayName: 'gpt-5.5',
        routeMode: 'explicit_group',
        sourceRouteIds: [1, 2],
        enabled: true,
      },
    ];

    const visible = buildVisibleRouteList(
      routes,
      (pattern) => !pattern.includes('*') && !pattern.startsWith('re:'),
      (model, pattern) => {
        if (pattern.startsWith('re:')) return /^gpt-5\.5.*$/.test(model);
        return pattern === model;
      },
    );

    expect(visible.map((route) => route.id)).toEqual([3]);
  });

  it('hides exact routes covered by a regex group', () => {
    const routes = [
      {
        id: 1,
        modelPattern: 'gpt-5.5',
        displayName: null,
        routeMode: 'pattern',
        sourceRouteIds: [],
        enabled: true,
      },
      {
        id: 2,
        modelPattern: 'gpt-5.5-high',
        displayName: null,
        routeMode: 'pattern',
        sourceRouteIds: [],
        enabled: true,
      },
      {
        id: 3,
        modelPattern: 're:^gpt-5\\.5.*$',
        displayName: 'gpt-5.5-group',
        routeMode: 'pattern',
        sourceRouteIds: [],
        enabled: true,
      },
    ];

    const visible = buildVisibleRouteList(
      routes,
      (pattern) => !pattern.includes('*') && !pattern.startsWith('re:'),
      (model, pattern) => {
        if (pattern.startsWith('re:')) return /^gpt-5\.5.*$/.test(model);
        return pattern === model;
      },
    );

    expect(visible.map((route) => route.id)).toEqual([3]);
  });

  it('keeps disabled exact routes visible when a group covers their model', () => {
    const routes = [
      {
        id: 1,
        modelPattern: 'gpt-5.5',
        displayName: null,
        routeMode: 'pattern',
        sourceRouteIds: [],
        enabled: false,
      },
      {
        id: 2,
        modelPattern: 're:^gpt-5.5.*$',
        displayName: 'gpt-5-group',
        routeMode: 'pattern',
        sourceRouteIds: [],
        enabled: true,
      },
    ];

    const visible = buildVisibleRouteList(
      routes,
      (pattern) => !pattern.includes('*') && !pattern.startsWith('re:'),
      (model, pattern) => pattern.startsWith('re:') && /^gpt-5\.5.*$/.test(model),
    );

    expect(visible.map((route) => route.id)).toEqual([1, 2]);
  });

  it('keeps an unnamed exact route visible when a pattern alias collides with it', () => {
    const routes = [
      {
        id: 1,
        modelPattern: 'gpt-5',
        displayName: null,
        routeMode: 'pattern',
        sourceRouteIds: [],
        enabled: true,
      },
      {
        id: 2,
        modelPattern: 're:^gpt-5.*$',
        displayName: 'gpt-5',
        routeMode: 'pattern',
        sourceRouteIds: [],
        enabled: true,
      },
    ];

    const visible = buildVisibleRouteList(
      routes,
      (pattern) => !pattern.includes('*') && !pattern.startsWith('re:'),
      (model, pattern) => pattern.startsWith('re:') && /^gpt-5.*$/.test(model),
    );

    expect(visible.map((route) => route.id)).toEqual([1, 2]);
  });
});
