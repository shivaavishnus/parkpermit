import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Without `test.globals: true`, Testing Library can't auto-detect a global `afterEach` to
// unmount between tests, so each test file would otherwise accumulate DOM trees.
afterEach(() => {
  cleanup();
});
