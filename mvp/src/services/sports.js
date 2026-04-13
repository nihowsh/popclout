// TheSportsDB API service (free tier, key=3)
// Sport-specific analysis for Cricket, Football, and Basketball
// Understands scoring context: T20 vs Test cricket, NBA margins, football dominance

const API_KEY = import.meta.env.VITE_SPORTSDB_KEY || '3';
const BASE = `https://www.thesportsdb.com/api/v1/json/${API_KEY}`;

// ---------------------------------------------------------------------------
// Cache with dynamic TTL based on match-day proximity
// ---------------------------------------------------------------------------
const cache = {};
const CACHE_TTL_DEFAULT = 10 * 60 * 1000;   // 10 min – active season
const CACHE_TTL_OFFSEASON = 30 * 60 * 1000; // 30 min – off-season
const CACHE_TTL_MATCHDAY = 5 * 60 * 1000;   // 5 min  – match day

function getCacheTTL(matchDay = false, offSeason = false) {
  if (matchDay) return CACHE_TTL_MATCHDAY;
  if (offSeason) return CACHE_TTL_OFFSEASON;
  return CACHE_TTL_DEFAULT;
}

function isFresh(entry, ttl = CACHE_TTL_DEFAULT) {
  return entry && Date.now() - entry.ts < ttl;
}

// ---------------------------------------------------------------------------
// Sport detection
// ---------------------------------------------------------------------------

const CRICKET_LEAGUES = [
  'Indian Premier League', 'IPL', 'Big Bash League', 'Caribbean Premier League',
  'Pakistan Super League', 'ICC', 'T20', 'ODI', 'Test',
  'Cricket', 'County', 'Ranji', 'Sheffield Shield',
];

const FOOTBALL_LEAGUES = [
  'Saudi Pro League', 'UEFA Champions League', 'Premier League',
  'La Liga', 'Serie A', 'Bundesliga', 'Ligue 1', 'MLS',
  'FA Cup', 'Copa del Rey', 'Europa League', 'World Cup',
  'FIFA', 'AFC', 'CAF', 'CONMEBOL',
];

const BASKETBALL_LEAGUES = [
  'NBA', 'EuroLeague', 'WNBA', 'CBA', 'NBL',
];

/**
 * Auto-detect sport from match league names and score ranges.
 * Score heuristic: cricket T20 scores 100-250, basketball 80-140, football 0-10.
 */
export function detectSport(matches) {
  if (!matches || !matches.length) return 'unknown';

  for (const m of matches) {
    const league = (m.league || '').toLowerCase();

    // Basketball – check first because "Premier League" could collide with football
    if (BASKETBALL_LEAGUES.some((l) => league.includes(l.toLowerCase()))) return 'basketball';

    // Cricket – league match OR scores in cricket range (both teams > 50 and any > 100)
    if (CRICKET_LEAGUES.some((l) => league.includes(l.toLowerCase()))) return 'cricket';

    // Football – explicit league match
    if (FOOTBALL_LEAGUES.some((l) => league.includes(l.toLowerCase()))) return 'football';
  }

  // Fallback: use score magnitude to guess
  const avgHome = matches.reduce((s, m) => s + m.homeScore, 0) / matches.length;
  const avgAway = matches.reduce((s, m) => s + m.awayScore, 0) / matches.length;
  const avgTotal = avgHome + avgAway;

  if (avgTotal > 150) return 'cricket';     // T20 totals ~320-400 combined
  if (avgTotal > 50) return 'basketball';   // NBA ~200-260 combined
  if (avgTotal < 10) return 'football';     // Football 0-6 combined typically
  return 'unknown';
}

// ---------------------------------------------------------------------------
// Cricket format detection helpers
// ---------------------------------------------------------------------------

