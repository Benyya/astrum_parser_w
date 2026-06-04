const express = require('express');
const puppeteer = require('puppeteer-core');
const chromium = require('@sparticuz/chromium');
const cron = require('node-cron');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3001;

let cachedData = { matches: [], lastUpdate: null };

async function parseTournament() {
  console.log('[Parser] Запуск парсинга...');
  let browser = null;
  try {
    browser = await puppeteer.launch({
      args: chromium.args,
      defaultViewport: chromium.defaultViewport,
      executablePath: await chromium.executablePath(),
      headless: chromium.headless,
    });
    const page = await browser.newPage();
    await page.setDefaultNavigationTimeout(60000);
    await page.goto('https://pvp.vkplay.ru/tournament/39834/schedule', {
      waitUntil: 'networkidle2'
    });

    // Ждём появления ссылок на матчи
    await page.waitForSelector('a[href*="/match/"]', { timeout: 15000 });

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

    for (const link of matchLinks) {
      console.log(`[Parser] Обработка ${link}`);
      const matchPage = await browser.newPage();
      await matchPage.goto(link, { waitUntil: 'networkidle2' });

      const matchInfo = await matchPage.evaluate(() => {
        const teamNames = Array.from(document.querySelectorAll('.match-header__team-name')).map(el => el.innerText.trim());
        const scoreElem = document.querySelector('.match-header__score');
        const matchScore = scoreElem ? scoreElem.innerText.trim() : '0:0';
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

    cachedData = { matches: matchesData, lastUpdate: new Date().toISOString() };
    console.log(`[Parser] Успешно обновлено ${matchesData.length} матчей`);
  } catch (error) {
    console.error('[Parser] Ошибка:', error);
  } finally {
    if (browser) await browser.close();
  }
}

// API
app.get('/api/matches', (req, res) => res.json(cachedData.matches));

// Статика
app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Сервер запущен на порту ${PORT}`);
  parseTournament();
  cron.schedule('*/15 * * * *', () => parseTournament());
});