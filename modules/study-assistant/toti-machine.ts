import type { ParsedCommand, StudyIntent } from './toti-nlu';

/**
 * Camada 2 — Máquina de Estados Explícita do Toti + Log Técnico de Auditoria (`AssistantTrace`).
 * Modelada com discriminated unions TypeScript e tabela formal de transições,
 * 100% determinística e testável por replay (sem vários useState desconectados).
 */

export type TotiStateName =
  | 'idle'
  | 'awaiting_command'
  | 'selecting_material'
  | 'selecting_note'
  | 'collecting_slots'
  | 'confirming_action'
  | 'executing_action'
  | 'showing_result'
  | 'preview_context'
  | 'notes_context'
  | 'session_active'
  | 'review_active'
  | 'planning_active'
  | 'error_recoverable';

export type TotiTraceResult = 'success' | 'ambiguous' | 'blocked' | 'error' | 'fallback';

export interface AssistantTrace {
  id: string;
  userId: string;
  rawText: string;
  normalizedText: string;
  previousState: TotiStateName;
  intent?: StudyIntent;
  matchedRuleId?: string;
  slots?: Record<string, unknown>;
  guardResult?: string;
  effects?: string[];
  nextState: TotiStateName;
  responseTemplateId?: string;
  result: TotiTraceResult;
  createdAt: number;
}

export type TotiEvent =
  | { type: 'SUBMIT_COMMAND'; parsed: ParsedCommand; userId: string }
  | { type: 'REQUIRE_MATERIAL_SELECTION'; intent: StudyIntent; count: number; userId: string }
  | { type: 'REQUIRE_NOTE_SELECTION'; intent: StudyIntent; count: number; userId: string }
  | { type: 'REQUIRE_CONFIRMATION'; actionLabel: string; userId: string }
  | { type: 'CONFIRM_ACTION'; userId: string }
  | { type: 'ACTION_SUCCEEDED'; nextState?: TotiStateName; templateId: string; effects?: string[]; userId: string }
  | { type: 'ACTION_FAILED'; reason: string; userId: string }
  | { type: 'ENTER_PLANNING'; userId: string }
  | { type: 'ENTER_SESSION'; userId: string }
  | { type: 'ENTER_REVIEW'; userId: string }
  | { type: 'CANCEL'; userId: string }
  | { type: 'RESET'; userId: string };

export interface TotiMachineContext {
  state: TotiStateName;
  lastIntent?: StudyIntent;
  pendingSlots?: Record<string, string | number | undefined>;
  pendingConfirmationLabel?: string;
  lastError?: string;
  traces: AssistantTrace[];
}

export interface TransitionRuleMeta {
  from: TotiStateName | '*';
  eventType: TotiEvent['type'];
  guard: string;
  requiredPermission: 'authenticated_owner';
  recoveryState: TotiStateName;
}

export const TOTI_TRANSITION_TABLE: TransitionRuleMeta[] = [
  { from: '*', eventType: 'CANCEL', guard: 'always', requiredPermission: 'authenticated_owner', recoveryState: 'awaiting_command' },
  { from: '*', eventType: 'RESET', guard: 'always', requiredPermission: 'authenticated_owner', recoveryState: 'idle' },
  { from: '*', eventType: 'SUBMIT_COMMAND', guard: 'valid_slots_and_authenticated', requiredPermission: 'authenticated_owner', recoveryState: 'error_recoverable' },
  { from: 'executing_action', eventType: 'REQUIRE_MATERIAL_SELECTION', guard: 'candidates > 1', requiredPermission: 'authenticated_owner', recoveryState: 'selecting_material' },
  { from: 'executing_action', eventType: 'REQUIRE_NOTE_SELECTION', guard: 'candidates > 1', requiredPermission: 'authenticated_owner', recoveryState: 'selecting_note' },
  { from: 'executing_action', eventType: 'REQUIRE_CONFIRMATION', guard: 'action_is_mutating_or_destructive', requiredPermission: 'authenticated_owner', recoveryState: 'confirming_action' },
  { from: 'confirming_action', eventType: 'CONFIRM_ACTION', guard: 'has_pending_confirmation', requiredPermission: 'authenticated_owner', recoveryState: 'executing_action' },
  { from: '*', eventType: 'ACTION_SUCCEEDED', guard: 'execution_ok', requiredPermission: 'authenticated_owner', recoveryState: 'showing_result' },
  { from: '*', eventType: 'ACTION_FAILED', guard: 'recoverable_error', requiredPermission: 'authenticated_owner', recoveryState: 'error_recoverable' },
  { from: '*', eventType: 'ENTER_PLANNING', guard: 'authenticated', requiredPermission: 'authenticated_owner', recoveryState: 'planning_active' },
  { from: '*', eventType: 'ENTER_SESSION', guard: 'authenticated', requiredPermission: 'authenticated_owner', recoveryState: 'session_active' },
  { from: '*', eventType: 'ENTER_REVIEW', guard: 'authenticated', requiredPermission: 'authenticated_owner', recoveryState: 'review_active' },
];

