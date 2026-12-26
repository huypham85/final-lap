# Final Lap

A sim racing game on the Hanoi Circuit and the 24 circuits of the 2026 Formula 1 calendar, by night or by day. It runs entirely in the browser, with a keyboard or an Xbox controller.

[![Racing on the Hanoi Circuit at night, with a pit stop for new tyres](docs/demo.webp)](https://final-lap-hanoi.vercel.app)

**[Play it now at final-lap-hanoi.vercel.app](https://final-lap-hanoi.vercel.app)**. You need a computer, as the website has no touch controls. For phone controls, [run the game yourself](#phone-controls-on-your-wi-fi).

Hanoi built this circuit for a 2020 Formula 1 race that was cancelled. I'm an F1 fan from Hanoi, so I made a game of it with Claude Opus 5.6.

## What's in it

- The 5.607 km, 23-turn layout, run anticlockwise, with My Dinh National Stadium, the pit building and the surrounding tower blocks
- All 24 circuits of the 2026 Formula 1 calendar as first announced, from Melbourne to Abu Dhabi, including Bahrain and Jeddah, whose races were later called off. Each has its own layout, pit lane, landmarks and flags: the harbour and tunnel in Monaco, the crossover in Suzuka, the firs of Spa, the dunes of Zandvoort. Pick one from a grid of maps, flags and your best laps
- Race highlights: the start, your passes, contacts, pit stops and the finish, cut into a film of about a minute with slow-motion replays. Watch it after the race or save it as a video
- Save the result as a picture, with the full classification and your car
- A season: 6, 10 or all 25 rounds, or your own pick, with points for the first ten as in Formula 1, prize money, a sponsor's target for each race and a cup for the champion. Seven parts of the car can be upgraded, three times each, and the rivals spend their money too. Your progress is saved after every round
- Qualifying: one session, or Q1, Q2 and Q3 with the slowest cars going out. The result sets the grid, and a lap that breaks track limits is deleted
- Your own race number and helmet: ten designs in 15 colours, with six visor tints
- A paint shop: 21 patterns in any colours for each of nine parts of the car, five finishes, and your own rims and tyres
- Crashes that depend on what touches what. Wings break off, tyres puncture, suspension bends and wheels can climb over each other. A new nose costs about 8 seconds in the pits, and a broken suspension ends your race. Damage can be reduced or switched off
- A small car on screen shows the state of each tyre, wing, the floor and the suspension, with the time the damage costs per lap. The ranking shows each car's tyre and number of pit stops
- A safety car when a car stops on track: the field queues up behind it, nobody may pass, a pit stop costs less, and the race restarts at the line. With few laps left it is a virtual safety car instead. Now and then a rival's engine fails
- FIA stewards look into every collision: who caused it, and what it cost the other car. They give two warnings for small touches, then 5, 10 or 20 seconds, or grid places in qualifying, to rivals as well as to you. Hand a place back in time and nothing happens. You can switch them off
- Rivals leave each other a car's width in the bends, sometimes run wide and get the same track limits penalties as you. Every penalty for a rival is shown on screen
- In a race or in qualifying nobody is lifted back onto the track: you reverse out, and so do the rivals. The key for it works in free practice
- Dry, light rain, heavy rain and changeable weather. Water on the road changes grip, braking distances and how much you can see
- Night under floodlights or day in the sun, in any weather
- Two players on one screen: one on the keyboard, one on a gamepad, driving for the same team or for two different ones
- 1 to 10 opponents, four difficulty levels, races from 1 to 20 laps, and free practice
- Soft, medium, hard, intermediate and wet tyres that heat up and wear out. A dry race of 3 laps or more needs two different compounds, and one stop beats none at every distance
- Worn tyres lose grip: about 4% at half tread, 40% with none left, which costs over 20 seconds a lap. Carry on after that and one may burst. Sliding wears them, and an overheated tyre wears faster. Its gauge gets a red outline
- Track limits: three warnings for putting all four wheels over the white line, then 5 seconds each time. You can turn this off under Rules and tyres
- Pit stops: drive into the lane at 80 km/h, stop at your team's garage and a 16-person crew changes all four wheels. Call it too late to slow down and the stop moves to the next lap
- Tyre slip, downforce, slipstream and a battery boost, simulated 240 times a second
- Optional steering assist, traction control, anti-lock brakes, automatic gearbox and racing line, plus adjustable brake power and response
- Three cameras: chase, onboard and trackside

| | |
|---|---|
| ![A Ferrari passing My Dinh National Stadium in the rain](docs/my-dinh.jpg) | ![Onboard view at over 300 km/h](docs/onboard.jpg) |
| ![A pit crew changing the wheels of a Ferrari](docs/pit-stop.jpg) | ![Fans cheering in the main grandstand as a car goes past](docs/grandstand.jpg) |

![Split screen: a Ferrari in the top half, an Alpine in the bottom half](docs/two-players.jpg)

## Run it yourself

You need [Node.js](https://nodejs.org) 22 or later and a browser with WebGL 2.

```bash
git clone https://github.com/huypham85/final-lap.git
cd final-lap
npm install
npm run build
```

Then open `dist/index.html`. The whole game is that one file, about 10 MB, and it works offline.

## Controls

| | Xbox pad | Keyboard |
|---|---|---|
| Steer | Left stick | ← → |
| Throttle | RT | ↑ |
| Brake, reverse | LT | ↓ or S (change S in Settings) |
| Boost | A | Space |
| Gear up, gear down | RB, LB | E, Q |
| Change camera | Y | C |
| Look back | B | B |
| Call or cancel a pit stop | D-pad up | F |
| Choose the next tyres | D-pad left, right | T |
| Return to track (free practice only) | X | R |
| Pause | Menu | Esc |
| Full screen | | G |

Connect the controller by Bluetooth or cable, then press any button on it so the browser can see it.

For two players, set Players to 2 in the menu. Player 1 has the keyboard and player 2 the gamepad, or the other way round. Settings has the choice between a stacked and a side-by-side split. Teammates share a garage, so if both pit at once the second car waits behind the first.

## Phone controls on your Wi-Fi

This is a separate local build for a computer and one or two phones. The usual `npm run build` and `dist/index.html` need none of it.

After installing the game dependencies above, put the [Controller+ SDK](https://github.com/controller-plus/sdk) next to the game. Run these commands from the game folder with Node 22 or later.

```bash
git clone --depth 1 --branch v0.40.5 https://github.com/controller-plus/sdk.git ../sdk
test "$(git -C ../sdk rev-parse HEAD)" = 35e3a4132e9a8eced61333e1b179463ba9e55c09 && npm ci --prefix ../sdk --omit=dev --ignore-scripts --no-audit --no-fund
node build.mjs --phones 192.168.1.23
```

Use your computer's private IPv4 address in place of the example. Use a trusted network only. Anyone with the QR can join and traffic is unencrypted. Do not forward ports.

1. Open `http://127.0.0.1:4815/` on the computer. Choose Players first, then Phone controls and Connect.
2. Scan the code on the computer with each phone's camera and open the link in a browser on the same Wi-Fi. No account or app is needed.
3. Match Phone A or B, choose Assign P1 or Assign P2 on the computer, then Done. For the other seat, choose keyboard or gamepad, or assign the second phone. Release gives a seat back to local controls. Swap drivers exchanges two phones.
4. Use the arrows and Select on the phone to start. Hold the wheel and drag left or right. Slide up either pedal for more power and up through Gas for boost. Hold Brake at rest to reverse with the automatic gearbox. The gear buttons appear in manual. Reset is for free practice.
5. Pause to change devices. If Wi-Fi drops, leave the phone tab open to reconnect to the same driver for up to five minutes. Choose Resume when ready. Leave on the phone frees its slot. Disconnect all or close the game tab to end the room. Stop the server with Ctrl+C.

The game is built in memory. Connect opens a WebSocket to the same loopback server, which starts one SDK `ControllerHost` on the chosen address and a temporary port for up to six hours. Only the wheel page, its script, SDK source modules and licence are served there. The browser uses the SDK's `Session` and `NEUTRAL` over a local WebSocket. Input, pairing, connection status and control layouts stay on this network. The invitation and rotating resume ticket stay in the phone tab's session storage. There is no hosted relay, analytics or internet lookup during play. Keep the SDK's [integration licence and notices](https://github.com/controller-plus/sdk/blob/v0.40.5/LICENSE.md) with it. The SDK is source-available under its own terms.

For a loopback test, omit the address and open the QR link in separate browser profiles on the computer. `node --test phone/host.test.mjs` checks the wheel and two SDK clients locally.

## Code

| File | What it does |
|---|---|
| `src/physics.js` | Tyres, engine, gearbox, aerodynamics, walls and contact |
| `src/season.js` | Calendar, points, money and upgrades of a season |
| `src/tyres.js` | Tyre compounds, wear, temperature and pit strategy |
| `src/track.js` | Circuit shape, pit lane, wall distances, racing line and standing water |
| `src/ai.js`, `src/race.js` | Opponents, race rules, timing and weather |
| `src/render/` | Cars, pit crew, garages, grandstands, city, rain and spray, drawn with [three.js](https://threejs.org) |
| `src/audio.js` | Engine, tyre and rain sounds, all synthesised |
| `src/ui.js`, `src/input.js` | Menus, race display, keyboard and gamepad |

The cars, buildings and liveries are generated in code. The road, grass, concrete and trees come from scans, listed in [`src/tex/SOURCES.md`](src/tex/SOURCES.md). The pit crew and the crowd start from MakeHuman figures, listed in [`src/people/SOURCES.md`](src/people/SOURCES.md). All of it is packed into the built file.

`npm test` runs the simulation without graphics. It checks that the AI laps cleanly in every weather, that a slow-reacting player can finish a lap, that cars can stop for tyres and rejoin, that track limits are fair, and that no building stands on the road.

## How close is it to the real circuit?

The permanent section and most of the street section follow OpenStreetMap coordinates. I estimated turns 6 to 9 from the published 23-turn map, because the map data has no detail there. The road is a constant 13 m wide and flat. Buildings use their real positions and heights where the map has them, but their looks are approximate.

## Visitor counts

The website uses Vercel Web Analytics and Speed Insights. It also counts time played: every 5 minutes of driving is one view of `/play/<code>/<minutes>`, where the code is random and kept in the browser. Browsers that send Do Not Track or Global Privacy Control get no code. A copy you build and open yourself sends nothing. See `src/visits.js`.

## License

The code is under the [MIT License](LICENSE). It does not cover the map data, the typeface or the team names, which are listed below.

## Credits

The racing cars, the daytime clouds and the palm trees were made for this game: the scripts that shape them are in `build/car`, `build/sky` and `build/palm`.

The outlines of the other 24 circuits come from [f1-circuits](https://github.com/bacinger/f1-circuits) by Tomislav Bacinger, under the MIT License. Their buildings are simplified. The roads are flat, except for the bridge at Suzuka, so the hills of Spa or Austin are only in the scenery. Hanoi circuit and city map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [ODbL](https://opendatacommons.org/licenses/odbl/). Scanned surfaces and trees are from [Poly Haven](https://polyhaven.com), under CC0. The safety car is adapted from [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): simplified, repainted and fitted with a light bar ([details](src/safety/SOURCES.md)). The people are made with [MakeHuman](https://static.makehumancommunity.org) and its CC0 assets. The typeface is Titillium Web, under the SIL Open Font License.

This is a fan project. It is not affiliated with or endorsed by Formula 1, the FIA, the Hanoi Circuit or any team. Team names belong to their owners. The halo carries [Doz: Pill Reminder & Tracker](https://getdoz.app), whose name and logo belong to Doz.
