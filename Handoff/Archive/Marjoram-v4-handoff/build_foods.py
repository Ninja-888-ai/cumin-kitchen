"""Run with the path to extracted USDA SR Legacy CSVs."""
import csv,json,pathlib,sys
def rows(file):
 return csv.DictReader(open(pathlib.Path(sys.argv[1])/(file+'.csv'),encoding='utf8'))
foods={r['fdc_id']:[r['description'],[None]*5,{}] for r in rows('food')}
keys=['1008','1003','1005','1004','1079']
for r in rows('food_nutrient'):
 if r['nutrient_id'] in keys: foods[r['fdc_id']][1][keys.index(r['nutrient_id'])]=float(r['amount'])
for r in rows('food_portion'):
 if float(r['amount'] or 0)>0: foods[r['fdc_id']][2][r['modifier']]=round(float(r['gram_weight'])/float(r['amount']),4)
open('foods.js','w').write('const foods='+json.dumps(foods,ensure_ascii=False,separators=(',',':'))+';')
print(len(foods))

