// Drift — the same piece as the browser work, on a frame of WS2812B lamps.
//
// Wiring
//   Panel 5V and GND  <-  a 5V supply that can cover the panel (see README)
//   1000µF capacitor  across the panel 5V and GND, at the panel
//   ESP32 GND         <-  supply GND  (common ground; do not skip this)
//   ESP32 GPIO 5      ->  330 ohm  ->  panel DIN
//                         A 74AHCT125 level shifter on that line is the reliable
//                         build. ESP32 data is 3.3V; the lamps want 5V.
//   Optional button   between GPIO 4 and GND  (reseeds the field)
//
// Do not power the panel from the ESP32 5V pin.
// Set W, H, and the power cap to the frame you actually built.
// Requires the FastLED library.

#include <FastLED.h>

#define LED_PIN 5
#define BUTTON_PIN 4
#define W 32
#define H 32
#define LED_COUNT (W * H)
#define BRIGHTNESS 28
#define SERPENTINE 1
#define FRAME_MS 120
#define POWER_MILLIAMPS 8000

CRGB leds[LED_COUNT];
uint8_t grid[2][LED_COUNT];
uint8_t front = 0;

uint16_t birthMask = 0;
uint16_t surviveMask = 0;
CRGB lampColor = CRGB(255, 177, 90);

uint32_t generation = 0;
uint16_t untilChange = 170;
uint8_t dark = 0;
uint8_t hot = 0;
uint8_t still = 0;
bool buttonWasDown = false;

struct NamedRule {
  const char* name;
  const char* birth;
  const char* survive;
  uint32_t rgb;
};

// Names and rulestrings match the browser lexicon (LifeWiki life-like rules).
const NamedRule LEXICON[] = {
  {"Conway", "3", "23", 0xFFB15A},
  {"HighLife", "36", "23", 0xFFD7A1},
  {"Day and Night", "3678", "34678", 0xD7E3F5},
  {"Seeds", "2", "", 0xC6F25A},
  {"Serviettes", "234", "", 0xF6F1E6},
  {"Maze", "3", "12345", 0xE8903A},
  {"Mazectric", "3", "1234", 0xD06A32},
  {"Maze with Mice", "37", "12345", 0xFFB14A},
  {"Coral", "3", "45678", 0xFF8D78},
  {"Life without Death", "3", "012345678", 0xF4E7C8},
  {"2x2", "36", "125", 0x7ED4CC},
  {"Assimilation", "345", "4567", 0xE8C86A},
  {"Amoeba", "357", "1358", 0xB5D86A},
  {"Diamoeba", "35678", "5678", 0x8FBF58},
  {"Anneal", "4678", "35678", 0xF0A56C},
  {"Vote", "5678", "45678", 0xF3D48C},
  {"Morley", "368", "245", 0xF3B6C6},
  {"Pseudo Life", "357", "238", 0xFFC07A},
  {"Long Life", "345", "5", 0xE8D4A6},
  {"Gnarl", "1", "1", 0xFF6A3C},
  {"Walled Cities", "45678", "2345", 0xDCC7A4},
  {"Stains", "3678", "235678", 0xC9A8D8},
  {"Coagulations", "378", "235678", 0xE07058},
  {"Replicator", "1357", "1357", 0x8ECBFF},
  {"DryLife", "37", "23", 0xE8B66C},
  {"Pedestrian Life", "38", "23", 0xF0C890},
  {"LowLife", "3", "13", 0xD08A4A},
  {"EightLife", "3", "238", 0xFFE1B5},
  {"DotLife", "3", "023", 0xFFD27A},
  {"Geology", "3578", "24678", 0x9BB8C9},
  {"Iceballs", "25678", "5678", 0xC9E6F4},
  {"Bugs", "3567", "15678", 0x9DCE70},
  {"Flock", "3", "12", 0xEAD8B2},
  {"Live Free or Die", "2", "0", 0xFF7D5C},
};
const int LEXICON_LEN = sizeof(LEXICON) / sizeof(LEXICON[0]);

uint16_t maskFrom(const char* digits) {
  uint16_t mask = 0;
  for (int i = 0; digits[i] != '\0'; i++) {
    char c = digits[i];
    if (c >= '0' && c <= '8') mask |= (uint16_t)1 << (c - '0');
  }
  return mask;
}

int popcount9(uint16_t mask) {
  int count = 0;
  for (int i = 0; i <= 8; i++) if (mask & (1 << i)) count++;
  return count;
}

void printRule(uint16_t birth, uint16_t survive) {
  Serial.print("B");
  for (int i = 0; i <= 8; i++) if (birth & (1 << i)) Serial.print(i);
  Serial.print("/S");
  for (int i = 0; i <= 8; i++) if (survive & (1 << i)) Serial.print(i);
}

const char* ruleName(uint16_t birth, uint16_t survive) {
  for (int i = 0; i < LEXICON_LEN; i++) {
    if (maskFrom(LEXICON[i].birth) == birth && maskFrom(LEXICON[i].survive) == survive) {
      return LEXICON[i].name;
    }
  }
  return "Untitled";
}

CRGB colorFor(uint16_t birth, uint16_t survive) {
  for (int i = 0; i < LEXICON_LEN; i++) {
    if (maskFrom(LEXICON[i].birth) == birth && maskFrom(LEXICON[i].survive) == survive) {
      return CRGB(LEXICON[i].rgb);
    }
  }
  uint32_t hash = birth * 374761393u + survive * 668265263u;
  return CHSV(hash & 0xFF, 160, 180);
}

uint16_t indexOf(int x, int y) {
  return (uint16_t)(y * W + x);
}

