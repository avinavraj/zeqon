import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cleanGoodForText,
  formatYogaCategory,
  formatYogaDifficultyLabel,
  formatYogaHold,
  OPEN_YOGA_CDN_BASE,
  resolveYogaCharacterUrl,
  resolveYogaPoseUrl,
  yogaDifficultyBucket,
  yogaPoseToRepDbExercise,
} from '../../client/src/features/workouts/openYogaService';

test('resolveYogaPoseUrl pins immutable jsDelivr SHA and rejects invalid or traversal slugs', () => {
  assert.equal(
    resolveYogaPoseUrl('downward-facing-dog'),
    `${OPEN_YOGA_CDN_BASE}/poses/downward-facing-dog.json`
  );
  assert.equal(
    resolveYogaPoseUrl('anahata-chakra-natarajasana'),
    `${OPEN_YOGA_CDN_BASE}/poses/anahata-chakra-natarajasana.json`
  );

  // Reject traversal, uppercase, punctuation, spaces, query strings, empty
  const badIds = [
    '',
    '   ',
    '../catalog',
    '../../etc/passwd',
    'downward/dog',
    'downward%2e%2edog',
    'Downward-Dog',
    'downward dog',
    'downward-dog?foo=1',
    'downward-dog#hash',
    '-leading-dash',
    'a'.repeat(90),
    '__proto__',
  ];
  for (const id of badIds) {
    assert.equal(resolveYogaPoseUrl(id), null, `expected null for ${id}`);
  }
});

test('resolveYogaCharacterUrl enforces allowlist and immutable CDN prefix', () => {
  assert.equal(
    resolveYogaCharacterUrl('priya'),
    `${OPEN_YOGA_CDN_BASE}/characters/priya.glb`
  );
  assert.equal(
    resolveYogaCharacterUrl('ravi'),
    `${OPEN_YOGA_CDN_BASE}/characters/ravi.glb`
  );
  assert.equal(resolveYogaCharacterUrl('unknown-avatar'), null);
  assert.equal(resolveYogaCharacterUrl('../priya'), null);
  assert.equal(resolveYogaCharacterUrl('Priya'), null);
  assert.equal(resolveYogaCharacterUrl(''), null);
});

test('yogaPoseToRepDbExercise maps pose metadata into RepDB-compatible shape', () => {
  const mapped = yogaPoseToRepDbExercise({
    id: 'downward-facing-dog',
    name: 'Downward Facing Dog',
    sanskrit: 'Adho Mukha Svanasana',
    category: 'inversion',
    difficulty: 2,
    muscles: ['hamstrings', 'shoulders'],
    basePoseId: 'dog',
    description: 'Inverted V shape lengthening spine and calves.',
    alignmentCues: ['Press palms firmly', 'Lengthen the spine'],
    commonMistakes: ['Shrugging shoulders'],
    breathCue: 'Exhale to lift hips up and back.',
    defaultHoldSec: 60,
  });

  assert.equal(mapped.id, 'yoga-downward-facing-dog');
  assert.equal(mapped.name_en, 'Downward Facing Dog');
  assert.equal(mapped.category, 'stretching');
  assert.equal(mapped.equipment, 'yoga_mat');
  assert.equal(mapped.force_type, 'static');
  assert.equal(mapped.is_bodyweight, true);
  assert.equal(mapped.difficulty, 'beginner');
  assert.equal(mapped.variation_group, 'dog');
  assert.deepEqual(mapped.primary_muscles, ['hamstrings', 'shoulders']);
  assert.deepEqual(mapped.instructions_en, ['Press palms firmly', 'Lengthen the spine']);
  assert.deepEqual(mapped.tips_en, ['Shrugging shoulders']);
});

test('yoga formatting helpers handle hold durations, difficulties, and truncated goodFor text', () => {
  assert.equal(formatYogaCategory('arm-balance'), 'Arm Balance');
  assert.equal(formatYogaHold(undefined), '30s hold');
  assert.equal(formatYogaHold(45), '45s hold');
  assert.equal(formatYogaHold(60), '1 min hold');
  assert.equal(formatYogaHold(120), '2 min hold');

  assert.equal(formatYogaDifficultyLabel(1), 'Gentle');
  assert.equal(formatYogaDifficultyLabel(3), 'Intermediate');
  assert.equal(formatYogaDifficultyLabel(5), 'Master');
  assert.equal(yogaDifficultyBucket(undefined), 'unknown');
  assert.equal(yogaDifficultyBucket(2), 'beginner');
  assert.equal(yogaDifficultyBucket(3), 'intermediate');
  assert.equal(yogaDifficultyBucket(4), 'advanced');

  // Drops truncated 120-char fragments lacking ending punctuation
  assert.equal(
    cleanGoodForText(
      'A standing balance and backbend where you stand on one leg, hold the other foot behind you with one hand, and stretch th'
    ),
    null
  );
  // Drops text duplicated from description start
  assert.equal(
    cleanGoodForText(
      'Stand tall and shift your weight onto one foot. Bend the other knee and reach back.',
      'Stand tall and shift your weight onto one foot. Bend the other knee and reach back with one hand.'
    ),
    null
  );
  // Keeps concise distinct goodFor text
  assert.equal(
    cleanGoodForText('Opens hips and calms the nervous system.', 'Sit upright and fold forward.'),
    'Opens hips and calms the nervous system.'
  );
});
