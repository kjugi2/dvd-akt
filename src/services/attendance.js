import {db} from "../lib/firebase";
import {saveEventAttendanceInDb,saveEventDetailsInDb} from "./attendanceCore";
export const saveEventAttendance=(orgId,event,drafts)=>saveEventAttendanceInDb(db,orgId,event,drafts);

export const saveEventDetails=(orgId,event,payload)=>saveEventDetailsInDb(db,orgId,event,payload);
