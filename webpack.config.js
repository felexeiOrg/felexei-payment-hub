const path = require('path');

module.exports = function (options) {
  return {
    ...options,
    resolve: {
      ...options.resolve,
      alias: {
        ...(options.resolve && options.resolve.alias),
        '@felexei/lib-contracts': path.resolve(
          __dirname,
          'libs/lib-contracts/src',
        ),
        '@felexei/lib-audit': path.resolve(__dirname, 'libs/lib-audit/src'),
        '@felexei/lib-auth': path.resolve(__dirname, 'libs/lib-auth/src'),
        '@felexei/lib-vendor-sdk': path.resolve(
          __dirname,
          'libs/lib-vendor-sdk/src',
        ),
        '@felexei/lib-callback': path.resolve(
          __dirname,
          'libs/lib-callback/src',
        ),
      },
    },
  };
};
