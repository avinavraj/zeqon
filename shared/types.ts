export type ModuleId =
  | 'dashboard'
  | 'todos'
  | 'habits'
  | 'leaderboard'
  | 'achievements'
  | 'gaps'
  | 'goals'
  | 'workouts'
  | 'profile'
  | 'settings';

export type LifePillar = string;

export interface PillarMeta {
  id: LifePillar;
  label: string;
  shortLabel: string;
  color: string;
  glow: string;
  description: string;
}

export type HabitType = 'build' | 'break';
export type RoutinePhase = 'morning' | 'work' | 'evening' | 'anytime';

export interface HabitTrigger {
  id: string;
  habitId: string;
  dateKey: string;
  mood: string;
  cueNote?: string;
  createdAt: string;
}

export interface UrgeSurfLog {
  id: string;
  habitId: string;
  durationSec: number;
  dateKey: string;
  xpEarned: number;
  createdAt: string;
}

export interface Habit {
  id: string;
  title: string;
  pillar: LifePillar;
  xp: number;
  streak: number;
  targetDaysPerWeek: number;
  completedToday: boolean;
  /** Whether today is explicitly marked missed */
  missedToday?: boolean;
  /** Whether today was completed via the minimum viable floor version */
  floorToday?: boolean;
  /** Whether today is protected by a streak shield */
  shieldToday?: boolean;
  /** Real YYYY-MM-DD completion dates synced to calendar month & year */
  completedDates: string[];
  /** Explicitly marked missed YYYY-MM-DD dates */
  missedDates?: string[];
  /** YYYY-MM-DD dates completed with minimum viable floor version */
  floorDates?: string[];
  /** YYYY-MM-DD dates protected by a streak shield */
  shieldDates?: string[];
  /** Earliest YYYY-MM-DD date this habit is active from */
  createdAt?: string;
  /** Calendar month key (YYYY-MM) isolating this habit definition from other months */
  monthKey?: string;
  /** Stable lineage id connecting habits copied across months for continuous streaks */
  lineageId?: string;
  /** Derived 7-day rolling window ending today (kept in sync with completedDates) */
  history7d: boolean[];
  cue?: string;
  /** 'build' for positive habits, 'break' for anti-habits / loops to break */
  habitType?: HabitType;
  /** Minimum viable 2-minute version to keep the streak alive */
  floorVersion?: string;
  /** Routine phase grouping for habit chains */
  phase?: RoutinePhase;
  /** Optional anchor habit id for If-Then stacking */
  anchorHabitId?: string;
  /** Optional linked goal id */
  goalId?: string;
  /** Optional workout category that auto-checks this habit */
  linkedWorkoutCategory?: 'calisthenics' | 'yoga';
  /** Logged relapse / temptation triggers for break habits */
  triggers?: HabitTrigger[];
  /** Logged completed urge surfs for break habits */
  urgeSurfs?: UrgeSurfLog[];
}

export interface ExerciseSetEntry {
  value: number;
  weightKg?: number;
  completed: boolean;
  tag?: 'warmup' | 'normal' | 'failure';
  /** Optional Rate of Perceived Exertion (6–10) */
  rpe?: number;
}

export interface ExerciseEntry {
  id: string;
  name: string;
  sets: number;
  amount: number;
  unit: 'reps' | 'sec' | 'min' | 'kg';
  setEntries?: ExerciseSetEntry[];
  /** Optional superset group label (e.g., 'A', 'B', 'C') */
  supersetGroup?: string;
}

export interface WorkoutSession {
  id: string;
  title: string;
  category: 'calisthenics' | 'yoga';
  pillar: LifePillar;
  dateISO: string;
  durationMin: number;
  intensity: 'moderate' | 'high' | 'max';
  xpEarned: number;
  exercises: ExerciseEntry[];
  notes?: string;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  category: 'calisthenics' | 'yoga';
  pillar: LifePillar;
  durationMin: number;
  intensity: 'moderate' | 'high' | 'max';
  exercises: ExerciseEntry[];
  notes?: string;
  createdAt?: string;
}

export interface GoalMilestone {
  id: string;
  title: string;
  done: boolean;
}

export interface Goal {
  id: string;
  title: string;
  pillar: LifePillar;
  targetDate: string;
  xpReward: number;
  milestones: GoalMilestone[];
  status: 'active' | 'completed';
  /** Calendar month key (YYYY-MM) isolating this goal from other months */
  monthKey?: string;
  metricLabel?: string;
  currentValue?: number;
  targetValue?: number;
}

export interface SelfGapBenchmark {
  id: string;
  pillar: LifePillar;
  metric: string;
  unit: string;
  current: number;
  target: number;
  actionStep: string;
  /** Calendar month key (YYYY-MM) isolating this benchmark snapshot */
  monthKey?: string;
  /** Optional linked goal id */
  goalId?: string;
}

