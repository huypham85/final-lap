# Season mode, tyres that matter, upgrades

**Why.** Single races leave nothing behind. A season gives each result a meaning; tyres and money give each race decisions.

## Decided with the owner
- A compact championship: pick a team, pick the rounds (all 25, short of 6 or 10, or your own), race for points 25-18-15-12-10-8-6-4-2-1, a trophy at the end. One car per team, 11 at most, one table.
- Progress is kept after every round; leaving in the middle of one means racing that round again.
- All cars start equal, and so do the computer drivers in a season, give or take a little form each round.
- Old tyres must hurt at every race length, balanced against the real cost of a stop (17 to 24 s in the game): one stop beats none by a few seconds. Two compounds in a dry race of 3 laps or more.
- A tyre with no tread left still drives, slides a lot, and may burst if you carry on. The crew calls at about 30% and warns again near 0%. Rivals live by the same rules. This holds in single races too.
- Money each round (millions, for 10 rounds; other lengths are scaled): 3 to take part, 6 / 5 / 4.3 / 3.7 / 3.2 / 2.7 / 2.3 / 1.9 / 1.5 / 1.2 / 1 by place, 1.5 for the sponsor's target, less repairs (0.3 to 0.5 a part, 1.5 for a retirement).
- Seven parts, three levels each at 4 / 7 / 11: engine, wings and floor, low drag, brakes, suspension (saves tyres), battery, pit crew. Prices run from +15% for the leader to -15% for the last team.
- Rivals earn and spend by the same rules, each with its own taste in parts.
- Two players each have their own points and money.
- The sponsor is Doz and nobody else, and its banners show up more often. All words in the game are English.

## Not now
Career mode, cars that differ from the start, two cars per team.

## Approaches
1. Compact championship (chosen): quick to start, and a career can be put on top of it.
2. Career with offers from better teams: lasts longest, but much more to build and does not suit two players.
3. A cup of 4 to 6 rounds only: covered by the short season.

## Builder's calls
Rules, points, money and prices are plain functions in `src/season.js`, tested without a browser. Upgrades reach the car as multipliers on `c.up`; without a season they are all 1, so single races drive as before apart from tyres.
