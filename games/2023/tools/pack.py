"""Packs the field CAD into games/2023/data/field.json for the sim. python games/2023/tools/pack.py [folder with field.npz, default ref/2023]
Only the blue end (x < 0) is packed: red is its mirror image, look.js makes it. What belongs to red at the blue end (the substations) is in groups with 'load'.
Each group: triangles as int16 in 1/2 mm, base64. Nearly all parts are sheets, tubes and angles: each one is drawn again as an outline that is pulled straight, without the small holes."""
import json,sys,base64,re,numpy as np,shapely
from shapely.geometry import Polygon
from shapely.geometry.polygon import orient
S=sys.argv[1] if len(sys.argv)>1 else 'ref/2023'; IN=25.4
# name of the part -> group. The first match wins; what has no match (bolts, hidden brackets, game pieces, the back of the driver stations) is left out
GROUPS=[(re.compile('^<?('+a+')'),g) for a,g in [
 ('GE-23021-BLK|CCF-|GE-23003','black'),('GE-2302[12]','team'),('GE-23016|GE-23035|GE-23001|GE-2300[45]|GE-23009','frame'),('GE-2308[1-6]','frame'),('tape_VISION','white'),('FE-00080','white'),
 ('GE-2307[679]|GE-2309[1489]|GE-2303[679]|GE-23089','glass'),                                    # cube nodes, fins, top of the grids
 ('FE-00012|FE-0000[89]$|FE-00010|FE-00044','glass'),('FE-00004-0[45]|FE-00001-05|FE-00007-0[12]|FE-00002-03','frame'),
 ('FE-00005-0[14]|FE-00006-0[1237]|FE-00028|FE-00003-01','frame'),                                # guardrails
 ('GE-23401','frame'),('GE-23402','glass'),
 ('GE-2310[12]|GE-2311[34]|GE-23106|GE-23120|FE-00001-05','frame'),('GE-23107|GE-23108|GE-23121','glass'),('GE-23112|GE-23118','frost'),
 ('GE-23110-0[12]','shelf'),
 ('GE-23252|GE-23284-01|GE-23221-01|GE-23285|GE-23222|GE-23281|GE-2321[12]|GE-23282|GE-23245|GE-2324[34]|GE-2329[235]|GE-2326[1234]|GE-23251|GE-2323[134]|GE-23288','dark'),
 ('GE-23214|GE-23265','frost'),('GE-2324[126]|GE-23236','glass'),
 ('FE-0030[1237]|GE-2350[123]','black'),
 ('GE-2333[7]-0[2345]','frame'),('GE-23347','light'),
 ('GE-23305|GE-23320|GE-23318','deck:frame'),('GE-2332[134]','deck:top'),('barLight|Light|WhiteBase','deck:lamp'),('GE-2331[56]','ramp')]]
SUN=0.03 # inches: how far an outline may move
def outline(tri,axis):
    """What the part looks like along this axis: polygons without holes smaller than 3/4 in."""
    u=[i for i in range(3) if i!=axis]; p=tri[:,:,u]; a=(p[:,1,0]-p[:,0,0])*(p[:,2,1]-p[:,0,1])-(p[:,2,0]-p[:,0,0])*(p[:,1,1]-p[:,0,1])
    g=shapely.union_all(shapely.polygons(p[np.abs(a)>1e-5]),grid_size=1e-3)
    g=g.buffer(0.004,join_style='mitre').buffer(-0.004,join_style='mitre').simplify(SUN)
    return [Polygon(q.exterior,[h for h in q.interiors if Polygon(h).area>0.45]) for q in getattr(g,'geoms',[g]) if q.geom_type=='Polygon' and q.area>0.002]
def pulled(polys,axis,lo,hi):
    out=[]; u=[i for i in range(3) if i!=axis]
    def at(xy,h): v=np.zeros((len(xy),3)); v[:,u]=xy; v[:,axis]=h; return v
    for q in polys:
        q=orient(q)
        for t in shapely.constrained_delaunay_triangles(q).geoms:
            c=np.array(orient(t).exterior.coords)[:3]; out+=[at(c,hi),at(c[::-1],lo)]
        for ring in [q.exterior,*q.interiors]:
            c=np.array(ring.coords)
            for a,b in zip(c[:-1],c[1:]): l,h=at([a,b],lo),at([a,b],hi); out+=[np.array([l[0],l[1],h[1]]),np.array([l[0],h[1],h[0]])]
    out=np.array(out)
    if axis==1: out=out[:,::-1]                                                                   # keeps the front of the faces outside
    return out
def volume(t): return abs(np.einsum('ij,ij->i',t[:,0],np.cross(t[:,1],t[:,2])).sum()/6)
def turned(a): c,s=np.cos(a),np.sin(a); return np.array([[c,0,s],[0,1,0],[-s,0,c]])
cache={}
def simple(shape,tri):
    """tri: the part in its own frame (inches). Gives the same part, drawn with few triangles."""
    if shape in cache: return cache[shape]
    best=None; v=volume(tri)
    for frame in [np.eye(3)]+frames(tri):
        t=tri@frame
        for axis in range(3):
            lo,hi=t[:,:,axis].min(),t[:,:,axis].max(); p=outline(t,axis); w=sum(q.area for q in p)*(hi-lo)
            if p and (best is None or w<best[0]*0.97): best=(w,p,axis,lo,hi,frame)
    w,p,axis,lo,hi,frame=best; r=pulled(p,axis,lo,hi)@frame.T; cache[shape]=(r,w/max(v,1e-9)); return cache[shape]
