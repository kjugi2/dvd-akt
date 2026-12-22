import {useEffect,useRef,useState} from "react";
import {mapPoint,mapLatLng} from "../pages/expansionUtils";
const wrap=(x,n)=>((x%n)+n)%n;
export default function HydrantMapCanvas({points,center,setCenter,zoom,setZoom,pick,onPick,onSelect}){
 const ref=useRef(null),drag=useRef(null),[size,setSize]=useState({w:600,h:440});
 useEffect(()=>{const obs=new ResizeObserver(([e])=>setSize({w:e.contentRect.width,h:e.contentRect.height}));if(ref.current)obs.observe(ref.current);return ()=>obs.disconnect();},[]);
 const middle=mapPoint(center.lat,center.lng,zoom),left=middle.x-size.w/2,top=middle.y-size.h/2,tileCount=2**zoom;
 const tiles=[];
 for(let x=Math.floor(left/256);x<=Math.floor((left+size.w)/256);x++)for(let y=Math.floor(top/256);y<=Math.floor((top+size.h)/256);y++){
  if(y<0||y>=tileCount)continue;
  tiles.push(<img key={zoom+"/"+x+"/"+y} className="tile" alt="" draggable="false" src={"https://tile.openstreetmap.org/"+zoom+"/"+wrap(x,tileCount)+"/"+y+".png"} style={{left:x*256-left,top:y*256-top}}/>);
 }
 const position=p=>{const a=mapPoint(p.lat,p.lng,zoom),total=tileCount*256;let dx=a.x-middle.x;dx=wrap(dx+total/2,total)-total/2;return {left:dx+size.w/2,top:a.y-top};};
 const zoomBy=d=>setZoom(z=>Math.max(3,Math.min(19,z+d)));
 const pointerDown=e=>{if(e.target.closest("button,a"))return;drag.current={x:e.clientX,y:e.clientY,world:middle,move:false};e.currentTarget.setPointerCapture(e.pointerId);};
 const pointerMove=e=>{const d=drag.current;if(!d)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;if(Math.abs(dx)+Math.abs(dy)>5)d.move=true;if(d.move)setCenter(mapLatLng(d.world.x-dx,d.world.y-dy,zoom));};
 const pointerUp=e=>{const d=drag.current;drag.current=null;if(!d||d.move||!pick)return;const rect=ref.current.getBoundingClientRect();onPick(mapLatLng(left+e.clientX-rect.left,top+e.clientY-rect.top,zoom));};
 const move=(x,y)=>setCenter(mapLatLng(middle.x+x,middle.y+y,zoom));
 return <div ref={ref} className={"fx-map"+(pick?" pick":"")} role="region" aria-label="Karta hidrantske mreže" tabIndex={0} onKeyDown={e=>{const dirs={ArrowLeft:[-100,0],ArrowRight:[100,0],ArrowUp:[0,-100],ArrowDown:[0,100]};if(dirs[e.key]){e.preventDefault();move(...dirs[e.key]);}}} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={()=>{drag.current=null;}}>
 {tiles}{points.map(p=>{const pos=position(p);if(pos.left<-20||pos.left>size.w+20||pos.top<-20||pos.top>size.h+30)return null;return <button key={p.id} className={"fx-pin "+p.tone} style={pos} title={p.name} aria-label={p.name} onClick={()=>onSelect(p.id)}>H</button>;})}
 <div className="fx-map-tools"><button className="bk-quiet" aria-label="Povećaj kartu" onClick={()=>zoomBy(1)}>+</button><button className="bk-quiet" aria-label="Smanji kartu" onClick={()=>zoomBy(-1)}>−</button></div>
 <div className="fx-map-attribution"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></div>
 </div>;
}
