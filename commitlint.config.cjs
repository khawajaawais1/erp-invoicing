/** Conventional commits: feat|fix|chore|docs|refactor|test|ci|perf|build(scope): subject */
module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-enum': [
      1,
      'always',
      [
        'repo',
        'shared',
        'db',
        'auth',
        'org',
        'ui',
        'products',
        'sales',
        'tax',
        'vehicles',
        'reports',
        'periods',
        'admin',
        'manufacturing',
        'security',
        'ci',
        'docs',
      ],
    ],
    'body-max-line-length': [0],
    'footer-max-line-length': [0],
  },
};
