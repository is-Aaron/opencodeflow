/**
 * Shared Zod Schema Tests
 *
 * Tests for WorkflowNodeSchema discriminated union, ensuring that
 * type-config pairings are correctly enforced at runtime.
 */

import { describe, it, expect } from 'vitest';

import { WorkflowNodeSchema, StartNodeConfigSchema, NodeTypeSchema } from '../schemas/index.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const baseNode = {
  id: 'node-1',
  name: 'Test Node',
  position: { x: 0, y: 0 },
};

// ---------------------------------------------------------------------------
// WorkflowNodeSchema — discriminated union
// ---------------------------------------------------------------------------

describe('WorkflowNodeSchema', () => {
  describe('valid nodes', () => {
    it('should accept a valid opencodeCli node', () => {
      const result = WorkflowNodeSchema.safeParse({
        ...baseNode,
        type: 'opencodeCli',
        config: { prompt: 'hello' },
      });
      expect(result.success).toBe(true);
    });

    it('should accept a valid condition node', () => {
      const result = WorkflowNodeSchema.safeParse({
        ...baseNode,
        type: 'condition',
        config: {
          condition: {
            mode: 'simple',
            simple: { field: 'exitCode', operator: '==', value: 0 },
          },
        },
      });
      expect(result.success).toBe(true);
    });

    it('should accept a valid loop node', () => {
      const result = WorkflowNodeSchema.safeParse({
        ...baseNode,
        type: 'loop',
        config: { loopType: 'fixed', maxIterations: 5 },
      });
      expect(result.success).toBe(true);
    });

    it('should accept a valid start node with empty config', () => {
      const result = WorkflowNodeSchema.safeParse({
        ...baseNode,
        type: 'start',
        config: {},
      });
      expect(result.success).toBe(true);
    });
  });

  describe('type-config mismatch rejection', () => {
    it('should reject opencodeCli type with condition config', () => {
      const result = WorkflowNodeSchema.safeParse({
        ...baseNode,
        type: 'opencodeCli',
        config: {
          condition: {
            mode: 'simple',
            simple: { field: 'exitCode', operator: '==', value: 0 },
          },
        },
      });
      expect(result.success).toBe(false);
    });

    it('should reject condition type with opencodeCli config', () => {
      const result = WorkflowNodeSchema.safeParse({
        ...baseNode,
        type: 'condition',
        config: { prompt: 'hello' },
      });
      expect(result.success).toBe(false);
    });

    it('should reject loop type with opencodeCli config', () => {
      const result = WorkflowNodeSchema.safeParse({
        ...baseNode,
        type: 'loop',
        config: { prompt: 'hello' },
      });
      expect(result.success).toBe(false);
    });
  });

  describe('invalid type rejection', () => {
    it('should reject an unknown node type', () => {
      const result = WorkflowNodeSchema.safeParse({
        ...baseNode,
        type: 'nonexistent',
        config: {},
      });
      expect(result.success).toBe(false);
    });

    it('should reject missing type', () => {
      const result = WorkflowNodeSchema.safeParse({
        ...baseNode,
        config: { prompt: 'hello' },
      });
      expect(result.success).toBe(false);
    });
  });

  describe('base field validation', () => {
    it('should reject empty id', () => {
      const result = WorkflowNodeSchema.safeParse({
        ...baseNode,
        id: '',
        type: 'start',
        config: {},
      });
      expect(result.success).toBe(false);
    });

    it('should reject empty name', () => {
      const result = WorkflowNodeSchema.safeParse({
        ...baseNode,
        name: '',
        type: 'start',
        config: {},
      });
      expect(result.success).toBe(false);
    });

    it('should reject missing position', () => {
      const result = WorkflowNodeSchema.safeParse({
        id: 'node-1',
        name: 'Test',
        type: 'start',
        config: {},
      });
      expect(result.success).toBe(false);
    });
  });
});

// ---------------------------------------------------------------------------
// StartNodeConfigSchema — strict mode
// ---------------------------------------------------------------------------

describe('StartNodeConfigSchema', () => {
  it('should accept an empty object', () => {
    const result = StartNodeConfigSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it('should reject extra properties (strict mode)', () => {
    const result = StartNodeConfigSchema.safeParse({ unexpected: true });
    expect(result.success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// NodeTypeSchema — enum values
// ---------------------------------------------------------------------------

describe('NodeTypeSchema', () => {
  const validTypes = ['opencodeCli', 'condition', 'loop', 'start'];

  for (const t of validTypes) {
    it(`should accept "${t}"`, () => {
      expect(NodeTypeSchema.safeParse(t).success).toBe(true);
    });
  }

  it('should reject invalid type', () => {
    expect(NodeTypeSchema.safeParse('unknown').success).toBe(false);
  });

  it('should reject empty string', () => {
    expect(NodeTypeSchema.safeParse('').success).toBe(false);
  });
});
