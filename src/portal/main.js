// Entry point of V3, the portal-only demo. Build: npm run build:v3 (fails if any src/mba/ file gets bundled).
import { bootPortal } from './boot.js';
import { LANDING } from './landing.js';

bootPortal({ landing: LANDING, publicUrl: 'https://amplifimktgplus.github.io/mba-payment-portal-mockup/v3/' });