uint16_t ledIndex(int x, int y) {
#if SERPENTINE
  if (y & 1) return (uint16_t)(y * W + (W - 1 - x));
#endif
  return indexOf(x, y);
}

void paintLamps() {
  uint8_t* cells = grid[front];
  for (int y = 0; y < H; y++) {
    for (int x = 0; x < W; x++) {
      uint16_t i = indexOf(x, y);
      leds[ledIndex(x, y)] = cells[i] ? lampColor : CRGB::Black;
    }
  }
  FastLED.show();
}

int populationOf(const uint8_t* cells) {
  int count = 0;
  for (int i = 0; i < LED_COUNT; i++) count += cells[i];
  return count;
}

void reseedField() {
  uint8_t* cells = grid[front];
  float density = 0.15f;
  if (birthMask & 0x2) density = 0.01f;
  else if (birthMask & 0x4) density = 0.05f;
  else if (popcount9(surviveMask) >= 7 || surviveMask == 0) density = 0.06f;
  for (int i = 0; i < LED_COUNT; i++) cells[i] = (esp_random() % 1000) < (uint32_t)(density * 1000) ? 1 : 0;
  dark = 0;
  hot = 0;
  still = 0;
}

void pokeField() {
  uint8_t* cells = grid[front];
  for (int i = 0; i < 14; i++) cells[esp_random() % LED_COUNT] = 1;
}

void thinField() {
  uint8_t* cells = grid[front];
  for (int i = 0; i < LED_COUNT; i++) {
    if (cells[i] && (esp_random() % 100) > 38) cells[i] = 0;
  }
}

// One changed birth or survival digit. Birth is never left empty.
void mutateOnce() {
  uint16_t birth = birthMask;
  uint16_t survive = surviveMask;
  int digit = esp_random() % 9;
  uint16_t bit = (uint16_t)1 << digit;
  if (esp_random() & 1) birth ^= bit;
  else survive ^= bit;
  if (birth == 0) {
    int fallback = 1 + (esp_random() % 6);
    birth = (uint16_t)1 << fallback;
    if (birth == bit) birth = 1 << 3;
  }
  if (birth == birthMask && survive == surviveMask) survive ^= (uint16_t)1 << ((digit + 1) % 9);
  birthMask = birth;
  surviveMask = survive;
}

void driftRule() {
  int steps = (esp_random() % 10) < 3 ? 2 : 1;
  for (int i = 0; i < steps; i++) mutateOnce();
}

void jumpToNamed() {
  int pick = esp_random() % LEXICON_LEN;
  uint16_t birth = maskFrom(LEXICON[pick].birth);
  uint16_t survive = maskFrom(LEXICON[pick].survive);
  if (birth == birthMask && survive == surviveMask) pick = (pick + 1) % LEXICON_LEN;
  birthMask = maskFrom(LEXICON[pick].birth);
  surviveMask = maskFrom(LEXICON[pick].survive);
}

void adoptColor() {
  lampColor = colorFor(birthMask, surviveMask);
  Serial.print(ruleName(birthMask, surviveMask));
  Serial.print("  ");
  printRule(birthMask, surviveMask);
  Serial.println();
}

void changeRule() {
  if ((esp_random() % 100) < 38) jumpToNamed();
  else driftRule();
  adoptColor();
  untilChange = 120 + (esp_random() % 100);
}

int advance() {
  uint8_t* src = grid[front];
  uint8_t* dst = grid[front ^ 1];
  int population = 0;
  int changes = 0;
  for (int y = 0; y < H; y++) {
    int rowN = ((y - 1 + H) % H) * W;
    int row = y * W;
    int rowS = ((y + 1) % H) * W;
    for (int x = 0; x < W; x++) {
      int west = (x - 1 + W) % W;
      int east = (x + 1) % W;
      int neighbors =
        src[rowN + west] + src[rowN + x] + src[rowN + east] +
        src[row + west] + src[row + east] +
        src[rowS + west] + src[rowS + x] + src[rowS + east];
      uint8_t alive = src[row + x];
      uint8_t next = ((alive ? surviveMask : birthMask) >> neighbors) & 1;
      dst[row + x] = next;
      population += next;
      if (next != alive) changes++;
    }
  }
  front ^= 1;
  generation++;
  return (changes << 16) | (population & 0xFFFF);
}

void setup() {
  Serial.begin(115200);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  FastLED.addLeds<WS2812B, LED_PIN, GRB>(leds, LED_COUNT);
  FastLED.setBrightness(BRIGHTNESS);
  FastLED.setMaxPowerInVoltsAndMilliamps(5, POWER_MILLIAMPS);
  birthMask = maskFrom("3");
  surviveMask = maskFrom("23");
  adoptColor();
  reseedField();
  paintLamps();
}

void loop() {
  bool down = digitalRead(BUTTON_PIN) == LOW;
  if (down && !buttonWasDown) {
    reseedField();
    paintLamps();
  }
  buttonWasDown = down;

  static uint32_t last = 0;
  uint32_t now = millis();
  if (now - last < FRAME_MS) return;
  last = now;

  int packed = advance();
  int changes = packed >> 16;
  int population = packed & 0xFFFF;

  if (--untilChange <= 0) changeRule();

  if (population == 0) {
    if (++dark > 16) reseedField();
  } else {
    dark = 0;
  }
  if (changes == 0) {
    if (++still > 56) {
      pokeField();
      still = 0;
    }
  } else {
    still = 0;
  }
  if (population > (LED_COUNT * 4) / 5) {
    if (++hot > 14) {
      thinField();
      hot = 0;
    }
  } else {
    hot = 0;
  }

  paintLamps();
}
