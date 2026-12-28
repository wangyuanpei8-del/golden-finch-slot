"""做字体：把用到的字从原字体里挑出来，生成 fonts/*.woff2 和立体字轮廓 js/glyphs.js。
用法：pip install fonttools brotli skia-pathops；从 github.com/google/fonts 的 ofl/ 下载
NotoSansSC[wght].ttf、Outfit[wght].ttf、MaShanZheng-Regular.ttf 放到一个文件夹，前两个去掉文件名里的 [wght]，然后
python3 tools/fonts.py 那个文件夹
页面或脚本里加了新的汉字后要重跑一次。"""
import json, pathlib, re, sys
from fontTools import subset
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

src, root = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).resolve().parent.parent
text = root.joinpath('index.html').read_text() + ''.join(p.read_text() for p in root.glob('js/*.js') if p.name != 'glyphs.js')
han = ''.join(sorted(set(c for c in text if ord(c) > 0x2000))) + ''.join(map(chr, range(32, 127))) + '×−'

def sub(name, chars, out, wght):
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['*']
    f = subset.load_font(str(src / name), o); s = subset.Subsetter(o); s.populate(text=chars); s.subset(f)
    f = instancer.instantiateVariableFont(f, {'wght': wght}); subset.save_font(f, str(root / 'fonts' / out), o)
    print(out, (root / 'fonts' / out).stat().st_size)
sub('NotoSansSC.ttf', han, 'text.woff2', (500, 800))
sub('Outfit.ttf', '0123456789,.%+×−', 'num.woff2', 700)

class Pen(BasePen):
    def __init__(self, gs, k): super().__init__(gs); self.k, self.o = k, []
    def f(self, *ps): return ' '.join(str(round(v, 1)).removesuffix('.0') for p in ps for v in (p[0] * self.k, -p[1] * self.k))
    def _moveTo(self, p): self.o.append('M' + self.f(p))
    def _lineTo(self, p): self.o.append('L' + self.f(p))
    def _curveToOne(self, a, b, c): self.o.append('C' + self.f(a, b, c))
    def _qCurveToOne(self, a, b): self.o.append('Q' + self.f(a, b))
    def _closePath(self): self.o.append('Z')
js = root / 'js/glyphs.js'; old = js.read_text(); old = old[old.index('{'):].rstrip().rstrip(';'); data = json.loads(re.sub(r',\s*}\s*$', '}', old))
data.setdefault('Ⅶ', data['7'])  # 滚轮上的红七保留原来的衬线字形
def take(f, chars):
    gs, cm, k = f.getGlyphSet(), f.getBestCmap(), 100 / f['head'].unitsPerEm
    for ch in chars:
        n = cm[ord(ch)]; p = Pen(gs, k); gs[n].draw(p); data[ch] = {'w': round(gs[n].width * k / 100, 3), 'p': ''.join(p.o)}
take(TTFont(src / 'MaShanZheng-Regular.ttf'), '金雀大赢狂暴头奖免费旋转升级发威三连砸蛋落雷斩击飙龙焰老主顾次倍')
take(instancer.instantiateVariableFont(TTFont(src / 'Outfit.ttf'), {'wght': 800}, overlap=instancer.OverlapMode.REMOVE), '0123456789,×+')
js.write_text('// 立体字用的字形轮廓：汉字取自马善政楷书，数字取自 Outfit，BAR 和红七取自 Abril Fatface，均为 OFL 开源字体。由 tools/fonts.py 生成\nexport default {' + ',\n'.join(json.dumps(c, ensure_ascii=False) + ':' + json.dumps(v, separators=(',', ':')) for c, v in data.items()) + '};\n')
print('glyphs', len(data), js.stat().st_size)