export function createInitialTotiMachine(): TotiMachineContext {
  return {
    state: 'idle',
    traces: [],
  };
}

let traceSeq = 0;
function makeTraceId(now: number): string {
  traceSeq += 1;
  return `tr_${now}_${traceSeq}`;
}

/**
 * Função de transição pura da máquina de estados do Toti (testável por replay!).
 */
export function transitionTotiMachine(
  ctx: TotiMachineContext,
  event: TotiEvent,
  now = Date.now()
): TotiMachineContext {
  const prev = ctx.state;

  const appendTrace = (
    nextState: TotiStateName,
    result: TotiTraceResult,
    extra: Partial<AssistantTrace> = {}
  ): TotiMachineContext => {
    const trace: AssistantTrace = {
      id: makeTraceId(now),
      userId: event.userId,
      rawText: extra.rawText || event.type,
      normalizedText: extra.normalizedText || event.type.toLowerCase(),
      previousState: prev,
      nextState,
      result,
      createdAt: now,
      ...extra,
    };
    return {
      ...ctx,
      state: nextState,
      traces: [...ctx.traces.slice(-49), trace],
    };
  };

  switch (event.type) {
    case 'RESET':
      return {
        ...appendTrace('idle', 'success', {
          guardResult: 'reset_allowed',
          responseTemplateId: 'tpl.reset',
        }),
        lastIntent: undefined,
        pendingSlots: undefined,
        pendingConfirmationLabel: undefined,
        lastError: undefined,
      };

    case 'CANCEL':
      return {
        ...appendTrace('awaiting_command', 'success', {
          intent: 'cancel',
          guardResult: 'cancelled_by_user',
          responseTemplateId: 'tpl.cancelled',
        }),
        pendingSlots: undefined,
        pendingConfirmationLabel: undefined,
        lastError: undefined,
      };

    case 'SUBMIT_COMMAND': {
      const { parsed } = event;
      if (parsed.intent === 'cancel') {
        return {
          ...appendTrace('awaiting_command', 'success', {
            rawText: parsed.rawText,
            normalizedText: parsed.normalizedText,
            intent: 'cancel',
            matchedRuleId: parsed.matchedRuleId,
            guardResult: 'cancelled_by_command',
            responseTemplateId: 'tpl.cancelled',
          }),
          pendingSlots: undefined,
          pendingConfirmationLabel: undefined,
          lastError: undefined,
        };
      }

      if (parsed.validationError) {
        return {
          ...appendTrace('collecting_slots', 'blocked', {
            rawText: parsed.rawText,
            normalizedText: parsed.normalizedText,
            intent: parsed.intent,
            matchedRuleId: parsed.matchedRuleId,
            slots: parsed.slots,
            guardResult: `slot_validation_failed:${parsed.validationError}`,
            responseTemplateId: 'tpl.slot_invalid',
          }),
          lastIntent: parsed.intent,
          pendingSlots: parsed.slots,
          lastError: parsed.validationError,
        };
      }

      if (parsed.intent === 'unknown') {
        return {
          ...appendTrace('awaiting_command', 'fallback', {
            rawText: parsed.rawText,
            normalizedText: parsed.normalizedText,
            intent: 'unknown',
            matchedRuleId: parsed.matchedRuleId,
            guardResult: 'out_of_catalog',
            responseTemplateId: 'tpl.fallback',
          }),
          lastIntent: 'unknown',
        };
      }

      return {
        ...appendTrace('executing_action', 'success', {
          rawText: parsed.rawText,
          normalizedText: parsed.normalizedText,
          intent: parsed.intent,
          matchedRuleId: parsed.matchedRuleId,
          slots: parsed.slots,
          guardResult: 'passed',
        }),
        lastIntent: parsed.intent,
        pendingSlots: parsed.slots,
        lastError: undefined,
      };
    }

    case 'REQUIRE_MATERIAL_SELECTION':
      return appendTrace('selecting_material', 'ambiguous', {
        intent: event.intent,
        guardResult: `disambiguate_materials:${event.count}`,
        responseTemplateId: 'tpl.select_material',
      });

    case 'REQUIRE_NOTE_SELECTION':
      return appendTrace('selecting_note', 'ambiguous', {
        intent: event.intent,
        guardResult: `disambiguate_notes:${event.count}`,
        responseTemplateId: 'tpl.select_note',
      });

    case 'REQUIRE_CONFIRMATION':
      return {
        ...appendTrace('confirming_action', 'blocked', {
          guardResult: 'awaiting_explicit_confirmation',
          responseTemplateId: 'tpl.confirm_action',
        }),
        pendingConfirmationLabel: event.actionLabel,
      };

    case 'CONFIRM_ACTION':
      if (prev !== 'confirming_action') {
        return appendTrace('error_recoverable', 'blocked', {
          guardResult: 'no_pending_confirmation',
        });
      }
      return {
        ...appendTrace('executing_action', 'success', {
          guardResult: 'confirmed_by_user',
        }),
        pendingConfirmationLabel: undefined,
      };

    case 'ACTION_SUCCEEDED':
      return {
        ...appendTrace(event.nextState || 'showing_result', 'success', {
          intent: ctx.lastIntent,
          effects: event.effects,
          responseTemplateId: event.templateId,
          guardResult: 'executed',
        }),
        lastError: undefined,
      };

    case 'ACTION_FAILED':
      return {
        ...appendTrace('error_recoverable', 'error', {
          intent: ctx.lastIntent,
          guardResult: `error:${event.reason}`,
          responseTemplateId: 'tpl.error_recoverable',
        }),
        lastError: event.reason,
      };

    case 'ENTER_PLANNING':
      return appendTrace('planning_active', 'success', {
        intent: 'plan_week',
        responseTemplateId: 'tpl.planning',
      });

    case 'ENTER_SESSION':
      return appendTrace('session_active', 'success', {
        intent: 'start_session',
        responseTemplateId: 'tpl.session',
      });

    case 'ENTER_REVIEW':
      return appendTrace('review_active', 'success', {
        intent: 'start_review',
        responseTemplateId: 'tpl.review',
      });
  }
}