def fewer(t,keep):
    """Fewer triangles for a round thing."""
    import vtk; from vtk.util.numpy_support import vtk_to_numpy
    p,i=np.unique(np.round(t.reshape(-1,3),4),axis=0,return_inverse=True); pts=vtk.vtkPoints(); [pts.InsertNextPoint(*v) for v in p]; c=vtk.vtkCellArray()
    for a in i.reshape(-1,3):
        if len(set(a))==3: c.InsertNextCell(3,[int(v) for v in a])
    d=vtk.vtkPolyData(); d.SetPoints(pts); d.SetPolys(c); q=vtk.vtkQuadricDecimation(); q.SetInputData(d); q.SetTargetReduction(1-keep); q.Update(); o=q.GetOutput()
    return vtk_to_numpy(o.GetPoints().GetData())[vtk_to_numpy(o.GetPolys().GetConnectivityArray())].reshape(-1,3,3)
def frames(tri):
    """Frames of parts that are drawn at an angle: along their biggest flat face."""
    n=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]); a=np.linalg.norm(n,axis=1); n=n/np.maximum(a,1e-9)[:,None]; out=[]
    k=np.round(n,2); u,i=np.unique(k,axis=0,return_inverse=True); i=i.reshape(-1); big=u[np.argmax(np.bincount(i,a))]; big=big/np.linalg.norm(big)
    if np.abs(big).max()<0.999:
        e=np.eye(3)[np.argmin(np.abs(big))]; x=np.cross(e,big); x/=np.linalg.norm(x); out.append(np.stack([x,np.cross(big,x),big],1))
    return out
if __name__=='__main__':
    z=np.load(f'{S}/field.npz'); out={}; count={}; left={}; toys={}; worst=[]
    for r in json.load(open(f'{S}/field.npz.json')):
        M=np.array(r['matrix']); n=r['name']; raw=z[str(r['shape'])].reshape(-1,3)/IN; turn=np.array([[-1,0,0],[0,0,1],[0,1,0]]) # CAD: z up, blue at +x. Sim: y up, blue at -x
        put=lambda p:(p@M[:3,:3].T+M[:3,3]/IN)@turn.T
        if n.startswith('Traffic Cone') or n.startswith('Cube v3'):                                # one of each, standing
            p=put(raw); key='cone' if n[0]=='T' else 'cube'
            if key not in toys or p[:,1].min()<toys[key][:,1].min()-0.01: toys[key]=p
            continue
        g=next((g for a,g in GROUPS if a.match(n)),None); w=put(raw)
        if g is None:
            if w[:,0].mean()<1: left[n]=left.get(n,0)+len(w)//3
            continue
        if w[:,0].mean()>1: continue                                                               # the red end
        t,q=simple(r['shape'],raw.reshape(-1,3,3)); t=put(t.reshape(-1,3)).reshape(-1,3,3); c=w.mean(0)
        if np.linalg.det(M[:3,:3])<0: t=t[:,::-1]
        worst.append((q,n,len(t)))
        if g=='shelf':
            if c[2]<-100: continue                                                                 # one shelf is enough
            t=t-[-318.75,37.25,-67.81]
        elif g.startswith('deck') or (n.startswith('GE-23318') and g!='ramp'): t=t-[-172.61,9.125,49.78]
        elif g=='ramp':
            if c[0]<-172.61: continue                                                              # ramp+ is packed, ramp- is its mirror image
            t=t-[-172.61+24.26,8.73,49.78]
        if g in('glass','frost','frame','black','white') and -60>c[2] and c[0]<-300: g='load:'+g
        out.setdefault(g,[]).append(t); count[g]=count.get(g,0)+len(t)
    for k,p in toys.items():                                                                       # origin: middle of the cube; for the cone its axis at half height
        lo,hi=p.min(0),p.max(0); q=(p-(lo+hi)/2).reshape(-1,3,3); q=fewer(q,0.3) if k=='cone' else q; print(k,'size',np.round(hi-lo,2),'triangles',len(q)); out['toy:'+k]=[q]
    for a in sorted(worst,reverse=True)[:12]: print('drawn bigger than it is: %.2f %s %d'%a)
    print('left out:',', '.join(f'{k} {v}' for k,v in sorted(left.items(),key=lambda a:-a[1]) if not re.match('FE-000|Part|round|rivet|nylock|hex|washer|Hook|Loop|TeeNut|Flat',k))[:1500])
    data={k:base64.b64encode(np.round(np.concatenate(v)*IN*2).astype('<i2').tobytes()).decode() for k,v in out.items()}
    json.dump(dict(groups=data),open('games/2023/data/field.json','w')); print(count,sum(count.values()),'triangles',round(sum(map(len,data.values()))/1e6,2),'MB')
