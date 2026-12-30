"""Bake the density and directional scatter of a seamless cloud layer in Blender."""
import bpy, numpy as np, pathlib
rng=np.random.default_rng(710)
w,h=2048,512
r=rng.random((128,128,128),dtype=np.float32)
def field(x,y,z):
 i,j,k=[np.floor(a).astype('i') for a in (x,y,z)]
 a,b,c=[v*v*(3-2*v) for v in (x-i,y-j,z-k)]
 def row(m,n):
  return r[m%128,n%128,i%128]*(1-a)+r[m%128,n%128,(i+1)%128]*a
 def slab(m):return row(m,j)*(1-b)+row(m,j+1)*b
 return slab(k)*(1-c)+slab(k+1)*c
def density(x,y,z):
 n=field(x,y,z)+.52*field(x*2,y*2,z*2)+.28*field(x*4,y*4,z*4)+.15*field(x*8,y*8,z*8)+.07*field(x*16,y*16,z*16)
 return np.clip((n-1.04-1.1*(y-1.55)**2)*2,0,1)
out=np.zeros((h,w,4),dtype='f')
a=np.arange(w)/w*np.pi*2
for start in range(0,h,32):
 u=np.arange(start,start+32)[:,None]/h*1.52+.05
 dx,dz=np.sin(a)/np.tan(u),np.cos(a)/np.tan(u)
 trans=1; light=0
 for y in np.arange(1.,2.16,.046):
  x,z=dx*y,dz*y
  d=density(x,y,z)
  shadow=field(x-.03,y+.08,z-.21)+.52*field(x*2-.06,y*2+.16,z*2-.42)
  alpha=np.clip(d*.285/np.sin(u)**.6,0,1)
  light+=trans*alpha*np.clip((shadow-.6)*2.15,0,1)
  trans*=1-alpha
 out[start:start+32,:,0]=1-trans
 out[start:start+32,:,1]=light
 out[start:start+32,:,3]=1
img=bpy.data.images.new('Cumulus',width=w,height=h,alpha=False)
img.colorspace_settings.name='Non-Color'
img.pixels.foreach_set(out.ravel())
img.filepath_raw=str(pathlib.Path(__file__).resolve().parents[1]/'client/public/racer/cloud.png')
img.file_format='PNG'
img.save()
