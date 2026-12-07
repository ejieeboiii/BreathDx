// Only the hosted web export uses a subpath. Local Expo and native builds stay unchanged.
module.exports = ({ config }) => ({
  ...config,
  ...(process.env.BREATHDX_WEB_BASE_PATH
    ? { experiments: { ...config.experiments, baseUrl: process.env.BREATHDX_WEB_BASE_PATH } }
    : {}),
});
