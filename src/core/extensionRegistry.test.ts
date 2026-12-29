import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_EXTENSION_SLOTS,
  createDefaultExtensionRegistry,
  emitTelemetryEvent,
  getComputeProvider,
  registerCatalogAdapter,
  registerComputeProvider,
  registerTelemetrySink,
} from './extensionRegistry';
import {
  COMPUTE_PROTOCOL_VERSION,
  createStandardHttpAdapter,
} from './computeProtocol';
import { createStandardCatalogAdapter } from './catalogAdapter';

describe('extensionRegistry (Open-Core)', () => {
  it('provides built-in open-source compute, catalog adapters and 4 showcase slots', () => {
    const reg = createDefaultExtensionRegistry();
    expect(reg.computeProviders.map((p) => p.id)).toEqual([
      'colab-t4-open',
      'standard-http-v1',
    ]);
    expect(reg.catalogAdapters.map((a) => a.id)).toEqual(['standard-catalog-v1']);
    expect(reg.slots).toHaveLength(DEFAULT_EXTENSION_SLOTS.length);
    expect(reg.slots.map((s) => s.id)).toEqual([
      'compute-provider',
      'catalog-feed',
      '3dgs-pipeline',
      'embed-telemetry',
    ]);

    expect(getComputeProvider(reg, 'standard-http-v1').id).toBe('standard-http-v1');
    expect(getComputeProvider(reg, 'non-existent').id).toBe('colab-t4-open');
  });

  it('registers custom compute/catalog adapters immutably without mutating original registry', () => {
    const base = createDefaultExtensionRegistry();
    const customProvider = {
      ...createStandardHttpAdapter(),
      id: 'private-studio-v2',
      name: 'Private Studio Engine',
      protocolVersion: COMPUTE_PROTOCOL_VERSION,
    };
    const next = registerComputeProvider(base, customProvider);

    expect(base.computeProviders).toHaveLength(2);
    expect(next.computeProviders).toHaveLength(3);
    expect(getComputeProvider(next, 'private-studio-v2').name).toBe(
      'Private Studio Engine'
    );

    // Re-registering same ID replaces cleanly without duplicates
    const replaced = registerComputeProvider(next, {
      ...customProvider,
      name: 'Private Studio Engine Rev2',
    });
    expect(replaced.computeProviders).toHaveLength(3);
    expect(getComputeProvider(replaced, 'private-studio-v2').name).toBe(
      'Private Studio Engine Rev2'
    );

    const customCatalog = {
      ...createStandardCatalogAdapter(),
      id: 'erp-bridge-v1',
      name: 'ERP Bridge',
    };
    const withCat = registerCatalogAdapter(base, customCatalog);
    expect(base.catalogAdapters).toHaveLength(1);
    expect(withCat.catalogAdapters).toHaveLength(2);
  });

  it('dispatches telemetry events safely and isolates throwing sinks', () => {
    const base = createDefaultExtensionRegistry();
    const received = vi.fn();
    const badSink = {
      id: 'bad-sink',
      name: 'Throwing Sink',
      onEvent: () => {
        throw new Error('sink exploded');
      },
    };
    const goodSink = {
      id: 'good-sink',
      name: 'Observer Sink',
      onEvent: received,
    };

    const reg = registerTelemetrySink(registerTelemetrySink(base, badSink), goodSink);
    expect(base.telemetrySinks).toHaveLength(0);
    expect(reg.telemetrySinks).toHaveLength(2);

    const event = {
      type: 'compute_connected' as const,
      providerId: 'standard-http-v1',
      latencyMs: 38,
      timestamp: 123456,
    };
    expect(() => emitTelemetryEvent(reg, event)).not.toThrow();
    expect(received).toHaveBeenCalledWith(event);
  });
});
