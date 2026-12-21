import importlib.util
import tempfile
import unittest
from pathlib import Path
from PIL import Image
spec=importlib.util.spec_from_file_location('optimizer',Path(__file__).resolve().parents[1]/'scripts/smart-catalog-optimize-photo.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
class TestOptimize(unittest.TestCase):
    def test_bound_and_deduplicate(self):
        with tempfile.TemporaryDirectory() as root:
            root=Path(root); source=root/'photo.jpg'
            Image.new('RGB',(1200,800),(50,100,150)).save(source)
            first=module.optimize(source,root/'output')
            second=module.optimize(source,root/'output')
            self.assertEqual(first,second)
            self.assertEqual(len(list((root/'output').glob('*'))),1)
            self.assertLessEqual(first['bytes'],module.MAX)
            self.assertEqual((first['width'],first['height']),(480,320))
            self.assertEqual(first['status'],'quality_review')
            with Image.open(first['path']) as result:self.assertEqual(result.format,'WEBP')
    def test_reject_tiny(self):
        with tempfile.TemporaryDirectory() as root:
            root=Path(root);source=root/'tiny.png'
            Image.new('RGB',(100,100)).save(source)
            with self.assertRaises(ValueError):module.optimize(source,root/'output')
if __name__=='__main__':unittest.main()
