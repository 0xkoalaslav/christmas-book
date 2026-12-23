// Warm 1940s stand-ins drawn on the same 1344×756 grid as the paintings, with
// the window, hearth and tree in the same places, so every overlay still lands.

const svg = (body) =>
  `<svg viewBox="0 0 1344 756" preserveAspectRatio="none" aria-hidden="true">${body}</svg>`;

function house(x, y, w, h, wall) {
  const win = (wx) =>
    `<rect x="${x + w * wx}" y="${y + h * 0.35}" width="${w * 0.2}" height="${h * 0.36}" fill="#F5C469"/>`;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${wall}"/>
    <path d="M${x - 22} ${y + 6}L${x + w / 2} ${y - h * 0.62}L${x + w + 22} ${y + 6}Z" fill="#C9D6EA"/>
    ${win(0.16)}${win(0.62)}`;
}

function outdoors() {
  let stars = "";
  for (let i = 0; i < 60; i++) {
    stars += `<circle cx="${(i * 211) % 1344}" cy="${(i * 97) % 370}" r="${1 + (i % 3) * 0.6}" fill="#FDF6E7" opacity=".75"/>`;
  }
  return svg(`<rect width="1344" height="756" fill="#14264A"/>
    <rect y="260" width="1344" height="300" fill="#23456B" opacity=".55"/>${stars}
    <path d="M0 520Q340 440 700 500T1344 480V756H0Z" fill="#8FA5C8"/>
    ${house(150, 420, 230, 150, "#5B2A2A")}${house(500, 410, 170, 110, "#6B4A36")}
    ${house(770, 330, 190, 130, "#B08A4E")}${house(1040, 430, 220, 150, "#5B2A2A")}
    <path d="M0 640Q400 560 760 640T1344 620V756H0Z" fill="#2A3D66"/>`);
}

function frostyWindow() {
  return svg(`<rect width="1344" height="756" fill="#2B1C1A"/>
    ${[90, 180, 270, 360, 450, 540, 630].map((y) => `<path d="M0 ${y}H1344" stroke="#1B1110" stroke-width="4"/>`).join("")}
    <rect x="275" y="90" width="820" height="540" fill="#5A3822"/>
    <rect x="350" y="140" width="660" height="450" fill="#E9A94F"/>
    <rect x="350" y="380" width="660" height="210" fill="#B8622A" opacity=".5"/>
    <path d="M680 140V590M350 290H1010M350 440H1010M515 140V590M845 140V590" stroke="#5A3822" stroke-width="16"/>
    <path d="M250 610Q670 570 1120 620V690H250Z" fill="#C9D6EA"/>`);
}

const TREE = `<rect x="1150" y="560" width="36" height="60" fill="#4A2E1C"/>
  <path d="M1168 90L1270 300H1230L1310 450H1260L1340 585H1000L1080 450H1030L1110 300H1070Z" fill="#1F4A33"/>
  <path d="M1168 60l9 22 24 2-18 16 6 24-21-13-21 13 6-24-18-16 24-2z" fill="#F7D070"/>
  ${[[1140, 240, "#B8322A"], [1200, 300, "#F5C469"], [1120, 380, "#F5C469"], [1230, 420, "#B8322A"], [1160, 470, "#7FA8C9"], [1080, 540, "#B8322A"], [1260, 540, "#F5C469"]]
    .map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="11" fill="${c}"/>`).join("")}
  <ellipse cx="1168" cy="620" rx="112" ry="30" fill="#7A2320"/>`;

const FIREPLACE = `<rect x="437" y="60" width="260" height="250" fill="#6B3527"/>
  <rect x="410" y="300" width="345" height="330" fill="#6A4227"/>
  <path d="M505 600V470Q590 380 660 470V600Z" fill="#241210"/>
  <path d="M530 595Q520 520 560 455Q575 510 600 480Q625 540 612 595Z" fill="#F08A2C"/>
  <path d="M550 595Q545 545 570 510Q595 550 592 595Z" fill="#FBD87A"/>`;

const WINDOW = `<rect x="45" y="60" width="300" height="490" fill="#5A3822"/>
  <path d="M85 108L293 135L298 492L88 505Z" fill="#1F3A68"/>
  <path d="M157 115V500M228 125V496M85 209L293 222M85 308L293 313M87 408L296 405" stroke="#5A3822" stroke-width="9"/>`;

const OPEN_BOOK = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">
  <path d="M-220 40L-70 -50L10 0L190 -50L220 20L40 90Z" fill="#7A2320"/>
  <path d="M-200 25L-65 -60Q-10 -50 10 -10L30 70Q-40 40 -200 25Z" fill="#FFF3CF"/>
  <path d="M10 -10Q60 -60 180 -58L205 8Q90 20 30 70Z" fill="#FDF6E7"/></g>`;

function room(extra = "", { hearth = true } = {}) {
  return svg(`<rect width="1344" height="756" fill="#24452F"/>
    <rect width="1344" height="100" fill="#54402C"/>
    <path d="M0 640L430 560H1344V756H0Z" fill="#5E3A22"/>
    <path d="M400 710L840 590H1344V756H460Z" fill="#7A2A26"/>
    ${hearth ? WINDOW + FIREPLACE : ""}${TREE}${extra}`);
}

const PRESENT = `<rect x="665" y="430" width="360" height="250" fill="#B8322A"/>
  <rect x="820" y="430" width="50" height="250" fill="#F5C469"/>
  <path d="M845 430Q730 310 720 390Q730 440 845 430Q960 440 970 390Q960 310 845 430Z" fill="#F5C469"/>`;

export function fallbackSVG(sceneId) {
  switch (sceneId) {
    case 1:
    case 2:
      return outdoors();
    case 3:
      return frostyWindow();
    case 5:
      return room(`<path d="M880 317L1028 348L915 525L778 466Z" fill="#8A1F2B" stroke="#F5C469" stroke-width="5"/>`);
    case 6:
      return room(OPEN_BOOK(700, 665, 1), { hearth: false });
    case 7:
      return room(OPEN_BOOK(575, 690, 0.34));
    case 8:
      return room(PRESENT, { hearth: false });
    case 9:
      return svg(`<rect width="1344" height="756" fill="#3A141E"/><rect width="718" height="756" fill="#24452F"/>
        <rect x="60" width="480" height="430" fill="#5A3822"/>
        <path d="M125 0H460V375H125Z" fill="#1F3A68"/>
        <path d="M240 0V375M355 0V375M125 82H460M125 230H460" stroke="#5A3822" stroke-width="13"/>
        <path d="M0 500L640 520L830 590V640L0 756Z" fill="#7A4A28"/>
        <path d="M200 372L432 334L627 560L360 628Z" fill="#1F5A3C" stroke="#F5C469" stroke-width="4"/>`);
    default:
      return room();
  }
}

export const FALLBACK_TRAIN = `<svg viewBox="0 0 900 262" aria-hidden="true">
  ${[30, 270].map((x) => `<rect x="${x}" y="115" width="205" height="90" rx="8" fill="#B8322A" stroke="#F5C469" stroke-width="6"/>
    <rect x="${x + 30}" y="75" width="55" height="42" fill="#F5C469"/><rect x="${x + 105}" y="65" width="60" height="52" fill="#2E6B4A"/>`).join("")}
  <rect x="500" y="45" width="120" height="130" fill="#B8322A"/><rect x="480" y="30" width="155" height="22" rx="8" fill="#1F4A33"/>
  <rect x="525" y="68" width="60" height="45" fill="#FBD87A"/>
  <rect x="615" y="82" width="210" height="92" rx="30" fill="#B8322A"/><rect x="768" y="15" width="36" height="75" fill="#1F4A33"/>
  <path d="M820 175L885 235H800Z" fill="#B8322A"/>
  ${[80, 185, 320, 425, 585, 670, 745, 820].map((x) => `<circle cx="${x}" cy="220" r="26" fill="#1F4A33" stroke="#F5C469" stroke-width="8"/>`).join("")}</svg>`;

export const FALLBACK_CAT = `<svg viewBox="0 0 820 625" aria-hidden="true">
  <g fill="#FDF6E7" stroke="#8A5A4A" stroke-width="8" stroke-linejoin="round">
  <path d="M170 300Q60 180 40 60Q130 0 170 110Q180 200 240 270Z"/>
  <path d="M150 400Q60 460 50 550Q90 590 130 540L300 480Z"/><path d="M650 370Q760 370 800 430Q790 470 730 455L620 440Z"/>
  <ellipse cx="410" cy="380" rx="270" ry="115"/><path d="M560 460Q660 480 675 535Q640 560 590 530L480 480Z"/>
  <path d="M450 180L445 60L530 100L610 90L680 35L690 160Z"/><ellipse cx="575" cy="195" rx="140" ry="110"/></g>
  <circle cx="560" cy="190" r="22" fill="#3A2A1A"/><circle cx="655" cy="175" r="20" fill="#3A2A1A"/>
  <path d="M620 212h28l-14 16z" fill="#E58A8A"/><path d="M600 245Q635 270 660 238" fill="none" stroke="#8A5A4A" stroke-width="7"/></svg>`;

export const FALLBACK_PAW = `<svg viewBox="0 0 164 108" aria-hidden="true">
  <path d="M0 20Q80 5 130 25Q164 45 155 80Q135 105 95 88L0 78Z" fill="#FDF6E7" stroke="#8A5A4A" stroke-width="4"/>
  <g fill="#E8A39A"><ellipse cx="118" cy="66" rx="15" ry="11"/><circle cx="140" cy="50" r="6"/><circle cx="146" cy="66" r="6"/><circle cx="122" cy="44" r="6"/></g></svg>`;
