# Drift

A framed grid of lamps running [Conway's Game of Life](https://conwaylife.com/wiki/Conway%27s_Game_of_Life). The rule does not stay put. Every so often one birth or survival condition shifts, and sometimes the piece jumps to another named Life-like rule. The field already on the lamps continues under the new law. Each rule has its own light.

The browser piece is the work. `firmware/drift` is the same piece for a physical frame of addressable LEDs.

## Watch it

```bash
npm install
npm test
npm run dev
```

Open the local address Vite prints. `npm run build` writes a static build to `dist/`.

The plaque shows the current rulestring (`B3/S23` is Conway: a dead cell lights with three neighbors, a lit cell stays with two or three) and the rule's name. Untitled means the rule has drifted off the named list.

- Click a lamp, or drag, to toggle it.
- **Space** pauses. **N** draws a new rule. **R** reseeds the field.
- **Wander** shifts a condition and sometimes jumps to a named rule. **Mutate** only shifts. **Named** only jumps.
- **Speed** is generations per second. **Dwell** is how many generations a rule usually holds. The dwell jitters, so the changes do not land on a beat.
- The field wraps around the frame. If it dies, freezes, or fills the panel, the piece reseeds, stirs, or thins itself and keeps going.

Named rulestrings follow the [LifeWiki list of Life-like rules](https://conwaylife.com/wiki/List_of_Life-like_rules).

## A physical frame

The sketch in `firmware/drift/drift.ino` runs the same rules on a WS2812B panel and an ESP32. It starts on Conway, then wanders. The serial port at 115200 prints the name and the rulestring whenever the rule changes. A button between GPIO 4 and GND reseeds the field.

Set `W` and `H` to the panel you built. `SERPENTINE` is on, which matches the usual zigzag matrix. `BRIGHTNESS` starts at 28. `POWER_MILLIAMPS` is a FastLED cap; set it to what the supply can actually deliver.

### Materials, for a 32×32 frame (1,024 lamps)

- A 32×32 WS2812B panel, or four 16×16 panels chained DIN to DOUT
- An ESP32 development board
- A 5V supply. At brightness 28 a full white panel wants on the order of 7A; Life rarely lights every lamp, and the sketch caps draw at 8A. A 5V 10A supply is a sound starting point. Do not feed the panel from the ESP32 5V pin.
- A 1000µF capacitor across the panel's 5V and GND, at the panel
- A 330Ω resistor in series with the data line
- A 74AHCT125 (or similar) level shifter. ESP32 data is 3.3V; WS2812B is specified for 5V data. Short runs sometimes work without a shifter. A shifter is the reliable build.
- A frame with a rabbet deep enough for the panel, a 12–20mm spacer, and a sheet of 3mm milky acrylic. The spacer is what turns each LED into a lamp instead of a sharp pixel.
- Wire sized for the supply current, and a common ground between the supply, the panel, and the ESP32

Data leaves the ESP32 on GPIO 5, through the resistor and the shifter, into the panel's DIN. Grounds meet. The capacitor sits at the panel.

Install the FastLED library, open the sketch, set the width, height, and power cap, and upload. The browser piece is the place to learn a rule before you commit a frame to it.
