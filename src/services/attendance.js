import {db} from "../lib/firebase";
import {saveEventAttendanceInDb} from "./attendanceCore";
export const saveEventAttendance=(orgId,event,drafts)=>saveEventAttendanceInDb(db,orgId,event,drafts);
