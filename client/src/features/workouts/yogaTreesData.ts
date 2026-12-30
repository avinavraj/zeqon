import type { SkillTier } from './skillTreesData';

export interface YogaNode {
  name: string;
  sanskrit?: string;
  query: string;
  target: string;
  targetValue: number;
  unit: 'reps' | 'sec' | 'min';
  tier: SkillTier;
  cue?: string;
  aliases?: string[];
  unilateral?: boolean;
}

export interface YogaTrack {
  id: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  nodes: YogaNode[];
}

function y(
  name: string,
  tier: SkillTier,
  targetValue: number,
  unit: 'reps' | 'sec' | 'min',
  query: string,
  cue: string,
  opts?: { sanskrit?: string; aliases?: string[]; unilateral?: boolean; targetLabel?: string }
): YogaNode {
  return {
    name,
    sanskrit: opts?.sanskrit,
    tier,
    targetValue,
    unit,
    query,
    cue,
    aliases: opts?.aliases,
    unilateral: opts?.unilateral,
    target:
      opts?.targetLabel ??
      (unit === 'sec'
        ? `${targetValue}s${opts?.unilateral ? ' / side' : ' hold'}`
        : unit === 'min'
          ? `${targetValue} min`
          : `${targetValue} rounds`),
  };
}

