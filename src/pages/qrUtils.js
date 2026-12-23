import { SITE_ORIGIN } from "../constants/site.js";
// Local QR encoding: ISO/IEC 18004 byte mode, version 6-L, mask 0.
// No QR API, image upload or external service. UTF-8 bytes (labels use ASCII URLs).
const SIZE=41,DATA=136,PER_BLOCK=68,ECC=18;
function mul(a,b){let r=0;while(b){if(b&1)r^=a;b>>=1;a<<=1;if(a&256)a^=0x11d;}return r;}
function ecc(data){
 let generator=[1],root=1;
 for(let i=0;i<ECC;i++){const next=new Array(generator.length+1).fill(0);generator.forEach((v,j)=>{next[j]^=v;next[j+1]^=mul(v,root);});generator=next;root=mul(root,2);}
 const rem=new Array(ECC).fill(0);
 for(const d of data){const factor=d^rem[0];rem.shift();rem.push(0);for(let i=0;i<ECC;i++)rem[i]^=mul(generator[i+1],factor);}
 return rem;
}
export function equipmentQRLink(orgId,assetId,unit=null,origin=SITE_ORIGIN){
 if(!orgId||!assetId||String(orgId).includes("/")||String(assetId).includes("/"))throw Error("Neispravan identifikator opreme.");
 const url=origin.replace(/\/$/,"")+"/#/app/"+encodeURIComponent(orgId)+"/qr-oprema?"+new URLSearchParams({oprema:assetId,...(unit?{komad:String(unit)}:{})});
 return url;
}
export function qrMatrix(input){
 const bytes=Array.from(new TextEncoder().encode(input));if(bytes.length>134)throw Error("Poveznica je preduga za QR naljepnicu.");
 const bits=[],append=(v,n)=>{for(let i=n-1;i>=0;i--)bits.push((v>>>i)&1);};
 append(4,4);append(bytes.length,8);bytes.forEach(b=>append(b,8));append(0,Math.min(4,DATA*8-bits.length));while(bits.length%8)bits.push(0);
 const data=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((a,b)=>(a<<1)|b,0));while(data.length<DATA)data.push((data.length-(bits.length/8))%2?17:236);
 const blocks=[data.slice(0,PER_BLOCK),data.slice(PER_BLOCK)],parity=blocks.map(ecc),words=[];
 for(let i=0;i<PER_BLOCK;i++)for(const b of blocks)words.push(b[i]);
 for(let i=0;i<ECC;i++)for(const b of parity)words.push(b[i]);
 const matrix=Array.from({length:SIZE},()=>Array(SIZE).fill(false)),reserved=Array.from({length:SIZE},()=>Array(SIZE).fill(false));
 const set=(x,y,d)=>{if(x>=0&&y>=0&&x<SIZE&&y<SIZE){matrix[y][x]=!!d;reserved[y][x]=true;}};
 const finder=(cx,cy)=>{for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const r=Math.max(Math.abs(dx),Math.abs(dy));set(cx+dx,cy+dy,r===3||r<=1);}};
 finder(3,3);finder(SIZE-4,3);finder(3,SIZE-4);
 for(let i=8;i<SIZE-8;i++){set(6,i,i%2===0);set(i,6,i%2===0);}
 const A=34;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const r=Math.max(Math.abs(dx),Math.abs(dy));set(A+dx,A+dy,r===2||r===0);}
 // Format: L=01, mask=000; BCH code and fixed format mask.
 const fmt=8;let rem=fmt;for(let i=0;i<10;i++)rem=(rem<<1)^((rem>>>9)*0x537);
 const fmtBits=((fmt<<10)|rem)^0x5412,bit=i=>(fmtBits>>>i)&1;
 for(let i=0;i<=5;i++)set(8,i,bit(i));set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));for(let i=9;i<15;i++)set(14-i,8,bit(i));
 for(let i=0;i<8;i++)set(SIZE-1-i,8,bit(i));for(let i=8;i<15;i++)set(8,SIZE-15+i,bit(i));set(8,SIZE-8,true);
 let idx=0;
 for(let right=SIZE-1;right>=1;right-=2){if(right===6)right=5;const upward=((right+1)&2)===0;for(let v=0;v<SIZE;v++){const y=upward?SIZE-1-v:v;for(let j=0;j<2;j++){const x=right-j;if(reserved[y][x])continue;const d=idx<words.length*8?((words[idx>>>3]>>>(7-(idx&7)))&1):0;matrix[y][x]=!!(d^((x+y)%2===0?1:0));idx++;}}}
 return matrix;
}
export function drawQR(canvas,link,scale=5){
 const matrix=qrMatrix(link),size=matrix.length+8;
 canvas.width=canvas.height=size*scale;const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle="#000";matrix.forEach((row,y)=>row.forEach((v,x)=>{if(v)ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);}));
}
