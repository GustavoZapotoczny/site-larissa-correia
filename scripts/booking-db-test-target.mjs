import assert from 'node:assert/strict';

const isolated = process.env.ICON_SQL_TEST_CONTAINER;
if (isolated) assert.match(isolated, /^supabase_db_icon-v\d+-homologacao$/);
export const container = isolated ?? 'supabase_db_icon-smile-clinic-v12';
