// client.js – динамическая версия сайта Astrum League

let currentView = 'overview';
let currentMatchId = null;
let currentTeamName = null;
let matchesData = [];

// Функция загрузки данных с сервера
async function loadData() {
    try {
        const response = await fetch('/api/matches');
        if (!response.ok) throw new Error('Ошибка загрузки');
        matchesData = await response.json();
        render();
    } catch (err) {
        console.error(err);
        document.getElementById('dynamic-content').innerHTML = '<div class="matches-section"><div class="section-header"><h3>Ошибка загрузки данных</h3></div><div class="match-row">Не удалось загрузить матчи. Попробуйте позже.</div></div>';
    }
}

function render() {
    if (currentView === 'overview') renderOverview();
    else if (currentView === 'matches') renderAllMatches();
    else if (currentView === 'stats') renderGlobalStats();
    else if (currentView === 'match') renderMatchDetail(currentMatchId);
    else if (currentView === 'team') renderTeamPage(currentTeamName);
}

function renderOverview() {
    const lastMatches = matchesData.slice(-4);
    let html = `<div class="grid-layout"><div><div class="matches-section"><div class="section-header"><h3><i class="fas fa-fire"></i> ПОСЛЕДНИЕ МАТЧИ</h3></div>${lastMatches.map(m => matchRowHtml(m)).join('')}</div>
    <div class="infographic" style="background:#0F1219; border:1px solid #1E2530; border-radius:12px; padding:20px;"><div><strong>🏆 Астрим Лига 2026 Сезон II</strong><br>Данные с pvp.vkplay.ru</div></div></div>
    <div>${renderSidebar()}</div></div>`;
    document.getElementById('dynamic-content').innerHTML = html;
    attachMatchClick();
    attachTeamLinks();
}

function renderAllMatches() {
    let html = `<div class="grid-layout"><div style="grid-column:1/-1;"><div class="matches-section"><div class="section-header"><h3><i class="fas fa-list"></i> ВСЕ МАТЧИ ТУРНИРА</h3></div>${matchesData.map(m => matchRowHtml(m)).join('')}</div></div></div><div>${renderSidebar()}</div>`;
    document.getElementById('dynamic-content').innerHTML = html;
    attachMatchClick();
    attachTeamLinks();
}

function renderGlobalStats() {
    // Собираем игроков из матчей
    const playersMap = new Map();
    for (const match of matchesData) {
        for (const team of match.teams || []) {
            for (const player of team.players) {
                if (!playersMap.has(player)) {
                    playersMap.set(player, { name: player, team: team.name, matches: 0, kills: 0, deaths: 0, rating: 0 });
                }
                playersMap.get(player).matches++;
            }
        }
    }
    const playersList = Array.from(playersMap.values()).sort((a,b) => b.matches - a.matches).slice(0,30);
    let html = `<div class="matches-section"><div class="section-header"><h3>🏆 РЕЙТИНГ ИГРОКОВ (на основе участия)</h3></div><div class="rating-table-container"><table class="stats-table"><thead><tr><th>#</th><th>Игрок</th><th>Команда</th><th>Матчей</th></tr></thead><tbody>${playersList.map((p,idx) => `<tr><td class="impact-high">${idx+1}</td><td class="player-link" data-player="${p.name}">${p.name}</td><td>${p.team}</td><td>${p.matches}</td></tr>`).join('')}</tbody></table></div></div><div style="margin-top:20px;"><button class="btn" id="backHome">На главную</button></div>`;
    document.getElementById('dynamic-content').innerHTML = html;
    document.querySelectorAll('.player-link').forEach(el => { el.addEventListener('click', (e) => { const name = el.dataset.player; if(name) showPlayerPage(name); }); });
    document.getElementById('backHome')?.addEventListener('click', () => { currentView = 'overview'; render(); });
}