function detectCricketFormat(league) {
  const l = (league || '').toLowerCase();
  if (l.includes('ipl') || l.includes('indian premier league') || l.includes('t20') ||
      l.includes('big bash') || l.includes('caribbean premier') || l.includes('psl')) {
    return 't20';
  }
  if (l.includes('odi') || l.includes('one day') || l.includes('world cup') ||
      l.includes('50-over') || l.includes('royal london')) {
    return 'odi';
  }
  if (l.includes('test') || l.includes('ranji') || l.includes('sheffield') ||
      l.includes('county championship')) {
    return 'test';
  }
  return 't20'; // default assumption for franchise leagues
}

function cricketRunRate(score, format) {
  if (format === 't20') return score / 20;
  if (format === 'odi') return score / 50;
  return score / 90; // rough Test innings estimate
}

// ---------------------------------------------------------------------------
// Football helpers
// ---------------------------------------------------------------------------

function isHighProfileFootball(league) {
  const l = (league || '').toLowerCase();
  return l.includes('champions league') || l.includes('world cup') ||
         l.includes('europa league') || l.includes('copa del rey') ||
         l.includes('fa cup');
}

// ---------------------------------------------------------------------------
// Basketball helpers
// ---------------------------------------------------------------------------

function isPlayoffGame(match) {
  const s = (match.strSeason || match.season || '').toLowerCase();
  const e = (match.event || '').toLowerCase();
  return s.includes('playoff') || s.includes('postseason') ||
         e.includes('playoff') || e.includes('finals');
}

// ---------------------------------------------------------------------------
// Data fetching
// ---------------------------------------------------------------------------

/**
 * Fetch last 5 match results for a team.
 * Enriches each match with result, margin, teamScore, opponentScore.
 */
export async function fetchLastMatches(teamId) {
  const key = `last_${teamId}`;
  if (isFresh(cache[key])) return cache[key].data;

  try {
    const res = await fetch(`${BASE}/eventslast.php?id=${teamId}`);
    if (!res.ok) return [];
    const data = await res.json();

    const matches = (data.results || []).map((e) => {
      const homeScore = parseInt(e.intHomeScore, 10) || 0;
      const awayScore = parseInt(e.intAwayScore, 10) || 0;
      const teamIsHome = e.idHomeTeam === String(teamId);
      const teamScore = teamIsHome ? homeScore : awayScore;
      const opponentScore = teamIsHome ? awayScore : homeScore;

      let result;
      if (homeScore === awayScore) result = 'draw';
      else if (teamIsHome) result = homeScore > awayScore ? 'win' : 'loss';
      else result = awayScore > homeScore ? 'win' : 'loss';

      return {
        id: e.idEvent,
        event: e.strEvent,
        date: e.dateEvent,
        time: e.strTime,
        homeScore,
        awayScore,
        homeTeam: e.strHomeTeam,
        awayTeam: e.strAwayTeam,
        idHomeTeam: e.idHomeTeam,
        idAwayTeam: e.idAwayTeam,
        league: e.strLeague,
        season: e.strSeason,
        strSeason: e.strSeason,
        teamIsHome,
        teamScore,
        opponentScore,
        margin: teamScore - opponentScore,
        result,
      };
    });

    cache[key] = { data: matches, ts: Date.now() };
    return matches;
  } catch (err) {
    console.warn('[Sports] fetchLastMatches failed:', err.message);
    return [];
  }
}

/**
 * Fetch next 5 upcoming fixtures for a team.
 */
export async function fetchNextMatches(teamId) {
  const key = `next_${teamId}`;
  if (isFresh(cache[key])) return cache[key].data;

  try {
    const res = await fetch(`${BASE}/eventsnext.php?id=${teamId}`);
    if (!res.ok) return [];
    const data = await res.json();

    const matches = (data.events || []).map((e) => ({
      id: e.idEvent,
      event: e.strEvent,
      date: e.dateEvent,
      time: e.strTime,
      homeTeam: e.strHomeTeam,
      awayTeam: e.strAwayTeam,
      league: e.strLeague,
      season: e.strSeason,
    }));

    cache[key] = { data: matches, ts: Date.now() };
    return matches;
  } catch (err) {
    console.warn('[Sports] fetchNextMatches failed:', err.message);
    return [];
  }
}

