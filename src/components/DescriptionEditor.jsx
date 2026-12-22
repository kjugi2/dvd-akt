import {useRef} from "react";
import {descriptionRuns,formatDescriptionSelection} from "../pages/descriptionUtils";
export function FormattedDescription({source}){
  return <span className="ev-formatted-description">{descriptionRuns(source).map((run,i)=><span key={i} style={{fontWeight:run.bold?"bold":undefined,textDecoration:run.underline?"underline":undefined}}>{run.text}</span>)}</span>;
}
export default function DescriptionEditor({value,onChange}){
  const input=useRef(null);
  const apply=marker=>{
    const node=input.current;
    const next=formatDescriptionSelection(value,node.selectionStart,node.selectionEnd,marker);
    onChange(next.source);
    requestAnimationFrame(()=>{node.focus();node.setSelectionRange(next.start,next.end);});
  };
  return <div className="ev-description-editor">
    <div className="ev-description-tools" role="group" aria-label="Oblikovanje opisa">
      <button type="button" className="ev-quiet" onMouseDown={e=>e.preventDefault()} onClick={()=>apply("**")} title="Podebljaj označeni tekst"><strong>B</strong> Podebljano</button>
      <button type="button" className="ev-quiet" onMouseDown={e=>e.preventDefault()} onClick={()=>apply("__")} title="Podcrtaj označeni tekst"><span style={{textDecoration:"underline"}}>U</span> Podcrtano</button>
    </div>
    <textarea id="ev-description" ref={input} value={value} onChange={e=>onChange(e.target.value)} rows={5} placeholder="Upiši opis događaja…"/>
    {descriptionRuns(value).some(r=>r.bold||r.underline)&&<div className="ev-description-preview"><small>Pretpregled</small><FormattedDescription source={value}/></div>}
  </div>;
}
