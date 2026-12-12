/* eslint-disable @typescript-eslint/no-require-imports */
const Module = require("node:module");
const path = require("node:path");

const testDistRoot = path.resolve(__dirname, "..", ".next", "test-dist");
const origResolveFilename = Module._resolveFilename;

Module._resolveFilename = function resolveWithAtAlias(request, parent, isMain, options) {
  if (typeof request === "string" && request.startsWith("@/")) {
    const mapped = path.join(testDistRoot, request.slice(2));
    return origResolveFilename.call(this, mapped, parent, isMain, options);
  }
  return origResolveFilename.call(this, request, parent, isMain, options);
};
