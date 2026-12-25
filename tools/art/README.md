# 3D pictures

The goods, icons, awning, paving and shop window are 3D models written in Python and rendered with Blender's `bpy` package. The website uses only the finished files in `src/art` and `public`, so you need this folder only to change a picture.

```
cd tools/art
python3 -m venv v && v/bin/pip install bpy pillow fonttools brotli
```

Labels on the goods use Bricolage Grotesque at weight 800, saved here as `b.ttf`. Then render, and export:

```
v/bin/python run.py 640 sugar milk bread     # any model in goods.py, saved in out/
v/bin/python scenes.py p                     # p paving, a awning, w shop window
v/bin/python export.py                       # needs every render to be in out/
```

To add a product, write its model in `goods.py`, add its name to `export.py` and `src/art/index.ts`, and add the words that call for it to `src/lib/goods.ts`.
