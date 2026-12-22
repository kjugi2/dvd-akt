export const IDLE_WARNING_MS=2*60*1000;
export const idleLimit=superAdmin=>(superAdmin?30:60)*60*1000;
export const sessionActivityKey=user=>user?.uid?"firetrack:activity:"+user.uid+":"+(user.metadata?.lastSignInTime||"existing"):null;
export function activityTime(value,now){
  const n=Number(value);
  return value!==null&&value!==""&&Number.isFinite(n)&&n>0&&n<=now?n:null;
}
export function remainingIdle(last,now,superAdmin){
  return Math.max(0,idleLimit(superAdmin)-Math.max(0,now-last));
}
export function idlePhase(last,now,superAdmin){
  const remaining=remainingIdle(last,now,superAdmin);
  return remaining===0?"expired":remaining<=IDLE_WARNING_MS?"warning":"active";
}
export const countdownLabel=ms=>{
  const seconds=Math.max(0,Math.ceil(ms/1000));
  return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
};
