/**
 * Настройки сайта. Репозиторий берётся из переменных окружения (в GitHub Actions — автоматически),
 * иначе — основной репозиторий проекта. Форк задаёт свой через PUBLIC_REPO.
 */
const repo =
  (import.meta.env.PUBLIC_REPO as string | undefined) ||
  process.env.GITHUB_REPOSITORY ||
  'azimkhanraev-ui/crowns-and-keeps';

export const SITE = {
  repo,
  repoUrl: repo ? `https://github.com/${repo}` : '',
  issuesUrl: repo ? `https://github.com/${repo}/issues` : '',
  themeColor: '#8e1b1b',
} as const;
