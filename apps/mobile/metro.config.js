// Metro config. Workspace packages (packages/*) are TypeScript ESM that import
// siblings as "./x.js" (NodeNext style); map those to the .ts source.
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith(".") && moduleName.endsWith(".js")) {
    try {
      return context.resolveRequest(
        context,
        moduleName.replace(/\.js$/, ".ts"),
        platform,
      );
    } catch {
      // Not a TS source: fall through to the default resolution.
    }
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
