/**
 * Primitive schemas used by both main schemas and workflow schemas.
 * Extracted to avoid circular dependencies when workflow depends on these.
 */

import { z } from 'zod';

import { EXECUTION_MODES, SANDBOX_MODES } from '../constants/index.js';

export const FilePathSchema = z.string().min(1).max(4096);

export const ExecutionModeSchema = z.enum([EXECUTION_MODES.PLAN, EXECUTION_MODES.ASK]);

export const SandboxModeSchema = z.enum([SANDBOX_MODES.ENABLED, SANDBOX_MODES.DISABLED]);
