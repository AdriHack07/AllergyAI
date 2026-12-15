/** @type {import('jest').Config} */
module.exports = {
  preset: "jest-expo",
  testMatch: [
    "<rootDir>/src/**/*.test.ts?(x)",
    "<rootDir>/app/**/*.test.ts?(x)",
  ],
  setupFiles: ["<rootDir>/jest.setup.js"],
  // Workspace packages import siblings as "./x.js" (NodeNext); resolve to the .ts source.
  moduleNameMapper: { "^(\\.{1,2}/.*)\\.js$": "$1" },
};
