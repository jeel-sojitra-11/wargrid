"""Run with Blender -b --factory-startup -P tools/forge.py.
Dimensions in metres. Helpers accept X right, Y up, Z aft."""
import bpy, bmesh, json, math, random, struct, pathlib
from math import sin, cos, pi, tau
from mathutils import Vector, Matrix
from collections import defaultdict
root=pathlib.Path(__file__).resolve().parents[1]
random.seed(41)
bpy.ops.wm.read_factory_settings(use_empty=True)
palette={
 'body':'ff4914','rim':'545768','tire':'10101a','black':'151524','carbon':'272638',
 'trim':'51505c','glass':'101727','silver':'c1bdc5','red':'ff1230','ice':'bdfaff',
 'copper':'bb7440','gold':'ffb348','teal':'17ffe8','ruby':'961735','pearl':'efeee4',
 'denim':'2a3545','skin':'ce8663','clay':'80474c','bone':'ffe1ab','stone':'4a4859',
 'leaf':'339458','twig':'342534','leaf2':'97c847','white':'ffffff','bill':'ffd684'}
mats={}
for key,h in palette.items():
 m=bpy.data.materials.new(key)
 m.diffuse_color=[(int(h[i:i+2],16)/255)**2.2 for i in (0,2,4)]+[1]
 m.metallic=.62 if key in ('body','silver','copper','rim','trim','glass') else .1
 m.roughness=.16 if key in ('body','glass') else .48
 mats[key]=m
parts=defaultdict(list)
def shape(mat,pts,faces,bevel=0,smooth=False):
 parts[mat,bevel,smooth].append((pts,faces))
def box(m,x,y,z,w,h,d,b=0,a=0,axis='X'):
 rot=Matrix.Rotation(a,3,axis)
 p=[rot@Vector((i*w/2,j*h/2,k*d/2))+Vector((x,y,z)) for i in [-1,1] for j in [-1,1] for k in [-1,1]]
 shape(m,p,[(0,2,6,4),(1,5,7,3),(2,3,7,6),(0,4,5,1),(0,1,3,2),(4,6,7,5)],b)
def loft(m,rings,b=0,smooth=True):
 n=len(rings[0])
 faces=[list(range(n)),list(reversed(range(n*(len(rings)-1),n*len(rings))))]
 for j in range(len(rings)-1):
  for i in range(n):
   k=j*n+i
   l=j*n+(i+1)%n
   faces.append((k,l,l+n,k+n))
 shape(m,sum(rings,[]),faces,b,smooth)
def rod(m,p,q,r,s=None,n=8):
 v=(Vector(q)-Vector(p)).normalized()
 u=v.orthogonal().normalized()
 w=u.cross(v)
 loft(m,[[Vector(o)+R*(cos(i*tau/n)*u+sin(i*tau/n)*w) for i in range(n)] for o,R in [(p,r),(q,s if s!=None else r)]],0,n>=12)