/**
 * Fetch player details from TheSportsDB.
 */
export async function fetchPlayerData(playerId) {
  const key = `player_${playerId}`;
  if (isFresh(cache[key])) return cache[key].data;

  try {
    const res = await fetch(`${BASE}/lookupplayer.php?id=${playerId}`);
    if (!res.ok) return null;
    const data = await res.json();
    const p = data.players?.[0];
    if (!p) return null;

    const entry = {
      name: p.strPlayer,
      sport: p.strSport,
      team: p.strTeam,
      nationality: p.strNationality,
      position: p.strPosition,
      description: p.strDescriptionEN?.slice(0, 200),
      thumb: p.strThumb,
    };

    cache[key] = { data: entry, ts: Date.now() };
    return entry;
  } catch (err) {
    console.warn('[Sports] fetchPlayerData failed:', err.message);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Sport-specific analyzers
// ---------------------------------------------------------------------------

/**
 * Cricket analysis:
 * - Tracks scores, run rates, win margins
 * - T20: >200 = explosive batting, <120 = collapse
 * - Chasing wins are more impressive
 * - Back-to-back wins generate streak events
 */
function analyzeCricketMatches(matches, teamId) {
  const events = [];
  let wins = 0, losses = 0, draws = 0;
  let consecutiveWins = 0;

  for (const m of matches) {
    if (m.result === 'win') { wins++; consecutiveWins++; }
    else if (m.result === 'loss') { losses++; consecutiveWins = 0; }
    else { draws++; consecutiveWins = 0; }

    const format = detectCricketFormat(m.league);
    const teamScore = m.teamScore;
    const oppScore = m.opponentScore;
    const rr = cricketRunRate(teamScore, format);
    const opponent = m.teamIsHome ? m.awayTeam : m.homeTeam;

    // --- T20 / IPL specific ---
    if (format === 't20') {
      // Explosive batting: team scored > 200
      if (teamScore > 200) {
        events.push({
          eventType: 'high_score',
          name: `Massive T20 Score: ${teamScore} vs ${opponent}`,
          ticksRemaining: 25,
          impactMultiplier: 0.9,
          _detail: { score: teamScore, runRate: rr, format },
        });
      } else if (teamScore > 180 && m.result === 'win') {
        events.push({
          eventType: 'match_win',
          name: `Strong T20 chase/set: ${teamScore} vs ${opponent}`,
          ticksRemaining: 20,
          impactMultiplier: 0.6,
          _detail: { score: teamScore, runRate: rr, format },
        });
      }

      // Batting collapse: team scored < 120
      if (teamScore < 120 && teamScore > 0) {
        events.push({
          eventType: 'bad_form',
          name: `Batting collapse: ${teamScore} all out vs ${opponent}`,
          ticksRemaining: 30,
          impactMultiplier: -0.8,
          _detail: { score: teamScore, format },
        });
      }

      // Dominant win by runs (50+ margin while batting first means opponent collapsed)
      if (m.result === 'win' && m.margin >= 50) {
        events.push({
          eventType: 'match_win',
          name: `Won by ${m.margin} runs vs ${opponent}`,
          ticksRemaining: 20,
          impactMultiplier: 0.7,
          _detail: { margin: m.margin, format },
        });
      }

      // Chasing win (team batted second and won) → extra prestige
      if (m.result === 'win' && !m.teamIsHome) {
        // In TheSportsDB cricket data, away team usually bats second
        events.push({
          eventType: 'match_win',
          name: `Successful chase vs ${opponent}`,
          ticksRemaining: 20,
          impactMultiplier: 0.5,
          _detail: { chasing: true, teamScore, target: oppScore, format },
        });
      }
    }

    // --- ODI specific ---
    if (format === 'odi') {
      if (teamScore > 350) {
        events.push({
          eventType: 'high_score',
          name: `Huge ODI total: ${teamScore} vs ${opponent}`,
          ticksRemaining: 25,
          impactMultiplier: 0.85,
          _detail: { score: teamScore, format },
        });
      }
      if (teamScore < 150 && teamScore > 0) {
        events.push({
          eventType: 'bad_form',
          name: `Poor ODI batting: ${teamScore} vs ${opponent}`,
          ticksRemaining: 25,
          impactMultiplier: -0.6,
          _detail: { score: teamScore, format },
        });
      }
    }

    // --- Test specific ---
    if (format === 'test') {
      if (teamScore > 400) {
        events.push({
          eventType: 'high_score',
          name: `Massive Test innings: ${teamScore} vs ${opponent}`,
          ticksRemaining: 30,
          impactMultiplier: 0.7,
          _detail: { score: teamScore, format },
        });
      }
    }

    // Basic win/loss events (all formats)
    if (m.result === 'win' && !events.some((ev) => ev.name.includes(opponent) && ev.eventType === 'match_win')) {
      events.push({
        eventType: 'match_win',
        name: `Beat ${opponent} (${m.league})`,
        ticksRemaining: 20,
        impactMultiplier: 0.5,
      });
    }
    if (m.result === 'loss') {
      events.push({
        eventType: 'match_loss',
        name: `Lost to ${opponent} (${m.league})`,
        ticksRemaining: 20,
        impactMultiplier: -0.5,
      });
    }
  }

  // Streak detection
  if (consecutiveWins >= 3) {
    events.push({
      eventType: 'comeback',
      name: `${consecutiveWins}-match win streak`,
      ticksRemaining: 30,
      impactMultiplier: 0.5 + consecutiveWins * 0.1,
    });
  }

  const recentForm = matches.slice(0, 5).map((m) =>
    m.result === 'win' ? 'W' : m.result === 'loss' ? 'L' : 'D'
  ).join('');

  return { sport: 'cricket', wins, losses, draws, recentForm, suggestedEvents: events };
}

/**
 * Football analysis:
 * - 3+ goals = dominant performance
 * - Clean sheet = defensive masterclass
 * - Losing by 3+ = humiliation
 * - Champions League / cup = 1.5x multiplier
 * - Winning streak detection
 */
function analyzeFootballMatches(matches, teamId) {
  const events = [];
  let wins = 0, losses = 0, draws = 0;
  let consecutiveWins = 0;

  for (const m of matches) {
    if (m.result === 'win') { wins++; consecutiveWins++; }
    else if (m.result === 'loss') { losses++; consecutiveWins = 0; }
    else { draws++; consecutiveWins = 0; }

    const opponent = m.teamIsHome ? m.awayTeam : m.homeTeam;
    const highProfile = isHighProfileFootball(m.league);
    const multiplierBoost = highProfile ? 1.5 : 1.0;

    // Dominant win: scored 3+ goals
    if (m.result === 'win' && m.teamScore >= 3) {
      const isHatTrick = m.teamScore >= 3;
      events.push({
        eventType: 'match_win',
        name: isHatTrick
          ? `Hat-trick: ${m.homeScore}-${m.awayScore} vs ${opponent}`
          : `Big win: ${m.homeScore}-${m.awayScore} vs ${opponent}`,
        ticksRemaining: 25,
        impactMultiplier: (0.8 + (m.teamScore - 3) * 0.15) * multiplierBoost,
        _detail: { goalsScored: m.teamScore, league: m.league, highProfile },
      });
    }
    // Clean sheet win
    else if (m.result === 'win' && m.opponentScore === 0) {
      events.push({
        eventType: 'match_win',
        name: `Clean sheet: ${m.homeScore}-0 vs ${opponent}`,
        ticksRemaining: 20,
        impactMultiplier: 0.7 * multiplierBoost,
        _detail: { cleanSheet: true, league: m.league },
      });
    }
    // Normal win
    else if (m.result === 'win') {
      events.push({
        eventType: 'match_win',
        name: `Won ${m.homeScore}-${m.awayScore} vs ${opponent}`,
        ticksRemaining: 20,
        impactMultiplier: 0.5 * multiplierBoost,
      });
    }

    // Humiliation: lost by 3+ goals
    if (m.result === 'loss' && m.margin <= -3) {
      events.push({
        eventType: 'match_loss',
        name: highProfile
          ? `UCL Exit: Lost ${m.homeScore}-${m.awayScore} vs ${opponent}`
          : `Humiliation: ${m.homeScore}-${m.awayScore} vs ${opponent}`,
        ticksRemaining: 40,
        impactMultiplier: (-0.8 + (Math.abs(m.margin) - 3) * -0.15) * multiplierBoost,
        _detail: { margin: m.margin, league: m.league, highProfile },
      });
    }
    // Normal loss
    else if (m.result === 'loss') {
      events.push({
        eventType: 'match_loss',
        name: `Lost ${m.homeScore}-${m.awayScore} vs ${opponent}`,
        ticksRemaining: 20,
        impactMultiplier: -0.4 * multiplierBoost,
      });
    }

    // Draw
    if (m.result === 'draw') {
      events.push({
        eventType: 'draw',
        name: `Drew ${m.homeScore}-${m.awayScore} vs ${opponent}`,
        ticksRemaining: 15,
        impactMultiplier: -0.1,
      });
    }
  }

  // Winning streak
  if (consecutiveWins >= 3) {
    events.push({
      eventType: 'comeback',
      name: `${consecutiveWins}-game win streak`,
      ticksRemaining: 30,
      impactMultiplier: 0.5 + consecutiveWins * 0.1,
    });
  }

  const recentForm = matches.slice(0, 5).map((m) =>
    m.result === 'win' ? 'W' : m.result === 'loss' ? 'L' : 'D'
  ).join('');

  return { sport: 'football', wins, losses, draws, recentForm, suggestedEvents: events };
}

/**
 * Basketball analysis:
 * - Margin matters more than raw score (NBA totals always 90-130)
 * - Win by 20+ = blowout / dominant performance
 * - Lose by 20+ = bad form
 * - Overtime (scores very close) = exciting, slight positive
 * - Playoff games = 2x impact
 */
function analyzeBasketballMatches(matches, teamId) {
  const events = [];
  let wins = 0, losses = 0, draws = 0;
  let consecutiveWins = 0;

  for (const m of matches) {
    if (m.result === 'win') { wins++; consecutiveWins++; }
    else if (m.result === 'loss') { losses++; consecutiveWins = 0; }
    else { draws++; consecutiveWins = 0; }

    const opponent = m.teamIsHome ? m.awayTeam : m.homeTeam;
    const playoff = isPlayoffGame(m);
    const multiplierBoost = playoff ? 2.0 : 1.0;
    const absMargin = Math.abs(m.margin);

    // Blowout win (20+ points)
    if (m.result === 'win' && absMargin >= 20) {
      events.push({
        eventType: 'match_win',
        name: `Blowout: ${m.homeScore}-${m.awayScore} vs ${opponent}`,
        ticksRemaining: 20,
        impactMultiplier: (0.7 + (absMargin - 20) * 0.02) * multiplierBoost,
        _detail: { margin: absMargin, playoff, league: m.league },
      });
    }
    // Solid win (10-19 points)
    else if (m.result === 'win' && absMargin >= 10) {
      events.push({
        eventType: 'match_win',
        name: `Solid win: ${m.homeScore}-${m.awayScore} vs ${opponent}`,
        ticksRemaining: 20,
        impactMultiplier: 0.5 * multiplierBoost,
      });
    }
    // Close win (under 10) — still positive
    else if (m.result === 'win') {
      events.push({
        eventType: 'match_win',
        name: `Close win: ${m.homeScore}-${m.awayScore} vs ${opponent}`,
        ticksRemaining: 15,
        impactMultiplier: 0.35 * multiplierBoost,
      });
    }

    // Blowout loss (20+ points)
    if (m.result === 'loss' && absMargin >= 20) {
      events.push({
        eventType: 'bad_form',
        name: `Blown out: ${m.homeScore}-${m.awayScore} vs ${opponent}`,
        ticksRemaining: 25,
        impactMultiplier: (-0.7 - (absMargin - 20) * 0.02) * multiplierBoost,
        _detail: { margin: absMargin, playoff, league: m.league },
      });
    }
    // Normal loss
    else if (m.result === 'loss') {
      events.push({
        eventType: 'match_loss',
        name: `Lost ${m.homeScore}-${m.awayScore} vs ${opponent}`,
        ticksRemaining: 20,
        impactMultiplier: -0.3 * multiplierBoost,
      });
    }

    // Overtime detection: margin <= 3 and high total (both teams > 100)
    if (absMargin <= 3 && m.homeScore > 100 && m.awayScore > 100) {
      events.push({
        eventType: 'overtime_thriller',
        name: `OT thriller: ${m.homeScore}-${m.awayScore} vs ${opponent}`,
        ticksRemaining: 20,
        impactMultiplier: 0.15 * multiplierBoost,
        _detail: { possibleOvertime: true },
      });
    }
  }

  // Winning streak
  if (consecutiveWins >= 3) {
    events.push({
      eventType: 'comeback',
      name: `${consecutiveWins}-game win streak`,
      ticksRemaining: 30,
      impactMultiplier: 0.5 + consecutiveWins * 0.1,
    });
  }

  const recentForm = matches.slice(0, 5).map((m) =>
    m.result === 'win' ? 'W' : m.result === 'loss' ? 'L' : 'D'
  ).join('');

  return { sport: 'basketball', wins, losses, draws, recentForm, suggestedEvents: events };
}

/**
 * Generic fallback for unknown sports — basic win/loss tracking.
 */
function analyzeGenericMatches(matches, teamId) {
  let wins = 0, losses = 0, draws = 0;
  const events = [];
  let consecutiveWins = 0;

  for (const m of matches) {
    if (m.result === 'win') { wins++; consecutiveWins++; }
    else if (m.result === 'loss') { losses++; consecutiveWins = 0; }
    else { draws++; consecutiveWins = 0; }

    const opponent = m.teamIsHome ? m.awayTeam : m.homeTeam;

    if (m.result === 'win') {
      events.push({
        eventType: 'match_win',
        name: `Beat ${opponent}`,
        ticksRemaining: 20,
        impactMultiplier: 0.5,
      });
    } else if (m.result === 'loss') {
      events.push({
        eventType: 'match_loss',
        name: `Lost to ${opponent}`,
        ticksRemaining: 20,
        impactMultiplier: -0.5,
      });
    }
  }

  if (consecutiveWins >= 3) {
    events.push({
      eventType: 'comeback',
      name: `${consecutiveWins}-match win streak`,
      ticksRemaining: 40,
      impactMultiplier: 0.6 + consecutiveWins * 0.1,
    });
  }

  const recentForm = matches.slice(0, 5).map((m) =>
    m.result === 'win' ? 'W' : m.result === 'loss' ? 'L' : 'D'
  ).join('');

  return { sport: 'unknown', wins, losses, draws, recentForm, suggestedEvents: events };
}

// ---------------------------------------------------------------------------
// Main analysis dispatcher
// ---------------------------------------------------------------------------

/**
 * Analyze recent match results with sport-specific intelligence.
 * @param {Array} matches     - output from fetchLastMatches
 * @param {string} teamId     - TheSportsDB team id
 * @param {string} [sportHint] - 'cricket' | 'football' | 'basketball' (optional, auto-detected)
 * @returns {{ sport, wins, losses, draws, recentForm, suggestedEvents }}
 */
export function analyzeMatchResults(matches, teamId, sportHint) {
  if (!matches || !matches.length) {
    return { sport: sportHint || 'unknown', wins: 0, losses: 0, draws: 0, recentForm: 'unknown', suggestedEvents: [] };
  }

  const sport = sportHint || detectSport(matches);

  switch (sport) {
    case 'cricket':
      return analyzeCricketMatches(matches, teamId);
    case 'football':
      return analyzeFootballMatches(matches, teamId);
    case 'basketball':
      return analyzeBasketballMatches(matches, teamId);
    default:
      return analyzeGenericMatches(matches, teamId);
  }
}

// ---------------------------------------------------------------------------
// Recent match detection (for sync frequency)
// ---------------------------------------------------------------------------

/**
 * Check if a match happened within the last 24 hours.
 * Used to set _matchDay flag and increase sync frequency.
 */
export function hasRecentMatch(matches) {
  if (!matches || !matches.length) return false;
  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  return matches.some((m) => {
    const matchDate = new Date(m.date);
    return matchDate >= oneDayAgo && matchDate <= now;
  });
}

/**
 * Determine recommended sync interval based on recent activity.
 * Returns { interval, _matchDay }
 */
export function getSyncConfig(lastMatches, nextMatches) {
  const matchDay = hasRecentMatch(lastMatches);

  // Check if there is an upcoming match within 24h
  const now = new Date();
  const oneDayFromNow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const upcomingSoon = (nextMatches || []).some((m) => {
    const matchDate = new Date(m.date);
    return matchDate >= now && matchDate <= oneDayFromNow;
  });

  if (matchDay || upcomingSoon) {
    return { interval: CACHE_TTL_MATCHDAY, _matchDay: true };
  }

  // Off-season heuristic: no matches in last results and none upcoming
  const hasRecent = lastMatches && lastMatches.length > 0;
  const hasUpcoming = nextMatches && nextMatches.length > 0;
  if (!hasRecent && !hasUpcoming) {
    return { interval: CACHE_TTL_OFFSEASON, _matchDay: false };
  }

  return { interval: CACHE_TTL_DEFAULT, _matchDay: false };
}

// ---------------------------------------------------------------------------
// Batch fetch for all athletes
// ---------------------------------------------------------------------------

/**
 * Batch fetch all sports data for athletes.
 * Expects creators with apiIds.sportsDb.{ teamId, playerId, sport }
 * Returns Map<creatorId, { lastMatches, nextMatches, playerData, analysis, hasLiveMatch, syncConfig }>
 */
export async function fetchAllSportsData(creators) {
  const athletes = creators.filter((c) => c.apiIds?.sportsDb);
  if (!athletes.length) return new Map();

  const result = new Map();

  for (const c of athletes) {
    const { teamId, playerId, sport: sportHint } = c.apiIds.sportsDb;

    const [lastMatches, nextMatches, playerData] = await Promise.all([
      teamId ? fetchLastMatches(teamId) : Promise.resolve([]),
      teamId ? fetchNextMatches(teamId) : Promise.resolve([]),
      playerId ? fetchPlayerData(playerId) : Promise.resolve(null),
    ]);

    const analysis = analyzeMatchResults(lastMatches, teamId, sportHint);
    const syncConfig = getSyncConfig(lastMatches, nextMatches);

    result.set(c.id, {
      lastMatches,
      nextMatches,
      playerData,
      analysis,
      hasLiveMatch: hasRecentMatch(lastMatches),
      syncConfig,
    });
  }

  return result;
}
