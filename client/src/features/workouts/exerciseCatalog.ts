import type { ExerciseEntry, WorkoutSession } from '../../types/zeqon';

export interface QuickPickMovement {
  name: string;
  category: WorkoutSession['category'];
  unit: ExerciseEntry['unit'];
  defaultValue: number;
  weighted?: boolean;
}

export const EXERCISE_CATALOG: QuickPickMovement[] = [
  // Calisthenics & Bodyweight
  { name: 'Pull-ups', category: 'calisthenics', unit: 'reps', defaultValue: 8, weighted: true },
  { name: 'Chin-ups', category: 'calisthenics', unit: 'reps', defaultValue: 8, weighted: true },
  { name: 'Dips', category: 'calisthenics', unit: 'reps', defaultValue: 10, weighted: true },
  { name: 'Push-ups', category: 'calisthenics', unit: 'reps', defaultValue: 15, weighted: true },
  { name: 'Diamond Push-ups', category: 'calisthenics', unit: 'reps', defaultValue: 12 },
  { name: 'Pike Push-ups', category: 'calisthenics', unit: 'reps', defaultValue: 10 },
  { name: 'Archer Push-ups', category: 'calisthenics', unit: 'reps', defaultValue: 8 },
  { name: 'Muscle-ups', category: 'calisthenics', unit: 'reps', defaultValue: 4 },
  { name: 'Ring Rows', category: 'calisthenics', unit: 'reps', defaultValue: 12 },
  { name: 'Bulgarian Split Squats', category: 'calisthenics', unit: 'reps', defaultValue: 10, weighted: true },
  { name: 'Pistol Squats', category: 'calisthenics', unit: 'reps', defaultValue: 6 },
  { name: 'Hanging Leg Raises', category: 'calisthenics', unit: 'reps', defaultValue: 10 },
  { name: 'Handstand Hold', category: 'calisthenics', unit: 'sec', defaultValue: 30 },
  { name: 'L-Sit Hold', category: 'calisthenics', unit: 'sec', defaultValue: 20 },
  { name: 'Plank Hold', category: 'calisthenics', unit: 'sec', defaultValue: 60 },
  { name: 'Dead Hang', category: 'calisthenics', unit: 'sec', defaultValue: 60 },
  { name: 'Hollow Body Hold', category: 'calisthenics', unit: 'sec', defaultValue: 30 },
  { name: 'Skin the Cat', category: 'calisthenics', unit: 'reps', defaultValue: 5 },

  // Yoga & Mobility
  { name: 'Sun Salutation A', category: 'yoga', unit: 'reps', defaultValue: 5 },
  { name: 'Sun Salutation B', category: 'yoga', unit: 'reps', defaultValue: 3 },
  { name: 'Downward Dog', category: 'yoga', unit: 'sec', defaultValue: 60 },
  { name: 'Warrior II Flow', category: 'yoga', unit: 'sec', defaultValue: 60 },
  { name: 'Pigeon Pose', category: 'yoga', unit: 'sec', defaultValue: 90 },
  { name: 'Crow Pose (Bakasana)', category: 'yoga', unit: 'sec', defaultValue: 25 },
  { name: 'Boat Pose (Navasana)', category: 'yoga', unit: 'sec', defaultValue: 45 },
  { name: 'Wheel Pose (Urdhva Dhanurasana)', category: 'yoga', unit: 'sec', defaultValue: 30 },
  { name: 'Headstand (Sirsasana)', category: 'yoga', unit: 'sec', defaultValue: 45 },
  { name: 'Child’s Pose Reset', category: 'yoga', unit: 'min', defaultValue: 3 },
  { name: 'Deep Squat Mobility', category: 'yoga', unit: 'min', defaultValue: 3 },
  { name: 'Shoulder Dislocates', category: 'yoga', unit: 'reps', defaultValue: 12 },
  { name: 'Box Breathing (4-4-4-4)', category: 'yoga', unit: 'min', defaultValue: 5 },
  { name: 'Savasana Breath Reset', category: 'yoga', unit: 'min', defaultValue: 5 },
];