def ball(m,x,y,z,w,h,d,n=10):
 loft(m,[[(x+cos(i*tau/n)*w*cos(t),y+h*sin(t),z+sin(i*tau/n)*d*cos(t)) for i in range(n)] for t in [(i/(n//2)-.5)*3.08 for i in range(n//2+1)]])
def line(m,r,*p,n=6):
 for a,b in zip(p,p[1:]): rod(m,a,b,r,n=n)
data=bytearray()
catalog={}
def save(name):
 geo=defaultdict(bytearray)
 collection=bpy.data.collections.new(name)
 bpy.context.scene.collection.children.link(collection)
 for (mat,b,sm),items in parts.items():
  verts=[]; faces=[]
  for pts,polys in items:
   faces.extend([[len(verts)+i for i in f] for f in polys])
   verts.extend([(x,-z,y) for x,y,z in pts])
  mesh=bpy.data.meshes.new(mat)
  mesh.from_pydata(verts,[],faces)
  bm=bmesh.new()
  bm.from_mesh(mesh)
  bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
  if b:
   bmesh.ops.bevel(bm,geom=list(bm.edges),offset=b,segments=3,affect='EDGES',clamp_overlap=True)
  for f in bm.faces: f.smooth=sm
  for e in bm.edges:
   if sm and e.calc_face_angle(0)>.9: e.smooth=False
  bm.to_mesh(mesh)
  bm.free()
  mesh.update()
  obj=bpy.data.objects.new(name+' '+mat,mesh)
  collection.objects.link(obj)
  mesh.materials.append(mats[mat])
  mesh.calc_loop_triangles()
  for t in mesh.loop_triangles:
   for l in t.loops:
    loop=mesh.loops[l]
    x,y,z=mesh.vertices[loop.vertex_index].co
    i,j,k=loop.normal
    geo[mat].extend(struct.pack('<fffbbbB',x,z,-y,round(i*127),round(k*127),round(-j*127),0))
 catalog[name]={}
 for mat,block in geo.items():
  catalog[name][mat]=[len(data),len(block)//16]
  data.extend(block)
 parts.clear()

def coupe(track):
 # Sculpted waist and wheel arch shoulders, tapering toward the nose.
 def section(z,w,top,base):
  half=[(0,top-.046),(.60,top-.03),(.82,top),(.943,top-.035),(1,top-.127),(.985,base+.058),(.91,base)]
  return [(x*w,y,z) for x,y in half]+[(-x*w,y,z) for x,y in half[:0:-1]]
 specs=[(-2.32,.84,.545,.16),(-2.21,.945,.635,.133),(-1.91,.992,.76,.14),(-1.81,1,.798,.42),(-1.67,1.018,.831,.61),(-1.46,1.025,.85,.699),(-1.32,1.022,.863,.698),(-1.11,1,.851,.612),(-.97,.987,.85,.42),(-.89,.983,.84,.15),(-.46,.965,.825,.14),(.25,.973,.84,.14),(.88,1.015,.904,.14),(.98,1.025,.927,.43),(1.13,1.05,.954,.63),(1.36,1.064,.975,.736),(1.55,1.065,.98,.727),(1.78,1.056,.97,.593),(1.92,1.047,.95,.41),(2.01,1.036,.927,.15),(2.2,.99,.913,.18),(2.27,.92,.87,.27)]
 loft('body',[section(z,w,h,max(low,.384) if z>1.94 else low) for z,w,h,low in specs])
 box('black',0,.38,0,1.64,.31,4.19,.06)
 # Compound-curved greenhouse with wraparound glass
 roof=1.245 if track else 1.33
 def dome(z,w,h):
  a=[(0,h),(.48,h-.012),(.77,h-.041),(.856,h-.08),(1,.782),(.92,.738)]
  return [(x*w,y,z) for x,y in a]+[(-x*w,y,z) for x,y in a[:0:-1]]
 loft('glass',[dome(*s) for s in [(-1.12,.789,.88),(-.89,.834,.985),(-.32,.848,roof-.04),(-.15,.85,roof),(.3,.864,roof+.015),(.65,.88,roof-.02),(1.1,.886,1.07),(1.58,.868,.943)]])
 box('body',0,roof,.202,1.32,.071,.883,.033)
 for s in (-1,1):
  line('body',.034,(s*.785,.81,-1.06),(s*.682,roof-.048,-.196),(s*.69,roof-.036,.564))
  rod('body',(s*.689,roof-.075,.54),(s*.782,.838,1.68),.076,.153,10)
  line('carbon',.024,(s*.73,roof-.073,.365),(s*.875,.815,.474))
  box('carbon',s*.963,.142,0,.116,.099,1.91,.025)
  box('body',s*.995,.155,.05,.03,.033,1.738,.01)
  box('black',s*.985,.48,.687,.045,.413,.35,.019,-.45)
  for j in range(3): box('trim',s*1.01,.364+j*.088,.627+j*.038,.028,.02,.226)
  box('carbon',s*.966,.695,.302,.04,.037,.183,.012)
  rod('black',(s*.84,.835,-.57),(s*1.052,.935,-.603),.033)
  box('body',s*1.061,.951,-.61,.232,.114,.131,.045)
  box('glass',s*1.06,.951,-.543,.194,.073,.02,.009)
  for z in (-1.39,1.45):
   arc=[(s*(.997 if z<0 else 1.035),.337+.417*sin(i*pi/16),z+.45*cos(i*pi/16)) for i in range(17)]
   line('carbon',.023,*arc)
  box('ice',s*.664,.607,-2.19,.52,.045,.119,.018,-.21,'Z')
  box('black',s*.615,.344,-2.25,.454,.24,.117,.04)
  box('carbon',s*.419,.718,-1.69,.177,.018,.536,.008,-.21)
 box('black',0,.293,-2.309,.72,.22,.068,.028)
 box('carbon',0,.132,-2.206,1.945,.072,.396,.029)
 box('carbon',0,.936,1.808,1.353,.063,.615,.025)
 for i in range(10): box('trim',0,.973+i*.018,1.985-i*.075,1.208-i*.03,.026,.052,.01,.22)
 # Inset fascia, layered light blades, diffuser and exhaust
 box('carbon',0,.309,2.156,1.31,.136,.305,.056)
 box('black',0,.711,2.238,1.944,.243,.124,.047)
 box('carbon',0,.473,2.235,1.816,.229,.085,.041)
 box('black',0,.483,2.284,.555,.226,.05,.018)
 for s in [-1,1]:
  if track:
   for i in range(3):
    box('red',s*(.79-i*.155),.718,2.307,.081,.118,.021,.008,-.44*s,'Z')
   box('red',s*.493,.796,2.308,.79,.02,.019,.006)
   box('red',s*.304,.67,2.308,.25,.016,.018)
  else:
   for x in (.43,.724):
    rod('red',(s*x,.718,2.297),(s*x,.718,2.311),.107,n=24)
    rod('black',(s*x,.718,2.312),(s*x,.718,2.317),.072,n=24)
  box('black',s*.819,.393,2.227,.306,.097,.123,.029)
  box('body',s*.872,.47,2.221,.13,.209,.109,.036,-.31*s,'Z')
  for i in range(6): box('trim',s*(.35+.079*i),.466,2.283,.013,.148,.018,0,-.37*s,'Z')
  for x in ((.474,.619) if track else (.586,)):
   rod('black',(s*x,.333,2.24),(s*x,.333,2.37),.073,n=24)
   rod('silver',(s*x,.333,2.364),(s*x,.333,2.37),.069,n=24)
   rod('black',(s*x,.333,2.372),(s*x,.333,2.375),.057,n=24)
  for i in range(4): box('black',s*(.072+.125*i),.258,2.296,.036,.139,.221,.012,.27)
  box('carbon',s*.264,.214,2.234,.512,.053,.251,.018)
  box('carbon',s*.665,.254,2.186,.283,.043,.221,.015)
  box('silver',s*.036,.735,2.32,.026,.107,.012,0,-s*.68,'Z')
  if track:
   box('carbon',s*.563,1.032,2.025,.045,.265,.129,.018,.371)
   box('carbon',s*.993,1.153,2.052,.032,.13,.348,.012,.063)
 box('red',0,.259,2.332,.202,.034,.023)
 box('carbon',0,1.154 if track else .925,2.069,2.018 if track else 1.881,.047,.212,.021,.074)
 save('rs' if track else 'gt')
coupe(True)
coupe(False)
for x,r,m in [(.15,.364,'tire'),(.16,.281,'trim'),(.163,.262,'black'),(.17,.2,'rim'),(.187,.065,'silver')]:
 rod(m,(x if x!=.15 else -.151,0,0),(x+.006,0,0),r,n=36)
box('ruby',.174,.02,.193,.022,.213,.076,.01)
for i in range(10):
 a=i*tau/10
 rod('silver',(.193,.048*cos(a),.048*sin(a)),(.183,.263*cos(a+.167),.263*sin(a+.167)),.017,.01)
save('wheel')
# Pedestrians face +Z. Limbs pivot at the shoulder and hip.
for robot in (False,True):
 prefix='bot' if robot else 'walker'
 coat='pearl' if robot else 'body'
 box(coat,0,1.19,0,.443,.61,.283,.066)
 box('black',0,1.491,0,.175,.159,.169)
 if robot:
  box('pearl',0,1.707,0,.54,.349,.394,.117)
  box('glass',0,1.72,.163,.46,.236,.124,.061)
  for s in [-1,1]:
   box('teal',.11*s,1.729,.23,.063,.073,.01)
   rod('silver',(s*.185,1.817,0),(s*.244,2.06,0),.023)
   ball('gold',s*.244,2.06,0,.043,.043,.043,6)
  box('teal',0,1.32,.144,.233,.051,.015)
 else:
  ball('skin',0,1.636,.016,.125,.161,.128,8)
  ball('twig',0,1.706,-.021,.142,.127,.145,8)
  box('black',0,1.628,.129,.205,.048,.031)
  box('denim',0,1.214,-.165,.36,.453,.148,.05)
  box('gold',0,1.313,-.241,.234,.03,.018)
 save(prefix)
 rod(coat,(0,0,0),(0,-.346,0),.092,.071)
 rod('trim' if robot else coat,(0,-.346,0),(0,-.581,.135),.077,.057)
 ball('black' if robot else 'skin',0,-.598,.141,.063,.096,.062,6)
 save(prefix+'Arm')
 rod('denim',(0,0,0),(0,-.426,.021),.114,.084)
 rod('pearl' if robot else 'denim',(0,-.426,.021),(0,-.805,0),.096,.065)
 box('black',0,-.831,.053,.155,.129,.292,.027)
 box('silver',0,-.881,.06,.154,.026,.293)
 save(prefix+'Leg')
# Street furniture
rod('carbon',(0,0,0),(0,7.94,0),.109,.056)
rod('trim',(0,0,0),(0,.82,0),.187,.172)
line('carbon',.063,(0,7.86,0),(0,8.29,.479),(0,8.37,2.611))
rod('trim',(0,7.16,0),(0,8.35,1.75),.035)
box('black',0,8.362,2.757,.422,.144,1.253,.052)
box('bone',0,8.269,2.757,.357,.062,1.171,.024)
for j in range(4): box('gold',0,.93+j*.149,0,.233,.066,.236)
save('lamp')
box('ruby',0,1,0,1.145,2,.786,.046)
box('bill',0,1.437,.4,1.014,.905,.044)
for j in range(3):
 box('black',0,1.016+.292*j,.449,1.017,.067,.065)
 for i in range(7):
  x=i*.136-.403
  rod(random.choice(['gold','ruby','ice','teal','denim']),(x,1.059+.292*j,.446),(x,1.235+.292*j,.446),.044,n=6)
box('black',0,.342,.397,.88,.247,.084,.024)
box('teal',.372,.757,.414,.173,.09,.03)
save('vend')
# Storefront structural module, awning, lanterns, doors, transom
box('glass',0,2,-.18,9.92,4,.35)
for i in range(9): box('trim',i*1.23-4.92,1.84,.017,.084,3.68,.162)
for y in [.3,2.74,3.6]: box('black',0,y,.03,10,.123,.21)
box('carbon',0,3.35,.623,10,.18,1.51,0,.12)
box('bill',0,3.092,1.33,9.77,.05,.05)
for x in [-4,4]:
 rod('black',(x,3.24,.806),(x,2.204,.806),.071)
 ball('red',x,2.611,.806,.236,.358,.236,8)
for x in [-.122,.122]: box('copper',x,1.294,.143,.034,.796,.073)
save('shop')
# Art deco sky tower with stepped crown
for i in range(4):
 w=21-i*3
 h=54 if not i else 5
 y=(0 if not i else 49+i*5)+h/2
 box('stone',0,y,0,w,h,w,.31)
 for s in [-1,1]:
  for k in [-1,1]:
   box('copper',s*(w/2-.47),y,k*(w/2-.47),1.34,h+.788,1.34)
   box('gold',s*(w/2+.181),y,k*(w/2+.181),.18,h+.833,.18)
  box('teal',0,y+h/2-.34,s*w/2,w-.94,.129,.164)
rod('trim',(0,68,0),(0,84,0),.659,.082)
ball('red',0,84,0,.27,.27,.27,6)
save('tower')
# The dragon's local +Z points along its spine
ball('denim',0,0,0,1.26,1.218,1.61,10)
rod('copper',(0,0,.32),(0,0,.664),1.296,1.165,12)
rod('teal',(0,0,.342),(0,0,.407),1.309,n=12)
for s in [-1,1]:
 rod('trim',(s*.83,.41,.43),(s*1.535,.694,-1.212),.662,.041,6)
 rod('gold',(s*.862,.997,.12),(s*1.474,1.453,-1.507),.155,.016,5)
rod('copper',(0,.774,.09),(0,2.307,-1.359),.527,.036,5)
rod('gold',(0,1.511,-.252),(0,2.307,-1.359),.124,.023,5)
save('vertebra')
ball('denim',0,.154,0,1.881,1.794,2.555,12)
box('carbon',0,.148,2.384,2.418,1.451,2.788,.51)
box('copper',0,-1.013,2.01,2.345,.493,3.461,.209,-.085)
for s in [-1,1]:
 for i in range(5):
  rod('silver',(s*.949,-.416,1.603+i*.416),(s*.958,-.975,1.631+i*.416),.134,.017)
  rod('copper',(s*1.262,.836-i*.428,.469),(s*(3.364-.31*i),2.875-i*.936,-3.66),.552,.013,6)
 ball('teal',s*1.263,.473,1.487,.526,.322,.717)
 rod('copper',(s*.79,.642,2.308),(s*2.325,1.452,.422),.452,.077)
 ball('black',s*.633,.442,3.65,.31,.243,.236)
 line('gold',.107,(s*.739,.236,3.676),(s*2.867,-.25,4.822),(s*4.25,.324,4.686),(s*5.28,1.716,3.433),(s*6.827,2.119,2.88))
 line('copper',.283,(s*.993,1.027,-.042),(s*1.951,2.831,-1.624),(s*1.957,3.487,-3.188))
 rod('gold',(s*1.957,3.467,-3.18),(s*2.718,4.421,-5.516),.301,.015)
 rod('gold',(s*1.951,2.831,-1.624),(s*1.626,4.21,-1.93),.242,.014)
save('head')
ball('black',0,0,0,.116,.136,.413,6)
rod('gold',(0,.064,.351),(0,.058,.623),.068,.003,5)
for s in [-1,1]:
 rod('black',(s*.086,0,0),(s*.817,.196,-.183),.143,.019,5)
save('swift')
# Compact taxi and delivery kei van for ambient traffic.
for van in (False,True):
 box('body',0,.52,0,1.82,.64,4.02,.086)
 box('black',0,.23,0,1.744,.109,3.967)
 def cabin(z,h,w):
  return [(-w,.776,z),(-w*.86,h,z),(w*.86,h,z),(w,.776,z)]
 loft('glass',[cabin(*s) for s in ([(-1.944,.847,.84),(-1.61,1.529,.857),(1.819,1.529,.857),(1.863,.833,.845)] if van else [(-1.337,.849,.846),(-.687,1.406,.857),(.849,1.406,.857),(1.572,.848,.854)])],smooth=False)
 box('body',0,1.554 if van else 1.409,.08,1.517,.093,3.452 if van else 1.623,.043)
 if van:
  box('body',0,1.13,.876,1.811,.865,2.26,.074)
  box('glass',0,1.08,2.02,1.425,.556,.045)
 else: box('bill',0,1.533,.112,.61,.161,.186)
 box('black',0,.356,2.006,1.633,.124,.067)
 box('carbon',0,.566,-2.017,.768,.219,.048)
 for j in range(3):box('silver',0,.498+.065*j,-2.045,.736,.021,.021)
 for side in (-1,1):
  rod('body',(side*.856,.79,-1.937 if van else -1.331),(side*.738,1.524 if van else 1.416,-1.613 if van else -.662),.045,n=5)
  if not van:rod('body',(side*.866,.783,1.523),(side*.722,1.402,.781),.085,n=5)
  box('black',side*.903,.717,-.636,.184,.103,.163)
  box('ice',side*.62,.667,-2.014,.467,.164,.029)
  box('red',side*.62,.667,2.014,.467,.164,.029)
  box('carbon',side*.792,1.12,0,.064,.65,.142,0,side*.17,'Z')
  box('trim',side*.918,.687,0,.023,.061,3.831)
  for z in [-1.249,1.249]:
   rod('tire',(side*.75,.313,z),(side*.943,.313,z),.313,n=10)
   rod('rim',(side*.95,.313,z),(side*.961,.313,z),.19,n=8)
 box('bone',0,.52,2.022,.45,.197,.022)
 save('van' if van else 'taxi')
for variation in range(2):
 rings=[]
 for y,radius in [(-.93,.711),(-.36,1.04),(.434,.955),(.973,.686)]:
  rings.append([(radius*cos(i*tau/9)*random.uniform(.72,1.17),y+random.uniform(-.19,.19),radius*sin(i*tau/9)*random.uniform(.76,1.23)) for i in range(9)])
 loft('stone',rings,smooth=False)
 save('rock'+str(variation))
# Garden shrine. The projecting eaves curve up at all four corners.
for floor in range(5):
 w=7.8-floor*.827
 y=floor*5
 box('ruby',0,y+2.14,0,w*1.32,4.28,w*1.32)
 for side in (-1,1):
  for i in range(-2,3):
   for axis in (0,1):
    x,z=(side*w*.667,i*w*.241) if axis else (i*w*.241,side*w*.667)
    box('bill',x,y+2.31,z,.11 if axis else w*.191,2.08,w*.191 if axis else .11)
    box('twig',x*1.009,y+2.31,z*1.009,.127,2.15,.127)
  for k in (-1,1):
   rod('copper',(w*.701*side,y,w*.701*k),(w*.701*side,y+4,w*.701*k),.206,n=8)
  box('ruby',0,y+1,w*.834*side,w*1.7,.15,.14)
  box('ruby',w*.834*side,y+1,0,.14,.15,w*1.7)
 box('carbon',0,y+.07,0,w*1.76,.31,w*1.76)
 for axis in range(4):
  theta=axis*pi/2
  def edge(f,t):
   u=w*f*t
   return (u*cos(theta)+w*f*sin(theta),y+4.02+(1-f)*2.86+t*t*f*f*.814,w*f*cos(theta)-u*sin(theta))
  for j in range(12):
   t=j/6-1
   loft('denim',[[edge(f,t),edge(f,t+1/6),Vector(edge(f,t+1/6))-Vector((0,.198,0)),Vector(edge(f,t))-Vector((0,.198,0))] for f in (1,.717,.372)],smooth=False)
   rod('copper',edge(1,t),edge(1,t+1/6),.092,n=5)
   rod('carbon',edge(1,t),edge(.38,t),.068,n=5)
rod('copper',(0,24,0),(0,31,0),.684,.032,8)
for j in range(6): rod('gold',(0,25+j*.719,0),(0,25.12+j*.719,0),1.48-j*.196,n=12)
save('pagoda')
for side in (-1,1):
 rod('ruby',(side*4,0,0),(side*3.73,8.469,0),.362,.339,12)
 for y in (.72,6.54,7.87):rod('copper',(side*(4-y*.033),y-.132,0),(side*(4-y*.033),y+.132,0),.399,n=10)
 rod('black',(side*4,0,0),(side*3.947,1.486,0),.451,.41,10)
 rod('gold',(side*3.73,7.24,0),(side*3.73,7.454,0),.475,n=10)
 box('carbon',side*5.6,8.57,0,2.55,.459,1.221,0,side*.124,'Z')
box('ruby',0,7.994,0,12.86,.468,1.13)
box('carbon',0,8.449,0,9.44,.47,1.226)
box('ruby',0,6.319,0,11.06,.51,.434)
box('gold',0,7.129,0,1.41,1.792,.554)
box('black',0,7.119,0,1.181,1.514,.615)
save('torii')
concept=root/'tools/aurora.py'
exec(compile(concept.read_text(),str(concept),'exec'))
header=json.dumps([palette,catalog]).encode()
header+=b' '*(-len(header)%4)
with (root/'client/public/racer/mesh.bin').open('wb') as f:
 f.write(struct.pack('<I',len(header))+header+data)
# Arrange editable collections in the authoring file
for i,col in enumerate(bpy.context.scene.collection.children):
 for ob in col.objects: ob.location=((i%5)*24,i//5*24,0)
(root/'.qa').mkdir(exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(root/'.qa'/'nightshift.blend'))
