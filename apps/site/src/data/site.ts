/**
 * Настройки сайта. Репозиторий берётся из переменных окружения (в GitHub Actions
 * GITHUB_REPOSITORY задаётся автоматически). Если не задан — ссылки на репозиторий не выводятся.
 */
const repo = (import.meta.env.PUBLIC_REPO as string | undefined) || process.env.GITHUB_REPOSITORY || '';

export const SITE = {
  repo,
  repoUrl: repo ? `https://github.com/${repo}` : '',
  issuesUrl: repo ? `https://github.com/${repo}/issues` : '',
  themeColor: '#8e1b1b',
} as const;
