import {db} from "../lib/firebase";
import {saveEventAttendanceInDb,saveEventDetailsInDb,createEventWithPhotosInDb} from "./attendanceCore";
export const saveEventAttendance=(orgId,event,drafts)=>saveEventAttendanceInDb(db,orgId,event,drafts);

export const saveEventDetails=(orgId,event,payload,images)=>saveEventDetailsInDb(db,orgId,event,payload,images);
export const createEventWithPhotos=(orgId,payload,images)=>createEventWithPhotosInDb(db,orgId,payload,images);
