import * as migration_20260203_215416_test_migration_v8 from './20260203_215416_test_migration_v8';
import * as migration_20260204_132530 from './20260204_132530';

export const migrations = [
  {
    up: migration_20260203_215416_test_migration_v8.up,
    down: migration_20260203_215416_test_migration_v8.down,
    name: '20260203_215416_test_migration_v8',
  },
  {
    up: migration_20260204_132530.up,
    down: migration_20260204_132530.down,
    name: '20260204_132530'
  },
];
