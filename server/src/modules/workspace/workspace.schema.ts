import { z } from 'zod';
import { benchmarkSchema } from '../benchmarks/benchmarks.schema';
import { goalSchema } from '../goals/goals.schema';
import { habitSchema } from '../habits/habits.schema';
import { settingsSchema } from '../settings/settings.schema';
import { todoSchema } from '../todos/todos.schema';
import { workoutSchema } from '../workouts/workouts.schema';

function hasDuplicateIds(items: Array<{ id: string }>): boolean {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) return true;
    seen.add(item.id);
  }
  return false;
}

export const workspaceSchema = z
  .object({
    state: z
      .object({
        habits: z.array(habitSchema).max(1000).default([]),
        workouts: z.array(workoutSchema).max(1000).default([]),
        goals: z.array(goalSchema).max(500).default([]),
        benchmarks: z.array(benchmarkSchema).max(500).default([]),
        todos: z.array(todoSchema).max(2000).default([]),
        settings: settingsSchema.optional(),
      })
      .strict()
      .superRefine((val, ctx) => {
        for (const [field, arr] of [
          ['habits', val.habits],
          ['workouts', val.workouts],
          ['goals', val.goals],
          ['benchmarks', val.benchmarks],
          ['todos', val.todos],
        ] as const) {
          if (hasDuplicateIds(arr)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: [field],
              message: `Duplicate IDs are not allowed in ${field}.`,
            });
          }
        }
      }),
  })
  .strict();

export const workspaceDemoSchema = workspaceSchema
  .extend({
    confirmOverwrite: z.boolean().optional(),
  })
  .strict();