function renderMatchDetail(matchId) {
    const match = matchesData.find(m => m.url && m.url.includes(matchId) || m.id == matchId);
    if (!match) return;
    let html = `<div class="grid-layout"><div><div class="matches-section"><div class="section-header"><h3>${match.team1} vs ${match.team2} — ${match.score}</h3><div class="event-name">${match.date}</div></div>
    <div class="section-header"><h4>Карты матча</h4></div><div class="map-stats-grid" style="padding:15px;">${(match.maps || []).map(map => `<div class="map-card"><div class="map-name">${map.name}</div><div class="score">${map.score}</div><div>Победитель: ${map.winner}</div></div>`).join('')}</div>
    <div class="section-header"><h4>Составы</h4></div>${(match.teams || []).map(team => `<div><strong>${team.name}</strong><div class="team-roster">${team.players.map(p => `<div class="player-card" data-player="${p}"><div class="player-avatar">${p[0]}</div><div class="player-info"><h4>${p}</h4><p class="player-link" data-player="${p}">Статистика →</p></div></div>`).join('')}</div></div>`).join('')}
    </div></div><div>${renderSidebar()}</div></div><div style="margin-top:20px;"><button class="btn" id="backToMatches">← Назад к матчам</button></div>`;
    document.getElementById('dynamic-content').innerHTML = html;
    document.getElementById('backToMatches')?.addEventListener('click', () => { currentView = 'matches'; render(); });
    document.querySelectorAll('.player-link').forEach(el => { el.addEventListener('click', (e) => { const name = el.dataset.player; if(name) showPlayerPage(name); }); });
}

function renderTeamPage(teamName) {
    // Находим команду в любом матче
    let teamData = null;
    for (const match of matchesData) {
        const found = (match.teams || []).find(t => t.name === teamName);
        if (found) { teamData = found; break; }
    }
    if (!teamData) return;
    let html = `<div class="matches-section"><div class="section-header"><h3><i class="fas fa-users"></i> ${teamData.name}</h3></div>
    <div class="team-roster">${teamData.players.map(p => `<div class="player-card" data-player="${p}"><div class="player-avatar">${p[0]}</div><div class="player-info"><h4>${p}</h4><p class="player-link" data-player="${p}">Статистика →</p></div></div>`).join('')}</div>
    </div><div style="margin-top:20px;"><button class="btn" id="backToOverview">← Назад</button></div>`;
    document.getElementById('dynamic-content').innerHTML = html;
    document.querySelectorAll('.player-card, .player-link').forEach(el => { el.addEventListener('click', (e) => { const name = el.closest('[data-player]')?.dataset.player || el.dataset.player; if(name) showPlayerPage(name); }); });
    document.getElementById('backToOverview')?.addEventListener('click', () => { currentView = 'overview'; render(); });
}

function showPlayerPage(playerName) {
    let html = `<div class="matches-section"><div class="section-header"><h3>${playerName}</h3></div><div class="match-row">Детальная статистика игрока будет добавлена позже.</div><div style="margin-top:20px;"><button class="btn" id="backToStats">Назад</button></div></div>`;
    document.getElementById('dynamic-content').innerHTML = html;
    document.getElementById('backToStats')?.addEventListener('click', () => { currentView = 'stats'; render(); });
}

function matchRowHtml(m) {
    return `<div class="match-row" data-match-id="${m.url || m.id}"><div class="match-teams"><div class="team"><i class="fas fa-shield-alt"></i> <span class="team-link" data-team="${m.team1}">${m.team1}</span></div><div class="vs">VS</div><div class="team"><i class="fas fa-skull"></i> <span class="team-link" data-team="${m.team2}">${m.team2}</span></div></div><div class="match-info"><span class="score">${m.score}</span><div class="event-name">${m.date}</div></div></div>`;
}

function renderSidebar() {
    return `<div class="sidebar-card"><div class="card-title"><i class="fas fa-chart-line"></i> ИНФОРМАЦИЯ</div><div class="team-row">Данные обновлены: ${new Date().toLocaleString()}</div><div class="team-row">Источник: pvp.vkplay.ru</div></div>`;
}

function attachMatchClick() {
    document.querySelectorAll('.match-row[data-match-id]').forEach(el => {
        el.addEventListener('click', (e) => {
            if (e.target.classList.contains('team-link')) return;
            const id = el.dataset.matchId;
            currentMatchId = id;
            currentView = 'match';
            render();
        });
    });
}

function attachTeamLinks() {
    document.querySelectorAll('.team-link').forEach(el => {
        el.addEventListener('click', (e) => {
            e.stopPropagation();
            const team = el.dataset.team;
            if (team) {
                currentTeamName = team;
                currentView = 'team';
                render();
            }
        });
    });
}

function initNavigation() {
    document.getElementById('nav-overview').addEventListener('click', () => { currentView = 'overview'; render(); });
    document.getElementById('nav-matches').addEventListener('click', () => { currentView = 'matches'; render(); });
    document.getElementById('nav-stats').addEventListener('click', () => { currentView = 'stats'; render(); });
    loadData();
}

initNavigation();