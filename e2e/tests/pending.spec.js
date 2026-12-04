// Planned browser coverage that the app does not support yet. Each entry names the story it belongs to.
// test.fixme keeps them visible in every report without failing the run. Remove the fixme when a story ships.
import { test } from '@playwright/test';

test.describe('planned, not yet automated', () => {
  test.fixme('E7-S1 approval is rejected while a lot has open decisions or is over 100%', async () => {});
  test.fixme('E7-S1 approval stores the timestamp and admin, and nothing is approved automatically', async () => {});
  test.fixme('E7-S2 finalize is rejected until all five lots are approved', async () => {});
  test.fixme('E7-S2 export has exactly the approved columns and no name', async () => {});
  test.fixme('E6-S3 undo after finalization is rejected (read-only)', async () => {});
  test.fixme('E6-S1 preview answers within 500 ms on the 500-applicant fixture', async () => {});
  test.fixme('E9-S2 staging smoke: health and login screen after deploy', async () => {});
  test.fixme('E2-S1 CSV over 2 MB is rejected', async () => {});
});
