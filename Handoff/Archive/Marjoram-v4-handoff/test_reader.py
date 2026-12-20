import server,unittest
class Reader(unittest.TestCase):
 def test_recipe(self):
  d=server.extract('<script type="application/ld+json">{"@graph":[{"@type":"Recipe","name":"Test","recipeYield":"4 servings","totalTime":"PT1H10M","recipeIngredient":["2 eggs"],"recipeInstructions":[{"@type":"HowToStep","text":"Whisk"}]}]}</script>','https://example.org')
  self.assertEqual((d['servings'],d['steps'],d['minutes'],d['ingredients']),(4,'Whisk',70,['2 eggs']))
 def test_missing(self):
  with self.assertRaises(ValueError):server.extract('<html></html>','')
 def test_local(self):
  with self.assertRaises(ValueError):server.fetch('http://127.0.0.1/')

