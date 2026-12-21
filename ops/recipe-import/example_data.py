"""Example data file for load.py. Copy it OUTSIDE git for real recipes.

R: one dict per recipe. kids: one line per ingredient, in recipe order.
  food   exact name of an ingredient in the app, or a key of NEW
  unit   g kg oz lb ml tsp tbsp cup piece clove pinch
         "pinch" only works for an ingredient with a pinch portion (Salt);
         use 0.0625 tsp instead. Garlic uses "clove".
  grams  only for a unit the app cannot weigh (1 head of cauliflower: 600)
NEW: ingredients to create. name -> (matcher query whose FDC food is
accepted, or None for no nutrition; grams per ml, or None).
"""

def I(food, amount, unit, grams=0, to_taste=False):
    return dict(food=food, amount=amount, unit=unit, grams=grams, to_taste=to_taste)

def T(food):
    """An ingredient with no amount in the source."""
    return I(food, 1, 'g', to_taste=True)

NEW = {
    'Bulgur': ('bulgur', 0.6),       # matcher's FDC pick is checked by hand first
    'Golden syrup': (None, 1.4),     # no good FDC match: created without nutrition
}

R = [dict(
    id='example-2027-01-10-p1',                 # stable Import ID: file + page
    source='Recipes/Example.pdf (page 1)',
    name='Example bulgur salad', role='side_veg',  # main side_starch side_veg side_protein sauce drink dessert standalone
    portions=None,                               # None -> stand-in 4 and tag "servings missing"
    prep=10, cook=15,
    tags=['Salads', 'vegan', 'vegetarian'],
    check='Lemon juice "1-2 tbsp": 1 used.',     # None, or the reason for tag "check amounts"
    makes=None, extra_notes=None,
    orig=['1/2 cup bulgur', '1-2 tbsp lemon juice', '1 tsp golden syrup', 'salt to taste'],
    steps=['Cook the bulgur.', 'Mix everything.'],
    kids=[I('Bulgur', 0.5, 'cup'), I('Lemon juice', 1, 'tbsp'), I('Golden syrup', 1, 'tsp'), T('Salt')],
)]
