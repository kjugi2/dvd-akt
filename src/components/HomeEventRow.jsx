import {Link} from "react-router-dom";
import FireTrackIcon from "./FireTrackIcon";

// Recent events and upcoming calendar entries share the same four layout slots.
export default function HomeEventRow({to,title,detail,kind,date,dateLabel,calendar=false}){
  return <Link className={"home-event-row"+(calendar?" home-calendar-row":"")} to={to}>
    <span className="home-event-leading" aria-hidden="true">{calendar?<FireTrackIcon name="calendar" size={17}/>:<span className={"home-event-dot home-event-"+kind}/>}</span>
    <div className="home-event-copy"><strong>{title}</strong>{detail&&<small>{detail}</small>}</div>
    <time dateTime={date}>{dateLabel}</time>
    <FireTrackIcon name="chevron" size={15} className="home-event-chevron"/>
  </Link>;
}
