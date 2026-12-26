"""Run from the repository root. By default re-render the packed artist file."""
from argparse import ArgumentParser
from pathlib import Path
from shutil import which
from subprocess import run
from sys import executable

cli=ArgumentParser()
cli.add_argument('--blender',default=which('blender') or 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe')
cli.add_argument('--rebuild',action='store_true',help='Replace the blend from source, including manual edits')
cli.add_argument('--study',action='store_true',help='Temporarily use the grey layers as the website daylight assets')
cli.add_argument('--pack-only',action='store_true',help='Reuse existing render output in build/garden')
review=cli.add_mutually_exclusive_group()
review.add_argument('--stills',action='store_true',help='Only render the locked hero and bank cameras, day and night')
review.add_argument('--compare',action='store_true',help='Only render paired raw and denoised test crops')
review.add_argument('--sand',action='store_true',help='Compare displaced quartz with the live sand lighting')
review.add_argument('--lantern-motion',action='store_true',help='Create an editable close-up of the lantern interaction')
review.add_argument('--lantern-swing',action='store_true',help='Bake and encode the night light during the About pan')
review.add_argument('--mobile-cherry',action='store_true',help='Render the taller phone bough and its shadows on the sand and lamp')
review.add_argument('--cherry',action='store_true',help='Render both boughs and their shadows on the sand, lantern and arm')
review.add_argument('--cherry-shadows',action='store_true',help='Relight only the sand, lantern and arm under both boughs')
review.add_argument('--stones',action='store_true',help='Rebake just the three garden stones, contacts, heights and moving light')
args=cli.parse_args()
if (args.stills or args.compare or args.sand or args.lantern_motion or args.lantern_swing or args.mobile_cherry or args.cherry or args.cherry_shadows or args.stones) and (args.rebuild or args.study or args.pack_only):
    cli.error('Use review renders independently of web export options')
scripts=Path('scripts/blender')
model=Path('design/garden/Harcourt.blend')
blender=[args.blender,'-b','--factory-startup','--python-exit-code','1']
if args.cherry or args.cherry_shadows:
    selection = '--cherry-shadows' if args.cherry_shadows else 'cherry'
    run([*blender,model,'-P',scripts/'export.py','--',selection,'beam','lantern'],check=True)
    run([*blender,model,'-P',scripts/'receivers.py','--','--cherry'],check=True)
    if args.cherry_shadows:
        run([*blender,model,'-P',scripts/'mobile_cherry.py','--','--cherry-shadows'],check=True)
        run([executable,scripts/'pack.py','--cherry-shadows'],check=True)
        raise SystemExit
    run([executable,scripts/'pack.py','--cherry'],check=True)
if args.mobile_cherry or args.cherry:
    run([*blender,model,'-P',scripts/'mobile_cherry.py'],check=True)
    run([executable,scripts/'pack.py','--mobile-cherry'],check=True)
    raise SystemExit
if args.stones:
    run([*blender,model,'-P',scripts/'export.py','--','stone-1','stone-2','pebble'],check=True)
    run([*blender,model,'-P',scripts/'receivers.py','--','--stones'],check=True)
    run([executable,scripts/'pack.py','--stones'],check=True)
if args.lantern_swing or args.stones:
    run([*blender,model,'-P',scripts/'lantern_swing.py'],check=True)
    run([executable,scripts/'pack_swing.py'],check=True)
    raise SystemExit
if args.lantern_motion:
    run([*blender,model,'-P',scripts/'lantern_motion.py'],check=True)
    raise SystemExit
if args.sand:
    run([*blender,model,'-P',scripts/'raked_sand.py'],check=True)
    run(['node','scripts/check-sand-light.mjs'],check=True)
    raise SystemExit
if args.stills or args.compare:
    flags=['--compare'] if args.compare else []
    run([*blender,model,'-P',scripts/'stills.py','--',*flags],check=True)
    run(['node',scripts/'still-previews.mjs',*flags],check=True)
    raise SystemExit
if args.rebuild:
    run(['node',scripts/'layout.mjs'],check=True)
    (model.parent/'masters').mkdir(exist_ok=True,parents=True)
    for task in ('source.py','surfaces.py'):
        run([executable,scripts/task],check=True)
    run([*blender,'-P',scripts/'build.py'],check=True)
if not args.pack_only:
    run([*blender,model,'-P',scripts/'export.py'],check=True)
    run([*blender,model,'-P',scripts/'receivers.py'],check=True)
run([executable,scripts/'pack.py',*(['--study'] if args.study else [])],check=True)
run(['node','scripts/build-shore-variants.cjs',*(['--study'] if args.study else [])],check=True)
if not args.study:
    if not args.pack_only:
        run([*blender,model,'-P',scripts/'mobile_cherry.py'],check=True)
    run([executable,scripts/'pack.py','--mobile-cherry'],check=True)
    run([executable,scripts/'check.py'],check=True)