export interface DetectedGap {
  id: string;
  pillar: LifePillar;
  severity: 'high' | 'medium' | 'low';
  source: 'habit' | 'workout' | 'goal' | 'pillar' | 'trigger';
  title: string;
  detail: string;
  suggestedFix: string;
  /** Optional related entity ID for 1-click recovery actions */
  entityId?: string;
}

export interface CorrelationInsight {
  id: string;
  title: string;
  detail: string;
  tone: 'positive' | 'warning' | 'neutral';
  deltaPct?: number;
}

export interface DailyCalibration {
  dateKey: string;
  morningIntention?: string;
  nonNegotiableTodoId?: string;
  eveningEnergy?: number;
  eveningMood?: number;
  eveningReflection?: string;
  sleepHours?: number;
  updatedAt?: string;
}

export type SquadQuestMetric =
  | 'habit_rate'
  | 'workout_count'
  | 'xp_total'
  | 'active_days';

export interface SquadQuest {
  id: string;
  squadId: string;
  title: string;
  metricType: SquadQuestMetric;
  targetValue: number;
  currentValue: number;
  weekStart: string;
  createdBy?: string | null;
}

export interface SquadActivityItem {
  id: string;
  userId: string;
  userName: string;
  handle: string;
  kind: 'workout' | 'habit' | 'nudge' | 'quest';
  summary: string;
  createdAt: string;
}

export interface FocusSession {
  id: string;
  title: string;
  mode: 'pomodoro' | 'deep' | 'custom';
  durationMin: number;
  linkedTodoId?: string;
  linkedHabitId?: string;
  pillar: LifePillar;
  dateKey: string;
  xpEarned: number;
  completedAt: string;
}

export interface SquadMember {
  id: string;
  name: string;
  handle: string;
  avatarInitials: string;
  avatarUrl?: string | null;
  accentColor: string;
  isCurrentUser: boolean;
  totalXp: number;
  monthlyXp: number;
  weeklyXp: number;
  nonCrownXp?: number;
  streakDays: number;
  workoutsThisWeek: number;
  habitRatePct: number;
  lastAction: string;
  pillarScores: Record<LifePillar, number>;
}

export type AchievementCategory =
  | 'small-wins'
  | 'habits'
  | 'practice'
  | 'goals-gaps'
  | 'squad-xp';

export interface AchievementCheckContext {
  habits: Habit[];
  workouts: WorkoutSession[];
  goals: Goal[];
  benchmarks: SelfGapBenchmark[];
  userStreak: number;
  userXp: number;
  todayXp: number;
  dailyXpTarget: number;
  detectedGapCount: number;
  squadRank: number;
  pillarCount: number;
  currentMonthKey?: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  category: AchievementCategory;
  rarity: 'Common' | 'Rare' | 'Epic' | 'Apex';
  xpBonus: number;
  pillar?: LifePillar;
  check: (ctx: AchievementCheckContext) => {
    unlocked: boolean;
    progress: number;
    max: number;
  };
}

export interface PillarConfig {
  label: string;
  shortLabel: string;
  color: string;
  description: string;
}

export interface SocialLink {
  label: string;
  url: string;
}

export interface UserSettings {
  displayName: string;
  handle: string;
  squadName: string;
  theme: 'light' | 'dark';
  dailyXpTarget: number;
  primaryPractice: 'both' | 'calisthenics' | 'yoga';
  activePillars: LifePillar[];
  pillarConfigs: Record<LifePillar, PillarConfig>;
  nudgeNotifications: boolean;
  compactSidebar: boolean;
  /** Optional IANA timezone identifier (e.g. "Asia/Kolkata", "America/New_York") */
  timezone?: string;
  /** Optional profile bio (max 400 chars) */
  bio?: string;
  /** Optional quick social/external links (max 6 http/https links) */
  socialLinks?: SocialLink[];
}

export type TodoHorizon = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'lifetime';
export type TodoPriority = 'low' | 'medium' | 'high';

export interface TodoItem {
  id: string;
  title: string;
  horizon: TodoHorizon;
  pillar: LifePillar;
  priority: TodoPriority;
  done: boolean;
  dueDate?: string;
  scheduledTime?: string;
  notes?: string;
  /** Optional calendar month key (YYYY-MM) for monthly/weekly task isolation */
  monthKey?: string;
  /** Optional linked goal id */
  goalId?: string;
}

export interface ZeqonState {
  habits: Habit[];
  workouts: WorkoutSession[];
  goals: Goal[];
  benchmarks: SelfGapBenchmark[];
  todos: TodoItem[];
  friends: SquadMember[];
  calibrations?: DailyCalibration[];
  focusSessions?: FocusSession[];
  baseXp: number;
  baseMonthlyXp: number;
  baseWeeklyXp: number;
  baseStreak: number;
  nudgedFriendIds: string[];
  settings: UserSettings;
}
