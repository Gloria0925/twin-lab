import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ROOMS, illuminance } from './simulation.js';

export default function Apartment({world, selectedRoom, onSelectRoom, layer, cameraMode, agentView}) {
  const host=useRef(null);
  const latest=useRef({world,selectedRoom,layer,cameraMode,agentView});
  const select=useRef(onSelectRoom);
  const labels=useRef({});
  const [error,setError]=useState(null);
  latest.current={world,selectedRoom,layer,cameraMode,agentView};
  select.current=onSelectRoom;
  useEffect(()=>{
    const mount=host.current;
    let renderer;
    try {renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});} catch {setError('3D需要支持WebGL的浏览器。研究控制与实验仍可使用。');return;}
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1;
    renderer.setClearColor('#eaece4',1);
    mount.prepend(renderer.domElement);
    const scene=new THREE.Scene();
    const camera=new THREE.PerspectiveCamera(37,1,.1,100);
    camera.position.set(11,12,15);
    const orbit=new OrbitControls(camera,renderer.domElement);
    orbit.target.set(0,.3,0);
    orbit.enableDamping=true;
    orbit.maxPolarAngle=Math.PI/2.18;
    orbit.minDistance=10;
    orbit.maxDistance=28;
    orbit.enablePan=false;
    scene.add(new THREE.HemisphereLight('#fffbed','#9ba99b',2.4));
    const sunlight=new THREE.DirectionalLight('#fff5e5',3.3);
    sunlight.position.set(-3,12,8);
    sunlight.castShadow=true;
    sunlight.shadow.mapSize.set(2048,2048);
    sunlight.shadow.camera.left=-12;sunlight.shadow.camera.right=12;
    sunlight.shadow.camera.top=12;sunlight.shadow.camera.bottom=-12;
    sunlight.shadow.normalBias=.03;
    scene.add(sunlight);
    const material=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.85,...extra});
    const mat={wall:material('#f9f8ef'),wood:material('#bc9571'),dark:material('#343e3b'),linen:material('#e8dcc7'),sage:material('#81988a'),green:material('#416e58'),white:material('#f5f5ef'),steel:material('#a2aca7',{metalness:.4,roughness:.3})};
    const addBox=(size,position,paint=mat.white,parent=scene)=>{
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),paint);
      mesh.position.set(...position);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
    };
    const cylinder=(radius,height,position,paint,parent=scene)=>{
      const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,height,24),paint);
      mesh.position.set(...position);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
    };
    const ball=(radius,position,paint,parent=scene)=>{
      const mesh=new THREE.Mesh(new THREE.SphereGeometry(radius,16,12),paint);mesh.position.set(...position);mesh.castShadow=true;parent.add(mesh);return mesh;
    };
    const plant=(xpos,zpos,scale=1)=>{
      cylinder(.18*scale,.33*scale,[xpos,.165*scale,zpos],mat.linen);
      cylinder(.025*scale,.6*scale,[xpos,.6*scale,zpos],mat.wood);
      for(let leaf=0;leaf<6;leaf++) {
        const mesh=ball(.24*scale,[xpos+Math.cos(leaf)*.18*scale,.65*scale+leaf*.035,zpos+Math.sin(leaf)*.18*scale],mat.green);
        mesh.scale.set(.6,1.4,.5);mesh.rotation.z=leaf;
      }
    };
    addBox([10.5,.25,9.2],[.2,-.43,-.15],material('#d6d9cc'));
    addBox([8.95,.3,7.65],[.2,-.16,-.2],material('#e3dfcf'));
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(200,200),material('#eaece4'));
    ground.rotation.x=-Math.PI/2;ground.position.y=-.57;ground.receiveShadow=true;scene.add(ground);
    const floors=[],heatMeshes=[],selectionMeshes=[];
    for(const room of ROOMS) {
      const floor=addBox([room.size[0]-.04,.06,room.size[1]-.04],[room.center[0],.015,room.center[2]],material(room.id==='balcony'?'#c7cec0':room.id==='kitchen'?'#dfddd0':'#d8b893'));
      floor.userData.room=room.id;floors.push(floor);
      for(let line=-room.size[0]/2;line<room.size[0]/2;line+=.38) addBox([.009,.005,room.size[1]-.08],[room.center[0]+line,.049,room.center[2]],material('#bfa98d'));
      const heat=new THREE.Mesh(new THREE.PlaneGeometry(room.size[0]-.12,room.size[1]-.12),new THREE.MeshBasicMaterial({color:'#e1a477',transparent:true,opacity:0,depthWrite:false}));
      heat.rotation.x=-Math.PI/2;heat.position.set(room.center[0],.055,room.center[2]);scene.add(heat);heatMeshes.push(heat);
      const edges=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(room.size[0]-.1,.08,room.size[1]-.1)),new THREE.LineBasicMaterial({color:'#568971'}));
      edges.position.set(room.center[0],.08,room.center[2]);scene.add(edges);selectionMeshes.push(edges);
    }
    addBox([8.8,2.4,.14],[.2,1.2,-3.85],mat.wall);
    addBox([.14,1.7,7.6],[-4.18,.85,-.1],mat.wall);
    addBox([.12,.5,7.45],[.76,.25,-.08],mat.wall);
    addBox([3.7,.5,.12],[2.7,.25,-.76],mat.wall);
    addBox([3.25,.5,.12],[-2.54,.25,-.76],mat.wall);
    addBox([.12,.3,7.6],[4.66,.15,-.1],mat.wall);
    addBox([8.8,.24,.14],[.2,.12,3.46],mat.wall);
    addBox([2.2,1.25,.04],[-1.5,1.65,-3.755],material('#b5cccd',{transparent:true,opacity:.65}));
    for(const xpos of [-2.6,-1.5,-.4]) addBox([.045,1.3,.06],[xpos,1.65,-3.71],mat.white);
    addBox([2.5,.07,.05],[-1.5,1.65,-3.68],mat.white);
    addBox([3.2,.045,2.55],[-1.45,.09,1.55],material('#e9e5d8'));
    for(let stripe=0;stripe<5;stripe++) addBox([3.1,.007,.025],[-1.45,.119,.6+stripe*.45],material('#cbcbb8'));
    addBox([.95,.48,2.75],[-3.18,.34,1.65],mat.sage);
    addBox([.25,.58,2.8],[-3.65,.68,1.65],mat.sage);
    for(const zpos of [.7,1.6,2.5]) addBox([.75,.16,.85],[-3.05,.66,zpos],material('#94aa98'));
    addBox([1.65,.16,.75],[-1.63,.55,1.66],mat.wood);
    for(const xpos of [-2.23,-1.03]) for(const zpos of [1.43,1.9]) cylinder(.035,.45,[xpos,.275,zpos],mat.dark);
    addBox([.38,.05,.3],[-1.85,.67,1.66],material('#c09270'));
    cylinder(.08,.09,[-1.35,.695,1.6],mat.white);
    addBox([2,.32,.5],[-1.15,.25,-.22],mat.wood);
    const tvScreen=material('#283833',{emissive:'#5689a2',emissiveIntensity:.0});
    addBox([1.6,.94,.075],[-1.15,.92,-.27],mat.dark);
    addBox([1.48,.82,.015],[-1.15,.92,-.224],tvScreen);
    addBox([.25,.2,.12],[-1.15,.44,-.25],mat.dark);
    plant(-3.55,3,1.1);plant(.25,3,.65);
    addBox([2.35,.38,2.7],[2.6,.3,1.5],mat.wood);
    addBox([2.24,.3,2.56],[2.6,.64,1.5],mat.white);
    addBox([2.3,.7,.12],[2.6,.7,.11],mat.linen);
    addBox([2.2,.06,1.72],[2.6,.84,1.89],material('#9bada9'));
    for(const xpos of [2.05,3.15]) addBox([.9,.14,.48],[xpos,.85,.48],mat.linen);
    addBox([.5,.6,.5],[4.06,.3,.52],mat.wood);
    cylinder(.15,.3,[4.06,.84,.52],mat.white);
    addBox([.7,1.85,1.45],[4.25,.925,2.4],mat.linen);
    addBox([.01,1.65,.018],[3.89,1,2.4],mat.wood);
    plant(1.2,3,.65);
    addBox([3.95,.85,.68],[-1.9,.425,-3.25],mat.sage);
    addBox([3.99,.08,.73],[-1.9,.89,-3.25],mat.white);
    for(const xpos of [-3.4,-2.5,-1.6,-.7]) addBox([.8,.045,.035],[xpos,.74,-2.9],mat.steel);
    addBox([.65,.07,.48],[-2.55,.94,-3.25],mat.steel);
    const faucet=new THREE.Mesh(new THREE.TorusGeometry(.13,.025,6,18,Math.PI),mat.steel);faucet.position.set(-2.55,1.14,-3.4);scene.add(faucet);
    addBox([.7,.48,.5],[-.72,1.17,-3.19],mat.dark);
    addBox([.53,.3,.03],[-.72,1.17,-2.923],material('#425449'));
    cylinder(.22,.3,[-1.52,1.06,-3.2],mat.white);
    addBox([.73,1.9,.7],[-3.62,.95,-1.55],mat.white);
    addBox([.02,.7,.06],[-3.23,1.2,-1.39],mat.steel);
    addBox([1.35,.09,.72],[-1.4,.79,-1.55],mat.wood);
    for(const xpos of [-1.9,-.9]) for(const zpos of [-1.8,-1.32]) cylinder(.03,.72,[xpos,.36,zpos],mat.dark);
    for(const xpos of [-2.4,-.42]) {cylinder(.25,.07,[xpos,.5,-1.55],mat.sage);cylinder(.045,.47,[xpos,.24,-1.55],mat.wood);}
    addBox([.9,.92,.76],[3.91,.46,-3.17],mat.white);
    const washerDrum=new THREE.Mesh(new THREE.CylinderGeometry(.29,.29,.045,30),mat.dark);washerDrum.rotation.x=Math.PI/2;washerDrum.position.set(3.91,.46,-2.77);scene.add(washerDrum);
    plant(1.42,-3.27,1.2);plant(2.12,-3.4,.75);
    addBox([1.55,.12,.66],[2.1,.53,-1.48],mat.wood);
    for(const xpos of [1.6,2.6]) addBox([.07,.45,.07],[xpos,.27,-1.48],mat.dark);
    for(const xpos of [1.5,2,2.5,3,3.5,4]) addBox([.025,1.2,.025],[xpos,.6,-3.75],mat.steel);
    addBox([3.5,.05,.05],[2.8,1.22,-3.75],mat.steel);
    const devices={};
    devices['living-ac']=addBox([.35,.36,1.2],[-3.96,1.8,.05],mat.white);
    devices['bedroom-ac']=addBox([1.2,.35,.3],[2.55,1.9,-.63],mat.white);
    devices.security=addBox([.17,.17,.12],[-3.96,1.6,2.9],mat.white);
    devices.purifier=cylinder(.23,.68,[1.23,.34,.0],mat.white);
    const indicatorPaint=material('#abc4af',{emissive:'#72c19b',emissiveIntensity:1});
    const indicatorMeshes=[];
    for(const [id,pos] of Object.entries({'living-ac':[-3.75,1.77,.35],'bedroom-ac':[2.92,1.9,-.45],security:[-3.85,1.6,2.9],purifier:[1.23,.71,0]})) {
      const light=ball(.025,pos,indicatorPaint.clone());indicatorMeshes.push({id,light});
    }
    const fan=new THREE.Group();fan.position.set(-1.2,1.9,1.55);scene.add(fan);
    cylinder(.13,.12,[0,0,0],mat.white,fan);
    for(let blade=0;blade<3;blade++) {const group=new THREE.Group();group.rotation.y=blade*Math.PI*2/3;fan.add(group);addBox([.85,.035,.16],[.44,0,0],mat.wood,group);}
    const lightMeshes=[];
    for(const room of ROOMS.filter(room=>room.id!=='balcony')) {
      const lamp=cylinder(.22,.055,[room.center[0]+.6,2.15,room.center[2]+.5],material('#d7d6b6',{emissive:'#ffe2a5',emissiveIntensity:.1}));
      const point=new THREE.PointLight('#ffd994',0,5,2);point.position.copy(lamp.position);scene.add(point);lightMeshes.push({id:`${room.id}-light`,lamp,point});
    }
    const residents=[];
    for(const room of ROOMS) {
      const person=new THREE.Group();person.position.set(room.center[0]+.35,0,room.center[2]+.8);
      cylinder(.12,.4,[0,.57,0],mat.dark,person);
      ball(.13,[0,.91,0],material('#d1ad8b'),person);
      for(const xpos of [-.065,.065]) cylinder(.037,.38,[xpos,.2,0],mat.dark,person);
      scene.add(person);residents.push(person);
    }
    const airflow=[];
    for(let index=0;index<12;index++) {
      const mesh=new THREE.Mesh(new THREE.SphereGeometry(.025,6,6),new THREE.MeshBasicMaterial({color:'#81b7ac',transparent:true,opacity:.7}));scene.add(mesh);airflow.push(mesh);
    }
    const raycaster=new THREE.Raycaster();
    let press=null;
    const down=event=>{press={x:event.clientX,y:event.clientY};};
    const up=event=>{
      if(!press || Math.hypot(event.clientX-press.x,event.clientY-press.y)>5) return;
      const rect=renderer.domElement.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1),camera);
      const hit=raycaster.intersectObjects(floors)[0];if(hit)select.current(hit.object.userData.room);
    };
    renderer.domElement.addEventListener('pointerdown',down);
    renderer.domElement.addEventListener('pointerup',up);
    const resize=new ResizeObserver(()=>{const width=mount.clientWidth,height=mount.clientHeight;renderer.setSize(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();});resize.observe(mount);
    let request,lastMode='orbit';
    const render=(clock)=>{
      const {world:state,selectedRoom:chosen,layer:mode,cameraMode:view,agentView:masked}=latest.current;
      if(lastMode!==view) {camera.position.set(...(view==='top'?[.1,20,.1]:[11,12,15]));lastMode=view;}
      orbit.update();
      for(let index=0;index<ROOMS.length;index++) {
        const room=ROOMS[index],data=state.rooms[room.id];
        selectionMeshes[index].visible=chosen===room.id;
        const hidden=masked&&!state.sensors.temperature;
        heatMeshes[index].material.opacity=mode==='thermal'?.26:0;
        heatMeshes[index].material.color.set(hidden?'#aab3ae':data.temperature>28?'#dc895f':data.temperature>26?'#d6c38b':'#83b8b3');
        residents[index].visible=data.occupied && (!masked || state.sensors.occupancy);
        const html=labels.current[room.id];
        if(html) {
          const projected=new THREE.Vector3(room.center[0],.6,room.center[2]+1.0).project(camera);
          html.style.left=`${(projected.x*.5+.5)*mount.clientWidth}px`;
          html.style.top=`${(-projected.y*.5+.5)*mount.clientHeight}px`;
        }
      }
      fan.rotation.y+=state.devices.fan.on?.14:0;
      tvScreen.emissiveIntensity=state.devices.tv.on?.48:0;
      indicatorMeshes.forEach(({id,light})=>light.material.emissiveIntensity=state.devices[id].on?1:0);
      lightMeshes.forEach(({id,lamp,point})=>{lamp.material.emissiveIntensity=state.devices[id].on?1:0;point.intensity=state.devices[id].on?4:0;});
      airflow.forEach((mesh,index)=>{
        mesh.visible=state.devices['living-ac'].on&&state.devices['living-ac'].available;
        const progress=((clock/1700+index/12)%1);mesh.position.set(-3.7+progress*3.6,1.7-progress*.7,.1+Math.sin(index)*.26);
      });
      renderer.render(scene,camera);
      request=requestAnimationFrame(render);
    };
    request=requestAnimationFrame(render);
    return()=>{
      cancelAnimationFrame(request);resize.disconnect();orbit.dispose();renderer.domElement.removeEventListener('pointerdown',down);renderer.domElement.removeEventListener('pointerup',up);
      scene.traverse(object=>{object.geometry?.dispose();if(object.material){const materials=Array.isArray(object.material)?object.material:[object.material];materials.forEach(paint=>paint.dispose());}});
      renderer.dispose();renderer.domElement.remove();
    };
  },[]);
  return <div className="apartment" ref={host} aria-label="Interactive 3D apartment. Drag to orbit, scroll to zoom, select rooms below.">
    {error&&<p className="webgl-error">{error}</p>}
    {ROOMS.map(room=><button key={room.id} ref={element=>{labels.current[room.id]=element;}} onClick={()=>onSelectRoom(room.id)} className={`room-label ${selectedRoom===room.id?'selected':''}`}>
      <span>{room.name}</span><strong>{agentView&&!world.sensors.temperature?'Unknown':`${world.rooms[room.id].temperature.toFixed(1)}°`}<i>{layer==='light'?`${illuminance(world,room.id)} lx`:room.zh}</i></strong>
    </button>)}
  </div>;
}
