'use strict';

const OWNER = 'Geist-dev';
const PAGE_SIZE = 100;
const MAX_PAGES = 20;

async function listRepos(fetcher = fetch) {
  const found = new Map();
  for (let page = 1; page <= MAX_PAGES; page++) {
    const url = 'https://api.github.com/users/' + OWNER +
      '/repos?type=owner&sort=full_name&direction=asc&per_page=' + PAGE_SIZE + '&page=' + page;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    let response, rows;
    try {
      response = await fetcher(url, { signal: controller.signal });
      if (!response.ok) throw new Error('GitHub API status ' + response.status);
      rows = await response.json();
    } finally {
      clearTimeout(timeout);
    }
    if (!Array.isArray(rows) || rows.length > PAGE_SIZE) throw new Error('Invalid repository response');
    for (const repo of rows) {
      if (!repo || typeof repo.name !== 'string' || !/^[A-Za-z0-9._-]+$/.test(repo.name) ||
          repo.name === '.' || repo.name === '..' || !Number.isSafeInteger(repo.stargazers_count) ||
          repo.stargazers_count < 0 ||
          !(repo.description === null || typeof repo.description === 'string')) {
        throw new Error('Invalid repository record');
      }
      found.set(repo.name.toLowerCase(), repo);
    }
    if (rows.length < PAGE_SIZE) {
      return [...found.values()].sort((a, b) =>
        b.stargazers_count - a.stargazers_count || a.name.localeCompare(b.name, 'en'));
    }
  }
  throw new Error('Repository listing exceeded page limit; use the complete GitHub list');
}

async function renderCatalog(doc = document, fetcher = fetch) {
  const list = doc.getElementById('project-list');
  const status = doc.getElementById('project-status');
  try {
    const repos = await listRepos(fetcher);
    const fragment = doc.createDocumentFragment();
    for (const repo of repos) {
      const row = doc.createElement('div');
      row.style.marginBottom = '1rem';
      const name = doc.createElement('strong');
      const link = doc.createElement('a');
      link.href = 'https://github.com/' + OWNER + '/' + encodeURIComponent(repo.name);
      link.textContent = repo.name;
      name.appendChild(link);
      row.appendChild(name);
      row.appendChild(doc.createTextNode(': ' + (repo.description || 'Без описания')));
      fragment.appendChild(row);
    }
    list.replaceChildren(fragment);
    status.textContent = repos.length ? 'Публичные репозитории: ' + repos.length : 'Публичные репозитории не найдены.';
  } catch {
    // Featured projects and the direct GitHub link are static page content.
    list.replaceChildren();
    status.textContent = 'Не удалось загрузить каталог. Ссылки на избранные проекты выше и полный список на GitHub остаются доступны.';
  }
}

if (typeof module !== 'undefined') module.exports = { listRepos, renderCatalog };
if (typeof document !== 'undefined') renderCatalog();