const PERSISTED_STATE_PREFIX = 'thoth_toti_state_v1_';

/**
 * Persiste estado conversacional seguro no refresh (NUNCA restaura `confirming_action` ou ações destrutivas!).
 */
export function saveSafeTotiState(userId: string, ctx: TotiMachineContext): void {
  try {
    const safeState: TotiStateName =
      ctx.state === 'confirming_action' || ctx.state === 'executing_action'
        ? 'awaiting_command'
        : ctx.state;
    localStorage.setItem(
      `${PERSISTED_STATE_PREFIX}${userId}`,
      JSON.stringify({
        state: safeState,
        lastIntent: ctx.lastIntent,
        traces: ctx.traces.slice(-20),
      })
    );
  } catch {
    // ignore quota
  }
}

export function loadSafeTotiState(userId: string): TotiMachineContext {
  try {
    const raw = localStorage.getItem(`${PERSISTED_STATE_PREFIX}${userId}`);
    if (!raw) return createInitialTotiMachine();
    const parsed = JSON.parse(raw);
    const rawState = parsed?.state as TotiStateName;
    const safeState: TotiStateName =
      rawState === 'confirming_action' || rawState === 'executing_action'
        ? 'awaiting_command'
        : rawState || 'idle';
    return {
      state: safeState,
      lastIntent: parsed?.lastIntent,
      traces: Array.isArray(parsed?.traces) ? parsed.traces : [],
    };
  } catch {
    return createInitialTotiMachine();
  }
}
