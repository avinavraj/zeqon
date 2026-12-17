export type ModuleId =
  | 'dashboard'
  | 'habits'
  | 'leaderboard'
  | 'achievements'
  | 'gaps'
  | 'goals'
  | 'workouts'
  | 'settings';

export type LifePillar =
  | 'physical'
  | 'mental'
  | 'business'
  | 'skill'
  | 'discipline'
  | 'productivity';

export interface PillarMeta {
  id: LifePillar;
  label: string;
  shortLabel: string;
  color: string;
  glow: string;
  description: string;
}

export interface Habit {
  id: string;
  title: string;
  pillar: LifePillar;
  xp: number;
  streak: number;
  targetDaysPerWeek: number;
  completedToday: boolean;
  /** 7 booleans from Mon -> Sun (last slot represents today) */
  history7d: boolean[];
  cue?: string;
}

export interface ExerciseEntry {
  id: string;
  name: string;
  sets: number;
  amount: number;
  unit: 'reps' | 'sec' | 'min';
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
}

export interface DetectedGap {
  id: string;
  pillar: LifePillar;
  severity: 'high' | 'medium' | 'low';
  source: 'habit' | 'workout' | 'goal' | 'pillar';
  title: string;
  detail: string;
  suggestedFix: string;
}

export interface SquadMember {
  id: string;
  name: string;
  handle: string;
  avatarInitials: string;
  accentColor: string;
  isCurrentUser: boolean;
  totalXp: number;
  monthlyXp: number;
  weeklyXp: number;
  streakDays: number;
  workoutsThisWeek: number;
  habitRatePct: number;
  lastAction: string;
  pillarScores: Record<LifePillar, number>;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  rarity: 'Common' | 'Rare' | 'Epic' | 'Apex';
  xpBonus: number;
  pillar?: LifePillar;
  check: (ctx: {
    habits: Habit[];
    workouts: WorkoutSession[];
    goals: Goal[];
    benchmarks: SelfGapBenchmark[];
    userStreak: number;
    userXp: number;
    squadRank: number;
  }) => { unlocked: boolean; progress: number; max: number };
}

export interface UserSettings {
  displayName: string;
  handle: string;
  squadName: string;
  theme: 'light' | 'dark';
  dailyXpTarget: number;
  primaryPractice: 'both' | 'calisthenics' | 'yoga';
  activePillars: LifePillar[];
  nudgeNotifications: boolean;
  compactSidebar: boolean;
}

export interface ZeqonState {
  habits: Habit[];
  workouts: WorkoutSession[];
  goals: Goal[];
  benchmarks: SelfGapBenchmark[];
  friends: SquadMember[];
  baseXp: number;
  baseMonthlyXp: number;
  baseWeeklyXp: number;
  baseStreak: number;
  nudgedFriendIds: string[];
  settings: UserSettings;
}