export const YOGA_TRACKS: YogaTrack[] = [
  {
    id: 'vinyasa',
    shortLabel: 'Vinyasa & Sun',
    title: 'Sun Salutations & Vinyasa',
    subtitle: 'Foundational breath-to-movement flow sequences',
    nodes: [
      y('Mountain Pose', 'beginner', 60, 'sec', 'mountain', 'Grounded feet, tall crown, soft jaw', { sanskrit: 'Tadasana' }),
      y('Standing Half Lift', 'beginner', 30, 'sec', 'forward fold', 'Flat spine, fingertips light on shins', { sanskrit: 'Ardha Uttanasana' }),
      y('Downward Facing Dog', 'beginner', 60, 'sec', 'downward dog', 'Long spine, active palms, pedal heels gently', { sanskrit: 'Adho Mukha Svanasana', aliases: ['downward dog'] }),
      y('Upward Facing Dog', 'beginner', 30, 'sec', 'cobra', 'Thighs lifted, heart open, shoulders down', { sanskrit: 'Urdhva Mukha Svanasana', aliases: ['upward dog'] }),
      y('Chaturanga Dandasana', 'intermediate', 20, 'sec', 'push-up', 'Elbows grazed close to ribs, hollow body line', { sanskrit: 'Chaturanga', aliases: ['chaturanga'] }),
      y('Sun Salutation A', 'beginner', 5, 'reps', 'sun salutation', 'One breath per transition through classic 9-pose cycle', { sanskrit: 'Surya Namaskar A', aliases: ['surya namaskar'] }),
      y('Sun Salutation B', 'intermediate', 5, 'reps', 'sun salutation', 'Adds Chair and Warrior I for heat and stamina', { sanskrit: 'Surya Namaskar B' }),
      y('Classical Sun Salutation', 'beginner', 6, 'reps', 'sun salutation', '12-step traditional flow with low lunge', { sanskrit: 'Surya Namaskar C' }),
      y('Moon Salutation', 'beginner', 3, 'reps', 'lunge', 'Cooling lateral flow moving across the mat', { sanskrit: 'Chandra Namaskar' }),
      y('Stepping Transition', 'beginner', 8, 'reps', 'lunge', 'Quiet controlled step from Down Dog to hands'),
      y('Float Forward', 'advanced', 5, 'reps', 'handstand', 'Hips stack over wrists before landing toes softly'),
      y('Jump Back to Chaturanga', 'advanced', 5, 'reps', 'push-up', 'Lift through core and land softly in low plank'),
      y('Jump Through to Seated', 'elite', 5, 'reps', 'l-sit', 'Thread straight legs smoothly between hands'),
      y('Lolasana Transition', 'elite', 3, 'reps', 'l-sit', 'Hover knees and swing fluidly back to plank', { sanskrit: 'Lolasana' }),
    ],
  },
  {
    id: 'standing',
    shortLabel: 'Standing',
    title: 'Standing Strength & Balance',
    subtitle: 'Stability, ankle control, and grounded lower-body heat',
    nodes: [
      y('Chair Pose', 'beginner', 45, 'sec', 'squat', 'Weight in heels, ribs drawn in, arms tall', { sanskrit: 'Utkatasana' }),
      y('Warrior I', 'beginner', 45, 'sec', 'lunge', 'Square hips forward, grounded back heel', { sanskrit: 'Virabhadrasana I', unilateral: true }),
      y('Warrior II', 'beginner', 60, 'sec', 'lunge', 'Open hips, steady gaze over front fingertips', { sanskrit: 'Virabhadrasana II', unilateral: true, aliases: ['warrior ii flow'] }),
      y('Reverse Warrior', 'beginner', 30, 'sec', 'side bend', 'Lift top ribs to sky without collapsing back knee', { sanskrit: 'Viparita Virabhadrasana', unilateral: true }),
      y('Extended Side Angle', 'beginner', 45, 'sec', 'lunge', 'Long line from back heel through top fingertips', { sanskrit: 'Utthita Parsvakonasana', unilateral: true }),
      y('Triangle Pose', 'beginner', 45, 'sec', 'triangle', 'Stack shoulders cleanly, lengthen both waist sides', { sanskrit: 'Trikonasana', unilateral: true }),
      y('Tree Pose', 'beginner', 60, 'sec', 'balance', 'Foot above or below knee, steady drishti focus', { sanskrit: 'Vrksasana', unilateral: true }),
      y('Warrior III', 'intermediate', 30, 'sec', 'single leg', 'Square pelvis parallel to mat, strong back heel', { sanskrit: 'Virabhadrasana III', unilateral: true }),
      y('Half Moon', 'intermediate', 35, 'sec', 'balance', 'Open hips & chest sideways with floating top leg', { sanskrit: 'Ardha Chandrasana', unilateral: true }),
      y('Eagle Pose', 'intermediate', 40, 'sec', 'squat', 'Squeeze inner thighs and lift elbows to shoulder line', { sanskrit: 'Garudasana', unilateral: true }),
      y('Dancer Pose', 'intermediate', 30, 'sec', 'quad stretch', 'Kick back foot evenly into hand to open chest', { sanskrit: 'Natarajasana', unilateral: true }),
      y('Standing Split', 'intermediate', 35, 'sec', 'hamstring', 'Fold torso over standing leg, square lifting hip', { sanskrit: 'Urdhva Prasarita Eka Padasana', unilateral: true }),
      y('Extended Hand-to-Toe', 'advanced', 30, 'sec', 'hamstring', 'Stand tall extending raised leg straight ahead', { sanskrit: 'Utthita Hasta Padangusthasana', unilateral: true }),
      y('Sugarcane Pose', 'advanced', 25, 'sec', 'quad stretch', 'Bind top ankle in Half Moon for open hip & shoulder', { sanskrit: 'Ardha Chandra Chapasana', unilateral: true }),
    ],
  },
  {
    id: 'hips',
    shortLabel: 'Hips & Splits',
    title: 'Hip Openers & Splits',
    subtitle: 'Deep external/internal rotation and split mobility',
    nodes: [
      y('Easy Pose', 'beginner', 60, 'sec', 'stretch', 'Relaxed crossed-leg seat, pelvis elevated if tight', { sanskrit: 'Sukhasana' }),
      y('Butterfly Pose', 'beginner', 60, 'sec', 'butterfly', 'Soles together, tall spine, knees soften outward', { sanskrit: 'Baddha Konasana' }),
      y('Happy Baby', 'beginner', 60, 'sec', 'happy baby', 'Keep sacrum heavy while pulling knees wide', { sanskrit: 'Ananda Balasana' }),
      y('90/90 Hip Switch', 'beginner', 12, 'reps', '90/90', 'Smooth internal & external hip rotation switch', { aliases: ['90/90 hold'] }),
      y('Low Lunge', 'beginner', 45, 'sec', 'lunge', 'Tuck tailbone gently to feel deep hip flexor release', { sanskrit: 'Anjaneyasana', unilateral: true }),
      y('Garland Deep Squat', 'beginner', 90, 'sec', 'deep squat', 'Heels grounded, elbows gently press knees open', { sanskrit: 'Malasana', aliases: ['deep squat mobility'] }),
      y('Lizard Pose', 'intermediate', 60, 'sec', 'lunge', 'Elbows toward mat keeping front knee tracking straight', { sanskrit: 'Utthan Pristhasana', unilateral: true }),
      y('Pigeon Pose', 'intermediate', 90, 'sec', 'pigeon', 'Square hips evenly, soften shoulders and jaw', { sanskrit: 'Eka Pada Rajakapotasana', unilateral: true }),
      y('Double Pigeon', 'intermediate', 60, 'sec', 'pigeon', 'Stack shins parallel to release deep outer glutes', { sanskrit: 'Agnistambhasana', unilateral: true }),
      y('Frog Pose', 'intermediate', 60, 'sec', 'frog', 'Inner knees wide, hips aligned directly with knees', { sanskrit: 'Mandukasana' }),
      y('Half Split', 'beginner', 45, 'sec', 'hamstring', 'Hips over back knee, flex front toes cleanly', { sanskrit: 'Ardha Hanumanasana', unilateral: true }),
      y('Front Split', 'advanced', 45, 'sec', 'split', 'Square pelvis — use blocks for steady height', { sanskrit: 'Hanumanasana', unilateral: true }),
      y('Middle Split', 'advanced', 45, 'sec', 'split', 'Active inner thighs, progressive height over weeks', { sanskrit: 'Samakonasana' }),
      y('Half Lotus', 'intermediate', 60, 'sec', 'stretch', 'Hinge from hip rather than torqueing the knee', { sanskrit: 'Ardha Padmasana', unilateral: true }),
      y('Full Lotus', 'advanced', 60, 'sec', 'stretch', 'Only after open hips — zero knee discomfort', { sanskrit: 'Padmasana' }),
    ],
  },
  {
    id: 'folds',
    shortLabel: 'Folds & Ham',
    title: 'Hamstrings & Forward Folds',
    subtitle: 'Posterior chain lengthening and calming flexion',
    nodes: [
      y('Ragdoll Fold', 'beginner', 45, 'sec', 'forward fold', 'Soft knees, hold opposite elbows, let neck drop'),
      y('Standing Forward Fold', 'beginner', 60, 'sec', 'forward fold', 'Tilt pelvis forward, ribs meeting thighs', { sanskrit: 'Uttanasana' }),
      y('Pyramid Pose', 'beginner', 45, 'sec', 'hamstring', 'Short stance, square hips, long flat spine', { sanskrit: 'Parsvottanasana', unilateral: true }),
      y('Wide-Legged Fold', 'beginner', 60, 'sec', 'forward fold', 'Lift kneecaps, pour crown softly toward floor', { sanskrit: 'Prasarita Padottanasana' }),
      y('Seated Forward Fold', 'beginner', 90, 'sec', 'forward fold', 'Hinge from pelvis, keep shoulders relaxed back', { sanskrit: 'Paschimottanasana' }),
      y('Head-to-Knee Pose', 'beginner', 60, 'sec', 'hamstring', 'Square chest over extended leg gently', { sanskrit: 'Janu Sirsasana', unilateral: true }),
      y('Seated Straddle Fold', 'intermediate', 60, 'sec', 'split', 'Keep toes pointed upright while hinging forward', { sanskrit: 'Upavistha Konasana' }),
      y('Big Toe Forward Fold', 'intermediate', 45, 'sec', 'forward fold', 'Peace fingers grip big toes, draw elbows wide', { sanskrit: 'Padangusthasana' }),
      y('Gorilla Pose', 'intermediate', 45, 'sec', 'forward fold', 'Palms under feet releasing wrists and hamstrings', { sanskrit: 'Padahastasana' }),
      y('Compass Pose', 'advanced', 30, 'sec', 'hamstring', 'Deep hip, hamstring, and lateral side opening', { sanskrit: 'Parivrtta Surya Yantrasana', unilateral: true }),
      y('Tortoise Pose', 'advanced', 45, 'sec', 'forward fold', 'Thread arms smoothly beneath extended knees', { sanskrit: 'Kurmasana' }),
      y('Leg Behind Head', 'elite', 20, 'sec', 'hamstring', 'Requires deep external rotation — progress slowly', { sanskrit: 'Eka Pada Sirsasana', unilateral: true }),
    ],
  },
  {
    id: 'backbends',
    shortLabel: 'Backbends',
    title: 'Backbends & Heart Openers',
    subtitle: 'Thoracic extension, shoulder opening & spinal vitality',
    nodes: [
      y('Cat-Cow Flow', 'beginner', 10, 'reps', 'cat-cow', 'Articulate one vertebra at a time with breath', { sanskrit: 'Marjaryasana-Bitilasana', aliases: ['cat-cow stretch'] }),
      y('Sphinx Pose', 'beginner', 60, 'sec', 'cobra', 'Elbows under shoulders, pull chest forward', { sanskrit: 'Salamba Bhujangasana' }),
      y('Puppy Pose', 'beginner', 60, 'sec', 'puppy', 'Melt sternum down keeping hips over knees', { sanskrit: 'Uttana Shishosana' }),
      y('Cobra Pose', 'beginner', 40, 'sec', 'cobra', 'Draw shoulders away from ears, light palms', { sanskrit: 'Bhujangasana' }),
      y('Locust Pose', 'beginner', 35, 'sec', 'superman', 'Lift chest and legs using pure back strength', { sanskrit: 'Salabhasana' }),
      y('Bridge Pose', 'beginner', 45, 'sec', 'glute bridge', 'Drive heels evenly, broaden collarbones open', { sanskrit: 'Setu Bandhasana' }),
      y('Bow Pose', 'intermediate', 30, 'sec', 'cobra', 'Kick ankles evenly backward to lift heart', { sanskrit: 'Dhanurasana' }),
      y('Camel Pose', 'intermediate', 35, 'sec', 'camel', 'Keep hips pressed above knees, lift sternum first', { sanskrit: 'Ustrasana' }),
      y('Wild Thing', 'intermediate', 25, 'sec', 'bridge', 'Broad chest spiral off grounded palm & foot', { sanskrit: 'Camatkarasana', unilateral: true }),
      y('Wheel Pose', 'intermediate', 30, 'sec', 'bridge', 'Press strongly through palms & legs, neck relaxed', { sanskrit: 'Urdhva Dhanurasana' }),
      y('One-Leg Wheel', 'advanced', 15, 'sec', 'bridge', 'Stabilize grounded foot before extending leg tall', { sanskrit: 'Eka Pada Urdhva Dhanurasana', unilateral: true }),
      y('Forearm Wheel', 'advanced', 20, 'sec', 'bridge', 'Lower forearms safely with open upper back', { sanskrit: 'Dwi Pada Viparita Dandasana' }),
      y('Dropback to Wheel', 'advanced', 3, 'reps', 'bridge', 'Strong quads & breath lowering from standing'),
      y('King Pigeon', 'elite', 20, 'sec', 'pigeon', 'Deep thoracic bend reaching overhead to back foot', { sanskrit: 'Rajakapotasana', unilateral: true }),
      y('Full King Dancer', 'elite', 20, 'sec', 'quad stretch', 'Flip grip overhead with open shoulder flexion', { sanskrit: 'Natarajasana' }),
    ],
  },
  {
    id: 'twists',
    shortLabel: 'Twists',
    title: 'Twists & Spinal Mobility',
    subtitle: 'Thoracic rotation, posture reset & gentle decompression',
    nodes: [
      y('Thread the Needle', 'beginner', 45, 'sec', 'stretch', 'Rest temple softly, breathe wide into upper back', { unilateral: true }),
      y('Seated Easy Twist', 'beginner', 45, 'sec', 'twist', 'Inhale tall spine first, exhale rotate gently', { unilateral: true }),
      y('Supine Spinal Twist', 'beginner', 60, 'sec', 'twist', 'Keep both shoulder blades heavy against mat', { sanskrit: 'Supta Matsyendrasana', unilateral: true }),
      y('Revolved Chair', 'beginner', 35, 'sec', 'twist', 'Keep knees aligned level while revolving torso', { sanskrit: 'Parivrtta Utkatasana', unilateral: true }),
      y('Revolved Low Lunge', 'beginner', 40, 'sec', 'twist', 'Hook elbow outside thigh, stack palms at heart', { unilateral: true }),
      y('Half Lord of the Fishes', 'intermediate', 45, 'sec', 'twist', 'Grounded sit bones, tall axial extension', { sanskrit: 'Ardha Matsyendrasana', unilateral: true }),
      y('Revolved Triangle', 'intermediate', 35, 'sec', 'triangle', 'Square hips, lengthen spine before rotating chest', { sanskrit: 'Parivrtta Trikonasana', unilateral: true }),
      y('Revolved Side Angle', 'intermediate', 35, 'sec', 'lunge', 'Root back heel actively while opening top arm', { sanskrit: 'Parivrtta Parsvakonasana', unilateral: true }),
      y('Marichyasana C', 'intermediate', 40, 'sec', 'twist', 'Bound seated twist building shoulder internal rotation', { sanskrit: 'Marichyasana C', unilateral: true }),
      y('Revolved Half Moon', 'advanced', 25, 'sec', 'balance', 'Grounded opposite hand with lifted square back leg', { sanskrit: 'Parivrtta Ardha Chandrasana', unilateral: true }),
      y('Revolved Head-to-Knee', 'advanced', 40, 'sec', 'side bend', 'Open side waist reaching overhead toward toes', { sanskrit: 'Parivrtta Janu Sirsasana', unilateral: true }),
      y('Sage Twist (Noose)', 'elite', 30, 'sec', 'twist', 'Deep squat wrap binding around both shins', { sanskrit: 'Pasasana', unilateral: true }),
    ],
  },
  {
    id: 'balances',
    shortLabel: 'Arm Balances',
    title: 'Yoga Arm Balances',
    subtitle: 'Playful wrist strength, core compression & leverage',
    nodes: [
      y('Crow Pose', 'beginner', 20, 'sec', 'crow pose', 'Knees on triceps, shift forward into fingertips', { sanskrit: 'Bakasana', aliases: ['crow stand', 'bakasana'] }),
      y('Crane Pose', 'intermediate', 15, 'sec', 'crow pose', 'Straight-arm Crow with high lifted pelvis', { sanskrit: 'Bakasana' }),
      y('Side Crow', 'intermediate', 15, 'sec', 'crow pose', 'Twist torso deeply and shelf knees cleanly', { sanskrit: 'Parsva Bakasana', unilateral: true }),
      y('Baby Grasshopper', 'intermediate', 15, 'sec', 'balance', 'Seated twist extending bottom leg off floor', { unilateral: true }),
      y('Eight-Angle Pose', 'advanced', 15, 'sec', 'crow pose', 'Hook leg high on arm, squeeze ankles tight', { sanskrit: 'Astavakrasana', unilateral: true }),
      y('Flying Lizard', 'advanced', 12, 'sec', 'crow pose', 'Extend back leg straight from low lizard bind', { unilateral: true }),
      y('Hurdler Pose (Side)', 'advanced', 12, 'sec', 'crow pose', 'Split legs straight out from Side Crow base', { sanskrit: 'Koundinyasana I', unilateral: true }),
      y('Flying Splits', 'advanced', 12, 'sec', 'crow pose', 'Front leg resting over tricep, back leg floating', { sanskrit: 'Koundinyasana II', unilateral: true }),
      y('Firefly Pose', 'advanced', 15, 'sec', 'crow pose', 'Deep straddle legs extended straight past wrists', { sanskrit: 'Tittibhasana' }),
      y('Peacock Pose', 'advanced', 12, 'sec', 'elbow lever', 'Elbows tucked to navel, palms reversed forward', { sanskrit: 'Mayurasana' }),
      y('Falling Angel', 'elite', 12, 'sec', 'crow pose', 'Temple resting softly off Side Crow twist', { sanskrit: 'Devaduuta Panna Asana', unilateral: true }),
      y('Grasshopper Pose', 'elite', 10, 'sec', 'crow pose', 'Full twisted balance on straight side-extended leg', { unilateral: true }),
    ],
  },
  {
    id: 'inversions',
    shortLabel: 'Inversions',
    title: 'Inversions & Perspective',
    subtitle: 'Restorative flips through forearm stand & handstand',
    nodes: [
      y('Legs-Up-the-Wall', 'beginner', 3, 'min', 'stretch', 'Restorative venous drain — soften belly & eyes', { sanskrit: 'Viparita Karani' }),
      y('Supported Bridge Block', 'beginner', 2, 'min', 'glute bridge', 'Block placed solidly under sacrum, zero strain'),
      y('Dolphin Pose', 'beginner', 45, 'sec', 'plank', 'Forearms grounded, press chest softly toward thighs', { sanskrit: 'Ardha Pincha Mayurasana' }),
      y('Supported Shoulder Stand', 'intermediate', 60, 'sec', 'hollow body', 'Hands support mid-back — avoid turning head', { sanskrit: 'Salamba Sarvangasana' }),
      y('Plow Pose', 'intermediate', 45, 'sec', 'forward fold', 'Keep neck spacious and weight on upper shoulders', { sanskrit: 'Halasana' }),
      y('Ear Pressure Pose', 'intermediate', 30, 'sec', 'forward fold', 'Knees bend gently beside ears from Plow', { sanskrit: 'Karnapidasana' }),
      y('Headstand Prep', 'beginner', 30, 'sec', 'headstand', 'Build forearm strength with zero neck dumping'),
      y('Supported Headstand', 'intermediate', 45, 'sec', 'headstand', '80% weight on forearms, crown rests lightly', { sanskrit: 'Salamba Sirsasana', aliases: ['headstand'] }),
      y('Tripod Headstand', 'intermediate', 30, 'sec', 'headstand', 'Equilateral tripod base with elbows squeezed in', { sanskrit: 'Mukta Hasta Sirsasana' }),
      y('Forearm Stand (Wall)', 'intermediate', 30, 'sec', 'handstand', 'Stack hips above elbows, gaze between thumbs', { sanskrit: 'Pincha Mayurasana' }),
      y('Forearm Stand', 'advanced', 20, 'sec', 'handstand', 'Freestanding balance pressing firmly through forearms', { sanskrit: 'Pincha Mayurasana' }),
      y('Handstand (Adho Mukha Vrksasana)', 'advanced', 20, 'sec', 'handstand', 'Fingertip balance with tall shoulder elevation', { sanskrit: 'Adho Mukha Vrksasana' }),
      y('Scorpion Forearm Stand', 'elite', 12, 'sec', 'handstand', 'Controlled backbend in Pincha bringing toes to head', { sanskrit: 'Vrschikasana' }),
      y('Hollowback Handstand', 'elite', 10, 'sec', 'handstand', 'Open chest deeply while balancing overhead'),
    ],
  },
  {
    id: 'core',
    shortLabel: 'Core & Bandhas',
    title: 'Yoga Core & Bandhas',
    subtitle: 'Uddiyana stability, Boat holds & floating compression',
    nodes: [
      y('Boat Pose', 'beginner', 45, 'sec', 'boat', 'Lift sternum tall — bent knees allowed cleanly', { sanskrit: 'Navasana', aliases: ['boat pose (navasana)'] }),
      y('Low Boat Pose', 'beginner', 30, 'sec', 'hollow body', 'Lower back pressed firmly against the mat', { sanskrit: 'Ardha Navasana' }),
      y('Plank Pose', 'beginner', 60, 'sec', 'plank', 'Long active line pushing floor gently away', { sanskrit: 'Phalakasana' }),
      y('Forearm Plank', 'beginner', 60, 'sec', 'plank', 'Ribs tucked, heels reaching actively backward'),
      y('Side Plank', 'beginner', 45, 'sec', 'side plank', 'Lift bottom hip high, open collarbone', { sanskrit: 'Vasisthasana', unilateral: true }),
      y('Wild Side Plank', 'intermediate', 30, 'sec', 'side plank', 'Lift top leg into Tree or Extended Toe grip', { sanskrit: 'Vasisthasana II', unilateral: true }),
      y('Reverse Tabletop', 'beginner', 40, 'sec', 'glute bridge', 'Open front shoulders and lift hips level'),
      y('Reverse Plank', 'intermediate', 40, 'sec', 'plank', 'Soles grounded, long chest lift', { sanskrit: 'Purvottanasana' }),
      y('Upward Bow Hold', 'intermediate', 25, 'sec', 'hollow body', 'Engage Uddiyana Bandha lifting lower belly'),
      y('Scale Pose', 'advanced', 15, 'sec', 'l-sit', 'Full Lotus lifted cleanly off blocks or mat', { sanskrit: 'Tolasana' }),
      y('Celibate Pose', 'advanced', 15, 'sec', 'l-sit', 'Straight-leg lift beside hands using hip flexors', { sanskrit: 'Brahmacharyasana' }),
      y('Pendant Pose', 'advanced', 15, 'sec', 'l-sit', 'Hover tucked knees and crossed ankles off mat', { sanskrit: 'Lolasana' }),
    ],
  },
  {
    id: 'pranayama',
    shortLabel: 'Breath & Rest',
    title: 'Pranayama & Restorative',
    subtitle: 'Nervous system regulation, breathwork & deep recovery',
    nodes: [
      y('Diaphragmatic Breath', 'beginner', 5, 'min', 'breath', '360° lower-rib expansion with soft shoulders'),
      y('Equal Breathing', 'beginner', 5, 'min', 'breath', 'Steady 4–5s inhale matched with equal exhale', { sanskrit: 'Sama Vritti' }),
      y('Box Breathing', 'beginner', 5, 'min', 'breath', 'Inhale 4s · Hold 4s · Exhale 4s · Hold 4s', { aliases: ['box breathing (4-4-4-4)'] }),
      y('4-7-8 Calming Breath', 'beginner', 4, 'min', 'breath', 'Down-regulates stress fast before sleep'),
      y('Ujjayi Breath', 'beginner', 5, 'min', 'breath', 'Gentle ocean whisper at back of throat', { sanskrit: 'Ujjayi Pranayama' }),
      y('Alternate Nostril Breath', 'beginner', 5, 'min', 'breath', 'Balances left/right nervous tone cleanly', { sanskrit: 'Nadi Shodhana' }),
      y('Humming Bee Breath', 'beginner', 4, 'min', 'breath', 'Long soothing hum exhale releases facial tension', { sanskrit: 'Bhramari' }),
      y('Skull Shining Breath', 'intermediate', 3, 'min', 'breath', 'Crisp passive inhales & rhythmic nasal exhales', { sanskrit: 'Kapalabhati' }),
      y('Bellows Breath', 'intermediate', 3, 'min', 'breath', 'Energizing full inhale/exhale cycle for mornings', { sanskrit: 'Bhastrika' }),
      y('Child’s Pose', 'beginner', 3, 'min', 'child pose', 'Wide knees, forehead grounded, quiet exhale', { sanskrit: 'Balasana', aliases: ['child’s pose reset'] }),
      y('Supported Fish Pose', 'beginner', 3, 'min', 'stretch', 'Heart opener resting spine softly over bolster', { sanskrit: 'Matsyasana' }),
      y('Reclined Butterfly', 'beginner', 3, 'min', 'butterfly', 'Blocks under thighs for effortless hip release', { sanskrit: 'Supta Baddha Konasana' }),
      y('Savasana', 'beginner', 5, 'min', 'savasana', 'Complete stillness integrating entire practice', { aliases: ['savasana breath reset'] }),
      y('Yoga Nidra', 'beginner', 15, 'min', 'savasana', 'Guided non-sleep deep rest body scan'),
    ],
  },
];

export const TOTAL_YOGA_NODES = YOGA_TRACKS.reduce(
  (sum, t) => sum + t.nodes.length,
  0
);
