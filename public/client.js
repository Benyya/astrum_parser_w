const express = require('express');
const puppeteer = require('puppeteer');
const cron = require('node-cron');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3001;

// Кэш для данных
let cachedData = {
  matches: [],
  players: {},
  lastUpdate: null,
};

// Функция парсинга турнира (реальные данные с pvp.vkplay.ru)
async function parseTournament() {
  console.log('[Parser] Запуск парсинга...');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  await page.setDefaultNavigationTimeout(60000);

  try {
    // 1. Открываем расписание турнира
    await page.goto('https://pvp.vkplay.ru/tournament/39834/schedule', {
      waitUntil: 'networkidle2'
    });

    // Ждём загрузки таблицы (селектор может меняться, подстройте при необходимости)
    await page.waitForSelector('a[href*="/match/"]', { timeout: 15000 }).catch(() => console.warn('Селектор ссылок не найден'));

    // Собираем уникальные ссылки на матчи
    const matchLinks = await page.evaluate(() => {
      const links = [];
      document.querySelectorAll('a[href*="/match/"]').forEach(a => {
        let href = a.getAttribute('href');
        if (href && href.startsWith('/match/')) {
          links.push('https://pvp.vkplay.ru' + href);
        }
      });
      return [...new Set(links)];
    });

    console.log(`[Parser] Найдено матчей: ${matchLinks.length}`);

    const matchesData = [];

    // Обходим каждый матч
    for (const link of matchLinks) {
      console.log(`[Parser] Обработка ${link}`);
      const matchPage = await browser.newPage();
      await matchPage.goto(link, { waitUntil: 'networkidle2' });

      const matchInfo = await matchPage.evaluate(() => {
        // Названия команд (примерные классы, уточните на реальном сайте)
        const teamNames = Array.from(document.querySelectorAll('.match-header__team-name')).map(el => el.innerText.trim());
        const scoreElem = document.querySelector('.match-header__score');
        const matchScore = scoreElem ? scoreElem.innerText.trim() : '0:0';

        // Карты
        const maps = [];
        const mapBlocks = document.querySelectorAll('.match-maps__item');
        mapBlocks.forEach(block => {
          const mapName = block.querySelector('.match-maps__map-name')?.innerText.trim();
          const scores = block.querySelectorAll('.match-maps__score');
          if (mapName && scores.length >= 2) {
            const left = scores[0].innerText.trim();
            const right = scores[1].innerText.trim();
            maps.push({
              name: mapName,
              score: `${left}:${right}`,
              winner: parseInt(left) > parseInt(right) ? teamNames[0] : teamNames[1]
            });
          }
        });

        // Составы команд
        const teams = [];
        const teamBlocks = document.querySelectorAll('.teams-section');
        teamBlocks.forEach((block, idx) => {
          const players = Array.from(block.querySelectorAll('.player-name')).map(p => p.innerText.trim());
          if (players.length) {
            teams.push({
              name: teamNames[idx] || `Команда ${idx+1}`,
              players: players.slice(0,5)
            });
          }
        });

        return {
          team1: teamNames[0] || 'TBD',
          team2: teamNames[1] || 'TBD',
          score: matchScore,
          maps: maps,
          teams: teams,
          url: window.location.href,
          date: new Date().toISOString().slice(0,10)
        };
      });

      matchesData.push(matchInfo);
      await matchPage.close();
    }

    // Собираем статистику игроков из матчей
    const playersMap = new Map();
    for (const match of matchesData) {
      for (const team of match.teams) {
        for (const player of team.players) {
          if (!playersMap.has(player)) {
            playersMap.set(player, {
              name: player,
              team: team.name,
              matches: 0,
              kills: 0,
              deaths: 0,
              rating: 0
            });
          }
        }
      }
    }

    cachedData = {
      matches: matchesData,
      players: Object.fromEntries(playersMap),
      lastUpdate: new Date().toISOString()
    };

    console.log(`[Parser] Успешно обновлено ${matchesData.length} матчей`);
  } catch (error) {
    console.error('[Parser] Ошибка:', error);
  } finally {
    await browser.close();
  }
}

// API: получить все матчи
app.get('/api/matches', (req, res) => {
  res.json(cachedData.matches);
});

// API: получить всех игроков
app.get('/api/players', (req, res) => {
  res.json(cachedData.players);
});

// Раздаём статические файлы из папки public
app.use(express.static(path.join(__dirname, 'public')));

// Все остальные маршруты отдаём index.html (для SPA-роутинга)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Запуск сервера
app.listen(PORT, () => {
  console.log(`Сервер запущен на порту ${PORT}`);
  // Первый парсинг
  parseTournament();
  // Парсинг каждые 10 минут
  cron.schedule('*/10 * * * *', () => {
    parseTournament();
  });
});