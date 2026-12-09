// src/utils/polar.js
// eslint-disable-next-line import/no-unresolved, node/no-missing-require
const { createPolar } = require('@polar-sh/sdk/2026-10');

const polar = createPolar({
  accessToken: process.env.POLAR_ACCESS_TOKEN,
  environment: process.env.NODE_ENV === 'production' ? 'production' : 'sandbox', // Use sandbox for testing
});

module.exports = polar;
