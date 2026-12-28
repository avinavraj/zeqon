import { z } from 'zod';
import { benchmarkSchema } from '../benchmarks/benchmarks.schema';
import { goalSchema } from '../goals/goals.schema';
import { habitSchema } from '../habits/habits.schema';
import { settingsSchema } from '../settings/settings.schema';
import { todoSchema } from '../todos/todos.schema';
import { workoutSchema } from '../workouts/workouts.schema';

export const workspaceSchema = z.object({
  state: z.object({
    habits: z.array(habitSchema).max(1000).default([]),
    workouts: z.array(workoutSchema).max(1000).default([]),
    goals: z.array(goalSchema).max(500).default([]),
    benchmarks: z.array(benchmarkSchema).max(500).default([]),
    todos: z.array(todoSchema).max(2000).default([]),
    settings: settingsSchema.optional(),
  }),
});
