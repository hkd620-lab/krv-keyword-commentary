"""Developer tool: pip install fonttools brotli. Full licensed sources remain in fonts/."""
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
root=Path(__file__).resolve().parent.parent
ui=''.join((root/f).read_text() for f in ['app.js','index.html','data/books.json'] )
ui+=''.join(p.read_text() for p in (root/'lib').glob('*.js'))
ui+=''.join((root/'features/verse-research'/name).read_text() for name in ['index.js','data.js'])
ui+=(root/'features/bible-lexicon/catalog.js').read_text()
ui+=''.join(p.read_text() for p in (root/'data/commentary').rglob('*.json'))
bible=(root/'개역한글_1961.json').read_text()
for original,target,family,text in [('IBMPlexSansKR','KrvStudySans','KRV Study Sans',ui),('GowunBatang','KrvStudySerif','KRV Study Serif',bible)]:
 for weight in ['Regular','Bold']:
  font=TTFont(root/f'fonts/{original}-{weight}.woff2')
  opts=subset.Options();opts.layout_features=['*']
  s=subset.Subsetter(options=opts);s.populate(text=text+'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz .,;:!?‘’“”–-✓冊');s.subset(font)
  for record in font['name'].names:
   values={1:family,2:weight,3:f'{target}-{weight}-20261207',4:f'{family} {weight}',6:f'{target}-{weight}',16:family,17:weight}
   if record.nameID in values:record.string=values[record.nameID].encode(record.getEncoding(),errors='replace')
  font.flavor='woff2';font.save(root/f'fonts/{target}-{weight}.woff2')
  print(target,weight,(root/f'fonts/{target}-{weight}.woff2').stat().st_size)
