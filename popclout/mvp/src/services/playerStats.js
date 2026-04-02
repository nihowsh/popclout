// Individual Player Performance Stats
// Fetches per-game stats from sport-specific APIs:
//   - Basketball: balldontlie.io (free, no key needed)
//   - Cricket/Football: enhanced TheSportsDB analysis + ESPN-style scoring
//
// The goal: "Virat scored 100(45)" should move his price, not just "India won"

const BALLDONTLIE_BASE = 'https://api.balldontlie.io/v1';

const cache = {};
const CACHE_TTL = 15 * 60 * 1000; // 15 min

function isFresh(entry) {
  return entry && Date.now() - entry.ts < CACHE_TTL;
}

// ═══════════════════════════════════════════════════════════════════════════════
// BASKETBALL — balldontlie.io
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Fetch recent game stats for an NBA player.
 * Returns per-game: points, rebounds, assists, steals, blocks, fg_pct, etc.
 *
 * @param {number} playerId - balldontlie.io player ID (LeBron = 2544, Curry = 115)
 * @returns {{ games: Array, avgStats, bestGame, contentPerformance, recentForm }}
 */
export async function fetchNBAPlayerStats(playerId) {
  if (!playerId) return null;

  const key = `nba_${playerId}`;
  if (isFresh(cache[key])) return cache[key].data;

  try {
    // Get current season stats (last 10 games)
    const currentYear = new Date().getFullYear();
    const season = new Date().getMonth() >= 9 ? currentYear : currentYear - 1; // NBA season starts Oct

    const res = await fetch(
      `${BALLDONTLIE_BASE}/stats?player_ids[]=${playerId}&seasons[]=${season}&per_page=10&sort=-game.date`
    );

    if (!res.ok) {
      console.warn('[NBA] API error:', res.status);
      return null;
    }

    const data = await res.json();
    const stats = data.data || [];

    if (stats.length === 0) return null;

    // Parse games
    const games = stats.map((s) => ({
      date: s.game?.date?.split('T')[0] || '',
      opponent: s.game?.home_team_id === s.player?.team_id
        ? `vs ${s.game?.visitor_team?.full_name || 'TBD'}`
        : `@ ${s.game?.home_team?.full_name || 'TBD'}`,
      points: s.pts || 0,
      rebounds: s.reb || 0,
      assists: s.ast || 0,
      steals: s.stl || 0,
      blocks: s.blk || 0,
      turnovers: s.turnover || 0,
      fgPct: s.fg_pct || 0,
      fg3Pct: s.fg3_pct || 0,
      minutes: parseInt(s.min, 10) || 0,
      // Game score (John Hollinger's formula approximation)
      gameScore: (s.pts || 0) + 0.4 * (s.fgm || 0) - 0.7 * (s.fga || 0)
        - 0.4 * ((s.fta || 0) - (s.ftm || 0)) + 0.7 * (s.oreb || 0)
        + 0.3 * (s.dreb || 0) + (s.stl || 0) + 0.7 * (s.ast || 0)
        + 0.7 * (s.blk || 0) - 0.4 * (s.pf || 0) - (s.turnover || 0),
    }));

    // Calculate averages
    const avgStats = {
      points: games.reduce((s, g) => s + g.points, 0) / games.length,
      rebounds: games.reduce((s, g) => s + g.rebounds, 0) / games.length,
      assists: games.reduce((s, g) => s + g.assists, 0) / games.length,
      steals: games.reduce((s, g) => s + g.steals, 0) / games.length,
      blocks: games.reduce((s, g) => s + g.blocks, 0) / games.length,
      gameScore: games.reduce((s, g) => s + g.gameScore, 0) / games.length,
    };

    // Find best game and compare each game to average
    let bestGame = null;
    let bestGS = 0;
    for (const g of games) {
      g.performanceRatio = avgStats.gameScore > 0 ? g.gameScore / avgStats.gameScore : 1;
      if (g.gameScore > bestGS) {
        bestGS = g.gameScore;
        bestGame = g;
      }
    }

    // Recent form: last 5 games trend
    const recent5 = games.slice(0, 5);
    const recentAvgGS = recent5.reduce((s, g) => s + g.gameScore, 0) / recent5.length;
    const formTrend = avgStats.gameScore > 0 ? recentAvgGS / avgStats.gameScore : 1;

    // Content performance (0-1)
    // Based on: recent game quality, consistency, standout performances
    const latestGame = games[0];
    const latestPerf = latestGame
      ? Math.min(latestGame.gameScore / 35, 1)  // 35 game score = elite performance
      : 0;
    const consistPerf = Math.min(formTrend, 1.5) / 1.5;
    const starPerf = bestGame ? Math.min(bestGame.gameScore / 45, 1) : 0; // 45 = all-star level

    const contentPerformance = latestPerf * 0.45 + consistPerf * 0.30 + starPerf * 0.25;

    const entry = {
      games: games.slice(0, 5), // last 5 games
      avgStats,
      bestGame,
      recentForm: formTrend > 1.1 ? 'hot' : formTrend < 0.9 ? 'cold' : 'steady',
      formTrend,
      contentPerformance,
    };

    cache[key] = { data: entry, ts: Date.now() };
    return entry;
  } catch (err) {
    console.warn('[NBA] fetch failed:', err.message);
    return null;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// CRICKET — ESPN Cricinfo individual player stats
// Uses ESPN's public consumer API for REAL per-innings data:
//   runs scored, balls faced, strike rate, wickets, economy
// Endpoint: /hs-consumer-api.espncricinfo.com/v1/pages/player/home?playerId=XXX
// Proxied through Vite at /espn-cric-api
// ═══════════════════════════════════════════════════════════════════════════════

const ESPN_CRIC_PROXY = '/espn-cric-api/v1/pages/player';

/**
 * Fetch individual cricket player stats from ESPN Cricinfo.
 * Returns per-innings data: runs, balls faced, SR, wickets, economy.
 *
 * @param {number} espnId - ESPN Cricinfo player ID (Virat = 253802, Dhoni = 28081)
 */
export async function fetchCricketPlayerStats(espnId) {
  if (!espnId) return null;

  const key = `cric_${espnId}`;
  if (isFresh(cache[key])) return cache[key].data;

  try {
    const res = await fetch(`${ESPN_CRIC_PROXY}/home?playerId=${espnId}`);
    if (!res.ok) {
      console.warn('[Cricket] ESPN API error:', res.status);
      return null;
    }

    const data = await res.json();
    const player = data?.player;
    const recentMatches = data?.recentMatches || data?.content?.recentMatches || [];
    const recentResults = data?.recentResults || data?.content?.recentResults || [];

    // Try to extract recent performances from match data
    const games = [];

    // ESPN provides recent match results with basic stats
    const matchList = recentMatches.length > 0 ? recentMatches : recentResults;

    for (const match of matchList.slice(0, 5)) {
      const innings = match?.playerInnings || match?.innings || [];
      let totalRuns = 0, totalBalls = 0, totalWickets = 0;
      let bestInnings = null;

      for (const inn of (Array.isArray(innings) ? innings : [innings])) {
        const runs = parseInt(inn?.runs || inn?.value || 0, 10);
        const balls = parseInt(inn?.balls || 0, 10);
        const wickets = parseInt(inn?.wickets || 0, 10);
        totalRuns += runs;
        totalBalls += balls;
        totalWickets += wickets;

        if (!bestInnings || runs > bestInnings.runs) {
          bestInnings = { runs, balls, wickets, strikeRate: balls > 0 ? (runs / balls) * 100 : 0 };
        }
      }

      // Performance score for cricket
      // Batting: 50+ = good (65pts), 100+ = great (85pts), 150+ = legendary (95pts)
      // Also factor in strike rate for T20/ODI
      let performanceScore = 40; // baseline

      if (totalRuns >= 150) performanceScore = 95;
      else if (totalRuns >= 100) performanceScore = 85;
      else if (totalRuns >= 50) performanceScore = 65;
      else if (totalRuns >= 30) performanceScore = 55;
      else if (totalRuns < 10) performanceScore = 25;

      // Bowling bonus
      if (totalWickets >= 5) performanceScore = Math.max(performanceScore, 90);
      else if (totalWickets >= 3) performanceScore = Math.max(performanceScore, 70);

      games.push({
        date: match?.date || match?.startDate || '',
        event: match?.title || match?.matchTitle || match?.name || 'Match',
        format: match?.format || '',
        runs: totalRuns,
        balls: totalBalls,
        wickets: totalWickets,
        strikeRate: totalBalls > 0 ? ((totalRuns / totalBalls) * 100).toFixed(1) : '0',
        performanceScore,
        performanceRatio: performanceScore / 50,
        label: `${totalRuns}(${totalBalls})${totalWickets > 0 ? ` & ${totalWickets}wkt` : ''}`,
      });
    }

    // If ESPN didn't give us innings data, return null to fall back to team-based scoring
    if (games.length === 0) {
      cache[key] = { data: null, ts: Date.now() };
      return null;
    }

    const avgScore = games.reduce((s, g) => s + g.performanceScore, 0) / games.length;
    const recentAvg = games.slice(0, 3).reduce((s, g) => s + g.performanceScore, 0) / Math.min(games.length, 3);
    const formTrend = avgScore > 0 ? recentAvg / avgScore : 1;
    const bestGame = games.reduce((best, g) => g.performanceScore > (best?.performanceScore || 0) ? g : best, null);

    const contentPerformance = Math.min(avgScore / 80, 1) * 0.5 + Math.min(formTrend, 1.5) / 1.5 * 0.5;

    const entry = {
      games,
      playerName: player?.name || player?.longName || '',
      avgPerformanceScore: avgScore,
      bestGame,
      recentForm: formTrend > 1.1 ? 'hot' : formTrend < 0.9 ? 'cold' : 'steady',
      formTrend,
      contentPerformance,
    };

    cache[key] = { data: entry, ts: Date.now() };
    return entry;
  } catch (err) {
    console.warn('[Cricket] ESPN fetch failed:', err.message);
    return null;
  }
}

/**
 * Fallback: Score cricket player from team match data when ESPN fails.
 */
export function scoreCricketPerformance(matches, playerData) {
  if (!matches || matches.length === 0) return null;

  const games = matches.slice(0, 5).map((m) => {
    const teamScore = m.teamScore || 0;
    const oppScore = m.opponentScore || 0;
    const margin = m.margin || 0;
    const result = m.result || 'draw';

    let performanceScore = 50;

    if (result === 'win') {
      performanceScore = 60 + Math.min(margin, 100) * 0.3;
      if (teamScore > 200) performanceScore += 10;
    } else if (result === 'loss') {
      performanceScore = 40 - Math.min(Math.abs(margin), 100) * 0.2;
      if (teamScore < 120) performanceScore -= 10;
    }

    performanceScore = Math.max(0, Math.min(100, performanceScore));

    return {
      date: m.date,
      event: m.event,
      result,
      teamScore,
      oppScore,
      margin,
      performanceScore,
      performanceRatio: performanceScore / 50,
    };
  });

  const avgScore = games.reduce((s, g) => s + g.performanceScore, 0) / games.length;
  const recentAvg = games.slice(0, 3).reduce((s, g) => s + g.performanceScore, 0) / Math.min(games.length, 3);
  const formTrend = avgScore > 0 ? recentAvg / avgScore : 1;
  const bestGame = games.reduce((best, g) => g.performanceScore > (best?.performanceScore || 0) ? g : best, null);
  const contentPerformance = Math.min(avgScore / 80, 1) * 0.5 + Math.min(formTrend, 1.5) / 1.5 * 0.5;

  return {
    games,
    avgPerformanceScore: avgScore,
    bestGame,
    recentForm: formTrend > 1.1 ? 'hot' : formTrend < 0.9 ? 'cold' : 'steady',
    formTrend,
    contentPerformance,
  };
}

/**
 * Score a football player's performance from team match data.
 * Similar approximation as cricket — uses team goals and margins.
 */
export function scoreFootballPerformance(matches, playerData) {
  if (!matches || matches.length === 0) return null;

  const games = matches.slice(0, 5).map((m) => {
    const teamScore = m.teamScore || 0;
    const oppScore = m.opponentScore || 0;
    const result = m.result || 'draw';
    const margin = m.margin || 0;

    let performanceScore = 50;

    if (result === 'win') {
      performanceScore = 60 + teamScore * 8; // each goal adds 8 points
      if (oppScore === 0) performanceScore += 10; // clean sheet
    } else if (result === 'loss') {
      performanceScore = 40 - Math.abs(margin) * 8;
    } else {
      performanceScore = 45 + teamScore * 3;
    }

    // League prestige boost
    const league = (m.league || '').toLowerCase();
    if (league.includes('champions') || league.includes('world cup')) {
      performanceScore *= 1.3;
    }

    performanceScore = Math.max(0, Math.min(100, performanceScore));

    return {
      date: m.date,
      event: m.event,
      result,
      teamScore,
      oppScore,
      margin,
      league: m.league,
      performanceScore,
      performanceRatio: performanceScore / 50,
    };
  });

  const avgScore = games.reduce((s, g) => s + g.performanceScore, 0) / games.length;
  const recentAvg = games.slice(0, 3).reduce((s, g) => s + g.performanceScore, 0) / Math.min(games.length, 3);
  const formTrend = avgScore > 0 ? recentAvg / avgScore : 1;

  const bestGame = games.reduce((best, g) => g.performanceScore > (best?.performanceScore || 0) ? g : best, null);

  const contentPerformance = Math.min(avgScore / 80, 1) * 0.5 + Math.min(formTrend, 1.5) / 1.5 * 0.5;

  return {
    games,
    avgPerformanceScore: avgScore,
    bestGame,
    recentForm: formTrend > 1.1 ? 'hot' : formTrend < 0.9 ? 'cold' : 'steady',
    formTrend,
    contentPerformance,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// Batch fetch
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Fetch individual player stats for all athletes.
 * Uses sport-specific APIs based on each creator's sport type.
 *
 * Returns Map<creatorId, { games, avgStats, bestGame, contentPerformance, ... }>
 */
export async function fetchAllPlayerStats(creators) {
  const athletes = creators.filter((c) => c.apiIds?.sportsDb || c.apiIds?.nbaPlayerId || c.apiIds?.espnCricId);
  if (!athletes.length) return new Map();

  const result = new Map();

  for (const c of athletes) {
    const sport = c.apiIds?.sportsDb?.sport || '';

    if (sport === 'basketball' && c.apiIds?.nbaPlayerId) {
      // NBA: balldontlie.io for per-game stats
      const stats = await fetchNBAPlayerStats(c.apiIds.nbaPlayerId);
      if (stats) result.set(c.id, { ...stats, sport: 'basketball' });
    }

    if (sport === 'cricket' && c.apiIds?.espnCricId) {
      // Cricket: ESPN Cricinfo for per-innings stats (runs, balls, wickets)
      const stats = await fetchCricketPlayerStats(c.apiIds.espnCricId);
      if (stats) result.set(c.id, { ...stats, sport: 'cricket' });
      // If ESPN fails, team-based scoring happens in dataSync as fallback
    }
    // Football: team-based scoring in dataSync (no free per-player API without key)
  }

  return result;
}
