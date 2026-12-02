// Consumer views include legacy scoped styles with pixel type and literal neutrals.
// Convert text metrics to rem at build time. Preserve all layout lengths and artwork.
const metrics = /^(?:font|font-size|line-height|--type-(?:page|section|row|body|caption))$/;
const literal = /#[\da-f]{6}(?![\da-f])|#[\da-f]{3}(?![\da-f])|(?<![\w-])(?:white|black)(?![\w-])/gi;

function tokenFor(color, role) {
  let rgb = color.toLowerCase().replace('white', '#fff').replace('black', '#000').slice(1);
  if (rgb.length === 3) rgb = rgb.replace(/./g, c => c + c);
  const [r,g,b] = rgb.match(/../g).map(c => parseInt(c,16));
  const low = Math.min(r,g,b), high = Math.max(r,g,b);
  if (role === 'text') {
    if (low >= 195) return null; // White foregrounds on photos and actions.
    if (high - low <= 45) return high < 106 ? 'ink' : 'muted';
    if (b > r && b > g && low < 155) return 'accent';
    return null;
  }
  if (low < 200 || high - low > 54) return null;
  if (role === 'line') return 'line';
  if (high - low > 12) return 'tint';
  return low >= 249 ? 'card' : 'subtle';
}

function colorRole(prop) {
  if (prop === 'color' || /^--(?:[\w-]+-)?(?:ink(?:-secondary)?|muted|accent|copper)$/.test(prop)) return 'text';
  if (/^border(?:-(?:top|right|bottom|left|color|block|inline))*$/.test(prop) || /^--(?:[\w-]+-)?(?:rule|line)$/.test(prop)) return 'line';
  if (/^background(?:-color|-image)?$/.test(prop) || /^--(?:[\w-]+-)?(?:bg|background|paper|card|sheet|surface|tint|soft|wash|chip)$/.test(prop)) return 'surface';
  return null;
}

export function appearanceStyles() {
  return {
    postcssPlugin:'tongpao-appearance',
    OnceExit(root) {
      root.walkDecls(decl => {
        const {prop,value} = decl;
        if (metrics.test(prop)) {
          decl.value = value.replace(/(\d*\.?\d+)px\b/g, (_, size) => Number(size) / 16 + 'rem');
          return;
        }
        // A QR quiet zone, embedded media, and an explicitly authored dark rule keep their colors.
        if (value.includes('url(') || value.includes('var(--night-') || /data-theme|qr-preview|signup-qr\b/.test(decl.parent.selector || '')) return;
        const role = colorRole(prop);
        if (!role) return;
        // Leave multicolored illustrations and branded button gradients intact.
        if (value.includes('gradient(') && (value.match(literal) || []).some(c => !tokenFor(c,role))) return;
        let adapted = value.replace(literal, color => {
          const token = tokenFor(color,role);
          return token ? 'var(--night-' + token + ', ' + color + ')' : color;
        });
        if (role === 'surface') adapted = adapted.replace(/var\(--accent\)/g, 'var(--night-action, var(--accent))');
        decl.value = adapted;
      });
    }
  };
}
