// Shares the web app's pure-TS code (src/core, src/services, src/types) instead of copying it.
const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const root = path.resolve(__dirname, "..");
const config = getDefaultConfig(__dirname);

config.watchFolders = [path.join(root, "src"), path.join(root, "node_modules")];
config.resolver.nodeModulesPaths = [path.join(__dirname, "node_modules"), path.join(root, "node_modules")];
// "@/x" is the web app's src/x (shared code); "~/x" is this app's src/x
config.resolver.resolveRequest = (context, moduleName, platform) =>
  context.resolveRequest(context, moduleName.startsWith("@/") ? path.join(root, "src", moduleName.slice(2)) : moduleName.startsWith("~/") ? path.join(__dirname, "src", moduleName.slice(2)) : moduleName, platform);

module.exports = config;
