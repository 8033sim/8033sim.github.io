"""Packs the triangles that were read from Onshape into data/*.json for the sim. python tools/pack.py <folder with field.npz, robot_asm.npz>
Each group: color name, triangles as int16 in 1/2 mm, base64."""
import json,sys,base64,numpy as np
S=sys.argv[1]; IN=25.4
def load(name):
    z=np.load(f'{S}/{name}.npz')
    for r in json.load(open(f'{S}/{name}.npz.json')):
        M=np.array(r['matrix']); yield r,(z[str(r['shape'])].reshape(-1,3)@M[:3,:3].T+M[:3,3]).reshape(-1,3,3)
def pack(groups): return {k:base64.b64encode(np.round(np.concatenate(v)*2).astype('<i2').tobytes()).decode() for k,v in groups.items()}
def field():
    """Colors as in the pictures of the game manual (section 4)."""
    g={}
    def put(k,t,sel=None):
        t=t if sel is None else t[sel]
        if len(t): g.setdefault(k,[]).append(t)
    for r,t in load('field'):
        n=r['name'].split()[0]; q=t/IN; c=q.mean(1); lo=q.min(1); hi=q.max(1); size=hi-lo; blue=c[:,0]<0
        m=np.abs(np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0])); m=m/np.maximum(np.linalg.norm(m,axis=1,keepdims=True),1e-9); x,z=np.abs(c[:,0]),np.abs(c[:,2]); left=np.ones(len(t),bool)
        def paint(k,sel,team=False):                                   # the first match of a face wins
            nonlocal left
            s=sel&left; left=left&~sel
            if team: put('blue'+k,t,s&blue); put('red'+k,t,s&~blue)
            else: put(k,t,s)
        if n=='FE-00042-01': continue                                  # the floor: the sim draws its own
        if n=='GE-19031': paint('black',(m[:,1]<0.1)&(hi[:,1]>2)); paint('',left,True)         # HAB: colored decks, black sides
        elif n=='GE-19070':                                            # cargo ship
            paint('light',hi[:,1]<8.6)
            paint('net',((m[:,2]>0.95)&(z>11)&(z<12.5))|((m[:,0]>0.95)&(np.abs(x-88)<0.4)))
            paint('',(m[:,1]>0.95)&(lo[:,1]>47)&(z<12),True); paint('',(z<0.5)&(hi[:,1]>49),True)
            paint('Window',(lo[:,1]>31)&(lo[:,0]*0+np.abs(q[:,:,0]).min(1)>74)&(m[:,1]>0.3)&(m[:,2]>0.3),True)
            paint('Side',(np.abs(q[:,:,0]).min(1)>74.4)&(m[:,2]>0.9)&(z>22)&(hi[:,1]<32),True)
            paint('',(z>27.2)|(x>104.3),True); paint('light',left)
        elif n=='GE-19121':                                            # rockets
            paint('Nose',lo[:,1]>93,True); paint('black',(hi[:,1]<0.3)); paint('Wing',(np.abs(x-96)>17.2)&(z>150.4),True); paint('light',left)
        elif n=='GE-19227': put('black',t)
        elif n.startswith('GE-19100'): put('white',t)
        elif n=='FE-00042-02': paint('glass',(m[:,2]>0.9)&(size[:,1]>10)); paint('frame',left)
        else:
            sheet=(m[:,0]>0.9)&(z>112.4)&(z<158.2)&(x>324)&(x<326.2)&(c[:,1]>8)
            if n!='FE-00042-03': paint('frost',sheet)
            big=(m[:,0]>0.9)&(size[:,1]>25); paint('glass',big&(lo[:,1]>30)); paint('plate',big&(hi[:,1]<40)); paint('frame',left)
    print({k:sum(len(x) for x in v) for k,v in g.items()}); return dict(groups=pack(g))
def robot():
    # CAD: forward -Y, up Z, right side -X. Sim: forward x, up y, right z
    turn=np.array([[0,-1,0],[0,0,1],[-1,0,0]]); joint={'Drivebase':'base','Bumpers':'base','Turret and elevator':'turret','Carriage':'carriage','Arm':'arm'}
    colors={p['name']:p['color'] for p in json.load(open(S+'/robot_parts.json'))}; parts=[]
    for r,t in load('robot_asm'):
        if r['name']=='Drivebase':                                     # the wheels are drawn by the sim, because they turn
            v=t/IN; near=np.min([np.hypot(v[...,1]-y,v[...,2]-2) for y in(-10.5,0,10.5)],0); t=t[~(((np.abs(v[...,0])>10.9)&(np.abs(v[...,0])<12.6)&(near<2.05)).all(1))]
        if r['name']=='Intake': t=t[~(np.abs(t[...,2]/IN-18)<0.27).all(1)]  # the jaw plates: the sim draws them, because they open and close
        if r['name'].startswith('Jaw'): joint[r['name']]='jaw1' if (t@turn.T)[...,2].mean()>0 else 'jaw-1'
        parts.append(dict(name=r['name'],joint=joint.get(r['name'],'intake'),color=colors[r['name']],mesh=pack({'m':[t@turn.T]})['m'])); print(r['name'],len(t),colors[r['name']])
    # places of the joints in the CAD, inches, in sim axes. The CAD is drawn with arm and intake level
    return dict(parts=parts,joints=dict(turret=[0,0,0],carriage=[0,0,0],arm=[0,18,0],intake=[21,18,0],**{'jaw1':[23.1,18,3.5],'jaw-1':[23.1,18,-3.5]}))
json.dump(field(),open('games/2019/data/field.json','w')); json.dump(robot(),open('games/2019/data/robot.json','w'))
